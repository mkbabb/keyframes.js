/**
 * `SpringProgress.seat(value, velocity)`: take over a run without a stall.
 *
 * A spring already follows a moving target: `play(onFrame)` owns the frame
 * loop, and each `target` change re-seats the closed form from the current
 * position and velocity. What it lacked was a way to seat a run another
 * driver had (or change a run's speed mid-flight) without stopping that loop.
 * `reset(x, v)` stops it, and the frame that re-arms it paints the start, so
 * the spring stood still for a frame at full speed. `seat` re-seats in place:
 * the target stays, the loop keeps running, and the next frame steps on.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SpringProgress } from "../../src/animation/physics/spring/progress";

const OPTIONS = { response: 0.3, dampingFraction: 0.86 };

describe("SpringProgress.seat", () => {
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

    /** Where a spring seated at (x, v) toward `target` stands after `ms`. */
    const after = (x: number, v: number, target: number, ms: number) => {
        const probe = new SpringProgress(OPTIONS);
        probe.reset(x, v);
        probe.target = target;
        return probe.tickDt(ms);
    };

    it("a playing spring seated mid-flight steps on from the seat in its next frame", () => {
        const spring = new SpringProgress(OPTIONS);
        const seen: number[] = [];
        const heard: Array<[number, number]> = [];
        spring.target = 100;
        spring.play((value) => seen.push(value));
        spring.subscribe((value, velocity) => heard.push([value, velocity]));
        paint([1000, 1016.667, 1033.333]);

        spring.seat(40, -500);
        expect(spring.value).toBe(40);
        expect(spring.velocity).toBe(-500);
        expect(spring.target).toBe(100);
        expect(spring.settled).toBe(false);
        expect(heard.at(-1), "subscribers hear the seat").toEqual([40, -500]);

        const before = seen.length;
        paint([1050]);
        expect(seen.length, "the loop kept running").toBe(before + 1);
        expect(seen.at(-1)).toBeCloseTo(after(40, -500, 100, 1050 - 1033.333), 9);
        // Still heading down at first, from the seat.
        expect(seen.at(-1)!).toBeLessThan(40);
    });

    it("a spring at rest with a play callback runs from the seat to rest on its target", () => {
        const spring = new SpringProgress({ ...OPTIONS, initial: 100 });
        const seen: number[] = [];
        spring.play((value) => seen.push(value));
        expect(spring.settled).toBe(true);

        spring.seat(100, 800);
        let t = 2000;
        for (let i = 0; i < 240 && !spring.settled; i++) paint([(t += 1000 / 60)]);
        expect(Math.max(...seen), "it left the target at the seat's speed").toBeGreaterThan(110);
        expect(spring.settled).toBe(true);
        expect(spring.value).toBe(100);
        expect(seen.at(-1)).toBe(100);
    });

    it("under an active reduced-motion query it lands on the target, as a target change does", () => {
        const real = Object.getOwnPropertyDescriptor(window, "matchMedia");
        Object.defineProperty(window, "matchMedia", {
            writable: true,
            configurable: true,
            value: vi.fn((query: string) => ({
                matches: query.includes("prefers-reduced-motion"),
                media: query,
                onchange: null,
                addListener: vi.fn(),
                removeListener: vi.fn(),
                addEventListener: vi.fn(),
                removeEventListener: vi.fn(),
                dispatchEvent: vi.fn(),
            })),
        });
        try {
            const spring = new SpringProgress({ ...OPTIONS, initial: 100, respectReducedMotion: true });
            const heard: number[] = [];
            spring.subscribe((value) => heard.push(value));
            spring.seat(40, -500);
            expect(spring.value).toBe(100);
            expect(spring.velocity).toBe(0);
            expect(spring.settled).toBe(true);
            expect(heard).toEqual([100]);
        } finally {
            if (real) Object.defineProperty(window, "matchMedia", real);
            else delete (window as { matchMedia?: unknown }).matchMedia;
        }
    });

    it("a disposed spring stays still: a later target write starts no loop", () => {
        const spring = new SpringProgress(OPTIONS);
        spring.play(() => {});
        spring.dispose();
        pending = [];
        spring.target = 5;
        expect(pending).toHaveLength(0);
    });
});
