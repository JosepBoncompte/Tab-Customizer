import { beforeEach, describe, expect, it } from "vitest";
import { restoreTabProperties, setTabProperties } from "../favicon";

// Keep in sync with the literal stash attribute name inlined in favicon.ts.
const STASH_ATTR = "data-tabify-rel";

function iconLinks(): HTMLLinkElement[] {
    return Array.from(document.head.querySelectorAll("link")).filter((l) =>
        (l.getAttribute("rel") || "").toLowerCase().includes("icon")
    );
}

function addOwnIcon(rel: string, href: string): HTMLLinkElement {
    const link = document.createElement("link");
    link.setAttribute("rel", rel);
    link.setAttribute("href", href);
    document.head.appendChild(link);
    return link;
}

beforeEach(() => {
    document.head.innerHTML = "";
    document.title = "";
});

describe("setTabProperties", () => {
    it("neutralizes the page's own icon link without touching its href", () => {
        const original = addOwnIcon("icon", "/real.ico");

        setTabProperties("Title", "data:x", "test-id");

        expect(document.title).toBe("Title");
        expect(original.getAttribute("href")).toBe("/real.ico");
        expect(
            (original.getAttribute("rel") || "").toLowerCase()
        ).not.toContain("icon");
        expect(original.getAttribute(STASH_ATTR)).toBe("icon");

        const matches = document.head.querySelectorAll('link[rel~="icon"]');
        expect(matches).toHaveLength(1);
        expect((matches[0] as HTMLLinkElement).id).toBe("test-id");
    });

    it("neutralizes multiple own icon links with varied rel spellings, each stashing its own exact rel", () => {
        const icon = addOwnIcon("icon", "/a.ico");
        const shortcut = addOwnIcon("shortcut icon", "/b.ico");
        const appleTouch = addOwnIcon("apple-touch-icon", "/c.png");
        const upper = addOwnIcon("ICON", "/d.ico");

        setTabProperties("Title", "data:x", "test-id");

        expect(icon.getAttribute(STASH_ATTR)).toBe("icon");
        expect(shortcut.getAttribute(STASH_ATTR)).toBe("shortcut icon");
        expect(appleTouch.getAttribute(STASH_ATTR)).toBe("apple-touch-icon");
        expect(upper.getAttribute(STASH_ATTR)).toBe("ICON");

        for (const l of [icon, shortcut, appleTouch, upper]) {
            expect((l.getAttribute("rel") || "").toLowerCase()).not.toContain(
                "icon"
            );
        }
        expect(icon.getAttribute("href")).toBe("/a.ico");
        expect(shortcut.getAttribute("href")).toBe("/b.ico");
        expect(appleTouch.getAttribute("href")).toBe("/c.png");
        expect(upper.getAttribute("href")).toBe("/d.ico");
    });

    it("does not duplicate the link when called twice", () => {
        setTabProperties("Title", "data:x", "test-id");
        setTabProperties("Title2", "data:y", "test-id");

        const links = document.head.querySelectorAll("#test-id");
        expect(links).toHaveLength(1);
        expect((links[0] as HTMLLinkElement).href).toBe("data:y");
    });

    it("removes the link when called with empty title and emoji", () => {
        setTabProperties("Title", "data:x", "test-id");
        expect(document.getElementById("test-id")).not.toBeNull();

        setTabProperties("", "", "test-id");
        expect(document.getElementById("test-id")).toBeNull();
    });

    it("is idempotent: calling twice does not double-stash or corrupt the stashed rel", () => {
        const original = addOwnIcon("icon", "/real.ico");

        setTabProperties("Title", "data:x", "test-id");
        setTabProperties("Title2", "data:y", "test-id");

        expect(original.getAttribute(STASH_ATTR)).toBe("icon");
        expect(original.getAttribute("href")).toBe("/real.ico");
        expect(
            (original.getAttribute("rel") || "").toLowerCase()
        ).not.toContain("icon");

        const matches = document.head.querySelectorAll('link[rel~="icon"]');
        expect(matches).toHaveLength(1);
    });
});

describe("restoreTabProperties", () => {
    it("removes the identified link", () => {
        setTabProperties("Title", "data:x", "test-id");
        expect(document.getElementById("test-id")).not.toBeNull();

        restoreTabProperties("test-id");
        expect(document.getElementById("test-id")).toBeNull();
    });

    it("returns true when it removed our link", () => {
        setTabProperties("Title", "data:x", "test-id");
        expect(restoreTabProperties("test-id")).toBe(true);
    });

    it("returns false when the link wasn't there", () => {
        expect(restoreTabProperties("test-id")).toBe(false);
    });

    it("appends a /favicon.ico cache-buster when no icon links remain", () => {
        setTabProperties("Title", "data:x", "test-id");

        restoreTabProperties("test-id");

        const links = iconLinks();
        expect(links).toHaveLength(1);
        expect(links[0].getAttribute("href")).toMatch(
            /^\/favicon\.ico\?__tabify_cb=\d+$/
        );
    });

    it("does not add a cache-buster when the page's own icon link remains", () => {
        const original = addOwnIcon(
            "icon",
            "https://example.com/real-favicon.ico"
        );

        setTabProperties("Title", "data:x", "test-id");
        restoreTabProperties("test-id");

        const links = iconLinks();
        expect(links).toHaveLength(1);
        expect(links[0]).toBe(original);
        expect(links[0].getAttribute("href")).toBe(
            "https://example.com/real-favicon.ico"
        );
    });

    it("restores every stashed rel byte-exactly, removes the stash attribute and our link, and leaves hrefs untouched", () => {
        const icon = addOwnIcon("icon", "/a.ico");
        const shortcut = addOwnIcon("shortcut icon", "/b.ico");

        setTabProperties("Title", "data:x", "test-id");
        restoreTabProperties("test-id");

        expect(document.getElementById("test-id")).toBeNull();
        expect(icon.getAttribute("rel")).toBe("icon");
        expect(shortcut.getAttribute("rel")).toBe("shortcut icon");
        expect(icon.hasAttribute(STASH_ATTR)).toBe(false);
        expect(shortcut.hasAttribute(STASH_ATTR)).toBe(false);
        expect(icon.getAttribute("href")).toBe("/a.ico");
        expect(shortcut.getAttribute("href")).toBe("/b.ico");
    });

    it("round-trips: set then restore leaves <head> exactly as it started", () => {
        addOwnIcon("icon", "/a.ico");
        addOwnIcon("shortcut icon", "/b.ico");
        const before = document.head.innerHTML;

        // Empty title: restoreTabProperties's contract only covers the
        // favicon link, not document.title (production relies on a reload
        // for that), so title is left out of scope here.
        setTabProperties("", "data:x", "test-id");
        restoreTabProperties("test-id");

        expect(document.head.innerHTML).toBe(before);
    });

    // C1: a page we never touched (no data-tabify link present) must come out
    // of restoreTabProperties byte-for-byte unchanged — the sweeps call this
    // on every open tab, including ones we never customized.
    describe("on a page our link was never added to", () => {
        it("does not mutate a page that already has its own icon link", () => {
            const original = document.createElement("link");
            original.rel = "icon";
            original.href = "https://example.com/real-favicon.ico";
            document.head.appendChild(original);
            const before = document.head.innerHTML;

            const result = restoreTabProperties("test-id");

            expect(result).toBe(false);
            expect(document.head.innerHTML).toBe(before);
        });

        it("does not add a cache-buster link to a page with no icon at all", () => {
            const before = document.head.innerHTML;

            const result = restoreTabProperties("test-id");

            expect(result).toBe(false);
            expect(document.head.innerHTML).toBe(before);
        });
    });
});
