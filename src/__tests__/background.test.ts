import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { ChromeMock, installChromeMock } from "../test/chrome-mock";
import {
    getCustomization,
    getSiteCustomization,
    getUrlCustomization,
    setCustomization,
    setSiteCustomization,
    setUrlCustomization,
} from "../lib/storage";
import {
    ExtensionMessage,
    SavedCustomization,
    TabCustomization,
} from "../lib/types";

// background.ts registers chrome.* listeners at module scope, so the mock
// must be installed before it's (dynamically) imported — a static top-level
// import would evaluate background.ts before this file's own code runs.
let lookupCustomization: (
    tabId: number,
    url: string
) => Promise<SavedCustomization | undefined>;
let forgetCustomization: (
    target: Extract<ExtensionMessage, { type: "forget" }>
) => Promise<void>;
let restoreAllTabs: () => Promise<number>;

beforeAll(async () => {
    installChromeMock();
    ({ lookupCustomization, forgetCustomization, restoreAllTabs } =
        await import("../background"));
});

let mock: ChromeMock;

beforeEach(() => {
    mock = installChromeMock();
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

    it("applies a wildcard url record regardless of url encoding", async () => {
        await setUrlCustomization(
            "https://dev.azure.com/geovictoria/Wiki%20Geovictoria%20Desarrolladores/*",
            URL_CUST
        );
        expect(
            await lookupCustomization(
                1,
                "https://dev.azure.com/geovictoria/Wiki%20Geovictoria%20Desarrolladores/_wiki/x"
            )
        ).toEqual(URL_CUST);
        expect(
            await lookupCustomization(
                1,
                "https://dev.azure.com/geovictoria/Wiki Geovictoria Desarrolladores/_wiki/x"
            )
        ).toEqual(URL_CUST);
        expect(
            await lookupCustomization(
                1,
                "https://dev.azure.com/geovictoria/Other/_wiki/x"
            )
        ).toBeUndefined();
    });

    it("keeps a page-scoped tab record bound to its url pattern", async () => {
        const pageTabCust: TabCustomization = {
            ...TAB_CUST,
            scope: "url",
            urlPattern: "https://a.com/docs/*",
        };
        await setCustomization(1, pageTabCust);

        expect(await lookupCustomization(1, "https://a.com/docs/one")).toEqual(
            pageTabCust
        );
        expect(
            await lookupCustomization(1, "https://a.com/other")
        ).toBeUndefined();
    });
});

const SITE_SCOPED_TAB_CUST: TabCustomization = {
    ...TAB_CUST,
    customTitle: "Site-scoped tab record",
    scope: "site",
};

describe("forgetCustomization", () => {
    it("(a) clears a matched tab's own record when its scope is the tier being forgotten (site)", async () => {
        await setCustomization(1, {
            ...SITE_SCOPED_TAB_CUST,
            url: "https://a.com/x",
        });
        mock.tabs.push({ id: 1, url: "https://a.com/x" });
        mock.executeScriptBehavior[1] = true;

        await forgetCustomization({ type: "forget", origin: "https://a.com" });

        expect(await getCustomization(1)).toBeUndefined();
        expect(mock.reloadedTabIds).toContain(1);
    });

    // The data-loss case from code review: Tab B shares an origin with the
    // site being forgotten, but its own tab record is independently scoped
    // "tab" ("Just this tab") and was never persisted to url:/site: storage.
    // Matching by origin must not imply Tab B's own record derives from the
    // site tier.
    it("(b) does NOT clear a matched tab's own record when its scope is unrelated (tab)", async () => {
        await setCustomization(2, { ...TAB_CUST, url: "https://a.com/y" });
        mock.tabs.push({ id: 2, url: "https://a.com/y" });
        mock.executeScriptBehavior[2] = true;

        await forgetCustomization({ type: "forget", origin: "https://a.com" });

        expect(await getCustomization(2)).toEqual({
            ...TAB_CUST,
            url: "https://a.com/y",
        });
        // Still swept (it matched the origin) and reloaded — it survives via
        // lookupCustomization's tab-tier-wins precedence once the page
        // finishes loading and reapply() runs (see the lookupCustomization
        // suite above), not because the sweep skipped it.
        expect(mock.reloadedTabIds).toContain(2);
    });

    it("(c) does not touch tabs on other pages of the same origin when forgetting a url target", async () => {
        await setCustomization(3, { ...TAB_CUST, url: "https://a.com/other" });
        mock.tabs.push({ id: 3, url: "https://a.com/other" });
        mock.executeScriptBehavior[3] = true;

        await forgetCustomization({ type: "forget", url: "https://a.com/x" });

        expect(await getCustomization(3)).toEqual({
            ...TAB_CUST,
            url: "https://a.com/other",
        });
        expect(mock.reloadedTabIds).not.toContain(3);
    });

    it("(d) a tab whose injection throws doesn't prevent other matched tabs from being processed", async () => {
        mock.tabs.push(
            { id: 4, url: "https://a.com/x" },
            { id: 5, url: "https://a.com/x" }
        );
        mock.executeScriptBehavior[4] = "throw";
        mock.executeScriptBehavior[5] = true;

        await forgetCustomization({ type: "forget", url: "https://a.com/x" });

        expect(mock.reloadedTabIds).toEqual([5]);
    });

    it("(e) clears the site: record itself", async () => {
        await setSiteCustomization("https://a.com", SITE_CUST);

        await forgetCustomization({ type: "forget", origin: "https://a.com" });

        expect(await getSiteCustomization("https://a.com")).toBeUndefined();
    });

    it("(e) clears the url: record itself", async () => {
        await setUrlCustomization("https://a.com/x", URL_CUST);

        await forgetCustomization({ type: "forget", url: "https://a.com/x" });

        expect(await getUrlCustomization("https://a.com/x")).toBeUndefined();
    });

    it("(f) forgets a wildcard pattern record and reloads matching tabs regardless of encoding", async () => {
        const pattern =
            "https://dev.azure.com/geovictoria/Wiki%20Geovictoria%20Desarrolladores/*";
        await setUrlCustomization(pattern, URL_CUST);
        mock.tabs.push(
            {
                id: 7,
                url: "https://dev.azure.com/geovictoria/Wiki%20Geovictoria%20Desarrolladores/_wiki/a",
            },
            {
                id: 8,
                url: "https://dev.azure.com/geovictoria/Wiki Geovictoria Desarrolladores/_wiki/b",
            },
            {
                id: 9,
                url: "https://dev.azure.com/geovictoria/Other/_wiki/c",
            }
        );
        mock.executeScriptBehavior[7] = true;
        mock.executeScriptBehavior[8] = true;
        mock.executeScriptBehavior[9] = true;

        await forgetCustomization({ type: "forget", url: pattern });

        expect(
            await getUrlCustomization(
                "https://dev.azure.com/geovictoria/Wiki%20Geovictoria%20Desarrolladores/_wiki/a"
            )
        ).toBeUndefined();
        expect(mock.reloadedTabIds).toEqual([7, 8]);
    });
});

describe("restoreAllTabs", () => {
    // C2: chrome.tabs.reload() resolves on navigation START, not completion.
    // A slow tab holding Promise.all open must not let an earlier-finishing
    // tab's onUpdated->reapply see still-present url:/site:/numeric records.
    it("clears all customization storage before any tab is reloaded", async () => {
        await setCustomization(1, { ...TAB_CUST, url: "https://a.com/x" });
        await setUrlCustomization("https://a.com/x", URL_CUST);
        await setSiteCustomization("https://a.com/x", SITE_CUST);
        mock.tabs.push({ id: 1, url: "https://a.com/x" });
        mock.executeScriptBehavior[1] = true;

        await restoreAllTabs();

        expect(mock.reloadSnapshots.length).toBeGreaterThan(0);
        for (const keysAtReload of mock.reloadSnapshots) {
            expect(
                keysAtReload.some(
                    (k) =>
                        k === "1" ||
                        k.startsWith("url:") ||
                        k.startsWith("site:")
                )
            ).toBe(false);
        }
    });
});
