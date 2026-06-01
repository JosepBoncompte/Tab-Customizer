/*global chrome*/

// The id used for the single <link> element this extension injects. We NEVER
// mutate the page's own favicon links — we only add (and later remove) this one.
// Keeping the legacy id means we can also clean up links left by older versions
// of the extension that are still present in long-lived tabs.
const TABIFY_FAVICON_ID = "dynamic-favicon-by-tabify-extension-123";

// Help page shown when the user uninstalls. Explains how to clear a genuinely
// stuck favicon (clear "Cached images and files") instead of recreating a
// profile. TODO(owner): replace with the real hosted help URL.
const UNINSTALL_HELP_URL =
    "https://github.com/JosepBoncompte/Tab-Customizer#stuck-favicon";

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    switch (message?.type) {
        case "changeTabProperties":
            applyToTab(message.tabId, message.newTitle, message.newEmoji || "");
            sendResponse();
            return false;
        case "restoreTab":
            restoreTab(message.tabId).then(() => sendResponse());
            return true; // keep the message channel open for the async response
        case "restoreAll":
            restoreAllTabs().then((count) => sendResponse({ restored: count }));
            return true;
        default:
            sendResponse();
            return false;
    }
});

// Re-apply a tab's stored customization after a reload/navigation completes.
// Only runs once the load is complete and only when a customization is stored,
// so we never re-stamp the emoji onto a page mid-load or repeatedly.
chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
    if (changeInfo.status !== "complete") return;
    chrome.storage.local.get([`${tabId}`], (response) => {
        if (chrome.runtime.lastError) return;
        const data = response[tabId];
        if (!data) return;
        // Don't re-stamp the emoji onto a different site the tab navigated to
        // (tab ids are reused; only re-apply on the origin it was set for).
        if (data.url && tab && tab.url && !sameOrigin(data.url, tab.url)) return;
        if (data.name || data.emoji) {
            applyToTab(tabId, data.name, data.emoji || "");
        }
    });
});

function sameOrigin(a, b) {
    try {
        return new URL(a).origin === new URL(b).origin;
    } catch (e) {
        return false;
    }
}

// On tab close, drop its stored customization.
chrome.tabs.onRemoved.addListener((tabId) => {
    chrome.storage.local.remove([tabId.toString()]);
});

// Point uninstall at a help page (the only thing that can run post-uninstall).
chrome.runtime.onInstalled.addListener(() => {
    try {
        chrome.runtime.setUninstallURL(UNINSTALL_HELP_URL);
    } catch (e) {
        /* setUninstallURL may be unavailable in some contexts; ignore */
    }
});

// Inject the title/favicon change into a tab, guarding pages we can't script
// (chrome://, the Web Store, strict-CSP pages).
function applyToTab(tabId, newTitle, newEmoji) {
    if (typeof tabId !== "number") return;
    chrome.scripting.executeScript(
        {
            target: { tabId },
            func: setTabProperties,
            args: [newTitle || "", newEmoji || "", TABIFY_FAVICON_ID],
        },
        () => {
            // Swallow "cannot access page" errors for restricted URLs.
            void chrome.runtime.lastError;
        }
    );
}

// Remove this extension's customization from a single tab and reload it so the
// page re-advertises its own original favicon/title (which Chrome then re-caches
// over the emoji). Then clear the stored record so onUpdated won't re-apply.
function restoreTab(tabId) {
    return new Promise((resolve) => {
        if (typeof tabId !== "number") {
            resolve();
            return;
        }
        chrome.scripting.executeScript(
            {
                target: { tabId },
                func: restoreTabProperties,
                args: [TABIFY_FAVICON_ID],
            },
            () => {
                void chrome.runtime.lastError;
                chrome.storage.local.remove([tabId.toString()], () => {
                    void chrome.runtime.lastError;
                    chrome.tabs.reload(tabId, () => {
                        void chrome.runtime.lastError;
                        resolve();
                    });
                });
            }
        );
    });
}

// Restore every customized tab (the pre-uninstall safety net). Live tabs are
// restored + reloaded; records for tabs that no longer exist are just dropped.
function restoreAllTabs() {
    return new Promise((resolve) => {
        chrome.storage.local.get(null, (all) => {
            if (chrome.runtime.lastError) {
                resolve(0);
                return;
            }
            const tabIds = Object.keys(all || {})
                .map((k) => Number(k))
                .filter((id) => Number.isInteger(id));
            if (tabIds.length === 0) {
                resolve(0);
                return;
            }
            Promise.all(
                tabIds.map(
                    (id) =>
                        new Promise((done) => {
                            chrome.tabs.get(id, (tab) => {
                                if (chrome.runtime.lastError || !tab) {
                                    // Tab is gone — just drop the record.
                                    chrome.storage.local.remove([id.toString()], () => {
                                        void chrome.runtime.lastError;
                                        done();
                                    });
                                    return;
                                }
                                restoreTab(id).then(done);
                            });
                        })
                )
            ).then(() => resolve(tabIds.length));
        });
    });
}

// ---- Injected functions (run in the PAGE context — DOM APIs only) ----

// Apply the custom title and favicon WITHOUT mutating the page's own icon links.
// We only ever add/update our single identified <link>, appended last so Chrome
// prefers it. An empty emoji removes our link (e.g. user cleared the emoji).
function setTabProperties(newTitle, newEmoji, faviconId) {
    if (newTitle) {
        document.title = newTitle;
    }

    const existing = document.getElementById(faviconId);

    if (!newEmoji) {
        if (existing) existing.remove();
        return;
    }

    const head = document.head || document.getElementsByTagName("head")[0];
    if (!head) return;

    let link = existing;
    if (!link) {
        link = document.createElement("link");
        link.id = faviconId;
        link.setAttribute("data-tabify", "1");
        link.rel = "icon";
        link.type = "image/png";
    }
    link.href = newEmoji;
    // Re-append so our link is the last icon link in <head> (last wins).
    head.appendChild(link);
}

// Remove our injected link so the page's own favicon can win on the next load.
// For pages that have NO favicon of their own, advertise /favicon.ico with a
// cache-buster as a best effort to nudge Chrome to re-fetch the canonical icon.
function restoreTabProperties(faviconId) {
    const ours = document.getElementById(faviconId);
    if (ours) ours.remove();

    const head = document.head || document.getElementsByTagName("head")[0];
    if (!head) return;

    const iconLinks = Array.prototype.slice
        .call(head.getElementsByTagName("link"))
        .filter((l) => {
            const rel = l.getAttribute("rel") || "";
            return rel.toLowerCase().includes("icon");
        });

    if (iconLinks.length === 0) {
        const fresh = document.createElement("link");
        fresh.rel = "icon";
        fresh.href = "/favicon.ico?__tabify_cb=" + Date.now();
        head.appendChild(fresh);
    }
}
