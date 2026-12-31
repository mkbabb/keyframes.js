/**
 * waapi/densify.ts: where a multi-segment animation is baked into keyframes for
 * the compositor.
 *
 * WAAPI has one easing per effect, so a curve that starts over at every keyframe
 * is sent as extra keyframes under a `linear` effect. The stops go where the
 * curve bends and nowhere else, within a tolerance and a budget. They depend on
 * the easing alone, so each easing is worked out once however many animations,
 * segments and properties it moves.
 */
import { orFallback, parseTimingFunction } from "../compile/parse-facade";
import type { KeyframesAnimation } from "../engine";
import type { TimingFunction, Vars } from "../constants";
import type { CompiledAnimationFrame } from "../compile/frame";

/**
 * The TOTAL interior-stop budget per segment — a running CAP, NOT a recursion
 * depth (a depth-bounded recursion is exponential: 2^D stops at depth D). The
 * curvature-adaptive densify ({@link densifyInteriorTimes}) draws every interior
 * stop from ONE shared budget, so the emit is ALWAYS ≤ this cap on a segment — a
 * near-linear segment spends 0, a sharply-bending one approaches (and stops at)
 * the cap. 16 is double the retired fixed 8 (Q.WB4): a sharp bend may emit MORE
 * stops than the old uniform 8 (tightening the fill where it bent), while the
 * common case emits FAR fewer.
 */
export const WAAPI_MAX_SUBSEGMENT_STOPS = 16;

/**
 * The perceptual chord-to-curve tolerance — the fraction of a channel's FULL
 * value range within which the WAAPI piecewise-linear fill is treated as
 * matching the true rAF curve, so no interior stop is spent. 0.5% of the range
 * is a sub-pixel threshold on a typical animated sweep (a 200px range tolerates
 * a 1px chord gap), below visual perception. A channel is normalized by its OWN
 * full range, so a large-range and a small-range channel share ONE dimensionless
 * tolerance. The refinement spends an interior stop ONLY where the worst-channel
 * normalized error EXCEEDS this — dense where the curve bends, none where linear.
 */
export const WAAPI_CHORD_TOLERANCE = 0.005;

/**
 * A step easing's CSS twin (`steps(…)`, `step-start`, `step-end`). Its curve
 * jumps, and a chord can never converge on a jump: the bisection spends the
 * whole budget closing in on each cliff and still emits ramps (KFA-28 — the
 * typing dots' `steps(4, jump-none)` became 35 linear stops with 2 of 8 cliffs
 * left). The twin is exact, so such a segment is never baked.
 */
const isStepEasing = (css: string): boolean =>
    orFallback(parseTimingFunction(css), undefined)?.kind === "steps";

/** True when every emitted property can be faithfully baked as slots that lerp
 * (numbers, and colours in the space the browser fills in; see eligibility),
 * under an easing whose curve a chord can follow (no step easing). */
export const canDensifyWAAPISlots = <V extends Vars>(
    animation: KeyframesAnimation<V>,
): boolean => {
    const signatures = new Map<string, string>();
    const frames = animation.frames as CompiledAnimationFrame<V>[];
    let read: string | undefined; // segments share one easing: read it once
    for (const frame of frames) {
        const css = frame.timingFunction.css;
        if (css !== undefined && css !== read && isStepEasing(css)) return false;
        read = css;
        for (const [property, value] of Object.entries(frame.interpVars)) {
            if (value.slots.length === 0 ||
                value.slots.some((slot) => slot.kind !== "number" && slot.kind !== "color")) {
                return false;
            }
            // A slot index is a valid curvature channel only while it names the
            // same structural position in every segment for this property.
            const signature = JSON.stringify(value.template);
            const previous = signatures.get(property);
            if (previous !== undefined && previous !== signature) return false;
            signatures.set(property, signature);
        }
    }
    return true;
};

/** One active segment's eased progress across a stretch of the timeline. */
interface EasedSpan {
    readonly fn: TimingFunction;
    /** The segment's own progress at the stretch's start and stop. */
    readonly from: number;
    readonly to: number;
}

/**
 * The interior stops of one stretch, in the order they were found. Each is the
 * midpoint of two earlier points: 0 is the stretch's start, 1 its stop, `2 + n`
 * the nth stop. Kept as pairs so a replay on any stretch repeats the same
 * arithmetic on that stretch's own times.
 */
type Splits = readonly (readonly [number, number])[];

/**
 * The probe count whose extent fixes each channel's full value RANGE, the error
 * normalizer. The range is the channel's WHOLE swing across the stretch, so a
 * sub-pixel wiggle in a settled tail reads as a negligible fraction of it and
 * the budget goes to the genuine bend.
 */
const RANGE_SCAN_PROBES = 64;

/**
 * The flatness error is probed at the quarter points, not the midpoint: the
 * midpoint of a symmetric S-curve lies exactly on its chord, so a midpoint
 * probe reads the sharpest inflection as flat.
 */
const FLATNESS_PROBES = [0.25, 0.75] as const;

interface DensifyCandidate {
    readonly a: number;
    readonly b: number;
    /** Point indices of `a` and `b` (see {@link Splits}). */
    readonly ia: number;
    readonly ib: number;
    readonly atA: Float64Array;
    readonly atB: Float64Array;
    readonly error: number;
}

/**
 * Best-first bounded refinement of one stretch: while the budget lasts, the
 * piece with the largest chord-to-curve error is split at its midpoint. The
 * next stop always goes where the curve bends worst, so the fill is never
 * coarser than a uniform one of the same count; a piece within
 * {@link WAAPI_CHORD_TOLERANCE} is never split.
 *
 * Every slot of a segment is `from + (to - from) * eased`, and the error is a
 * fraction of the slot's own range, so all of a segment's slots share one
 * error: its easing's. The curve is therefore read off the easing alone, and
 * no value is interpolated or serialized to place a stop.
 */
function refine(spans: readonly EasedSpan[]): Splits {
    const sample = (x: number): Float64Array =>
        Float64Array.from(spans, ({ fn, from, to }) => fn(from + (to - from) * x));

    const low = new Float64Array(spans.length).fill(Infinity);
    const high = new Float64Array(spans.length).fill(-Infinity);
    for (let p = 0; p <= RANGE_SCAN_PROBES; p++) {
        const at = sample(p / RANGE_SCAN_PROBES);
        for (let i = 0; i < at.length; i++) {
            if (at[i]! < low[i]!) low[i] = at[i]!;
            if (at[i]! > high[i]!) high[i] = at[i]!;
        }
    }

    const candidate = (
        a: number, ia: number, atA: Float64Array,
        b: number, ib: number, atB: Float64Array,
    ): DensifyCandidate => {
        let error = 0;
        for (const fraction of FLATNESS_PROBES) {
            const at = sample(a + (b - a) * fraction);
            for (let i = 0; i < at.length; i++) {
                const range = high[i]! - low[i]!;
                if (!(range > 0)) continue;
                const chord = atA[i]! + (atB[i]! - atA[i]!) * fraction;
                error = Math.max(error, Math.abs(at[i]! - chord) / range);
            }
        }
        return { a, ia, atA, b, ib, atB, error };
    };

    const splits: [number, number][] = [];
    const queue = [candidate(0, 0, sample(0), 1, 1, sample(1))];
    while (splits.length < WAAPI_MAX_SUBSEGMENT_STOPS) {
        let worst = -1;
        let worstError = WAAPI_CHORD_TOLERANCE;
        for (let q = 0; q < queue.length; q++) {
            if (queue[q]!.error > worstError) {
                worstError = queue[q]!.error;
                worst = q;
            }
        }
        if (worst === -1) break;
        const { a, ia, atA, b, ib, atB } = queue[worst]!;
        const m = (a + b) / 2;
        const atM = sample(m);
        const im = splits.push([ia, ib]) + 1;
        queue.splice(
            worst, 1,
            candidate(a, ia, atA, m, im, atM),
            candidate(m, im, atM, b, ib, atB),
        );
    }
    return splits;
}

/** Refinements per easing curve, by the stretches they were made for. */
const refined = new WeakMap<TimingFunction, Map<string, Splits>>();
/** An easing meets few distinct stretches; an editor dragging a stop meets many. */
const MAX_REFINED_PER_EASING = 64;

/**
 * {@link refine}, once per curve: the stops depend on the easing and on which
 * part of it the stretch covers, and on nothing else.
 */
function refineOnce(spans: readonly EasedSpan[]): Splits {
    const fn = spans[0]?.fn;
    if (fn === undefined) return [];
    if (spans.some((span) => span.fn !== fn)) return refine(spans);
    let known = refined.get(fn);
    if (known === undefined) refined.set(fn, (known = new Map()));
    const key = spans.map(({ from, to }) => `${from},${to}`).join(";");
    let splits = known.get(key);
    if (splits === undefined) {
        if (known.size >= MAX_REFINED_PER_EASING) known.clear();
        known.set(key, (splits = refine(spans)));
    }
    return splits;
}

/** True when the segment moves at all; one that holds has no curve to follow. */
const moves = <V extends Vars>(frame: CompiledAnimationFrame<V>): boolean =>
    frame.allInterpVars.some(
        (slot) => slot.kind === "color" || (slot.kind === "number" && slot.from !== slot.to),
    );

/**
 * The interior times at which the bent parts of the animation are baked, for
 * every stretch between two neighbouring `sortedTimes` (see {@link refine}).
 * The boundaries themselves are never in the set.
 */
export function densifyInteriorTimes<V extends Vars>(
    animation: KeyframesAnimation<V>,
    sortedTimes: readonly number[],
    duration: number,
): Set<number> {
    const interior = new Set<number>();
    if (duration <= 0) return interior;
    const frames = (animation.frames as CompiledAnimationFrame<V>[]).filter(moves);

    for (let i = 1; i < sortedTimes.length; i++) {
        const start = sortedTimes[i - 1]!;
        const stop = sortedTimes[i]!;
        if (stop - start <= 0) continue;

        const spans = new Map<string, EasedSpan>();
        for (const { time, timingFunction } of frames) {
            if (time.start > start || time.stop < stop) continue;
            const length = time.stop - time.start;
            const from = (start - time.start) / length;
            const to = (stop - time.start) / length;
            spans.set(`${from},${to}`, { fn: timingFunction.fn, from, to });
        }

        const points = [start, stop];
        for (const [a, b] of refineOnce([...spans.values()])) {
            const middle = (points[a]! + points[b]!) / 2;
            points.push(middle);
            if (middle > start && middle < stop) interior.add(middle);
        }
    }
    return interior;
}
