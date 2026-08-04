// Title+icon pairs for the "Surprise me" button. Paired deliberately: these
// used to be two independent lists drawn separately, which could produce
// "Games 💼" or "Inbox 🌿".
// Emoji are chosen to stay legible at the 16px the tab strip actually renders
// (no multi-part or thin-line glyphs) and to differ in colour from each other,
// so two presets never look like the same blob in a tab.

export interface Preset {
    title: string;
    emoji: string;
}

export const PRESETS: readonly Preset[] = [
    { title: "Now", emoji: "⚡" },
    { title: "Later", emoji: "⏳" },
    { title: "Done", emoji: "✅" },
    { title: "Keep", emoji: "📌" },
    { title: "Docs", emoji: "📝" },
    { title: "Reading", emoji: "📚" },
    { title: "Music", emoji: "🎵" },
    { title: "Design", emoji: "🎨" },
    { title: "Code", emoji: "💻" },
    { title: "Work", emoji: "💼" },
    { title: "Personal", emoji: "🏠" },
    { title: "Research", emoji: "🔍" },
    { title: "Inbox", emoji: "✉️" },
    { title: "Data", emoji: "📊" },
    { title: "Video", emoji: "🎬" },
    { title: "Bug", emoji: "🐛" },
    { title: "Focus", emoji: "🎯" },
    { title: "Break", emoji: "☕" },
    { title: "Travel", emoji: "✈️" },
    { title: "Shopping", emoji: "🛒" },
    { title: "Idea", emoji: "💡" },
];

/** `random` is injected so the choice is testable. */
export function pickPreset(random: number = Math.random()): Preset {
    const clamped = random < 0 ? 0 : random >= 1 ? 1 - Number.EPSILON : random;
    return PRESETS[Math.floor(clamped * PRESETS.length)];
}

/**
 * The preset a typed title corresponds to, ignoring case and surrounding
 * space. Returns our own Preset object, so callers report our canonical label
 * rather than the user's raw input — that's what keeps analytics free of typed
 * text even when the two differ ("dOcS " -> "Docs").
 */
export function findPreset(title: string): Preset | undefined {
    const needle = title.trim().toLowerCase();
    if (!needle) return undefined;
    return PRESETS.find((preset) => preset.title.toLowerCase() === needle);
}
