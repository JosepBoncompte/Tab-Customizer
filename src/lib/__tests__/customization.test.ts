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
});
