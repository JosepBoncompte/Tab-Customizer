import { ChangeEvent, MouseEvent, useEffect, useState } from "react";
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
}: Props) => {
    const [faviconFailed, setFaviconFailed] = useState(false);
    // A new page gets a fresh attempt at showing its favicon.
    useEffect(() => setFaviconFailed(false), [pageUrl]);

    const faviconUrl = emoji ? "" : realFaviconUrl(pageUrl);
    const showFavicon = Boolean(faviconUrl) && !faviconFailed;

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
                    />
                </div>
                <input
                    type="text"
                    className="title-input"
                    placeholder="Write a title..."
                    value={title}
                    disabled={disabled}
                    onChange={onTitleChange}
                />
                <button
                    type="button"
                    className="cross"
                    onClick={onReset}
                    title="Reset this tab"
                    aria-label="Reset this tab"
                >
                    ✕<span className="tooltiptext">reset</span>
                </button>
            </div>
            <div className="tab-emulator tab-emulator-aux right" />
        </div>
    );
};
