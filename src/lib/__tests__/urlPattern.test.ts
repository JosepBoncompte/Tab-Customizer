import { describe, expect, it } from "vitest";
import {
    decodeUrlEncoding,
    normalizeUrlPattern,
    urlMatchesPattern,
} from "../urlPattern";

const PATTERN =
    "https://dev.azure.com/geovictoria/Wiki%20Geovictoria%20Desarrolladores/*";
const ENCODED_URL =
    "https://dev.azure.com/geovictoria/Wiki%20Geovictoria%20Desarrolladores/_wiki/wikis/Manual-Basico-Desarrollador.wiki/9186/API-empresas-contratistas";
const DECODED_URL =
    "https://dev.azure.com/geovictoria/Wiki Geovictoria Desarrolladores/_wiki/wikis/Manual-Basico-Desarrollador.wiki/9186/API-empresas-contratistas";

describe("urlMatchesPattern", () => {
    it("matches encoded and unencoded URLs against an encoded pattern", () => {
        expect(urlMatchesPattern(ENCODED_URL, PATTERN)).toBe(true);
        expect(urlMatchesPattern(DECODED_URL, PATTERN)).toBe(true);
    });

    it("matches encoded and unencoded URLs against an unencoded pattern", () => {
        const unencodedPattern =
            "https://dev.azure.com/geovictoria/Wiki Geovictoria Desarrolladores/*";
        expect(urlMatchesPattern(ENCODED_URL, unencodedPattern)).toBe(true);
        expect(urlMatchesPattern(DECODED_URL, unencodedPattern)).toBe(true);
    });

    it("lets * span path segments and match zero characters", () => {
        expect(
            urlMatchesPattern("https://a.com/docs/a/b/c", "https://a.com/docs/*")
        ).toBe(true);
        expect(
            urlMatchesPattern("https://a.com/docs/", "https://a.com/docs/*")
        ).toBe(true);
        expect(
            urlMatchesPattern("https://a.com/other", "https://a.com/docs/*")
        ).toBe(false);
    });

    it("does not match a sibling path with the same prefix", () => {
        expect(
            urlMatchesPattern(
                "https://dev.azure.com/geovictoria/Wiki%20Geovictoria%20Desarrolladores2/x",
                PATTERN
            )
        ).toBe(false);
    });

    it("treats regex metacharacters in the pattern literally", () => {
        expect(
            urlMatchesPattern("https://a.com/x?q=1.2", "https://a.com/x?q=1.2")
        ).toBe(true);
        expect(
            urlMatchesPattern("https://a.com/x?q=1x2", "https://a.com/x?q=1.2")
        ).toBe(false);
    });

    it("ignores the fragment and decodes UTF-8 percent sequences", () => {
        expect(
            urlMatchesPattern(
                "https://a.com/espa%C3%B1a/docs#section",
                "https://a.com/españa/*"
            )
        ).toBe(true);
        expect(
            urlMatchesPattern("https://a.com/a%2Fb/x", "https://a.com/a/b/*")
        ).toBe(true);
    });

    it("returns false for empty or unparseable page URLs", () => {
        expect(urlMatchesPattern("", "https://a.com/*")).toBe(false);
        expect(urlMatchesPattern("not a url", "https://a.com/*")).toBe(false);
        expect(urlMatchesPattern("https://a.com/x", "  ")).toBe(false);
    });
});

describe("decodeUrlEncoding", () => {
    it("leaves malformed percent sequences untouched", () => {
        expect(decodeUrlEncoding("https://a.com/100%")).toBe(
            "https://a.com/100%"
        );
        expect(decodeUrlEncoding("https://a.com/%ZZ%20x")).toBe(
            "https://a.com/%ZZ x"
        );
    });
});

describe("normalizeUrlPattern", () => {
    it("trims, strips the fragment, and canonicalizes spaces", () => {
        expect(
            normalizeUrlPattern(
                "  https://dev.azure.com/geovictoria/Wiki Geovictoria Desarrolladores/*#frag  "
            )
        ).toBe(
            "https://dev.azure.com/geovictoria/Wiki%20Geovictoria%20Desarrolladores/*"
        );
    });

    it("returns null for blank input", () => {
        expect(normalizeUrlPattern("   ")).toBeNull();
    });
});
