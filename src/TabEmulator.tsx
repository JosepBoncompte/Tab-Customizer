import {
    ChangeEvent,
    KeyboardEvent,
    MouseEvent,
    useEffect,
    useState,
} from "react";
import { previewFaviconSrc } from "./lib/faviconPreview";

type Props = {
    emoji: string;
    title: string;
    pageUrl: string;
    /** The tab's real title/icon, shown as the un-customized preview state. */
    pageTitle: string;
    pageFaviconUrl?: string;
    disabled?: boolean;
    onEmojiChange: (event: ChangeEvent<HTMLInputElement>) => void;
    onTitleChange: (event: ChangeEvent<HTMLInputElement>) => void;
    onEmojiClick: (event: MouseEvent<HTMLInputElement>) => void;
    onReset: () => void;
    /** Enter in either field flushes the debounced save immediately. */
    onSubmit: () => void;
};

// A miniature browser chrome: a tab strip (two dimmed flanking tabs behind a
// taller active tab) sitting on a toolbar the active tab merges into. The
// active tab holds the emoji (or, until one is chosen, the page's real
// favicon) as the "icon", the editable title, and a reset (✕) button.
export const TabEmulator = ({
    emoji,
    title,
    pageUrl,
    pageTitle,
    pageFaviconUrl,
    disabled,
    onEmojiChange,
    onTitleChange,
    onEmojiClick,
    onReset,
    onSubmit,
}: Props) => {
    const [faviconFailed, setFaviconFailed] = useState(false);
    // A new page gets a fresh attempt at showing its favicon.
    useEffect(() => setFaviconFailed(false), [pageUrl, pageFaviconUrl]);

    const faviconUrl = emoji ? "" : previewFaviconSrc(pageFaviconUrl, pageUrl);
    const showFavicon = Boolean(faviconUrl) && !faviconFailed;

    const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
        if (event.key === "Enter") onSubmit();
    };

    return (
        <div className="tab-chrome">
            <div className="tab-strip">
                <div
                    className="chrome-tab chrome-tab-inactive chrome-tab-left"
                    aria-hidden="true"
                />
                <div className="chrome-tab chrome-tab-active">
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
                    {/* The tab's real title as the placeholder, so an
                        un-customized tab previews as itself. Deliberately not a
                        value: the field must stay empty, or the save path would
                        persist a "custom" title the user never typed. */}
                    <input
                        type="text"
                        className="title-input"
                        placeholder={pageTitle || "Write a title..."}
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
                <div
                    className="chrome-tab chrome-tab-inactive chrome-tab-right"
                    aria-hidden="true"
                />
            </div>
            <div className="tab-toolbar" aria-hidden="true" />
        </div>
    );
};
