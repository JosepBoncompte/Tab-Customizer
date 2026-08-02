import { beforeEach, describe, expect, it } from "vitest";
import { restoreTabProperties, setTabProperties } from "../favicon";

function iconLinks(): HTMLLinkElement[] {
    return Array.from(document.head.querySelectorAll("link")).filter((l) =>
        (l.getAttribute("rel") || "").toLowerCase().includes("icon")
    );
}

beforeEach(() => {
    document.head.innerHTML = "";
    document.title = "";
});

describe("setTabProperties", () => {
    it("adds exactly one identified link, last among icon links, without touching the page's own icon", () => {
        const original = document.createElement("link");
        original.rel = "icon";
        original.href = "https://example.com/real-favicon.ico";
        document.head.appendChild(original);

        setTabProperties("Title", "data:x", "test-id");

        expect(document.title).toBe("Title");

        const links = iconLinks();
        expect(links).toHaveLength(2);
        expect(links[links.length - 1].id).toBe("test-id");
        expect(links[0]).toBe(original);
        expect(original.href).toBe("https://example.com/real-favicon.ico");

        const ours = document.getElementById(
            "test-id"
        ) as HTMLLinkElement | null;
        expect(ours).not.toBeNull();
        expect(ours!.href).toBe("data:x");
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
        const original = document.createElement("link");
        original.rel = "icon";
        original.href = "https://example.com/real-favicon.ico";
        document.head.appendChild(original);

        setTabProperties("Title", "data:x", "test-id");
        restoreTabProperties("test-id");

        const links = iconLinks();
        expect(links).toHaveLength(1);
        expect(links[0]).toBe(original);
        expect(links[0].href).toBe("https://example.com/real-favicon.ico");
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
