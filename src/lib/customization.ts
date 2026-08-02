// The popup's user-editable fields, compared against what's actually
// persisted to detect no-op submits/resets (see App.tsx's savedRef).

import { Scope } from "./types";

export interface PopupCustomization {
    emoji: string;
    title: string;
    scope: Scope;
}

export const EMPTY_CUSTOMIZATION: PopupCustomization = {
    emoji: "",
    title: "",
    scope: "tab",
};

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
