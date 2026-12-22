import { describe, expect, it } from "vitest";
import {
    hasSavedContent,
    hostnameFromKey,
    tabMatchesForgetTarget,
} from "../manage";
import { SavedCustomization } from "../types";

const EMPTY: SavedCustomization = {
    emojiText: "🔥",
    customTitle: "",
    customFaviconDataUrl: "",
};

describe("hasSavedContent", () => {
    it("is true when a title is set", () => {
        expect(hasSavedContent({ ...EMPTY, customTitle: "Docs" })).toBe(true);
    });

    it("is true when a favicon is set", () => {
        expect(
            hasSavedContent({ ...EMPTY, customFaviconDataUrl: "data:x" })
        ).toBe(true);
    });

    it("is false when both title and favicon are empty, even with emoji text", () => {
        expect(hasSavedContent(EMPTY)).toBe(false);
    });
});

describe("hostnameFromKey", () => {
    it("extracts the hostname from a url: record's key", () => {
        expect(hostnameFromKey("https://a.com/path?q=1")).toBe("a.com");
    });

    it("extracts the hostname from a site: record's bare-origin key", () => {
        expect(hostnameFromKey("https://sub.a.com")).toBe("sub.a.com");
    });

    it("falls back to the raw key for an unparseable value", () => {
        expect(hostnameFromKey("not a url")).toBe("not a url");
    });
});

describe("tabMatchesForgetTarget", () => {
    it("matches a url target only for the exact normalized url", () => {
        const target = { url: "https://a.com/x" };
        expect(tabMatchesForgetTarget("https://a.com/x", target)).toBe(true);
        expect(tabMatchesForgetTarget("https://a.com/x#frag", target)).toBe(
            true
        );
        expect(tabMatchesForgetTarget("https://a.com/y", target)).toBe(false);
        expect(tabMatchesForgetTarget("https://other.com/x", target)).toBe(
            false
        );
    });

    it("matches a url target that is a wildcard pattern, ignoring encoding", () => {
        const target = {
            url: "https://dev.azure.com/geovictoria/Wiki%20Geovictoria%20Desarrolladores/*",
        };
        expect(
            tabMatchesForgetTarget(
                "https://dev.azure.com/geovictoria/Wiki%20Geovictoria%20Desarrolladores/_wiki/wikis/x/1/API",
                target
            )
        ).toBe(true);
        expect(
            tabMatchesForgetTarget(
                "https://dev.azure.com/geovictoria/Wiki Geovictoria Desarrolladores/_wiki/wikis/x/1/API",
                target
            )
        ).toBe(true);
        expect(
            tabMatchesForgetTarget(
                "https://dev.azure.com/geovictoria/Other/_wiki/x",
                target
            )
        ).toBe(false);
    });

    it("matches an origin target for any url on that origin", () => {
        const target = { origin: "https://a.com" };
        expect(tabMatchesForgetTarget("https://a.com/x", target)).toBe(true);
        expect(tabMatchesForgetTarget("https://a.com/y?z=1", target)).toBe(
            true
        );
        expect(tabMatchesForgetTarget("https://other.com/x", target)).toBe(
            false
        );
    });

    it("returns false for an unparseable tab url against an origin target", () => {
        expect(
            tabMatchesForgetTarget("not a url", { origin: "https://a.com" })
        ).toBe(false);
    });

    it("returns false when the target has neither url nor origin", () => {
        expect(tabMatchesForgetTarget("https://a.com/x", {})).toBe(false);
    });
});
