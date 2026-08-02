import { describe, expect, it } from "vitest";
import {
    EMPTY_CUSTOMIZATION,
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
