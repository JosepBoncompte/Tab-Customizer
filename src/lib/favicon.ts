// The functions below are INJECTED into the page via chrome.scripting
// (passed as `func`, which serializes the function source). They therefore run
// in the page context with DOM APIs only — they must be fully self-contained
// (reference only their parameters and page globals, never module imports or
// outer-scope variables), or serialization will break them.

/**
 * Apply a custom title and favicon WITHOUT mutating the page's own icon links.
 * We only ever add/update our single identified <link>, appended last so Chrome
 * prefers it. An empty emoji removes our link.
 */
export function setTabProperties(
    newTitle: string,
    newEmoji: string,
    faviconId: string
): void {
    if (newTitle) {
        document.title = newTitle;
    }

    const existing = document.getElementById(
        faviconId
    ) as HTMLLinkElement | null;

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

/**
 * Remove our injected link so the page's own favicon wins on the next load.
 * If OUR link was present and the page has no icon link of its own, advertise
 * /favicon.ico with a cache-buster as a best effort to nudge Chrome to
 * re-fetch the canonical icon. Gated on `ours` — this function runs on every
 * open tab during a sweep, most of which we never touched, and must not
 * mutate those.
 * Returns whether our link was found (and removed), so a caller can tell
 * customized tabs apart from untouched ones.
 */
export function restoreTabProperties(faviconId: string): boolean {
    const ours = document.getElementById(faviconId);
    if (ours) ours.remove();

    const head = document.head || document.getElementsByTagName("head")[0];
    if (!head) return Boolean(ours);

    const iconLinks = Array.prototype.slice
        .call(head.getElementsByTagName("link"))
        .filter((l: Element) => {
            const rel = l.getAttribute("rel") || "";
            return rel.toLowerCase().includes("icon");
        });

    if (ours && iconLinks.length === 0) {
        const fresh = document.createElement("link");
        fresh.rel = "icon";
        fresh.href = "/favicon.ico?__tabify_cb=" + Date.now();
        head.appendChild(fresh);
    }

    return Boolean(ours);
}
