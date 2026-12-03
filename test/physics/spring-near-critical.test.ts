/**
 * 6.6.1: a spring a rounding error off critical damping is sampled, and
 * settles, like the critical one.
 *
 * The decay envelope bounded ζ < 1 by the rotating amplitude hypot(A, B) with
 * B = (v0 + ζωx0) / ωd, and ζ > 1 by |A| e^{r1 t} + |B| e^{r2 t} with
 * A = (v0 − r2 x0) / (r1 − r2). Both grow without limit as ζ → 1 while the
 * curve tends to the ζ = 1 curve, so `springKeyframes` took hundreds to
 * thousands of keyframes (or threw past 10 000) and `settleTime` took seconds
 * for springs `durationToSpringOptions` hands out (`bounce: 1e-16` is
 * ζ = 0.9999999999999999).
 *
 *  1. Keyframe count, span and work near ζ = 1 match ζ = 1.
 *  2. `settleTime` near ζ = 1 returns within 50 ms and agrees with ζ = 1.
 *  3. The envelope still bounds the trajectory, and its sup over [t, t + w]
 *     the trajectory over the window, in every regime.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import {
    durationToSpringOptions,
    settleTime,
    springKeyframes,
} from "../../src/animation/physics/spring";
import { solveDampedHarmonic } from "../../src/animation/physics/spring/solver";
import { decayEnvelope } from "../../src/animation/physics/spring/solver/settle";
import type { SpringKeyframesOptions } from "../../src/animation/physics/spring";

/** ζ a few rounding errors either side of 1, and 1 itself last. */
const NEAR = [
    1 - 1e-11,
    1 - 1e-13,
    0.9999999999999999, // 1 − 2^-53, what bounce 1e-16 gives
    1.0000000000000002, // 1 + 2^-52
    1 + 1e-13,
    1 + 1e-11,
];

const LEGS: ReadonlyArray<Omit<SpringKeyframesOptions, "dampingFraction">> = [
    { response: 0.4, initial: 0, initialVelocity: 900, target: 240, tolerance: 0.25 },
    { response: 0.5, initial: 40, initialVelocity: 700, target: -60, tolerance: 0.05 },
    { response: 0.3, initial: 12, initialVelocity: -900, target: 12, tolerance: 0.01 },
];

/**
 * Closed-form evaluations (solves and envelope reads) while `fn` samples the
 * spring at `zeta`: the deterministic measure of its time. Each one reads
 * Math.exp once, or twice above ζ = 1 (e^{r1 t} and e^{r2 t}).
 */
function evaluations(zeta: number, fn: () => void): number {
    const spy = vi.spyOn(Math, "exp");
    try {
        fn();
        return spy.mock.calls.length / (zeta > 1 ? 2 : 1);
    } finally {
        spy.mockRestore();
    }
}

/** The fastest of `n` runs, in ms (the minimum is the least disturbed by load). */
function fastest(n: number, fn: () => void): number {
    let best = Infinity;
    for (let i = 0; i < n; i++) {
        const t0 = performance.now();
        fn();
        best = Math.min(best, performance.now() - t0);
    }
    return best;
}

/** The largest |played − true| over 64 points in each segment. */
function maxDeviation(o: SpringKeyframesOptions, zeta: number): number {
    const kf = springKeyframes({ ...o, dampingFraction: zeta });
    const omega = (2 * Math.PI) / o.response!;
    const omegaD = zeta < 1 ? omega * Math.sqrt(1 - zeta * zeta) : 0;
    const x0 = o.initial! - o.target;
    let worst = 0;
    for (let j = 1; j < kf.offsets.length; j++) {
        const a = kf.offsets[j - 1]! * kf.duration;
        const b = kf.offsets[j]! * kf.duration;
        for (let k = 0; k <= 64; k++) {
            const t = a + ((b - a) * k) / 64;
            const chord = kf.values[j - 1]! + ((kf.values[j]! - kf.values[j - 1]!) * k) / 64;
            const x = o.target + solveDampedHarmonic(x0, o.initialVelocity!, omega, zeta, omegaD, t).x;
            worst = Math.max(worst, Math.abs(chord - x));
        }
    }
    return worst;
}

afterEach(() => vi.restoreAllMocks());

describe("springKeyframes near critical damping", () => {
    for (const leg of LEGS) {
        const label = `${leg.initial} → ${leg.target} at ${leg.initialVelocity}/s, tolerance ${leg.tolerance}`;

        for (const zeta of NEAR) {
            it(`ζ = ${zeta}: the keyframes, span and work of ζ = 1 (${label})`, () => {
                const critical = springKeyframes({ ...leg, dampingFraction: 1 });
                const criticalWork = evaluations(1, () => springKeyframes({ ...leg, dampingFraction: 1 }));
                const kf = springKeyframes({ ...leg, dampingFraction: zeta });
                const n = kf.offsets.length;
                const ref = critical.offsets.length;
                expect(n).toBeLessThanOrEqual(Math.ceil(1.25 * ref));
                expect(n).toBeGreaterThanOrEqual(Math.floor(ref / 1.25));
                expect(kf.duration).toBeCloseTo(critical.duration, 6);
                const work = evaluations(zeta, () => springKeyframes({ ...leg, dampingFraction: zeta }));
                expect(work).toBeLessThanOrEqual(1.25 * criticalWork);
                expect(maxDeviation(leg, zeta)).toBeLessThanOrEqual(leg.tolerance);
            });
        }
    }

    it("bounce 1e-16 through durationToSpringOptions samples like bounce 0", () => {
        const near = durationToSpringOptions({ visualDuration: 0.4, bounce: 1e-16 });
        expect(near.dampingFraction).toBe(0.9999999999999999);
        const exact = durationToSpringOptions({ visualDuration: 0.4, bounce: 0 });
        const leg = { initial: 0, initialVelocity: 900, target: 240, tolerance: 0.25 };
        const a = springKeyframes({ ...near, ...leg });
        const b = springKeyframes({ ...exact, ...leg });
        expect(a.offsets.length).toBeLessThanOrEqual(Math.ceil(1.25 * b.offsets.length));
        expect(a.duration).toBeCloseTo(b.duration, 6);
    });
});

describe("settleTime near critical damping", () => {
    for (const v0 of [0, -3, 8]) {
        for (const epsV of [1e-3, Infinity]) {
            const opts = { response: 0.5, initialVelocity: v0, velocitySettleThreshold: epsV };
            it(`returns within 50 ms and agrees with ζ = 1 (v0 = ${v0}, εv = ${epsV})`, () => {
                const T1 = settleTime({ ...opts, dampingFraction: 1 });
                for (const zeta of NEAR) {
                    let T = NaN;
                    const ms = fastest(3, () => {
                        T = settleTime({ ...opts, dampingFraction: zeta });
                    });
                    expect(ms).toBeLessThan(50);
                    expect(T).toBeCloseTo(T1, 6);
                }
            });
        }
    }
});

describe("the decay envelope bounds the trajectory in every regime", () => {
    const ZETAS = [0, 0.02, 0.45, 0.86, 0.999, 1 - 1e-9, 1, 1 + 1e-9, 1.001, 1.6, 5, 40];
    const STARTS: Array<[number, number]> = [
        [-1, 0],
        [-1, 8],
        [-1, -3],
        [0, 5],
        [2.5, -40],
    ];
    const response = 0.5;
    const omega = (2 * Math.PI) / response;

    for (const zeta of ZETAS) {
        it(`ζ = ${zeta}`, () => {
            const omegaD = zeta < 1 ? omega * Math.sqrt(1 - zeta * zeta) : 0;
            const misses: string[] = [];
            for (const [x0, v0] of STARTS) {
                const env = decayEnvelope(x0, v0, omega, zeta, omegaD);
                const at = (t: number) => solveDampedHarmonic(x0, v0, omega, zeta, omegaD, t);
                // Rounding in the closed form, relative to the motion's scale.
                const slack = 1e-9 * (Math.abs(x0) + Math.abs(v0) / omega);
                const covers = (what: string, t: number, ex: number, ev: number, s: number): void => {
                    const q = at(s);
                    if (!(Math.abs(q.x) <= ex + slack && Math.abs(q.v) <= ev + slack * omega)) {
                        misses.push(`${what} (${x0}, ${v0}) t=${t} s=${s}: |x| ${q.x} vs ${ex}, |v| ${q.v} vs ${ev}`);
                    }
                };
                const h = response / 200;
                for (let i = 0; i <= 800; i++) {
                    const t = i * h;
                    const [ex, ev] = env.bound(t);
                    covers("bound", t, ex, ev, t);
                    // The sup over [t, t + w] covers every point in the window.
                    const [sx, sv] = env.supBound(t, 7 * h);
                    for (let k = 0; k <= 7; k++) covers("supBound", t, sx, sv, t + k * h);
                }
                // Past the onset the bound never rises.
                let prev = env.bound(env.onset);
                for (let i = 1; i <= 400; i++) {
                    const t = env.onset + i * h;
                    const cur = env.bound(t);
                    if (cur[0] > prev[0] || cur[1] > prev[1]) {
                        misses.push(`rises (${x0}, ${v0}) t=${t}: ${prev} → ${cur}`);
                    }
                    prev = cur;
                }
            }
            expect(misses).toEqual([]);
        });
    }
});
