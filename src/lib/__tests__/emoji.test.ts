import { describe, expect, it } from "vitest";
import { lastGrapheme } from "../emoji";

describe("lastGrapheme", () => {
    it("returns the last emoji of a string", () => {
        expect(lastGrapheme("abc🎉")).toBe("🎉");
    });

    it("keeps ZWJ sequences intact", () => {
        expect(lastGrapheme("a👨‍👩‍👧")).toBe("👨‍👩‍👧");
    });

    it("keeps flag sequences intact", () => {
        expect(lastGrapheme("🇪🇸")).toBe("🇪🇸");
    });

    it("returns empty string for empty input", () => {
        expect(lastGrapheme("")).toBe("");
    });

    it("returns empty string for whitespace-only input", () => {
        expect(lastGrapheme("   ")).toBe("");
    });
});
