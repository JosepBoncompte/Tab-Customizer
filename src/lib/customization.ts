// The popup's user-editable fields, compared against what's actually
// persisted to detect no-op submits/resets (see App.tsx's savedRef).

import { Scope } from "./types";

export interface PopupCustomization {
    readonly emoji: string;
    readonly title: string;
    readonly scope: Scope;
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
    return a.emoji === b.emoji && a.title === b.title && a.scope === b.scope;
}

/** Analytics payload for `customization_applied` — presence only, never the raw emoji/title content. */
export interface CustomizationAppliedProps {
    hasEmoji: boolean;
    hasTitle: boolean;
    scope: Scope;
}

export function customizationAppliedProps(
    emoji: string,
    title: string,
    scope: Scope
): CustomizationAppliedProps {
    return { hasEmoji: Boolean(emoji), hasTitle: Boolean(title), scope };
}
