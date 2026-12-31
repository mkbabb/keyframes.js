import { clamp } from "../internal/leaves";
import type { KeyframesAnimation } from "../engine";
import type { CompiledAnimationFrame } from "../compile/frame";
import type { TimingFunction, Vars } from "../constants";

// ── Curvature-adaptive sub-segment densify (Q.WB4) ────────────────────────
// The best-first, budget-bounded curvature refinement (`densifyInteriorTimes`
// + its `WAAPI_MAX_SUBSEGMENT_STOPS` budget, the chord tolerance, the channel
// sampler and range scanner) was lifted
// into the colocated INTERNAL `./densify` module as a cohesive gestalt seam
// (Q.WF1 Band-F decomposition — mirrors `group/soa.ts`). It reaches the
// animation ONLY through `interpFrames` (the public sampler), so it is fully
// separable from the eligibility/options/delegation surface beside it. The
// densify public tokens are re-exported by the `waapi/index.ts` barrel
// (R.W1 — the barrel owns the unified surface; no flat-sibling relay through
// this module). `toWAAPIKeyframes` below imports `densifyInteriorTimes` directly.
import {
    canDensifyWAAPISlots,
    densifyInteriorTimes,
} from "./densify";

/**
 * Convert animation frames to WAAPI Keyframe[] format.
 *
 * Emits every stop boundary. Stable numeric slot/template shapes additionally
 * receive curvature-adaptive interior samples (Q.WB4,
 * {@link densifyInteriorTimes}); structural or changing shapes, and every
 * step easing (KFA-28: a chord cannot follow a jump), retain their native
 * per-keyframe CSS easing instead of pretending sparse boundaries are a
 * faithful linearization.
 *
 * The keyframes run from the first to the last, whichever way the play opens:
 * the direction is the effect's own option (`toWAAPIOptions`), so sampling a
 * reversed animation as it faces would turn it round twice.
 */
export function toWAAPIKeyframes<V extends Vars>(
    animation: KeyframesAnimation<V>,
): Keyframe[] {
    const { reversed } = animation;
    animation.reversed = false;
    try {
        return sampleKeyframes(animation);
    } finally {
        animation.reversed = reversed;
    }
}

/**
 * The name `Element.animate()` knows a property by. A keyframe is an object of
 * IDL attribute names, so `background-color` is an unknown key there and is
 * dropped without a word; a custom property keeps its own name.
 */
const attributeName = (property: string): string =>
    property.startsWith("--")
        ? property
        : property.replace(/-([a-z])/g, (_, letter: string) => letter.toUpperCase());

function sampleKeyframes<V extends Vars>(animation: KeyframesAnimation<V>): Keyframe[] {
    const duration = animation.options.duration;
    const keyframes: Keyframe[] = [];
    const multiSegment = animation.frames.length > 1;
    const bakeCurve = multiSegment && canDensifyWAAPISlots(animation);
    const segmentEasing = multiSegment && !bakeCurve
        ? animation.frames[0]?.timingFunction.css
        : undefined;
    if (multiSegment && !bakeCurve && segmentEasing === undefined) {
        throw new TypeError(
            "A multi-segment structural WAAPI animation requires a faithful CSS easing.",
        );
    }

    const timePoints = new Set<number>();
    for (const frame of animation.frames) {
        timePoints.add(frame.time.start);
        timePoints.add(frame.time.stop);
    }

    const sortedTimes = [...timePoints].sort((a, b) => a - b);

    // Stable numeric channels can be sampled honestly: interleave adaptive
    // interior times where the true rAF curve bends. Structural/changing slot
    // shapes stay boundary-only and use their native per-keyframe CSS easing.
    const sampleTimes = new Set<number>(sortedTimes);
    if (bakeCurve) {
        for (const t of densifyInteriorTimes(animation, sortedTimes, duration)) {
            sampleTimes.add(t);
        }
    }

    const names = new Map<string, string>();
    const lastTime = sortedTimes.at(-1);
    for (const t of [...sampleTimes].sort((a, b) => a - b)) {
        const vars = animation.interpFrames(t, false);
        if (Object.keys(vars).length === 0) continue;
        const keyframe: Keyframe = { offset: clamp(t / duration, 0, 1) };
        for (const property in vars) {
            let name = names.get(property);
            if (name === undefined) names.set(property, (name = attributeName(property)));
            keyframe[name] = vars[property];
        }
        // Non-numeric structural slots cannot be chord-measured honestly.
        // Preserve their native per-segment curve instead of feeding sparse
        // boundaries to a globally linear effect.
        if (segmentEasing !== undefined && t !== lastTime) {
            keyframe.easing = segmentEasing;
        }
        keyframes.push(keyframe);
    }

    return keyframes;
}

const easingIds = new WeakMap<TimingFunction, number>();
let nextEasingId = 0;

const easingId = (fn: TimingFunction): number => {
    let id = easingIds.get(fn);
    if (id === undefined) easingIds.set(fn, (id = nextEasingId++));
    return id;
};

/**
 * Everything the emitted keyframes are made from, as text; `undefined` when a
 * value is read off the page or flips, which text here would not capture.
 */
function keyframesKey<V extends Vars>(animation: KeyframesAnimation<V>): string | undefined {
    const parts: (string | number)[] = [animation.options.duration];
    for (const frame of animation.frames as CompiledAnimationFrame<V>[]) {
        parts.push(frame.time.start, frame.time.stop, easingId(frame.timingFunction.fn), frame.timingFunction.css ?? "");
        for (const property in frame.interpVars) {
            const { template, slots } = frame.interpVars[property]!;
            parts.push(property, JSON.stringify(template));
            for (const slot of slots) {
                if (slot.kind === "number") parts.push(slot.from, slot.to, slot.unit);
                else if (slot.kind === "color") parts.push(JSON.stringify(slot.ends));
                else return undefined;
            }
        }
    }
    return parts.join("|");
}

/** Bounded: an editor makes new keyframes on every drag. */
const MAX_SHARED = 32;
const shared = new Map<string, Keyframe[]>();

/**
 * {@link toWAAPIKeyframes} for a play. Animations whose keyframes are equal are
 * handed one list, which `Element.animate()` only reads: a hundred cards that
 * move alike serialize their curve once. The caller must not write to it.
 */
export function sharedWAAPIKeyframes<V extends Vars>(animation: KeyframesAnimation<V>): Keyframe[] {
    // One segment is two keyframes, cheaper to write than to look up.
    if (animation.frames.length < 2) return toWAAPIKeyframes(animation);
    const key = keyframesKey(animation);
    if (key === undefined) return toWAAPIKeyframes(animation);
    let keyframes = shared.get(key);
    if (keyframes === undefined) {
        keyframes = toWAAPIKeyframes(animation);
        if (shared.size >= MAX_SHARED) shared.delete(shared.keys().next().value!);
        shared.set(key, keyframes);
    }
    return keyframes;
}
