import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { installChromeMock } from "../test/chrome-mock";
import {
    setCustomization,
    setSiteCustomization,
    setUrlCustomization,
} from "../lib/storage";
import { SavedCustomization, TabCustomization } from "../lib/types";

// background.ts registers chrome.* listeners at module scope, so the mock
// must be installed before it's (dynamically) imported — a static top-level
// import would evaluate background.ts before this file's own code runs.
let lookupCustomization: (
    tabId: number,
    url: string
) => Promise<SavedCustomization | undefined>;

beforeAll(async () => {
    installChromeMock();
    ({ lookupCustomization } = await import("../background"));
});

beforeEach(() => {
    installChromeMock();
});

const URL_CUST: SavedCustomization = {
    emojiText: "🌐",
    customTitle: "Url title",
    customFaviconDataUrl: "data:url",
};

const SITE_CUST: SavedCustomization = {
    emojiText: "🏠",
    customTitle: "Site title",
    customFaviconDataUrl: "data:site",
};

const TAB_CUST: TabCustomization = {
    emojiText: "🔥",
    customTitle: "Tab title",
    customFaviconDataUrl: "data:tab",
    url: "https://a.com/x",
    scope: "tab",
};

const EMPTY: SavedCustomization = {
    emojiText: "",
    customTitle: "",
    customFaviconDataUrl: "",
};

describe("lookupCustomization", () => {
    it("prefers a non-empty same-origin tab record over url and site records", async () => {
        await setCustomization(1, TAB_CUST);
        await setUrlCustomization("https://a.com/x", URL_CUST);
        await setSiteCustomization("https://a.com/x", SITE_CUST);

        expect(await lookupCustomization(1, "https://a.com/x")).toEqual(
            TAB_CUST
        );
    });

    it("falls through to the url record when the tab record is a different origin", async () => {
        await setCustomization(1, { ...TAB_CUST, url: "https://other.com/y" });
        await setUrlCustomization("https://a.com/x", URL_CUST);

        expect(await lookupCustomization(1, "https://a.com/x")).toEqual(
            URL_CUST
        );
    });

    it("falls through past a content-empty tab record to the url record", async () => {
        await setCustomization(1, {
            ...EMPTY,
            url: "https://a.com/x",
            scope: "tab",
        });
        await setUrlCustomization("https://a.com/x", URL_CUST);

        expect(await lookupCustomization(1, "https://a.com/x")).toEqual(
            URL_CUST
        );
    });

    it("falls through past a content-empty url record to the site record", async () => {
        await setUrlCustomization("https://a.com/x", EMPTY);
        await setSiteCustomization("https://a.com/x", SITE_CUST);

        expect(await lookupCustomization(1, "https://a.com/x")).toEqual(
            SITE_CUST
        );
    });

    it("returns undefined when nothing is stored", async () => {
        expect(await lookupCustomization(1, "https://a.com/x")).toBeUndefined();
    });
});
