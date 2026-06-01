// The id of the single <link> element this extension injects into a page.
// We NEVER mutate the page's own favicon links — only add/remove this one — so
// restoring is just a matter of removing it and letting the page re-advertise.
// Kept stable (legacy value) so we also clean up links from older versions.
export const TABIFY_FAVICON_ID = "dynamic-favicon-by-tabify-extension-123";

// Storage key prefix for per-site (origin-keyed) customizations.
export const SITE_KEY_PREFIX = "site:";

/** A customization stored per tab id, in chrome.storage.local. */
export interface TabCustomization {
    /** What the user typed/picked, used to repopulate the popup. */
    emojiText: string;
    /** The custom tab title. */
    customTitle: string;
    /** The emoji rendered to a base64 PNG data URL, used as the favicon. */
    customFaviconDataUrl: string;
    /** URL of the tab when set — scopes re-application to the same origin. */
    url: string;
    /** When true, this is also remembered by origin (see SiteCustomization). */
    perSite: boolean;
}

/** A customization remembered for an origin, re-applied on future visits. */
export interface SiteCustomization {
    emojiText: string;
    customTitle: string;
    customFaviconDataUrl: string;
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
    | { type: "restoreAll" };
