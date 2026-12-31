/**
 * The first painted frame of a driven stepper is its start (owner, FORTY-SIXTH
 * A-detail: "every dock's first step comes from the spring loop's fixed
 * 16.7 ms first frame ... at 120 Hz it paints 8 ms ahead with no ease-in and
 * catches up in one step after a long first frame. Make the first painted
 * frame the spring's start (first step 0) and run the clock from there").
 *
 * `RAFPlayback.drive` stepped its first frame by a nominal 16.667 ms, before
 * any time had passed: the spring left its rest a sixtieth of a second ahead
 * of the clock in the very frame it was asked to move, on a display of any
 * rate. Its first step is now 0 (the frame paints the start), and every later
 * step is the time between the frames that drew them.
 */
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { RAFPlayback, type Tickable } from "../../src/animation/physics/playback";
import { SpringProgress } from "../../src/animation/physics/spring/progress";

describe("drive: the first painted frame is the stepper's start", () => {
    let pending: Array<(now: number) => void>;
    let realRAF: typeof globalThis.requestAnimationFrame;
    let realCAF: typeof globalThis.cancelAnimationFrame;

    beforeEach(() => {
        pending = [];
        realRAF = globalThis.requestAnimationFrame;
        realCAF = globalThis.cancelAnimationFrame;
        let id = 0;
        globalThis.requestAnimationFrame = ((cb: (now: number) => void) => {
            pending.push(cb);
            return ++id;
        }) as typeof globalThis.requestAnimationFrame;
        globalThis.cancelAnimationFrame = (() => {}) as typeof globalThis.cancelAnimationFrame;
    });
    afterEach(() => {
        globalThis.requestAnimationFrame = realRAF;
        globalThis.cancelAnimationFrame = realCAF;
    });

    /** Run the pending frames at these timestamps (ms), one each. */
    const paint = (times: number[]) => {
        for (const t of times) {
            const cb = pending.shift();
            if (!cb) return;
            cb(t);
        }
    };

    it("steps 0 on the first frame, then the time between frames, at 120 Hz", () => {
        const dts: number[] = [];
        const stepper: Tickable = {
            tickDt: (dt) => {
                dts.push(dt);
                return 0;
            },
            settled: false,
        };
        new RAFPlayback().drive(stepper);
        paint([1000, 1008.333, 1016.667, 1025]);
        expect(dts[0]).toBe(0);
        expect(dts.slice(1).map((d) => Math.round(d * 1000) / 1000)).toEqual([8.333, 8.334, 8.333]);
    });

    it("a spring paints its start in its first frame, and moves by the clock from there", () => {
        const spring = new SpringProgress({ response: 0.3, dampingFraction: 0.86 });
        const seen: number[] = [];
        spring.target = 1;
        spring.play((v: number) => seen.push(v));
        // A long first frame (the page's own work landed in it), then 120 Hz.
        paint([2000, 2120, 2128.333]);
        expect(seen[0], "the first painted frame").toBe(0);
        // The second frame is the spring one step on: the 120 ms frame held to
        // one 30 Hz frame (drive-step-bound.test.ts), never that step plus a
        // nominal 16.667 ms first frame.
        const at = (ms: number) => {
            const probe = new SpringProgress({ response: 0.3, dampingFraction: 0.86 });
            probe.target = 1;
            return probe.tickDt(ms);
        };
        expect(seen[1]).toBeCloseTo(at(1000 / 30), 9);
        expect(seen[1]).not.toBeCloseTo(at(16.667 + 1000 / 30), 3);
    });
});
