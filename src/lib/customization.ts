// The popup's user-editable fields, compared against what's actually
// persisted to detect no-op submits/resets (see App.tsx's savedRef).

import { Scope } from "./types";

export interface PopupCustomization {
    readonly emoji: string;
    readonly title: string;
    readonly scope: Scope;
    /** URL/pattern for the `url` scope; ignored for other scopes. */
    readonly urlPattern?: string;
}

// Frozen: this is a shared module constant used as both a ref initializer and
// a post-reset value, never a template to mutate in place.
export const EMPTY_CUSTOMIZATION: PopupCustomization = Object.freeze({
    emoji: "",
    title: "",
    scope: "tab",
});

/** Scope alone isn't a customization — only emoji/title content counts. */
export function isCustomized(value: PopupCustomization): boolean {
    return Boolean(value.emoji || value.title);
}

export function sameCustomization(
    a: PopupCustomization,
    b: PopupCustomization
): boolean {
    if (a.emoji !== b.emoji || a.title !== b.title || a.scope !== b.scope) {
        return false;
    }
    return a.scope !== "url" || (a.urlPattern ?? "") === (b.urlPattern ?? "");
}

/** How a title relates to our own preset vocabulary. */
export type TitleKind = "empty" | "preset" | "custom";

/** Coarse buckets — the shape of what people type, never the text. */
export type TitleLengthBucket = "0" | "1-5" | "6-12" | "13-30" | "31+";

function titleLengthBucket(title: string): TitleLengthBucket {
    const n = title.trim().length;
    if (n === 0) return "0";
    if (n <= 5) return "1-5";
    if (n <= 12) return "6-12";
    if (n <= 30) return "13-30";
    return "31+";
}

/**
 * Analytics payload for `customization_applied`.
 *
 * The icon IS reported: it is a single grapheme picked from a fixed palette, so
 * it cannot carry typed prose. The title is NEVER reported as text — only its
 * shape (kind + length bucket), plus our own canonical preset label when it
 * matches one. See the regression tests, which pin exactly that split.
 */
export interface CustomizationAppliedProps {
    hasEmoji: boolean;
    hasTitle: boolean;
    scope: Scope;
    emoji: string;
    titleKind: TitleKind;
    titleLength: TitleLengthBucket;
    /** Our canonical preset label, or "" when the title isn't one of ours. */
    preset: string;
}

export function customizationAppliedProps(
    emoji: string,
    title: string,
    scope: Scope,
    /** Injected so this module doesn't depend on the preset list. */
    matchPreset: (title: string) => { title: string } | undefined
): CustomizationAppliedProps {
    const matched = matchPreset(title);
    const hasTitle = Boolean(title);
    return {
        hasEmoji: Boolean(emoji),
        hasTitle,
        scope,
        emoji,
        titleKind: !hasTitle ? "empty" : matched ? "preset" : "custom",
        titleLength: titleLengthBucket(title),
        // `matched.title` is our own string, not the user's input.
        preset: matched ? matched.title : "",
    };
}
