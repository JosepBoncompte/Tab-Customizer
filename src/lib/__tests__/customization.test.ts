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

// Regression guard for the customization_applied analytics event: it must
// only ever carry presence booleans, never the raw emoji/title content a
// user typed. A one-character regression (e.g. `hasEmoji: emoji`) must fail
// these, rather than only being caught by inspection at the App.tsx call site.
describe("customizationAppliedProps", () => {
    it("returns strictly booleans, not the raw emoji/title values", () => {
        const emoji = "🔥";
        const title = "Secret Project Codename";
        const props = customizationAppliedProps(emoji, title, "url");

        expect(typeof props.hasEmoji).toBe("boolean");
        expect(typeof props.hasTitle).toBe("boolean");
        expect(props.hasEmoji).not.toBe(emoji);
        expect(props.hasTitle).not.toBe(title);
        expect(props.hasEmoji).toBe(true);
        expect(props.hasTitle).toBe(true);
    });

    it("is false for both when emoji/title are empty", () => {
        expect(customizationAppliedProps("", "", "tab")).toEqual({
            hasEmoji: false,
            hasTitle: false,
            scope: "tab",
        });
    });

    it("returns exactly the three allowed keys", () => {
        const props = customizationAppliedProps("🔥", "Title", "site");
        expect(Object.keys(props).sort()).toEqual(
            ["hasEmoji", "hasTitle", "scope"].sort()
        );
    });

    it("never contains the emoji or title content anywhere in the result", () => {
        const emoji = "🦄";
        const title = "My Super Secret Tab Title";
        const serialized = JSON.stringify(
            customizationAppliedProps(emoji, title, "tab")
        );
        expect(serialized).not.toContain(emoji);
        expect(serialized).not.toContain(title);
    });

    it("passes scope through unchanged", () => {
        expect(customizationAppliedProps("", "", "site").scope).toBe("site");
    });
});
