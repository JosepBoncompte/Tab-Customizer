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
import { CustomizationList } from "./CustomizationList";
import { EmojiPicker } from "./EmojiPicker";
import { TabEmulator } from "./TabEmulator";
import {
    customizationAppliedProps,
    EMPTY_CUSTOMIZATION,
    isCustomized,
    sameCustomization,
    PopupCustomization,
} from "./lib/customization";
import { emojiToFaviconDataUrl, lastGrapheme } from "./lib/emoji";
import { findPreset, pickPreset } from "./lib/presets";
import { ForgetTarget, tabMatchesForgetTarget } from "./lib/manage";
import {
    clearCustomization,
    clearSiteCustomization,
    clearUrlCustomization,
    findUrlCustomization,
    getCustomization,
    getSiteCustomization,
    normalizeUrl,
    setCustomization,
    setSiteCustomization,
    setUrlCustomization,
} from "./lib/storage";
import { track } from "./lib/track";
import {
    ExtensionMessage,
    SavedCustomization,
    Scope,
    TabCustomization,
} from "./lib/types";

type Mode = "dark" | "light";

const SCOPE_OPTIONS: Array<{ value: Scope; label: string; hint: string }> = [
    {
        value: "tab",
        label: "This tab",
        hint: "Only this tab, until you close it. Nothing is saved.",
    },
    {
        value: "url",
        label: "This page",
        hint: "Remember this page address, including after you restart the browser. You can use * as a wildcard.",
    },
    {
        value: "site",
        label: "This site",
        hint: "Remember every page on this site, including after you restart the browser.",
    },
];

// Pages where chrome.scripting can't run, so customization isn't possible.
function isScriptable(url: string | undefined): boolean {
    if (!url) return false;
    return (
        /^https?:\/\//.test(url) &&
        !url.startsWith("https://chromewebstore.google.com")
    );
}

function sendMessage(message: ExtensionMessage, onResponse?: () => void) {
    if (onResponse) {
        chrome.runtime.sendMessage(message, onResponse);
    } else {
        chrome.runtime.sendMessage(message);
    }
}

export const App = () => {
    const [mode, setMode] = useState<Mode>("light");
    const [emoji, setEmoji] = useState("");
    const [title, setTitle] = useState("");
    const [scope, setScope] = useState<Scope>("tab");
    const [urlPattern, setUrlPattern] = useState("");
    const [tabId, setTabId] = useState<number | null>(null);
    const [tabUrl, setTabUrl] = useState("");
    // The tab's own title/icon, so the preview mirrors the real tab whenever
    // nothing is customized (notably right after a reset).
    const [pageTitle, setPageTitle] = useState("");
    const [pageFaviconUrl, setPageFaviconUrl] = useState<string | undefined>();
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
    // Scroll target for handleEmojiInputClick — the picker itself never
    // mounts/unmounts anymore, so there's nothing to toggle, only to scroll to.
    const pickerRef = useRef<HTMLDivElement>(null);

    // Follow the system color scheme.
    useEffect(() => {
        const media = window.matchMedia("(prefers-color-scheme: dark)");
        const apply = (matches: boolean) => setMode(matches ? "dark" : "light");
        apply(media.matches);
        const onChange = (e: MediaQueryListEvent) => apply(e.matches);
        media.addEventListener("change", onChange);
        return () => media.removeEventListener("change", onChange);
    }, []);

    // Precedence: tab record (its own saved scope) -> url record ("this
    // page") -> site record ("this whole site"). If both a url and a site
    // record exist for this page, the url record wins — it's the more
    // specific match. Falls back to the blank/tab-scope state when nothing
    // is stored. Reusable so a "forget" that affects this exact tab can
    // re-derive what (if anything) still applies, instead of guessing.
    const loadTabState = useCallback(async (id: number, url: string) => {
        const defaultPattern = normalizeUrl(url) ?? url;
        const existing = await getCustomization(id);
        if (existing && (existing.customTitle || existing.emojiText)) {
            const loadedPattern =
                existing.scope === "url"
                    ? (existing.urlPattern ??
                      normalizeUrl(existing.url) ??
                      existing.url)
                    : "";
            setTitle(existing.customTitle);
            setEmoji(existing.emojiText);
            setScope(existing.scope);
            setUrlPattern(
                existing.scope === "url" ? loadedPattern : defaultPattern
            );
            savedRef.current = {
                emoji: existing.emojiText,
                title: existing.customTitle,
                scope: existing.scope,
                ...(existing.scope === "url"
                    ? { urlPattern: loadedPattern }
                    : {}),
            };
            appliedRef.current = true;
            return;
        }
        const urlMatch = url ? await findUrlCustomization(url) : undefined;
        if (urlMatch) {
            setTitle(urlMatch.value.customTitle);
            setEmoji(urlMatch.value.emojiText);
            setScope("url");
            setUrlPattern(urlMatch.pattern);
            savedRef.current = {
                emoji: urlMatch.value.emojiText,
                title: urlMatch.value.customTitle,
                scope: "url",
                urlPattern: urlMatch.pattern,
            };
            appliedRef.current = true;
            return;
        }
        const site = url ? await getSiteCustomization(url) : undefined;
        if (site) {
            setTitle(site.customTitle);
            setEmoji(site.emojiText);
            setScope("site");
            setUrlPattern(defaultPattern);
            savedRef.current = {
                emoji: site.emojiText,
                title: site.customTitle,
                scope: "site",
            };
            appliedRef.current = true;
            return;
        }
        setTitle("");
        setEmoji("");
        setScope("tab");
        setUrlPattern(defaultPattern);
        savedRef.current = EMPTY_CUSTOMIZATION;
        appliedRef.current = false;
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
                setPageTitle(tab.title ?? "");
                setPageFaviconUrl(tab.favIconUrl);
                const scriptable = isScriptable(tab.url);
                setCanCustomize(scriptable);

                await loadTabState(id, tab.url ?? "");
                track("popup_opened", {
                    hasExisting: isCustomized(savedRef.current),
                    scope: savedRef.current.scope,
                    scriptable,
                });
                setInitialized(true);
            }
        );
    }, [loadTabState]);

    const submit = useCallback(() => {
        if (tabId == null || !canCustomize) return;
        const defaultPattern = normalizeUrl(tabUrl) ?? tabUrl;
        const effectivePattern =
            scope === "url" ? urlPattern.trim() || defaultPattern : "";
        const current: PopupCustomization =
            scope === "url"
                ? { emoji, title, scope, urlPattern: effectivePattern }
                : { emoji, title, scope };
        // Nothing actually changed since the last save (e.g. the popup was
        // just opened) — skip the storage write and script injection.
        if (sameCustomization(current, savedRef.current)) {
            return;
        }
        // Spread into a fresh literal: `track`'s Record<string,...> parameter
        // rejects a named interface directly (missing index signature).
        track("customization_applied", {
            ...customizationAppliedProps(emoji, title, scope, findPreset),
        });
        const color = mode === "dark" ? "#ddd" : "#222";
        const faviconDataUrl = emoji ? emojiToFaviconDataUrl(emoji, color) : "";
        const previous = savedRef.current;
        const previousPattern =
            previous.scope === "url" ? previous.urlPattern : undefined;

        // Nothing set: clear records rather than persist empty values, and let
        // the page keep its own title/favicon (apply with an empty favicon
        // removes our injected link).
        if (!emoji && !title) {
            void clearCustomization(tabId);
            if (tabUrl) {
                const patternsToClear = new Set<string>();
                if (previousPattern) patternsToClear.add(previousPattern);
                if (scope === "url" && effectivePattern) {
                    patternsToClear.add(effectivePattern);
                }
                if (patternsToClear.size === 0) patternsToClear.add(tabUrl);
                for (const pattern of patternsToClear) {
                    void clearUrlCustomization(pattern);
                }
                void clearSiteCustomization(tabUrl);
            }
        } else {
            const saved: SavedCustomization = {
                emojiText: emoji,
                customTitle: title,
                customFaviconDataUrl: faviconDataUrl,
            };
            const tabRecord: TabCustomization = {
                ...saved,
                url: tabUrl,
                scope,
                ...(scope === "url" ? { urlPattern: effectivePattern } : {}),
            };
            void setCustomization(tabId, tabRecord);
            appliedRef.current = true;
            if (tabUrl) {
                // Only clear the *other* tiers when the user actually
                // switched scope this session — a debounced re-submit with
                // no scope change (e.g. merely opening the popup, or editing
                // text within the same scope) must not wipe out a coexisting
                // record in a different tier (e.g. a site-wide memory set
                // from a different page of the same site).
                const scopeChanged = scope !== previous.scope;
                if (scope === "url") {
                    if (
                        previousPattern &&
                        previousPattern !== effectivePattern
                    ) {
                        void clearUrlCustomization(previousPattern);
                    }
                    void setUrlCustomization(effectivePattern, saved);
                    if (scopeChanged) void clearSiteCustomization(tabUrl);
                } else if (scope === "site") {
                    void setSiteCustomization(tabUrl, saved);
                    if (scopeChanged) {
                        void clearUrlCustomization(previousPattern ?? tabUrl);
                    }
                } else if (scopeChanged) {
                    void clearUrlCustomization(previousPattern ?? tabUrl);
                    void clearSiteCustomization(tabUrl);
                }
            }
        }
        savedRef.current = current;

        sendMessage({ type: "apply", tabId, title, faviconDataUrl });
    }, [tabId, canCustomize, mode, emoji, title, tabUrl, scope, urlPattern]);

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

    // The picker is always mounted below; clicking the icon field just keeps
    // it open and brings it into view rather than toggling it away — doing
    // that here (not on focus) leaves native focus on the input alone, so
    // typing an emoji directly still works.
    const handleEmojiInputClick = (event: MouseEvent<HTMLInputElement>) => {
        event.stopPropagation();
        pickerRef.current?.scrollIntoView({
            behavior: "smooth",
            block: "nearest",
        });
    };

    const handleChooseEmoji = (selected: string) => {
        setEmoji(selected);
        track("emoji_selected", { emoji: selected });
    };

    const handleReset = () => {
        track("tab_reset");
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
        setUrlPattern(normalizeUrl(tabUrl) ?? tabUrl);
        savedRef.current = EMPTY_CUSTOMIZATION;
        appliedRef.current = false;
        if (tabId != null && wasCustomized) {
            sendMessage({ type: "restoreTab", tabId });
        }
    };

    const handleRestoreAll = () => {
        track("restore_all");
        setTitle("");
        setEmoji("");
        setScope("tab");
        setUrlPattern(normalizeUrl(tabUrl) ?? tabUrl);
        savedRef.current = EMPTY_CUSTOMIZATION;
        appliedRef.current = false;
        sendMessage({ type: "restoreAll" });
    };

    // A forgotten record may be the one currently shown in the popup (the
    // user is looking at the exact page/site they just removed from the
    // list) — re-derive the tab's state once the background finishes, rather
    // than guessing blank, since a coexisting lower-precedence tier (e.g. a
    // site record surviving a forgotten page record) may still apply.
    const handleForget = (target: ForgetTarget) => {
        track("manage_forget_clicked");
        const affectsCurrentTab =
            Boolean(tabUrl) && tabMatchesForgetTarget(tabUrl, target);
        sendMessage({ type: "forget", ...target }, () => {
            if (affectsCurrentTab && tabId != null) {
                void loadTabState(tabId, tabUrl);
            }
        });
    };

    const handleRandom = () => {
        const preset = pickPreset();
        // The preset name is our own fixed vocabulary, not user content, so it
        // is safe to report and tells us which presets people keep.
        track("random_clicked", { preset: preset.title });
        setTitle(preset.title);
        setEmoji(preset.emoji);
    };

    return (
        <div className={`container ${mode}`}>
            <h2>Customize your tab 🎨</h2>

            <TabEmulator
                emoji={emoji}
                title={title}
                pageUrl={tabUrl}
                pageTitle={pageTitle}
                pageFaviconUrl={pageFaviconUrl}
                disabled={!canCustomize}
                onEmojiChange={handleWriteEmoji}
                onTitleChange={handleWriteTitle}
                onEmojiClick={handleEmojiInputClick}
                onReset={handleReset}
                onSubmit={submit}
            />

            {!canCustomize && (
                <p className="hint">
                    Chrome doesn’t allow extensions to modify this page (e.g.
                    chrome:// pages and the Web Store).
                </p>
            )}

            <div className="scope-field">
                <span className="scopeLabel" id="scope-label">
                    Remember:
                </span>
                <div
                    className="segmented"
                    role="radiogroup"
                    aria-labelledby="scope-label"
                >
                    {SCOPE_OPTIONS.map((option) => (
                        <label
                            key={option.value}
                            className="segment"
                            title={option.hint}
                        >
                            <input
                                type="radio"
                                name="scope"
                                className="segment-input"
                                value={option.value}
                                checked={scope === option.value}
                                disabled={!canCustomize}
                                onChange={() => setScope(option.value)}
                            />
                            {option.label}
                        </label>
                    ))}
                </div>
                {scope === "url" && (
                    <div className="urlPatternField">
                        <label
                            className="urlPatternLabel"
                            htmlFor="url-pattern"
                        >
                            URL to remember
                        </label>
                        <input
                            id="url-pattern"
                            type="text"
                            className="urlPatternInput"
                            value={urlPattern}
                            placeholder="https://example.com/docs/*"
                            spellCheck={false}
                            disabled={!canCustomize}
                            onChange={(event) =>
                                setUrlPattern(event.target.value)
                            }
                            onKeyDown={(event) => {
                                if (event.key === "Enter") submit();
                            }}
                        />
                        <p className="scope-hint">
                            Use * as a wildcard. Encoded and decoded URLs (e.g.
                            %20 and spaces) match the same.
                        </p>
                    </div>
                )}
                <p className="scope-hint">
                    “This tab” is forgotten automatically when you close the
                    tab.
                </p>
            </div>

            <div className="submitButtonDiv">
                <button
                    type="button"
                    className="randomTabBtn"
                    onClick={handleRandom}
                    disabled={!canCustomize}
                    title="Random emoji & title"
                >
                    🔀 Surprise me
                </button>
            </div>

            <div className="resetRow">
                <button
                    type="button"
                    className="resetTabBtn"
                    onClick={handleReset}
                    title="Reset this tab's icon & title"
                >
                    Reset this tab
                </button>
                <button
                    type="button"
                    className="restoreAllBtn"
                    onClick={handleRestoreAll}
                    title="Restore every tab's original icon & title (run this before uninstalling)"
                >
                    Reset all tabs
                </button>
            </div>

            <CustomizationList onForget={handleForget} />

            {canCustomize && (
                <div ref={pickerRef}>
                    <EmojiPicker onSelectedEmoji={handleChooseEmoji} />
                </div>
            )}
        </div>
    );
};
