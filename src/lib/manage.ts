// Pure helpers shared by the manage view (CustomizationList) and the
// background "forget" handler, so both sides use identical matching
// semantics without duplicating parsing logic.

import { SavedCustomization } from "./types";
import { urlMatchesPattern } from "./urlPattern";

/** A record with neither a title nor a favicon would render as a blank row. */
export function hasSavedContent(value: SavedCustomization): boolean {
    return Boolean(value.customTitle || value.customFaviconDataUrl);
}

/** Displayable hostname for a stored `url:`/`site:` key (both are valid absolute URLs). */
export function hostnameFromKey(key: string): string {
    try {
        return new URL(key).hostname;
    } catch {
        return key;
    }
}

/** Target identifying which persisted record(s) a "forget" applies to. */
export type ForgetTarget = { url?: string; origin?: string };

/**
 * Whether a live tab is covered by a forget target: an exact match against a
 * `url:` record's normalized key, or same-origin with a `site:` record's
 * origin key. Exactly one of url/origin is expected to be set.
 */
export function tabMatchesForgetTarget(
    tabUrl: string,
    target: ForgetTarget
): boolean {
    if (target.url != null) {
        return urlMatchesPattern(tabUrl, target.url);
    }
    if (target.origin != null) {
        try {
            return new URL(tabUrl).origin === target.origin;
        } catch {
            return false;
        }
    }
    return false;
}
