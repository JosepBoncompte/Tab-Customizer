import {
    ChangeEvent,
    KeyboardEvent,
    MouseEvent,
    useEffect,
    useState,
} from "react";
import { realFaviconUrl } from "./lib/faviconPreview";

type Props = {
    emoji: string;
    title: string;
    pageUrl: string;
    disabled?: boolean;
    onEmojiChange: (event: ChangeEvent<HTMLInputElement>) => void;
    onTitleChange: (event: ChangeEvent<HTMLInputElement>) => void;
    onEmojiClick: (event: MouseEvent<HTMLInputElement>) => void;
    onReset: () => void;
    /** Enter in either field flushes the debounced save immediately. */
    onSubmit: () => void;
};

// A small preview that mimics a browser tab: the emoji (or, until one is
// chosen, the page's real favicon) as the "icon", the editable title, and a
// reset (✕) button.
export const TabEmulator = ({
    emoji,
    title,
    pageUrl,
    disabled,
    onEmojiChange,
    onTitleChange,
    onEmojiClick,
    onReset,
    onSubmit,
}: Props) => {
    const [faviconFailed, setFaviconFailed] = useState(false);
    // A new page gets a fresh attempt at showing its favicon.
    useEffect(() => setFaviconFailed(false), [pageUrl]);

    const faviconUrl = emoji ? "" : realFaviconUrl(pageUrl);
    const showFavicon = Boolean(faviconUrl) && !faviconFailed;

    const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
        if (event.key === "Enter") onSubmit();
    };

    return (
        <div className="row-of-tab-emulators">
            <div className="tab-emulator tab-emulator-aux left" />
            <div className="tab-emulator">
                <div className="icon-wrap">
                    {showFavicon && (
                        <img
                            className="real-favicon"
                            src={faviconUrl}
                            alt=""
                            onError={() => setFaviconFailed(true)}
                        />
                    )}
                    <input
                        type="text"
                        className="icon"
                        size={1}
                        placeholder={showFavicon ? "" : "🔥"}
                        value={emoji}
                        disabled={disabled}
                        onChange={onEmojiChange}
                        onClick={onEmojiClick}
                        onKeyDown={handleKeyDown}
                    />
                </div>
                <input
                    type="text"
                    className="title-input"
                    placeholder="Write a title..."
                    value={title}
                    disabled={disabled}
                    onChange={onTitleChange}
                    onKeyDown={handleKeyDown}
                />
                <button
                    type="button"
                    className="cross"
                    onClick={onReset}
                    title="Reset this tab"
                    aria-label="Reset this tab"
                >
                    ✕
                </button>
            </div>
            <div className="tab-emulator tab-emulator-aux right" />
        </div>
    );
};
