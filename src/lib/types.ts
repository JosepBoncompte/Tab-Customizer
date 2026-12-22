// The id of the single <link> element this extension injects into a page.
// We NEVER mutate the page's own favicon links — only add/remove this one — so
// restoring is just a matter of removing it and letting the page re-advertise.
// Kept stable (legacy value) so we also clean up links from older versions.
export const TABIFY_FAVICON_ID = "dynamic-favicon-by-tabify-extension-123";

// Storage key prefixes for the two restart-persistent tiers.
export const URL_KEY_PREFIX = "url:";
export const SITE_KEY_PREFIX = "site:";

/** Where a customization is remembered. Lookup precedence: tab -> url -> site. */
export type Scope = "tab" | "url" | "site";

/** What gets rendered onto a tab; stored under url:/site: keys. */
export interface SavedCustomization {
    /** What the user typed/picked, used to repopulate the popup. */
    emojiText: string;
    /** The custom tab title. */
    customTitle: string;
    /** The emoji rendered to a base64 PNG data URL, used as the favicon. */
    customFaviconDataUrl: string;
}

/** Stored per live tab id; url scopes re-application to the same origin. */
export interface TabCustomization extends SavedCustomization {
    /** URL of the tab when set — scopes re-application to the same origin. */
    url: string;
    /** Which tier (if any) this customization is also persisted under. */
    scope: Scope;
    /** Configured URL pattern for `url` scope (absent on legacy records). */
    urlPattern?: string;
}

/** Messages the popup sends to the background service worker. */
export type ExtensionMessage =
    | {
          type: "apply";
          tabId: number;
          title: string;
          faviconDataUrl: string;
      }
    | { type: "restoreTab"; tabId: number }
    | { type: "restoreAll" }
    | { type: "forget"; url?: string; origin?: string };
