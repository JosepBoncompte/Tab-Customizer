import { beforeEach, describe, expect, it } from "vitest";
import { installChromeMock } from "../../test/chrome-mock";
import { realFaviconUrl } from "../faviconPreview";

beforeEach(() => {
    installChromeMock();
});

describe("realFaviconUrl", () => {
    it("builds a _favicon URL with the page url and size as query params", () => {
        const url = new URL(realFaviconUrl("https://example.com/path", 32));
        expect(url.pathname).toBe("/_favicon/");
        expect(url.searchParams.get("pageUrl")).toBe(
            "https://example.com/path"
        );
        expect(url.searchParams.get("size")).toBe("32");
    });

    it("defaults size to 32", () => {
        const url = new URL(realFaviconUrl("https://example.com"));
        expect(url.searchParams.get("size")).toBe("32");
    });

    it("accepts http as well as https", () => {
        expect(realFaviconUrl("http://example.com")).not.toBe("");
    });

    it("returns an empty string for a non-http(s) url", () => {
        expect(realFaviconUrl("chrome://extensions")).toBe("");
    });

    it("returns an empty string for an empty url", () => {
        expect(realFaviconUrl("")).toBe("");
    });
});
