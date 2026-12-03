/**
 * `physics/spring/css/keyframes.ts` — a spring sampled into keyframes at a
 * tolerance the caller sets, for a player that runs them itself (WAAPI
 * `element.animate`, a CSS `@keyframes` rule): no script runs per frame, and
 * the keyframes need no `linear()` easing.
 *
 * The knots are placed adaptively on the closed-form kernel (`../solver/solver`)
 * — long segments where the curve is near-linear, short ones where it bends —
 * and the span is the spring's own settle time (`../solver/settle`). No second
 * spring implementation.
 *
 * value.js-free (LIGHT) — plain Math.
 */
import { decayEnvelope, lastExit } from "../solver/settle";
import {
    prepareDampedHarmonic,
    solvePreparedDampedHarmonic,
} from "../solver/solver";
import { defaultSpringOptions } from "../types";
import type { SpringProgressOptions } from "../types";

/**
 * Options for {@link springKeyframes}: the spring config `SpringProgress`
 * takes (`response`, `dampingFraction`, the start `initial` /
 * `initialVelocity` and the rest envelope, with the same defaults), plus the
 * `target` and the `tolerance`. `respectReducedMotion` is not an input: the
 * sampler is pure, and reduced motion is the caller's to apply.
 */
export interface SpringKeyframesOptions
    extends Partial<Omit<SpringProgressOptions, "respectReducedMotion">> {
    /** The value the spring travels to and rests at. */
    target: number;
    /**
     * The most, in value units, the piecewise-linear keyframes may stray from
     * the true spring curve at any time in the span. Finite and > 0. Looser
     * means fewer keyframes.
     */
    tolerance: number;
}

/** A spring's position and velocity (units/s) at one moment. */
export interface SpringState {
    value: number;
    velocity: number;
}

/** The keyframes {@link springKeyframes} returns, and the spring behind them. */
export interface SpringKeyframes {
    /** Keyframe offsets in `[0, 1]`, strictly increasing: `0` first, `1` last. */
    readonly offsets: readonly number[];
    /** The spring's position at each offset: `initial` first, `target` last. */
    readonly values: readonly number[];
    /**
     * Seconds the keyframes span (offset `1`): the spring's settle time. Play
     * them over `duration * 1000` ms with linear interpolation between frames.
     */
    readonly duration: number;
    /**
     * The spring's position and velocity `t` seconds after the start, from the
     * closed form: `(initial, initialVelocity)` at `t ≤ 0`, at rest
     * `(target, 0)` from `duration` on. Seed a retarget from it and the body
     * carries on from where it is, at the speed it has.
     */
    at(t: number): SpringState;
}

/** Equal intervals each candidate segment is checked over (17 points, ends included). */
const CHECK_POINTS = 16;
/** Bisection steps that place each knot (to 1/1024 of its segment). */
const BISECTIONS = 10;
/** The shortest segment, as a fraction of the span. */
const MIN_STEP = 2 ** -30;
/** The most keyframes one spring may take; one that needs more throws. */
const MAX_KEYFRAMES = 10_000;

/**
 * Sample a spring from `initial` (moving at `initialVelocity` units/s) to
 * `target` into keyframes whose straight segments stay within `tolerance` of
 * the true curve, plus the duration they span and the spring's state at any
 * time. Feed them to `element.animate()` (linear between frames, the WAAPI
 * default) and the browser plays the spring, overshoot and all, with no script
 * per frame and no `linear()` easing.
 *
 * Knots sit on the curve, placed adaptively: each segment is the longest that
 * keeps the chord within `tolerance`, so a near-linear stretch takes few knots
 * and a bend takes many. The bound holds between samples too: each segment is
 * checked at 17 points plus a bound on the spring's acceleration between them,
 * from the closed form's decay envelope.
 *
 * The span is the spring's settle time (`settleTime`'s last exit) for its rest
 * envelope, `settleThreshold` on position (narrowed to `tolerance / 2` when that
 * is tighter, so the pinned last keyframe is inside the tolerance too) and
 * `velocitySettleThreshold` on velocity, both absolute, in value units.
 *
 * @throws RangeError on a non-finite input, a `response`, `tolerance` or
 *   `settleThreshold` that is not > 0, a negative `dampingFraction`, a spring
 *   that never settles (undamped, or damped past floating-point range), or a
 *   spring that needs more than 10 000 keyframes to stay within the tolerance
 *   (a tolerance very small beside the travel, or a spring that rings for
 *   many cycles).
 *
 * @example
 * const kf = springKeyframes({
 *     response: 0.4, dampingFraction: 0.8,
 *     initial: 0, initialVelocity: 900, target: 240, tolerance: 0.25,
 * });
 * element.animate(
 *     kf.offsets.map((offset, i) => ({ offset, transform: `translateX(${kf.values[i]}px)` })),
 *     { duration: kf.duration * 1000, fill: "forwards" },
 * );
 */
export function springKeyframes(opts: SpringKeyframesOptions): SpringKeyframes {
    const response = opts.response ?? defaultSpringOptions.response;
    const zeta = opts.dampingFraction ?? defaultSpringOptions.dampingFraction;
    const initial = opts.initial ?? defaultSpringOptions.initial;
    const v0 = opts.initialVelocity ?? defaultSpringOptions.initialVelocity;
    const settleThreshold =
        opts.settleThreshold ?? defaultSpringOptions.settleThreshold;
    const epsV =
        opts.velocitySettleThreshold ??
        defaultSpringOptions.velocitySettleThreshold;
    const { target, tolerance } = opts;

    const fail = (what: string, value: number): never => {
        throw new RangeError(`springKeyframes: ${what}; got ${value}.`);
    };
    if (!(response > 0) || !Number.isFinite(response))
        fail("response must be finite and > 0", response);
    if (!(zeta >= 0) || !Number.isFinite(zeta))
        fail("dampingFraction must be finite and >= 0", zeta);
    if (!(tolerance > 0) || !Number.isFinite(tolerance))
        fail("tolerance must be finite and > 0", tolerance);
    if (!(settleThreshold > 0) || !Number.isFinite(settleThreshold))
        fail("settleThreshold must be finite and > 0", settleThreshold);
    if (!(epsV > 0))
        fail("velocitySettleThreshold must be > 0 (Infinity allowed)", epsV);
    if (!Number.isFinite(initial)) fail("initial must be finite", initial);
    if (!Number.isFinite(target)) fail("target must be finite", target);
    if (!Number.isFinite(v0)) fail("initialVelocity must be finite", v0);

    // The trajectory relative to the rest, as `SpringProgress` solves it.
    const x0 = initial - target;
    const omega = (2 * Math.PI) / response;
    const omegaD = zeta < 1 ? omega * Math.sqrt(1 - zeta * zeta) : 0;
    const out = { x: 0, v: 0 };
    const solve = (t: number): { x: number; v: number } =>
        solvePreparedDampedHarmonic(
            x0,
            v0,
            prepareDampedHarmonic(omega, zeta, omegaD, t),
            out,
        );
    const pos = (t: number): number => target + solve(t).x;

    const duration = lastExit(
        x0,
        v0,
        response,
        zeta,
        Math.min(settleThreshold, tolerance / 2),
        epsV,
    );
    if (duration === Infinity) {
        throw new RangeError(
            zeta === 0
                ? "springKeyframes: an undamped spring never settles."
                : "springKeyframes: this spring never settles in floating-point arithmetic " +
                      "(damped so hard its slow root rounds to 0).",
        );
    }

    const at = (t: number): SpringState => {
        if (Number.isNaN(t)) fail("at(t) needs a number", t);
        if (t <= 0) return { value: initial, velocity: v0 };
        if (t >= duration) return { value: target, velocity: 0 };
        const s = solve(t);
        return { value: target + s.x, velocity: s.v };
    };

    if (duration === 0) {
        return { offsets: [0, 1], values: [initial, target], duration, at };
    }

    // ── Adaptive knots: from each knot, the longest chord within tolerance. ──
    const env = decayEnvelope(x0, v0, omega, zeta, omegaD);
    const accelBound = (a: number, w: number): number => {
        const [sx, sv] = env.supBound(a, w);
        return omega * omega * sx + 2 * zeta * omega * sv;
    };
    // The chord (a, ya) → (b, yb) against the curve: the largest miss at the
    // check points, plus how far the curve can bend between two of them
    // (spacing d: at most d²/8 · sup|x''|). Within tolerance ⇒ the whole
    // segment is.
    const fits = (a: number, ya: number, b: number, yb: number): boolean => {
        const d = (b - a) / CHECK_POINTS;
        let miss = 0;
        for (let j = 0; j <= CHECK_POINTS; j++) {
            const t = j === CHECK_POINTS ? b : a + j * d;
            const chord = ya + ((yb - ya) * j) / CHECK_POINTS;
            miss = Math.max(miss, Math.abs(pos(t) - chord));
        }
        return miss + ((d * d) / 8) * accelBound(a, b - a) <= tolerance;
    };

    const times: number[] = [0];
    const values: number[] = [initial];
    const minStep = duration * MIN_STEP;
    let a = 0;
    let ya = initial;
    let step = duration / 16; // the first guess; each knot starts from the last step
    for (;;) {
        const rest = duration - a;
        // A step that reaches the end lands on the target exactly.
        const fitsStep = (s: number): boolean =>
            s >= rest ? fits(a, ya, duration, target) : fits(a, ya, a + s, pos(a + s));

        let lo: number; // a step that fits
        let hi: number; // a longer one that does not
        let s = Math.min(step, rest);
        if (fitsStep(s)) {
            lo = s;
            hi = rest;
            while (lo < rest) {
                s = Math.min(2 * lo, rest);
                if (!fitsStep(s)) {
                    hi = s;
                    break;
                }
                lo = s;
            }
            if (lo >= rest) {
                times.push(duration);
                values.push(target);
                break;
            }
        } else {
            for (;;) {
                hi = s;
                s /= 2;
                if (s < minStep) {
                    throw new RangeError(
                        `springKeyframes: tolerance ${tolerance} is below what floating point ` +
                            "resolves for this spring.",
                    );
                }
                if (fitsStep(s)) break;
            }
            lo = s;
        }
        for (let k = 0; k < BISECTIONS; k++) {
            const mid = (lo + hi) / 2;
            if (fitsStep(mid)) lo = mid;
            else hi = mid;
        }
        if (!(a + lo < duration)) {
            // Rounded onto the end: land on the target (keeps offsets strictly increasing).
            times.push(duration);
            values.push(target);
            break;
        }
        a += lo;
        ya = pos(a);
        times.push(a);
        values.push(ya);
        step = lo;
        if (times.length > MAX_KEYFRAMES) {
            throw new RangeError(
                `springKeyframes: this spring needs more than ${MAX_KEYFRAMES} keyframes ` +
                    `to stay within tolerance ${tolerance} over its ` +
                    `${Number(duration.toPrecision(3))} s span.`,
            );
        }
    }

    const offsets = times.map((t) => t / duration);
    offsets[offsets.length - 1] = 1;
    return { offsets, values, duration, at };
}
