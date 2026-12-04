import { describe, expect, it } from "vitest";
import {
    SpringProgress,
    settleTime,
    springKeyframes,
} from "../../src/animation/physics/spring";
import { solveDampedHarmonic } from "../../src/animation/physics/spring/solver";
import type {
    SpringKeyframes,
    SpringKeyframesOptions,
} from "../../src/animation/physics/spring";
import * as barrel from "../../src/animation/index";

/** The library's settle epsilon (SpringProgress / settleTime default). */
const SETTLE_EPS = 1e-3;

/** The true curve: the closed-form solver, absolute position + velocity. */
function truth(o: SpringKeyframesOptions, t: number): { x: number; v: number } {
    const response = o.response ?? 0.5;
    const zeta = o.dampingFraction ?? 0.86;
    const omega = (2 * Math.PI) / response;
    const omegaD = zeta < 1 ? omega * Math.sqrt(1 - zeta * zeta) : 0;
    const x0 = (o.initial ?? 0) - o.target;
    const s = solveDampedHarmonic(x0, o.initialVelocity ?? 0, omega, zeta, omegaD, t);
    return { x: o.target + s.x, v: s.v };
}

/** The keyframes as WAAPI plays them: linear between frames, held at the end. */
function played(kf: SpringKeyframes, t: number): number {
    const { offsets, values, duration } = kf;
    const u = t / duration;
    if (u <= 0) return values[0]!;
    if (u >= 1) return values[values.length - 1]!;
    let j = 1;
    while (offsets[j]! < u) j++;
    const ua = offsets[j - 1]!;
    const ub = offsets[j]!;
    return values[j - 1]! + ((values[j]! - values[j - 1]!) * (u - ua)) / (ub - ua);
}

/** The largest |played − true| over a dense grid plus 64 points per segment. */
function maxDeviation(o: SpringKeyframesOptions, kf: SpringKeyframes): number {
    const T = kf.duration;
    const ts: number[] = [];
    for (let i = 0; i <= 20_000; i++) ts.push((i / 20_000) * T);
    for (let j = 1; j < kf.offsets.length; j++) {
        const a = kf.offsets[j - 1]! * T;
        const b = kf.offsets[j]! * T;
        for (let k = 1; k < 64; k++) ts.push(a + ((b - a) * k) / 64);
    }
    let worst = 0;
    for (const t of ts) worst = Math.max(worst, Math.abs(played(kf, t) - truth(o, t).x));
    return worst;
}

const REGIMES = [
    { name: "underdamped", response: 0.5, dampingFraction: 0.45 },
    { name: "critically damped", response: 0.4, dampingFraction: 1 },
    { name: "overdamped", response: 0.3, dampingFraction: 1.6 },
] as const;

const LEGS = [
    { initial: 0, target: 100, initialVelocity: 0 },
    { initial: 0, target: 100, initialVelocity: 450 }, // already moving toward it
    { initial: 40, target: -60, initialVelocity: 700 }, // still moving away
    { initial: 12, target: 12, initialVelocity: -900 }, // released on its rest
] as const;

describe("springKeyframes — the curve to a set tolerance", () => {
    for (const regime of REGIMES) {
        for (const leg of LEGS) {
            const o: SpringKeyframesOptions = { ...regime, ...leg, tolerance: 0.05 };
            const label = `${regime.name}, ${leg.initial} → ${leg.target} at ${leg.initialVelocity}/s`;

            it(`never strays past the tolerance (${label})`, () => {
                const kf = springKeyframes(o);
                expect(maxDeviation(o, kf)).toBeLessThanOrEqual(o.tolerance);
            });

            it(`starts at the start and ends on the target (${label})`, () => {
                const kf = springKeyframes(o);
                expect(kf.values[0]).toBe(leg.initial);
                expect(kf.values[kf.values.length - 1]).toBe(leg.target);
                // The true curve at the end is the target within the settle
                // epsilon, and stays there after it.
                for (const k of [1, 1.25, 2, 4]) {
                    const t = kf.duration * k;
                    expect(Math.abs(truth(o, t).x - leg.target)).toBeLessThan(SETTLE_EPS);
                }
            });
        }

        it(`the sample count falls as the tolerance loosens (${regime.name})`, () => {
            const leg = LEGS[2];
            const counts = [1e-4, 1e-3, 1e-2, 1e-1, 1].map(
                (tolerance) => springKeyframes({ ...regime, ...leg, tolerance }).offsets.length,
            );
            for (let i = 1; i < counts.length; i++) {
                expect(counts[i]).toBeLessThan(counts[i - 1]!);
            }
        });
    }

    it("places knots by curvature: fewer than even steps need for the same tolerance", () => {
        const o: SpringKeyframesOptions = {
            response: 0.5,
            dampingFraction: 0.45,
            initial: 0,
            target: 100,
            initialVelocity: 300,
            tolerance: 0.1,
        };
        const kf = springKeyframes(o);
        // The fewest evenly spaced keyframes over the same span that meet it.
        const evenMeets = (n: number): boolean => {
            const offsets = Array.from({ length: n + 1 }, (_, i) => i / n);
            const values = offsets.map((u, i) =>
                i === n ? o.target : truth(o, u * kf.duration).x,
            );
            const even = { ...kf, offsets, values };
            return maxDeviation(o, even) <= o.tolerance;
        };
        let n = 2;
        while (!evenMeets(n)) n++;
        expect(kf.offsets.length).toBeLessThan(n + 1);
    });

    it("spans the spring's settle time for its rest envelope", () => {
        for (const regime of REGIMES) {
            const leg = LEGS[2];
            const kf = springKeyframes({ ...regime, ...leg, tolerance: 0.05 });
            // The leg normalised to 0 → 1 (travel D), its envelope scaled by D.
            const D = leg.target - leg.initial;
            const T = settleTime({
                ...regime,
                initialVelocity: leg.initialVelocity / D,
                settleThreshold: SETTLE_EPS / Math.abs(D),
                velocitySettleThreshold: SETTLE_EPS / Math.abs(D),
            });
            expect(kf.duration).toBeCloseTo(T, 9);
        }
    });

    it("a tolerance tighter than the settle envelope tightens the end", () => {
        const o = { ...REGIMES[0], ...LEGS[1], tolerance: 1e-4 };
        const kf = springKeyframes(o);
        expect(maxDeviation(o, kf)).toBeLessThanOrEqual(1e-4);
        // At most tolerance / 2 from the target (plus the rounding of target + x).
        expect(Math.abs(truth(o, kf.duration).x - o.target)).toBeLessThanOrEqual(1e-4 / 2 + 1e-12);
    });

    it("a position band alone (velocitySettleThreshold: Infinity) ends sooner, in tolerance", () => {
        const base = { ...REGIMES[0], ...LEGS[1], tolerance: 0.05, settleThreshold: 0.02 };
        const band = { ...base, velocitySettleThreshold: Infinity };
        const both = springKeyframes(base);
        const kf = springKeyframes(band);
        expect(kf.duration).toBeLessThan(both.duration);
        expect(maxDeviation(band, kf)).toBeLessThanOrEqual(band.tolerance);
        // From the end on, the spring stays inside the band.
        for (let k = 1; k <= 400; k++) {
            const t = kf.duration * (1 + k / 100);
            expect(Math.abs(truth(band, t).x - band.target)).toBeLessThan(band.settleThreshold);
        }
    });

    it("a spring at rest on its target is one jump of no length", () => {
        const kf = springKeyframes({ initial: 5, target: 5, tolerance: 0.1 });
        expect(kf.offsets).toEqual([0, 1]);
        expect(kf.values).toEqual([5, 5]);
        expect(kf.duration).toBe(0);
        expect(kf.at(1)).toEqual({ value: 5, velocity: 0 });
    });

    it("takes the SpringProgress defaults (response 0.5, ζ 0.86, initial 0, v 0)", () => {
        const a = springKeyframes({ target: 1, tolerance: 1e-3 });
        const b = springKeyframes({
            response: 0.5,
            dampingFraction: 0.86,
            initial: 0,
            initialVelocity: 0,
            settleThreshold: 1e-3,
            velocitySettleThreshold: 1e-3,
            target: 1,
            tolerance: 1e-3,
        });
        expect(a.offsets).toEqual(b.offsets);
        expect(a.values).toEqual(b.values);
        expect(a.duration).toBe(b.duration);
    });

    it("refuses what it cannot sample", () => {
        const ok = { response: 0.5, dampingFraction: 0.8, target: 1, tolerance: 0.01 };
        for (const bad of [
            { tolerance: 0 },
            { tolerance: -1 },
            { tolerance: Number.NaN },
            { tolerance: Infinity },
            { response: 0 },
            { dampingFraction: -0.1 },
            { target: Infinity },
            { initial: Number.NaN },
            { initialVelocity: Infinity },
            { settleThreshold: 0 },
            { velocitySettleThreshold: 0 },
            { dampingFraction: 0 }, // undamped: never settles
            { tolerance: 1e-300 }, // past what floating point resolves
        ]) {
            expect(() => springKeyframes({ ...ok, ...bad })).toThrow(RangeError);
        }
        expect(() => springKeyframes(ok).at(Number.NaN)).toThrow(RangeError);
    });

    it("says a spring that rings for many cycles needs more than the keyframe cap", () => {
        // ~2 400 cycles before it settles: far more than 10 000 keyframes at this tolerance.
        const ringing = { response: 0.5, dampingFraction: 0.0005, target: 1, tolerance: 1e-3 };
        expect(() => springKeyframes(ringing)).toThrow(
            /^springKeyframes: this spring needs more than 10000 keyframes to stay within tolerance 0\.001 over its \d[\d.e+]* s span\.$/,
        );
    });
});

describe("springKeyframes — the spring's state at any time", () => {
    for (const regime of REGIMES) {
        it(`at(t) is the solver's position and speed (${regime.name})`, () => {
            const leg = LEGS[2];
            const kf = springKeyframes({ ...regime, ...leg, tolerance: 0.05 });
            for (let i = 1; i < 40; i++) {
                const t = (i / 40) * kf.duration;
                // A live SpringProgress on the same leg, read at t (envelope off).
                const spring = new SpringProgress({
                    ...regime,
                    initial: leg.initial,
                    initialVelocity: leg.initialVelocity,
                    settleThreshold: 1e-300,
                    velocitySettleThreshold: 1e-300,
                });
                spring.target = leg.target;
                spring.tickToTime(t);
                const state = kf.at(t);
                expect(Math.abs(state.value - spring.value)).toBeLessThanOrEqual(1e-9);
                expect(Math.abs(state.velocity - spring.velocity)).toBeLessThanOrEqual(1e-9);
                spring.dispose();
            }
            expect(kf.at(0)).toEqual({ value: leg.initial, velocity: leg.initialVelocity });
            expect(kf.at(-1)).toEqual({ value: leg.initial, velocity: leg.initialVelocity });
            expect(kf.at(kf.duration)).toEqual({ value: leg.target, velocity: 0 });
            expect(kf.at(kf.duration * 3)).toEqual({ value: leg.target, velocity: 0 });
        });

        it(`a retarget from at(t) is C¹ at the seam (${regime.name})`, () => {
            const tolerance = 0.05;
            const first = { ...regime, initial: 0, target: 100, initialVelocity: 0, tolerance };
            const kf = springKeyframes(first);
            const seam = kf.duration * 0.3;
            const here = kf.at(seam);
            expect(Math.abs(here.velocity)).toBeGreaterThan(1); // mid-glide

            const second = {
                ...regime,
                initial: here.value,
                initialVelocity: here.velocity,
                target: -40,
                tolerance,
            };
            const next = springKeyframes(second);

            // Value: the new keyframes start where the body is.
            expect(next.values[0]).toBe(here.value);
            expect(next.at(0)).toEqual(here);
            // What was on screen at the seam is within tolerance of it.
            expect(Math.abs(played(kf, seam) - next.values[0]!)).toBeLessThanOrEqual(tolerance);

            // Slope: the curve leaves the seam at the speed it arrived with
            // (second-order one-sided differences of the positions alone).
            const h = 1e-5;
            const x = (k: SpringKeyframes, t: number): number => k.at(t).value;
            const before =
                (3 * x(kf, seam) - 4 * x(kf, seam - h) + x(kf, seam - 2 * h)) / (2 * h);
            const after = (-3 * x(next, 0) + 4 * x(next, h) - x(next, 2 * h)) / (2 * h);
            const scale = Math.max(1, Math.abs(here.velocity));
            expect(Math.abs(before - here.velocity) / scale).toBeLessThan(1e-4);
            expect(Math.abs(after - here.velocity) / scale).toBeLessThan(1e-4);
            expect(Math.abs(after - before) / scale).toBeLessThan(2e-4);

            // And the retargeted keyframes hold the tolerance in turn.
            expect(maxDeviation(second, next)).toBeLessThanOrEqual(tolerance);
        });
    }
});

describe("springKeyframes — WAAPI-shaped output", () => {
    /**
     * The checks `element.animate()` makes of a keyframe list with explicit
     * offsets (Web Animations §5.3.2, "process a keyframes argument"): each
     * offset a finite number in [0, 1], loosely sorted, or it throws.
     */
    function processKeyframes(frames: Array<{ offset: number; transform: string }>): void {
        let previous = -Infinity;
        for (const f of frames) {
            if (!Number.isFinite(f.offset) || f.offset < 0 || f.offset > 1) {
                throw new TypeError(`offset ${f.offset} outside [0, 1]`);
            }
            if (f.offset < previous) throw new TypeError("offsets not loosely sorted");
            previous = f.offset;
        }
    }

    for (const regime of REGIMES) {
        for (const leg of LEGS) {
            it(`offsets are in [0, 1] and strictly increasing (${regime.name}, v ${leg.initialVelocity})`, () => {
                for (const tolerance of [1e-3, 0.05, 2]) {
                    const kf = springKeyframes({ ...regime, ...leg, tolerance });
                    expect(kf.offsets.length).toBe(kf.values.length);
                    expect(kf.offsets.length).toBeGreaterThanOrEqual(2);
                    expect(kf.offsets[0]).toBe(0);
                    expect(kf.offsets[kf.offsets.length - 1]).toBe(1);
                    for (let i = 1; i < kf.offsets.length; i++) {
                        expect(kf.offsets[i]!).toBeGreaterThan(kf.offsets[i - 1]!);
                    }
                    for (const v of kf.values) expect(Number.isFinite(v)).toBe(true);
                    expect(Number.isFinite(kf.duration * 1000)).toBe(true);
                    expect(kf.duration).toBeGreaterThan(0);

                    const frames = kf.offsets.map((offset, i) => ({
                        offset,
                        transform: `translateX(${kf.values[i]}px)`,
                    }));
                    expect(() => processKeyframes(frames)).not.toThrow();
                }
            });
        }
    }

    it("is on the package entry", () => {
        expect(barrel.springKeyframes).toBe(springKeyframes);
    });
});
