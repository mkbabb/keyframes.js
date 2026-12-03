import { describe, expect, it } from "vitest";
import {
    requireKeyframeSelector,
    selectorPercent,
} from "../../../demo/utils/keyframeSelector";
import { serializeSelector } from "../../../src/animation";
import { parseAnimationCSS } from "../../../demo/components/instrument/keyframes/utils/parseAnimationCSS";
import { loadAnimationEngine } from "../../../src/animation";
import { stopsOf } from "../../../demo/components/instrument/timeline/composables/useChannelTimeline";
import {
    timingFunctionKind,
    timingFunctionState,
} from "../../../demo/utils/reference-data/animationDescriptions";

describe("Value4 editor boundary", () => {
    it("normalizes percent aliases and round-trips named selectors structurally", () => {
        expect(requireKeyframeSelector("from")).toEqual({
            kind: "percent",
            value: 0,
        });

        const named = requireKeyframeSelector("ENTRY 50%");
        expect(named).toEqual({ kind: "named", name: "entry", offset: 0.5 });
        expect(serializeSelector(named)).toBe("entry 50%");
        expect(selectorPercent(named)).toBe(12.5);
        expect(() => requireKeyframeSelector("125%")).toThrow(
            /invalid keyframe selector/i,
        );
    });

    it("lets the engine adapter parse a bare stop list even when a comment mentions @keyframes", async () => {
        const parsed = await parseAnimationCSS(`
            /* documentation mentions @keyframes without declaring one */
            from { opacity: 0; }
            to { opacity: 1; }
        `);

        expect([...parsed.keyframes.keys()]).toEqual(["0%", "100%"]);
    });

    it("keeps named selectors through the compile; the timeline places only the stops it can time", async () => {
        // The timeline reads the channel's own compiled frames (FIFTY-FOURTH C):
        // a named selector is kept structurally by the compile, and a stop with
        // no percent of its own is not drawn on a time track.
        const { CSSKeyframesAnimation } = await loadAnimationEngine();
        const animation = new CSSKeyframesAnimation({ duration: 1_000 } as never).fromString(`
            @keyframes reveal {
                entry 50% { opacity: 0; }
                exit 100% { opacity: 1; }
                50% { opacity: 0.5; }
            }
        `);
        expect(animation.templateFrames.map((frame) => frame.start)).toEqual(
            expect.arrayContaining([
                { kind: "named", name: "entry", offset: 0.5 },
                { kind: "named", name: "exit", offset: 1 },
                { kind: "percent", value: 0.5 },
            ]),
        );
        expect(stopsOf(animation).map((stop) => stop.selector)).toEqual(["50%"]);
        expect(
            selectorPercent(requireKeyframeSelector("entry 50%")),
            "the selector helpers still resolve a named phase",
        ).toBe(12.5);
    });

    it("classifies complete timing functions through Value and exposes invalid input", () => {
        expect(timingFunctionKind("steps(4, jump-end)")).toBe("steps");
        expect(timingFunctionKind("cubic-bezier(0.2, 0, 0.8, 1)")).toBe(
            "cubic-bezier",
        );
        expect(timingFunctionState("steps")).toEqual({
            status: "draft",
            kind: "steps",
        });
        expect(timingFunctionState("steps(")).toMatchObject({
            status: "invalid",
            source: "steps(",
        });
        expect(timingFunctionKind("steps(")).toBeUndefined();
        expect(timingFunctionState("ease-out-expo")).toEqual({
            status: "registry",
            kind: "ease-out-expo",
        });
    });
});
