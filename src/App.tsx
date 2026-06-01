/*global chrome*/
import "./App.css";
import {
    ChangeEvent,
    MouseEvent,
    useCallback,
    useEffect,
    useState,
} from "react";
import { EmojiPicker } from "./EmojiPicker";
import { TabEmulator } from "./TabEmulator";
import amplitude from "./amplitude";
import { emojiToFaviconDataUrl, lastGrapheme } from "./lib/emoji";
import {
    clearCustomization,
    clearSiteCustomization,
    getCustomization,
    getSiteCustomization,
    setCustomization,
    setSiteCustomization,
} from "./lib/storage";
import { ExtensionMessage } from "./lib/types";

type Mode = "dark" | "light";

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
    const [perSite, setPerSite] = useState(false);
    const [showEmojiPicker, setShowEmojiPicker] = useState(false);
    const [tabId, setTabId] = useState<number | null>(null);
    const [tabUrl, setTabUrl] = useState("");
    const [canCustomize, setCanCustomize] = useState(true);
    const [initialized, setInitialized] = useState(false);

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

                const existing = await getCustomization(id);
                if (existing && (existing.customTitle || existing.emojiText)) {
                    setTitle(existing.customTitle);
                    setEmoji(existing.emojiText);
                    setPerSite(existing.perSite);
                } else if (tab.url) {
                    const site = await getSiteCustomization(tab.url);
                    if (site) {
                        setTitle(site.customTitle);
                        setEmoji(site.emojiText);
                        setPerSite(true);
                    }
                }
                setInitialized(true);
            }
        );
    }, []);

    const submit = useCallback(() => {
        if (tabId == null || !canCustomize) return;
        const color = mode === "dark" ? "#ddd" : "#222";
        const faviconDataUrl = emoji ? emojiToFaviconDataUrl(emoji, color) : "";

        // Nothing set: clear records rather than persist empty values, and let
        // the page keep its own title/favicon (apply with an empty favicon
        // removes our injected link).
        if (!emoji && !title) {
            void clearCustomization(tabId);
            if (tabUrl) void clearSiteCustomization(tabUrl);
        } else {
            void setCustomization(tabId, {
                emojiText: emoji,
                customTitle: title,
                customFaviconDataUrl: faviconDataUrl,
                url: tabUrl,
                perSite,
            });
            if (perSite && tabUrl) {
                void setSiteCustomization(tabUrl, {
                    emojiText: emoji,
                    customTitle: title,
                    customFaviconDataUrl: faviconDataUrl,
                });
            } else if (tabUrl) {
                void clearSiteCustomization(tabUrl);
            }
        }

        sendMessage({ type: "apply", tabId, title, faviconDataUrl });
    }, [tabId, canCustomize, mode, emoji, title, tabUrl, perSite]);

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
        setTitle("");
        setEmoji("");
        setPerSite(false);
        if (tabId != null) sendMessage({ type: "restoreTab", tabId });
    };

    const handleRestoreAll = () => {
        amplitude.track("RestoreAll", { status: "clicked" });
        setTitle("");
        setEmoji("");
        setPerSite(false);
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

            <label className="perSiteToggle">
                <input
                    type="checkbox"
                    checked={perSite}
                    disabled={!canCustomize}
                    onChange={(e) => setPerSite(e.target.checked)}
                />
                Remember for this whole site
            </label>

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
