// Emoji helpers shared by the popup. Uses Intl.Segmenter so multi-codepoint
// emoji (flags, skin tones, ZWJ sequences like 👨‍👩‍👧) are treated as one unit
// instead of being chopped mid-sequence by a naive substring.

function splitGraphemes(input: string): string[] {
    if (typeof Intl !== "undefined" && "Segmenter" in Intl) {
        const segmenter = new Intl.Segmenter(undefined, {
            granularity: "grapheme",
        });
        return Array.from(segmenter.segment(input), (s) => s.segment);
    }
    // Fallback: code points (respects surrogate pairs, not full graphemes).
    return [...input];
}

/**
 * Returns the most recently typed grapheme from the emoji input, so typing a
 * new emoji replaces the old one in the single-emoji field.
 */
export function lastGrapheme(input: string): string {
    const trimmed = input.trim();
    if (!trimmed) return "";
    const graphemes = splitGraphemes(trimmed);
    return graphemes[graphemes.length - 1] ?? "";
}

/**
 * Renders an emoji to a 64×64 base64 PNG suitable for use as a favicon href.
 * `color` only affects monochrome glyphs (e.g. ✕, ™); full-color emoji are
 * drawn by the system emoji font regardless.
 */
export function emojiToFaviconDataUrl(emoji: string, color = "#888"): string {
    const grapheme = splitGraphemes(emoji.trim())[0] ?? "";
    if (!grapheme) return "";
    const SIZE = 64;
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d");
    if (!context) return "";
    canvas.width = SIZE;
    canvas.height = SIZE;
    let fontSize = 56;
    context.font = `${fontSize}px system-ui, sans-serif`;
    const width = context.measureText(grapheme).width;
    if (width > SIZE - 4) {
        fontSize = Math.floor(fontSize * ((SIZE - 4) / width));
        context.font = `${fontSize}px system-ui, sans-serif`;
    }
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.fillStyle = color;
    context.fillText(grapheme, SIZE / 2, SIZE / 2 + fontSize * 0.06);
    return canvas.toDataURL("image/png");
}
