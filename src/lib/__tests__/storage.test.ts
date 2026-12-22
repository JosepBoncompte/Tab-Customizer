import { beforeEach, describe, expect, it } from "vitest";
import { installChromeMock } from "../../test/chrome-mock";
import {
    clearAllCustomizations,
    clearStaleTabRecords,
    clearUrlCustomization,
    findUrlCustomization,
    getAllCustomizations,
    getCustomization,
    normalizeUrl,
    setCustomization,
    setSiteCustomization,
    setUrlCustomization,
    getUrlCustomization,
} from "../storage";
import { SavedCustomization, TabCustomization } from "../types";

const CUST: SavedCustomization = {
    emojiText: "🔥",
    customTitle: "Title",
    customFaviconDataUrl: "data:x",
};

const TAB_CUST: TabCustomization = {
    ...CUST,
    url: "https://a.com/x",
    scope: "tab",
};

let mock: { storage: Record<string, unknown> };

beforeEach(() => {
    mock = installChromeMock();
});

describe("normalizeUrl", () => {
    it("keeps origin, path, and query but drops the fragment", () => {
        expect(normalizeUrl("https://a.com/x?q=1#frag")).toBe(
            "https://a.com/x?q=1"
        );
    });

    it("returns null for unparseable urls", () => {
        expect(normalizeUrl("not a url")).toBeNull();
    });
});

describe("url-scoped customizations", () => {
    it("round-trips a url customization and ignores the #fragment", async () => {
        await setUrlCustomization("https://a.com/x?q=1#frag", CUST);
        expect(await getUrlCustomization("https://a.com/x?q=1#other")).toEqual(
            CUST
        );
        expect(await getUrlCustomization("https://a.com/y")).toBeUndefined();
    });

    it("clearUrlCustomization removes the record", async () => {
        await setUrlCustomization("https://a.com/x", CUST);
        await clearUrlCustomization("https://a.com/x");
        expect(await getUrlCustomization("https://a.com/x")).toBeUndefined();
    });

    it("stores under a url: prefixed key", async () => {
        await setUrlCustomization("https://a.com/x", CUST);
        expect(mock.storage["url:https://a.com/x"]).toEqual(CUST);
    });
});

describe("url-pattern customizations", () => {
    const PATTERN =
        "https://dev.azure.com/geovictoria/Wiki%20Geovictoria%20Desarrolladores/*";
    const ENCODED_URL =
        "https://dev.azure.com/geovictoria/Wiki%20Geovictoria%20Desarrolladores/_wiki/wikis/Manual-Basico-Desarrollador.wiki/9186/API-empresas-contratistas";
    const DECODED_URL =
        "https://dev.azure.com/geovictoria/Wiki Geovictoria Desarrolladores/_wiki/wikis/Manual-Basico-Desarrollador.wiki/9186/API-empresas-contratistas";

    it("matches a wildcard pattern regardless of url encoding", async () => {
        await setUrlCustomization(PATTERN, CUST);
        expect(await getUrlCustomization(ENCODED_URL)).toEqual(CUST);
        expect(await getUrlCustomization(DECODED_URL)).toEqual(CUST);
        expect(
            await getUrlCustomization(
                "https://dev.azure.com/geovictoria/Other/_wiki/x"
            )
        ).toBeUndefined();
    });

    it("findUrlCustomization returns the pattern that matched", async () => {
        await setUrlCustomization(PATTERN, CUST);
        expect(await findUrlCustomization(DECODED_URL)).toEqual({
            pattern: PATTERN,
            value: CUST,
        });
    });

    it("prefers an exact url record over matching patterns", async () => {
        const exact: SavedCustomization = { ...CUST, customTitle: "Exact" };
        await setUrlCustomization("https://a.com/docs/*", CUST);
        await setUrlCustomization("https://a.com/docs/x", exact);
        expect(await getUrlCustomization("https://a.com/docs/x")).toEqual(
            exact
        );
        expect(await getUrlCustomization("https://a.com/docs/y")).toEqual(CUST);
    });

    it("prefers the most specific matching pattern", async () => {
        const broad: SavedCustomization = { ...CUST, customTitle: "Broad" };
        const specific: SavedCustomization = {
            ...CUST,
            customTitle: "Specific",
        };
        await setUrlCustomization("https://a.com/*", broad);
        await setUrlCustomization("https://a.com/docs/*", specific);
        expect(await getUrlCustomization("https://a.com/docs/x")).toEqual(
            specific
        );
        expect(await getUrlCustomization("https://a.com/blog/x")).toEqual(
            broad
        );
    });

    it("clearUrlCustomization removes the pattern record", async () => {
        await setUrlCustomization(PATTERN, CUST);
        await clearUrlCustomization(PATTERN);
        expect(await getUrlCustomization(ENCODED_URL)).toBeUndefined();
    });
});

describe("getCustomization legacy normalization", () => {
    it("normalizes legacy perSite records to scope at read time", async () => {
        const { storage } = mock;
        storage["123"] = {
            emojiText: "🔥",
            customTitle: "T",
            customFaviconDataUrl: "data:x",
            url: "https://a.com/x",
            perSite: true,
        };
        expect((await getCustomization(123))?.scope).toBe("site");
    });

    it("normalizes a legacy record with perSite: false to scope tab", async () => {
        const { storage } = mock;
        storage["123"] = {
            emojiText: "🔥",
            customTitle: "T",
            customFaviconDataUrl: "data:x",
            url: "https://a.com/x",
            perSite: false,
        };
        expect((await getCustomization(123))?.scope).toBe("tab");
    });

    it("normalizes a record missing both perSite and scope to tab", async () => {
        const { storage } = mock;
        storage["123"] = {
            emojiText: "🔥",
            customTitle: "T",
            customFaviconDataUrl: "data:x",
            url: "https://a.com/x",
        };
        expect((await getCustomization(123))?.scope).toBe("tab");
    });

    it("round-trips a current-shape tab customization unchanged", async () => {
        await setCustomization(123, TAB_CUST);
        expect(await getCustomization(123)).toEqual(TAB_CUST);
    });

    // C3: the real shape shipped in 1.4.0 (pre-dates customTitle/url/scope
    // entirely) — {name, icon, emoji, emojiText}. None of this branch's
    // fields exist on it; normalization must default them to "" rather than
    // undefined, or the popup sets React state to undefined and crashes.
    it("defaults absent fields to empty strings for the real 1.4.0 shape", async () => {
        const { storage } = mock;
        storage["123"] = {
            name: "Old title",
            icon: "",
            emoji: "data:image/png;base64,old",
            emojiText: "🔥",
        };
        expect(await getCustomization(123)).toEqual({
            emojiText: "🔥",
            customTitle: "",
            customFaviconDataUrl: "",
            url: "",
            scope: "tab",
        });
    });
});

describe("clearStaleTabRecords", () => {
    it("removes numeric keys only", async () => {
        const { storage } = mock;
        storage["123"] = TAB_CUST;
        storage["url:https://a.com/x"] = CUST;
        storage["site:https://a.com"] = CUST;
        storage["deviceId"] = "abc";
        await clearStaleTabRecords();
        expect(Object.keys(storage)).toEqual([
            "url:https://a.com/x",
            "site:https://a.com",
            "deviceId",
        ]);
    });
});

describe("clearAllCustomizations", () => {
    it("removes numeric + url: + site: keys but leaves deviceId", async () => {
        const { storage } = mock;
        storage["123"] = TAB_CUST;
        storage["url:https://a.com/x"] = CUST;
        storage["site:https://a.com"] = CUST;
        storage["deviceId"] = "abc";
        await clearAllCustomizations();
        expect(Object.keys(storage)).toEqual(["deviceId"]);
    });
});

describe("getAllCustomizations", () => {
    it("returns both persistent tiers and excludes numeric keys", async () => {
        const { storage } = mock;
        storage["123"] = TAB_CUST;
        storage["deviceId"] = "abc";
        await setUrlCustomization("https://a.com/x", CUST);
        await setSiteCustomization("https://b.com/y", CUST);

        const { urls, sites } = await getAllCustomizations();
        expect(urls).toEqual([{ url: "https://a.com/x", value: CUST }]);
        expect(sites).toEqual([{ origin: "https://b.com", value: CUST }]);
    });
});
