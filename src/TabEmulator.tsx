import { ChangeEvent, MouseEvent } from "react";

type Props = {
    emoji: string;
    title: string;
    disabled?: boolean;
    onEmojiChange: (event: ChangeEvent<HTMLInputElement>) => void;
    onTitleChange: (event: ChangeEvent<HTMLInputElement>) => void;
    onEmojiClick: (event: MouseEvent<HTMLInputElement>) => void;
    onReset: () => void;
};

// A small preview that mimics a browser tab: the emoji "favicon", the editable
// title, and a reset (✕) button.
export const TabEmulator = ({
    emoji,
    title,
    disabled,
    onEmojiChange,
    onTitleChange,
    onEmojiClick,
    onReset,
}: Props) => {
    return (
        <div className="row-of-tab-emulators">
            <div className="tab-emulator tab-emulator-aux left" />
            <div className="tab-emulator">
                <input
                    type="text"
                    className="icon"
                    size={1}
                    placeholder="🔥"
                    value={emoji}
                    disabled={disabled}
                    onChange={onEmojiChange}
                    onClick={onEmojiClick}
                />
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
