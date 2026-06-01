import { EmojiPicker as Frimousse } from "frimousse";
import "./emoji-picker.css";

type Props = {
    /** Called with the selected emoji's native character (e.g. "🔥"). */
    onSelectedEmoji: (emoji: string) => void;
};

// Lightweight, dependency-free emoji picker. Emoji data is fetched on demand
// (with a Loading state) rather than bundled, keeping the popup small.
export const EmojiPicker = ({ onSelectedEmoji }: Props) => {
    return (
        <Frimousse.Root
            className="tabify-emoji-picker"
            onEmojiSelect={({ emoji }) => onSelectedEmoji(emoji)}
        >
            <Frimousse.Search placeholder="Search emoji…" />
            <Frimousse.Viewport>
                <Frimousse.Loading>Loading…</Frimousse.Loading>
                <Frimousse.Empty>No emoji found.</Frimousse.Empty>
                <Frimousse.List />
            </Frimousse.Viewport>
        </Frimousse.Root>
    );
};
