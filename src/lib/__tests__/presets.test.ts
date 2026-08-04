import { describe, expect, it } from "vitest";
import { PRESETS, pickPreset } from "../presets";

describe("PRESETS", () => {
    // The bug these replaced: title and emoji were drawn from two independent
    // lists, so incoherent pairs like "Games 💼" were reachable. Pairing makes
    // that structurally impossible; this pins the pairing itself.
    it("pairs every title with an emoji", () => {
        for (const preset of PRESETS) {
            expect(preset.title.trim()).not.toBe("");
            expect(preset.emoji.trim()).not.toBe("");
        }
    });

    it("has no duplicate titles or emoji", () => {
        const titles = PRESETS.map((p) => p.title);
        const emoji = PRESETS.map((p) => p.emoji);
        expect(new Set(titles).size).toBe(titles.length);
        expect(new Set(emoji).size).toBe(emoji.length);
    });

    // Titles are rendered into a tab strip, which truncates hard.
    it("keeps titles short enough to survive a tab strip", () => {
        for (const preset of PRESETS) {
            expect(preset.title.length).toBeLessThanOrEqual(12);
        }
    });
});

describe("pickPreset", () => {
    it("maps the bottom of the range to the first preset", () => {
        expect(pickPreset(0)).toEqual(PRESETS[0]);
    });

    it("maps the top of the range to the last preset", () => {
        expect(pickPreset(0.999999)).toEqual(PRESETS[PRESETS.length - 1]);
    });

    it("never returns undefined for any value in [0, 1]", () => {
        for (let i = 0; i <= 100; i++) {
            expect(pickPreset(i / 100)).toBeDefined();
        }
    });

    it("clamps out-of-range input rather than returning undefined", () => {
        expect(pickPreset(1)).toEqual(PRESETS[PRESETS.length - 1]);
        expect(pickPreset(-1)).toEqual(PRESETS[0]);
    });

    it("can reach every preset", () => {
        const seen = new Set(
            Array.from(
                { length: PRESETS.length },
                (_, i) => pickPreset(i / PRESETS.length).title
            )
        );
        expect(seen.size).toBe(PRESETS.length);
    });
});
