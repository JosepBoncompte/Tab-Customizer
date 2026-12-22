// Background service worker. Applies stored customizations on navigation,
// restores tabs on request, and points uninstall at a help page.

import { setTabProperties, restoreTabProperties } from "./lib/favicon";
import {
    ExtensionMessage,
    SavedCustomization,
    Scope,
    TABIFY_FAVICON_ID,
    TabCustomization,
} from "./lib/types";
import { hasSavedContent, tabMatchesForgetTarget } from "./lib/manage";
import {
    clearAllCustomizations,
    clearCustomization,
    clearSiteCustomization,
    clearStaleTabRecords,
    clearUrlCustomization,
    findUrlCustomization,
    getCustomization,
    getSiteCustomization,
    getUrlCustomization,
} from "./lib/storage";
import { urlMatchesPattern } from "./lib/urlPattern";

// Help page shown on uninstall (the only thing that can run post-uninstall).
// Explains how to clear a genuinely stuck favicon (clear "Cached images and
// files") instead of recreating a profile.
const UNINSTALL_HELP_URL =
    "https://github.com/JosepBoncompte/Tab-Customizer#stuck-favicon";

chrome.runtime.onMessage.addListener(
    (message: ExtensionMessage, _sender, sendResponse) => {
        switch (message?.type) {
            case "apply":
                applyToTab(
                    message.tabId,
                    message.title,
                    message.faviconDataUrl
                );
                sendResponse();
                return false;
            case "restoreTab":
                void restoreTab(message.tabId).then(() => sendResponse());
                return true; // async response
            case "restoreAll":
                void restoreAllTabs().then((count) =>
                    sendResponse({ restored: count })
                );
                return true;
            case "forget":
                void forgetCustomization(message).then(() => sendResponse());
                return true;
            default:
                sendResponse();
                return false;
        }
    }
);

// Re-apply a customization on page load, SPA navigation, or detected title hijack.
// On load/SPA nav: tab record (same-origin) wins, then the page's own url record,
// then its site record. On title-only change: re-apply if the page rewrote our
// custom title (loop-safe: our own write sets changeInfo.title === customTitle).
chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
    if (!tab.url) return;
    if (changeInfo.status === "complete" || changeInfo.url) {
        void reapply(tabId, tab.url);
        return;
    }
    if (changeInfo.title)
        void reapplyIfTitleHijacked(tabId, tab.url, changeInfo.title);
});

async function reapplyIfTitleHijacked(
    tabId: number,
    url: string,
    newTitle: string
): Promise<void> {
    const cust = await lookupCustomization(tabId, url);
    if (cust?.customTitle && newTitle !== cust.customTitle) {
        applyToTab(tabId, cust.customTitle, cust.customFaviconDataUrl);
    }
}

// On tab close, drop its (tab-keyed) customization. url:/site: memories persist.
chrome.tabs.onRemoved.addListener((tabId) => {
    void clearCustomization(tabId);
});

// Previous session's tab ids are meaningless after a browser restart — sweep
// them so stale numeric records can't shadow a fresh tab reusing the same id.
// Held so reapply() can await it — session restore can otherwise race the
// sweep and read a stale record before it lands (undefined after a
// service-worker restart just means no sweep is pending in this instance).
let staleTabSweep: Promise<void> | undefined;
chrome.runtime.onStartup.addListener(() => {
    staleTabSweep = clearStaleTabRecords();
});

chrome.runtime.onInstalled.addListener(() => {
    try {
        chrome.runtime.setUninstallURL(UNINSTALL_HELP_URL);
    } catch {
        /* setUninstallURL may be unavailable in some contexts; ignore */
    }
});

// Lookup precedence: tab record (if same-origin with the current url) -> url
// record -> site record. A content-empty record at any tier falls through to
// the next one instead of shadowing it.
export async function lookupCustomization(
    tabId: number,
    url: string
): Promise<SavedCustomization | undefined> {
    const tabCust = await getCustomization(tabId);
    if (tabCust && hasSavedContent(tabCust) && tabRecordMatches(tabCust, url)) {
        return tabCust;
    }
    const urlCust = await getUrlCustomization(url);
    if (urlCust && hasSavedContent(urlCust)) return urlCust;
    return getSiteCustomization(url);
}

// A page-scoped tab record follows the URL/pattern it was saved with (it must
// not leak onto other same-origin pages); tab/site records stay origin-scoped.
function tabRecordMatches(tabCust: TabCustomization, url: string): boolean {
    if (tabCust.scope === "url") {
        return urlMatchesPattern(url, tabCust.urlPattern ?? tabCust.url);
    }
    return sameOrigin(tabCust.url, url);
}

async function reapply(tabId: number, url: string): Promise<void> {
    if (staleTabSweep) await staleTabSweep;
    const cust = await lookupCustomization(tabId, url);
    if (cust && hasSavedContent(cust)) {
        applyToTab(tabId, cust.customTitle, cust.customFaviconDataUrl);
    }
}

// Inject the title/favicon change, guarding pages we can't script
// (chrome://, the Web Store, strict-CSP pages).
function applyToTab(
    tabId: number,
    title: string,
    faviconDataUrl: string
): void {
    if (typeof tabId !== "number") return;
    chrome.scripting.executeScript(
        {
            target: { tabId },
            func: setTabProperties,
            args: [title || "", faviconDataUrl || "", TABIFY_FAVICON_ID],
        },
        () => void chrome.runtime.lastError
    );
}

// Remove our customization from a single tab, clear all three tiers for it,
// and reload so the page re-advertises its own favicon/title (which Chrome
// re-caches).
function restoreTab(tabId: number): Promise<void> {
    return new Promise((resolve) => {
        if (typeof tabId !== "number") {
            resolve();
            return;
        }
        chrome.tabs.get(tabId, (tab) => {
            const url = chrome.runtime.lastError ? undefined : tab?.url;
            chrome.scripting.executeScript(
                {
                    target: { tabId },
                    func: restoreTabProperties,
                    args: [TABIFY_FAVICON_ID],
                },
                async () => {
                    void chrome.runtime.lastError;
                    await clearCustomization(tabId);
                    if (url) {
                        const urlCust = await findUrlCustomization(url);
                        if (urlCust) {
                            await clearUrlCustomization(urlCust.pattern);
                        }
                        await clearSiteCustomization(url);
                    }
                    chrome.tabs.reload(tabId, () => {
                        void chrome.runtime.lastError;
                        resolve();
                    });
                }
            );
        });
    });
}

// Restore every customized tab (the pre-uninstall safety net). Sweeps ALL
// scriptable tabs rather than trusting tab-keyed records, since a tab that
// got its emoji from a url:/site: record has no numeric record of its own.
// Live tabs where our link was found are reloaded; all persisted (url:/site:)
// memory is cleared first — chrome.tabs.reload() resolves on navigation
// START, not completion, so an earlier-finishing tab's reapply() must never
// see stale records still present while a slower tab's reload is in flight.
export async function restoreAllTabs(): Promise<number> {
    await clearAllCustomizations();
    const tabs = await chrome.tabs.query({});
    let restored = 0;
    await Promise.all(
        tabs.map(async (tab) => {
            if (tab.id == null || !tab.url || !/^https?:\/\//.test(tab.url))
                return;
            try {
                const [res] = await chrome.scripting.executeScript({
                    target: { tabId: tab.id },
                    func: restoreTabProperties,
                    args: [TABIFY_FAVICON_ID],
                });
                if (res?.result) {
                    restored += 1;
                    await chrome.tabs.reload(tab.id);
                }
            } catch {
                /* unscriptable tab (CSP, discarded) — skip */
            }
        })
    );
    return restored;
}

// Drop a single url:/site: record from the manage view and restore+reload any
// open tabs it currently applies to. A matched tab's own numeric record is
// only cleared when that record's own scope IS the tier being forgotten —
// matching by url/origin alone doesn't mean a tab's tab-scoped ("just this
// tab") record derives from it. An unrelated tab-scoped record on the same
// url/origin survives the sweep's restore+reload and re-applies via
// reapply()'s tab-tier-wins precedence once the reload completes.
export async function forgetCustomization(
    target: Extract<ExtensionMessage, { type: "forget" }>
): Promise<void> {
    if (target.url) {
        await clearUrlCustomization(target.url);
    } else if (target.origin) {
        await clearSiteCustomization(target.origin);
    }
    const forgottenTier: Scope | undefined = target.url
        ? "url"
        : target.origin
          ? "site"
          : undefined;
    const tabs = await chrome.tabs.query({});
    await Promise.all(
        tabs.map(async (tab) => {
            if (
                tab.id == null ||
                !tab.url ||
                !/^https?:\/\//.test(tab.url) ||
                !tabMatchesForgetTarget(tab.url, target)
            ) {
                return;
            }
            const tabId = tab.id;
            // Decide/clear the tab's own record BEFORE reloading — reload()
            // resolves on navigation start, not completion, so a fast
            // reapply() must never race a still-present record (C2).
            const tabCust = await getCustomization(tabId);
            if (tabCust && tabCust.scope === forgottenTier) {
                await clearCustomization(tabId);
            }
            try {
                const [res] = await chrome.scripting.executeScript({
                    target: { tabId },
                    func: restoreTabProperties,
                    args: [TABIFY_FAVICON_ID],
                });
                if (res?.result) {
                    await chrome.tabs.reload(tabId);
                }
            } catch {
                /* unscriptable tab (CSP, discarded) — skip */
            }
        })
    );
}

function sameOrigin(a: string, b: string): boolean {
    try {
        return new URL(a).origin === new URL(b).origin;
    } catch {
        return false;
    }
}
