import { describe, expect, it } from "vitest";
import {
    EMPTY_CUSTOMIZATION,
    customizationAppliedProps,
    isCustomized,
    sameCustomization,
} from "../customization";

describe("sameCustomization", () => {
    it("is true for identical values", () => {
        expect(
            sameCustomization(
                { emoji: "🔥", title: "Work", scope: "tab" },
                { emoji: "🔥", title: "Work", scope: "tab" }
            )
        ).toBe(true);
    });

    it("is false when emoji differs", () => {
        const base = { emoji: "🔥", title: "Work", scope: "tab" as const };
        expect(sameCustomization(base, { ...base, emoji: "🎉" })).toBe(false);
    });

    it("is false when title differs", () => {
        const base = { emoji: "🔥", title: "Work", scope: "tab" as const };
        expect(sameCustomization(base, { ...base, title: "Play" })).toBe(false);
    });

    it("is false when scope differs", () => {
        const base = { emoji: "🔥", title: "Work", scope: "tab" as const };
        expect(sameCustomization(base, { ...base, scope: "url" })).toBe(false);
    });

    it("compares the url pattern only for the url scope", () => {
        const base = {
            emoji: "🔥",
            title: "Work",
            scope: "url" as const,
            urlPattern: "https://a.com/docs/*",
        };
        expect(sameCustomization(base, { ...base })).toBe(true);
        expect(
            sameCustomization(base, { ...base, urlPattern: "https://a.com/*" })
        ).toBe(false);
        expect(
            sameCustomization(
                { emoji: "🔥", title: "Work", scope: "tab", urlPattern: "a" },
                { emoji: "🔥", title: "Work", scope: "tab", urlPattern: "b" }
            )
        ).toBe(true);
    });

    // Transitions 1/7/9 rely on structural (not identity) equality here — a
    // freshly built empty object must still match the shared constant.
    it("is true comparing EMPTY_CUSTOMIZATION against an equal plain object", () => {
        expect(
            sameCustomization(EMPTY_CUSTOMIZATION, {
                emoji: "",
                title: "",
                scope: "tab",
            })
        ).toBe(true);
    });
});

describe("isCustomized", () => {
    it("is false for the empty state", () => {
        expect(isCustomized(EMPTY_CUSTOMIZATION)).toBe(false);
    });

    it("is true when only emoji is set", () => {
        expect(isCustomized({ emoji: "🔥", title: "", scope: "tab" })).toBe(
            true
        );
    });

    it("is true when only title is set", () => {
        expect(isCustomized({ emoji: "", title: "Work", scope: "site" })).toBe(
            true
        );
    });

    it("is false when only scope is non-default", () => {
        expect(isCustomized({ emoji: "", title: "", scope: "site" })).toBe(
            false
        );
    });

    // Pins current behavior: a whitespace-only title is truthy, so it counts
    // as content here — matching submit's `!title` check in App.tsx, which is
    // not itself unit-testable without a React harness.
    it("is true for a whitespace-only title", () => {
        expect(isCustomized({ emoji: "", title: " ", scope: "tab" })).toBe(
            true
        );
    });
});

// Regression guard for the customization_applied analytics event. The rule it
// pins is deliberately asymmetric: the icon IS reported (a single grapheme from
// a fixed palette can't carry prose), while the title's TEXT must never appear
// anywhere in the payload — only its shape, plus our own canonical preset label.
// A one-character regression (e.g. adding `title` to the payload) must fail
// these rather than be caught only by inspection at the call site.
describe("customizationAppliedProps", () => {
    const matchPreset = (title: string) =>
        title.trim().toLowerCase() === "docs" ? { title: "Docs" } : undefined;

    it("never contains the title text anywhere in the payload", () => {
        const title = "My Super Secret Tab Title";
        const serialized = JSON.stringify(
            customizationAppliedProps("🦄", title, "tab", matchPreset)
        );
        expect(serialized).not.toContain(title);
        expect(serialized).not.toContain("Secret");
    });

    it("reports the icon, deliberately", () => {
        const props = customizationAppliedProps("🔥", "", "tab", matchPreset);
        expect(props.emoji).toBe("🔥");
    });

    it("reports our canonical preset label, not the user's casing", () => {
        const props = customizationAppliedProps(
            "",
            "  dOcS ",
            "url",
            matchPreset
        );
        expect(props.titleKind).toBe("preset");
        expect(props.preset).toBe("Docs");
    });

    it("classifies a non-preset title as custom and reports no label", () => {
        const props = customizationAppliedProps(
            "",
            "Client ACME renewal",
            "url",
            matchPreset
        );
        expect(props.titleKind).toBe("custom");
        expect(props.preset).toBe("");
    });

    it("classifies an absent title as empty", () => {
        const props = customizationAppliedProps("🔥", "", "tab", matchPreset);
        expect(props.titleKind).toBe("empty");
        expect(props.titleLength).toBe("0");
    });

    it("buckets title length instead of reporting it exactly", () => {
        const bucket = (title: string) =>
            customizationAppliedProps("", title, "tab", matchPreset)
                .titleLength;
        expect(bucket("")).toBe("0");
        expect(bucket("abc")).toBe("1-5");
        expect(bucket("abcdef")).toBe("6-12");
        expect(bucket("a".repeat(20))).toBe("13-30");
        expect(bucket("a".repeat(60))).toBe("31+");
    });

    it("keeps presence booleans strictly boolean", () => {
        const props = customizationAppliedProps(
            "🔥",
            "Work",
            "url",
            matchPreset
        );
        expect(typeof props.hasEmoji).toBe("boolean");
        expect(typeof props.hasTitle).toBe("boolean");
        expect(props.hasTitle).not.toBe("Work");
    });

    it("returns exactly the allowed keys", () => {
        const props = customizationAppliedProps(
            "🔥",
            "Docs",
            "site",
            matchPreset
        );
        expect(Object.keys(props).sort()).toEqual(
            [
                "emoji",
                "hasEmoji",
                "hasTitle",
                "preset",
                "scope",
                "titleKind",
                "titleLength",
            ].sort()
        );
    });

    it("passes scope through unchanged", () => {
        expect(
            customizationAppliedProps("", "", "site", matchPreset).scope
        ).toBe("site");
    });
});
