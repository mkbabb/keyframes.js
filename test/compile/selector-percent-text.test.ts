/**
 * The keyframe-selector serializer writes a stop as it was written. A stop is
 * stored as a fraction, and `0.07 * 100` is `7.000000000000001` in binary
 * floating point: the editor's buffer and the demo's timeline printed
 * `7.000000000000001%` for an authored `7%` (and `60.099999999999994%` for a
 * stop dragged to 60.1). Born red.
 */
import { describe, expect, it } from "vitest";
import { serializeSelector } from "../../src/animation";

describe("serializeSelector writes the percent that was authored", () => {
    it.each([
        [0.07, "7%"],
        [0.601, "60.1%"],
        [0.29, "29%"],
        [0.125, "12.5%"],
        [0, "0%"],
        [1, "100%"],
    ])("%s → %s", (value, text) => {
        expect(serializeSelector({ kind: "percent", value })).toBe(text);
    });

    it("a named phase's offset too", () => {
        expect(serializeSelector({ kind: "named", name: "entry", offset: 0.07 })).toBe("entry 7%");
        expect(serializeSelector({ kind: "named", name: "exit" })).toBe("exit");
    });
});
