import { beforeEach, describe, expect, it } from "vitest";
import { installChromeMock } from "../../test/chrome-mock";
import { previewFaviconSrc, realFaviconUrl } from "../faviconPreview";

beforeEach(() => {
    installChromeMock();
});

describe("realFaviconUrl", () => {
    it("builds a _favicon URL with the page url and size as query params", () => {
        const url = new URL(realFaviconUrl("https://example.com/path", 48));
        expect(url.pathname).toBe("/_favicon/");
        expect(url.searchParams.get("pageUrl")).toBe(
            "https://example.com/path"
        );
        expect(url.searchParams.get("size")).toBe("48");
    });

    it("defaults size to 48", () => {
        const url = new URL(realFaviconUrl("https://example.com"));
        expect(url.searchParams.get("size")).toBe("48");
    });

    it("round-trips a pageUrl with its own query string, special characters, and a fragment", () => {
        const pageUrl = "https://example.com/search?q=a+b&x=1#frag";
        const url = new URL(realFaviconUrl(pageUrl));
        // Parsed back out (not string-matched against an encoded literal), so
        // this fails if pageUrl were ever concatenated instead of set via
        // URLSearchParams.
        expect(url.searchParams.get("pageUrl")).toBe(pageUrl);
    });

    it("accepts http as well as https", () => {
        expect(realFaviconUrl("http://example.com")).not.toBe("");
    });

    it("returns an empty string for a non-http(s) url", () => {
        expect(realFaviconUrl("chrome://extensions")).toBe("");
    });

    it("returns an empty string for about:blank", () => {
        expect(realFaviconUrl("about:blank")).toBe("");
    });

    it("returns an empty string for an ftp url", () => {
        expect(realFaviconUrl("ftp://example.com/file")).toBe("");
    });

    it("returns an empty string for an empty url", () => {
        expect(realFaviconUrl("")).toBe("");
    });
});

describe("previewFaviconSrc", () => {
    it("prefers the tab's live favIconUrl over the cached _favicon lookup", () => {
        expect(
            previewFaviconSrc(
                "https://example.com/real.ico",
                "https://example.com/page"
            )
        ).toBe("https://example.com/real.ico");
    });

    it("accepts a data: favIconUrl", () => {
        const data = "data:image/png;base64,AAA";
        expect(previewFaviconSrc(data, "https://example.com")).toBe(data);
    });

    it("falls back to the _favicon lookup when the tab reports no favicon", () => {
        const src = previewFaviconSrc(undefined, "https://example.com/page");
        expect(new URL(src).pathname).toBe("/_favicon/");
    });

    // chrome://favicon and chrome-extension:// icons can't be loaded from the
    // popup, so they must not win over the _favicon lookup.
    it("ignores a non-loadable favIconUrl scheme and falls back", () => {
        const src = previewFaviconSrc(
            "chrome://favicon/https://example.com",
            "https://example.com/page"
        );
        expect(new URL(src).pathname).toBe("/_favicon/");
    });

    it("returns an empty string when neither source is usable", () => {
        expect(previewFaviconSrc(undefined, "chrome://extensions")).toBe("");
        expect(previewFaviconSrc("", "")).toBe("");
    });
});
