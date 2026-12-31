/**
 * engine/css/source.ts: CSS text read once, however many animations are made
 * from it.
 *
 * A page that animates a thousand elements hands the same text to a thousand
 * animations. Reading it is most of what making one costs, and the result is
 * immutable value.js data, so the animations share it. What an animation owns
 * (its frame objects, its compiled slots, its easing wrappers) is still its own.
 */
import type { CSSTimelineOptions, KeyframeSelector } from "@mkbabb/value.js/css";
import { readKeyframes, type ResolvedKeyframes } from "../../compile/adapter";
import { cssTwinFor, resolveTimingFunction } from "../../compile/easing/registry";
import { parseKeyframeSelector } from "../../compile/selector";
import type { CompositeOperator, Easing, InputAnimationOptions } from "../../constants";
import { recoverAnimationOptionsBase, recoverScrollOptions } from "./metadata";

/** One keyframe stop, as `addFrame` takes it. */
export interface SourceStop {
    readonly start: KeyframeSelector;
    readonly vars: Readonly<Record<string, unknown>>;
    readonly easing: Easing | undefined;
    readonly composition: CompositeOperator | undefined;
}

export interface KeyframesSource {
    readonly resolved: ResolvedKeyframes;
    /** The scroll grammar of a sibling style rule, if any. */
    readonly timeline: CSSTimelineOptions | undefined;
    /** The `animation` options of a sibling style rule; empty without one. */
    readonly options: Partial<InputAnimationOptions>;
    /** Read on the first call: a stop that does not parse throws to its caller. */
    readonly stops: () => readonly SourceStop[];
}

const readStops = (resolved: ResolvedKeyframes): readonly SourceStop[] =>
    Array.from(resolved.keyframes, ([percent, vars]) => {
        // Resolve a declared per-keyframe timing function exactly once.
        // Malformed text fails explicitly; inheriting the animation-level
        // easing is reserved for an omitted declaration, never a fallback.
        const text = resolved.timingFunctions.get(percent);
        // The faithful CSS twin (a `linear()`/`cubic-bezier()`/`steps()`
        // literal, a CSS keyword) rides along so the per-keyframe easing
        // round-trips on re-serialize (F.W7).
        const css = text ? cssTwinFor(text) : undefined;
        return {
            start: parseKeyframeSelector(percent),
            vars,
            easing: text
                ? { fn: resolveTimingFunction(text), ...(css ? { css } : {}) }
                : undefined,
            // K.W7 S1: the operator the adapter captured, which the engine honors.
            composition: resolved.composition.get(percent) as CompositeOperator | undefined,
        };
    });

const read = (resolved: ResolvedKeyframes): KeyframesSource => {
    let stops: readonly SourceStop[] | undefined;
    return {
        resolved,
        timeline: recoverScrollOptions(resolved.stylesheet),
        options: recoverAnimationOptionsBase(resolved.options),
        stops: () => (stops ??= readStops(resolved)),
    };
};

/** Bounded: an editor reads a new text on every keystroke. */
const MAX_SOURCES = 64;
const sources = new Map<string, KeyframesSource>();

/**
 * The text's source, shared between the animations made from it. Text whose
 * meaning depends on the page as it stands is read afresh each time.
 */
export function keyframesSource(text: string): KeyframesSource {
    const known = sources.get(text);
    if (known !== undefined) return known;
    const { resolved, constant } = readKeyframes(text);
    const source = read(resolved);
    if (constant) {
        if (sources.size >= MAX_SOURCES) sources.delete(sources.keys().next().value!);
        sources.set(text, source);
    }
    return source;
}
