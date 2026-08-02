/*global chrome*/
import "./App.css";
import {
    ChangeEvent,
    MouseEvent,
    useCallback,
    useEffect,
    useRef,
    useState,
} from "react";
import { EmojiPicker } from "./EmojiPicker";
import { TabEmulator } from "./TabEmulator";
import amplitude from "./amplitude";
import {
    EMPTY_CUSTOMIZATION,
    isCustomized,
    sameCustomization,
} from "./lib/customization";
import { emojiToFaviconDataUrl, lastGrapheme } from "./lib/emoji";
import {
    clearCustomization,
    clearSiteCustomization,
    clearUrlCustomization,
    getCustomization,
    getSiteCustomization,
    getUrlCustomization,
    setCustomization,
    setSiteCustomization,
    setUrlCustomization,
} from "./lib/storage";
import { ExtensionMessage, SavedCustomization, Scope } from "./lib/types";

type Mode = "dark" | "light";

const SCOPE_OPTIONS: Array<{ value: Scope; label: string }> = [
    { value: "tab", label: "Just this tab" },
    { value: "url", label: "This page" },
    { value: "site", label: "This whole site" },
];

const RANDOM_TITLES = [
    "Docs",
    "Games",
    "Work",
    "Music",
    "Travel",
    "Wiki",
    "Later",
    "Personal",
    "Reading",
    "Inbox",
    "Project",
    "Notes",
];
const RANDOM_EMOJIS = [
    "❤️",
    "🔥",
    "🎨",
    "💡",
    "📆",
    "💼",
    "👀",
    "🚀",
    "✅",
    "🎵",
    "🌿",
    "⭐",
];

// Pages where chrome.scripting can't run, so customization isn't possible.
function isScriptable(url: string | undefined): boolean {
    if (!url) return false;
    return (
        /^https?:\/\//.test(url) &&
        !url.startsWith("https://chromewebstore.google.com")
    );
}

function sendMessage(message: ExtensionMessage) {
    chrome.runtime.sendMessage(message);
}

export const App = () => {
    const [mode, setMode] = useState<Mode>("light");
    const [emoji, setEmoji] = useState("");
    const [title, setTitle] = useState("");
    const [scope, setScope] = useState<Scope>("tab");
    const [showEmojiPicker, setShowEmojiPicker] = useState(false);
    const [tabId, setTabId] = useState<number | null>(null);
    const [tabUrl, setTabUrl] = useState("");
    const [canCustomize, setCanCustomize] = useState(true);
    const [initialized, setInitialized] = useState(false);
    // What's actually persisted for this tab/url right now — the loaded
    // values, or the empty state when nothing exists. Compared against the
    // live {emoji,title,scope} to (a) skip no-op submits (b) detect a real
    // scope switch, so a debounced write from merely opening the popup
    // doesn't clear a coexisting tier. Updated after every submit/reset, not
    // just on load.
    const savedRef = useRef(EMPTY_CUSTOMIZATION);
    // True once this tab's page has actually been customized (loaded at open,
    // or applied by a real submit) and not yet undone by an actual restore.
    // Needed because clearing storage/inputs alone doesn't undo a page
    // mutation like a stuck document.title — setTabProperties treats an
    // empty title as "leave it alone", not "restore it"; only reload does.
    const appliedRef = useRef(false);

    // Follow the system color scheme.
    useEffect(() => {
        const media = window.matchMedia("(prefers-color-scheme: dark)");
        const apply = (matches: boolean) => setMode(matches ? "dark" : "light");
        apply(media.matches);
        const onChange = (e: MediaQueryListEvent) => apply(e.matches);
        media.addEventListener("change", onChange);
        return () => media.removeEventListener("change", onChange);
    }, []);

    // Load the active tab and any existing customization for it / its site.
    useEffect(() => {
        chrome.tabs.query(
            { active: true, currentWindow: true },
            async (tabs) => {
                const tab = tabs[0];
                const id = tab?.id;
                if (id == null) {
                    setInitialized(true);
                    return;
                }
                setTabId(id);
                setTabUrl(tab.url ?? "");
                setCanCustomize(isScriptable(tab.url));
                amplitude.track("Opened", { url: tab.url });

                // Precedence: tab record (its own saved scope) -> url record
                // ("this page") -> site record ("this whole site"). If both a
                // url and a site record exist for this page, the url record
                // wins — it's the more specific match.
                const existing = await getCustomization(id);
                if (existing && (existing.customTitle || existing.emojiText)) {
                    setTitle(existing.customTitle);
                    setEmoji(existing.emojiText);
                    setScope(existing.scope);
                    savedRef.current = {
                        emoji: existing.emojiText,
                        title: existing.customTitle,
                        scope: existing.scope,
                    };
                    appliedRef.current = true;
                } else if (tab.url) {
                    const urlCust = await getUrlCustomization(tab.url);
                    if (urlCust) {
                        setTitle(urlCust.customTitle);
                        setEmoji(urlCust.emojiText);
                        setScope("url");
                        savedRef.current = {
                            emoji: urlCust.emojiText,
                            title: urlCust.customTitle,
                            scope: "url",
                        };
                        appliedRef.current = true;
                    } else {
                        const site = await getSiteCustomization(tab.url);
                        if (site) {
                            setTitle(site.customTitle);
                            setEmoji(site.emojiText);
                            setScope("site");
                            savedRef.current = {
                                emoji: site.emojiText,
                                title: site.customTitle,
                                scope: "site",
                            };
                            appliedRef.current = true;
                        }
                    }
                }
                setInitialized(true);
            }
        );
    }, []);

    const submit = useCallback(() => {
        if (tabId == null || !canCustomize) return;
        // Nothing actually changed since the last save (e.g. the popup was
        // just opened) — skip the storage write and script injection.
        if (sameCustomization({ emoji, title, scope }, savedRef.current)) {
            return;
        }
        const color = mode === "dark" ? "#ddd" : "#222";
        const faviconDataUrl = emoji ? emojiToFaviconDataUrl(emoji, color) : "";

        // Nothing set: clear records rather than persist empty values, and let
        // the page keep its own title/favicon (apply with an empty favicon
        // removes our injected link).
        if (!emoji && !title) {
            void clearCustomization(tabId);
            if (tabUrl) {
                void clearUrlCustomization(tabUrl);
                void clearSiteCustomization(tabUrl);
            }
        } else {
            const saved: SavedCustomization = {
                emojiText: emoji,
                customTitle: title,
                customFaviconDataUrl: faviconDataUrl,
            };
            void setCustomization(tabId, { ...saved, url: tabUrl, scope });
            appliedRef.current = true;
            if (tabUrl) {
                // Only clear the *other* tiers when the user actually
                // switched scope this session — a debounced re-submit with
                // no scope change (e.g. merely opening the popup, or editing
                // text within the same scope) must not wipe out a coexisting
                // record in a different tier (e.g. a site-wide memory set
                // from a different page of the same site).
                const scopeChanged = scope !== savedRef.current.scope;
                if (scope === "url") {
                    void setUrlCustomization(tabUrl, saved);
                    if (scopeChanged) void clearSiteCustomization(tabUrl);
                } else if (scope === "site") {
                    void setSiteCustomization(tabUrl, saved);
                    if (scopeChanged) void clearUrlCustomization(tabUrl);
                } else if (scopeChanged) {
                    void clearUrlCustomization(tabUrl);
                    void clearSiteCustomization(tabUrl);
                }
            }
        }
        savedRef.current = { emoji, title, scope };

        sendMessage({ type: "apply", tabId, title, faviconDataUrl });
    }, [tabId, canCustomize, mode, emoji, title, tabUrl, scope]);

    // Single debounced write whenever the inputs settle.
    useEffect(() => {
        if (!initialized || tabId == null) return;
        const timeout = setTimeout(submit, 400);
        return () => clearTimeout(timeout);
    }, [initialized, tabId, submit]);

    const handleWriteEmoji = (event: ChangeEvent<HTMLInputElement>) => {
        setEmoji(lastGrapheme(event.target.value));
    };

    const handleWriteTitle = (event: ChangeEvent<HTMLInputElement>) => {
        setTitle(event.target.value);
    };

    const handleToggleEmojiPicker = (event: MouseEvent<HTMLInputElement>) => {
        event.stopPropagation();
        setShowEmojiPicker((v) => !v);
        amplitude.track("EmojiPicker", { status: "toggled" });
    };

    const handleChooseEmoji = (selected: string) => {
        setEmoji(selected);
        setShowEmojiPicker(false);
        amplitude.track("EmojiPicker", { status: "selected", emoji: selected });
    };

    const handleReset = () => {
        amplitude.track("Reset", { status: "clicked" });
        // Only reload if there's actually something to restore — persisted,
        // typed but not yet saved, or previously applied to the live page
        // (which clearing storage/inputs alone can't undo, e.g. a stuck title).
        const wasCustomized =
            isCustomized(savedRef.current) ||
            Boolean(emoji || title) ||
            appliedRef.current;
        setTitle("");
        setEmoji("");
        setScope("tab");
        savedRef.current = EMPTY_CUSTOMIZATION;
        appliedRef.current = false;
        if (tabId != null && wasCustomized) {
            sendMessage({ type: "restoreTab", tabId });
        }
    };

    const handleRestoreAll = () => {
        amplitude.track("RestoreAll", { status: "clicked" });
        setTitle("");
        setEmoji("");
        setScope("tab");
        savedRef.current = EMPTY_CUSTOMIZATION;
        appliedRef.current = false;
        sendMessage({ type: "restoreAll" });
    };

    const handleRandom = () => {
        amplitude.track("RandomTab", { status: "clicked" });
        setTitle(
            RANDOM_TITLES[Math.floor(Math.random() * RANDOM_TITLES.length)]
        );
        setEmoji(
            RANDOM_EMOJIS[Math.floor(Math.random() * RANDOM_EMOJIS.length)]
        );
    };

    return (
        <div className={`container ${mode}`}>
            <h2>Customise your tab 🎨</h2>

            <TabEmulator
                emoji={emoji}
                title={title}
                disabled={!canCustomize}
                onEmojiChange={handleWriteEmoji}
                onTitleChange={handleWriteTitle}
                onEmojiClick={handleToggleEmojiPicker}
                onReset={handleReset}
            />
            <div className="tab-emulator-footer" />

            {!canCustomize && (
                <p className="hint">
                    This page can’t be customised by extensions.
                </p>
            )}

            <div
                className="scopeControl"
                role="radiogroup"
                aria-label="Remember this customization"
            >
                <span className="scopeLabel">Remember:</span>
                {SCOPE_OPTIONS.map((option) => (
                    <label key={option.value} className="scopeOption">
                        <input
                            type="radio"
                            name="scope"
                            value={option.value}
                            checked={scope === option.value}
                            disabled={!canCustomize}
                            onChange={() => setScope(option.value)}
                        />
                        {option.label}
                    </label>
                ))}
            </div>

            <div className="submitButtonDiv">
                <button
                    type="button"
                    className="randomTabBtn"
                    onClick={handleRandom}
                    disabled={!canCustomize}
                    title="Random emoji & title"
                >
                    🔀
                </button>
                <button
                    type="button"
                    className="restoreAllBtn"
                    onClick={handleRestoreAll}
                    title="Restore every tab's original icon & title (run this before uninstalling)"
                >
                    Restore all tabs
                </button>
            </div>

            {showEmojiPicker && canCustomize && (
                <EmojiPicker onSelectedEmoji={handleChooseEmoji} />
            )}
        </div>
    );
};
