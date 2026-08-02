// Builds the URL for Chrome's `_favicon` internal page, which the popup can
// read directly (no web_accessible_resources) once it holds the `favicon`
// permission. Used to preview a tab's real favicon before any emoji is set.
// Default size is 48 (2x the 24px display size) so the icon stays crisp on
// HiDPI displays.
export function realFaviconUrl(pageUrl: string, size = 48): string {
    if (!/^https?:\/\//.test(pageUrl)) return "";
    const url = new URL(chrome.runtime.getURL("/_favicon/"));
    url.searchParams.set("pageUrl", pageUrl);
    url.searchParams.set("size", String(size));
    return url.toString();
}
