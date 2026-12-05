/**
 * A long frame never lands as one large step.
 *
 * `RAFPlayback.drive` stepped each frame by the whole time since the frame
 * before, so a long task or a tab coming back moved every driven stepper
 * (`SpringProgress.play()`, `SmoothProgress.play()`, a `Draggable` fling) by
 * that whole time in one frame: a spring 500 ms from rest jumped there. The
 * step is now held to one 30 Hz frame (33.3 ms), with nothing carried from
 * frame to frame, so a page that paints at 30 Hz or faster keeps the wall
 * clock and a lone long frame moves the motion 33.3 ms.
 */
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { RAFPlayback, type Tickable } from "../../src/animation/physics/playback";
import { SpringProgress } from "../../src/animation/physics/spring/progress";

describe("drive: one frame steps at most one 30 Hz frame", () => {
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

    const recorder = () => {
        const dts: number[] = [];
        const stepper: Tickable = {
            tickDt: (dt) => {
                dts.push(dt);
                return 0;
            },
            settled: false,
        };
        return { dts, stepper };
    };

    it("a 500 ms frame steps 33.3 ms; frames up to 30 Hz step the clock", () => {
        const { dts, stepper } = recorder();
        new RAFPlayback().drive(stepper);
        // 120 Hz, a 500 ms frame, 120 Hz again, then a 30 Hz frame.
        paint([1000, 1008.333, 1508.333, 1516.667, 1550]);
        expect(dts[0]).toBe(0);
        expect(dts[1]).toBeCloseTo(8.333, 9);
        expect(dts[2]).toBeCloseTo(1000 / 30, 9);
        expect(dts[3], "nothing carried from the long frame").toBeCloseTo(8.334, 9);
        expect(dts[4], "a 30 Hz frame keeps the wall clock").toBeCloseTo(33.333, 9);
    });

    it("a spring mid-flight moves 33.3 ms across a long frame instead of jumping to rest", () => {
        const options = { response: 0.3, dampingFraction: 0.86 };
        const spring = new SpringProgress(options);
        const seen: number[] = [];
        spring.target = 100;
        spring.play((v: number) => seen.push(v));
        // Two 60 Hz frames, then a 600 ms stall (a long task, or a hidden tab).
        paint([3000, 3016.667, 3033.333, 3633.333]);
        const probe = new SpringProgress(options);
        probe.target = 100;
        probe.tickDt(16.667);
        probe.tickDt(16.666);
        const expected = probe.tickDt(1000 / 30);
        expect(seen[3]).toBeCloseTo(expected, 9);
        expect(spring.settled).toBe(false);
        expect(seen[3]).toBeLessThan(90);
    });
});
