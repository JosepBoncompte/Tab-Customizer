// The functions below are INJECTED into the page via chrome.scripting
// (passed as `func`, which serializes the function source). They therefore run
// in the page context with DOM APIs only — they must be fully self-contained
// (reference only their parameters and page globals, never module imports or
// outer-scope variables), or serialization will break them.

/**
 * Apply a custom title and favicon by neutralizing the page's own icon links
 * (never their href — only their rel, stashed for an exact restore) and
 * adding/updating our single identified <link>. Chrome only honors our icon
 * once the page's own rel="icon" links stop looking like icon links; an
 * empty emoji removes our link.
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

    // Stash attr name must match restoreTabProperties's literal exactly.
    const STASH_ATTR = "data-tabify-rel";
    const DISABLED_REL = "tabify-disabled";
    const ownLinks = Array.prototype.slice.call(
        head.getElementsByTagName("link")
    ) as HTMLLinkElement[];
    for (let i = 0; i < ownLinks.length; i++) {
        const l = ownLinks[i];
        if (l.id === faviconId || l.hasAttribute(STASH_ATTR)) continue;
        const rel = l.getAttribute("rel") || "";
        if (rel.toLowerCase().indexOf("icon") !== -1) {
            l.setAttribute(STASH_ATTR, rel);
            l.setAttribute("rel", DISABLED_REL);
        }
    }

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
 * Remove our injected link and reverse the rel-neutralization from
 * setTabProperties (exact round-trip; href was never touched, so nothing to
 * restore there). If OUR link was present and the page has no icon link of
 * its own, advertise /favicon.ico with a cache-buster as a best effort to
 * nudge Chrome to re-fetch the canonical icon. Gated on `ours` — this
 * function runs on every open tab during a sweep, most of which we never
 * touched, and must not mutate those.
 * Returns whether our link was found (and removed), so a caller can tell
 * customized tabs apart from untouched ones.
 */
export function restoreTabProperties(faviconId: string): boolean {
    const ours = document.getElementById(faviconId);
    if (ours) ours.remove();

    const head = document.head || document.getElementsByTagName("head")[0];
    if (!head) return Boolean(ours);

    // Stash attr name must match setTabProperties's literal exactly.
    const STASH_ATTR = "data-tabify-rel";
    const stashed = Array.prototype.slice.call(
        head.querySelectorAll("[" + STASH_ATTR + "]")
    ) as Element[];
    for (let i = 0; i < stashed.length; i++) {
        const l = stashed[i];
        const rel = l.getAttribute(STASH_ATTR);
        if (rel !== null) l.setAttribute("rel", rel);
        l.removeAttribute(STASH_ATTR);
    }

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
