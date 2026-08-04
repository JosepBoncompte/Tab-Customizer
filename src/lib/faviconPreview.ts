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

/**
 * Best source for "the icon this tab is showing right now". The tab's own
 * `favIconUrl` wins because it is what Chrome currently renders, whereas
 * `_favicon` serves Chrome's cache for the page URL — which still holds our
 * emoji for a while after a reset, so it can't be trusted as the real icon.
 */
export function previewFaviconSrc(
    favIconUrl: string | undefined,
    pageUrl: string,
    size = 48
): string {
    if (favIconUrl && /^(https?:|data:)/.test(favIconUrl)) return favIconUrl;
    return realFaviconUrl(pageUrl, size);
}
