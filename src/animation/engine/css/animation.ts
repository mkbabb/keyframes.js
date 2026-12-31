/**
 * `engine/css/animation.ts` — `CSSKeyframesAnimation`, the CSS-parsing
 * entry-point subclass, lifted out of the engine god-module (R.W2 — lib-engine
 * F-4) and sub-zoned into `engine/css/` beside its `metadata` recovery sibling
 * (S.B2 — C-1). Its fields (`propertyRegistry`, `scrollOptions`)
 * and methods (`fromString`, `fromVars`, `fromKeyframes`, `bindTimeline`,
 * `beginIngest`) are wholly CSS-specific — the base `KeyframesAnimation`
 * (in `../animation`) is value.js-/scroll-agnostic. The `engine/css/index.ts`
 * barrel re-exports the class; the `engine/index.ts` barrel re-exports it onward.
 */
import {
    type CSSPropertyDescriptor,
    type CSSTimelineOptions,
} from "@mkbabb/value.js/css";
import type {
    InputAnimationOptions,
    TransformFunction,
    Vars,
} from "../../constants";
import { registerPropertyDescriptors } from "./metadata";
import { keyframesSource } from "./source";
import { namedSelectorToFraction } from "../../compile/selector";
import type { Timeline } from "../../orchestration/timeline";
import { KeyframesAnimation } from "../animation";

export class CSSKeyframesAnimation<
    V extends Vars,
> extends KeyframesAnimation<V> {
    constructor(
        options?: Partial<InputAnimationOptions>,
        ...targets: HTMLElement[]
    ) {
        super(options, targets);

        this.unflatten = false;
    }

    /**
     * Q.WD1-bind S2 (DM-22) — the attach-time deferred-resolution seam. A
     * scroll-range named keyframe selector (`entry`/`exit`/`cover`/`contain`)
     * ingests OPAQUELY (the L.W1 S4 floor) and is RESOLVABLE only under a timeline;
     * `bindTimeline` is where that resolution happens. It walks `templateFrames`,
     * resolves each named selector to a normalized percent {@link KeyframeSelector}
     * via {@link namedSelectorToFraction}, and re-compiles. The resolved selector is
     * indistinguishable from an author-written percentage at the sort step, so
     * the play-time guard (`assertNoUnresolvedNamedSelector`) finds zero unresolved frames and
     * passes silently — so this MUST land before the guard fires (the gate-enforced
     * sub-wave ordering: the guard over-throws on a bound animation if the resolver
     * is absent).
     *
     * Idempotent + safe to call before `fromString`: with no named frames the walk
     * is a no-op; calling it after a NaN-producing `parse()` purges the NaN frames.
     *
     * `timeline` is the BINDING the caller declares, and the resolution below does
     * not read it: `namedSelectorToFraction` maps a phase NAME to a fraction, which
     * is timeline-independent. It was formerly stashed on a private
     * `_boundTimeline` field described as feeding "the no-timeline guard's check" —
     * a consumer that does not exist (the guard is `engine/interpolate.ts` and
     * reads the frames' own resolved state, never the field). The field and that
     * prose are deleted together at X.KF.W4 K3 / R-9's else-branch; the parameter
     * stays because it is this method's public contract.
     */
    bindTimeline(timeline: Timeline): this {
        let resolvedAny = false;
        for (const frame of this.templateFrames) {
            if (frame.start.kind === "named") {
                const fraction = namedSelectorToFraction(frame.start);
                frame.start = { kind: "percent", value: fraction };
                resolvedAny = true;
            }
        }

        // Re-compile if already parsed (purge any NaN frames the prior parse made)
        // OR if we just resolved named starts — the next `parse()` then sees only
        // numeric starts. If never parsed and nothing resolved, the walk was a no-op.
        if (resolvedAny && this.frames.length > 0) {
            this.parse();
        }

        return this;
    }

    /**
     * The one ingest head for the three `from*` entry points. An ingest
     * REPLACES the animation's source (COHESION §0j.C KF-W5R4(1), G-FROMSTRING):
     * the template set is reset here, so a second `fromString` / `fromKeyframes`
     * / `fromVars` yields the parsed set alone, never a union with the last one.
     * `addFrame` stays the incremental append. The setter re-marks the compiled
     * set stale; `parse()` at the end of each entry recompiles it.
     *
     * It is also the one transform-resolution seam:
     * a supplied transform is the consumer's renderer (vars arrive
     * unflattened); genuine omission resolves to the instance's ONE
     * default DOM-style renderer, which keeps WAAPI eligibility a
     * reference comparison (`usesDefaultRenderer`).
     *
     * That reference comparison is per-INSTANCE, so it only survives a seam
     * that respects instance ownership. `engine/compile-bridge.ts`'s
     * `adoptCompiled` is the one seam that moves compiled frames between
     * animations, and it upholds this contract there (X.KF.W5 C-1 /
     * G-RENDERER): the renderer stays the RECEIVER's unless the source
     * declared one of its own. Before that, adopting a throwaway compiled
     * with no transform — the editor's own recompile — replaced a consumer's
     * renderer with a foreign instance's default, and every frame then
     * answered `usesDefaultRenderer` FALSE for a renderer nobody supplied.
     */
    private beginIngest(
        transform: TransformFunction<V> | undefined,
    ): TransformFunction<V> {
        this.templateFrames = [];
        this.unflatten = transform != null;
        return transform ?? this._defaultTransform;
    }

    fromVars(vars: V[], transform?: TransformFunction<V>) {
        transform = this.beginIngest(transform);

        for (let i = 0; i < vars.length; i++) {
            const v = vars[i]!;
            const percent = Math.round((i / (vars.length - 1)) * 100);
            this.addFrame(percent, v, transform);
        }

        this.parse();

        return this;
    }

    fromKeyframes(
        keyframes: Map<string, Partial<V>> | Record<string, Partial<V>>,
        transform?: TransformFunction<V>,
    ) {
        transform = this.beginIngest(transform);

        const entries: Iterable<[string, Partial<V>]> =
            keyframes instanceof Map ? keyframes : Object.entries(keyframes);

        for (const [percent, frame] of entries) {
            this.addFrame(percent, frame, transform);
        }

        this.parse();
        return this;
    }

    /**
     * Property registry from `@property` declarations parsed by
     * `fromString`. Empty when the input had no `@property` rules.
     * Consumers can read this to recover the type metadata for
     * custom properties (syntax string, initial value, inheritance
     * flag) without re-parsing the source CSS.
     */
    propertyRegistry: Map<string, CSSPropertyDescriptor> = new Map();

    /**
     * Parsed scroll-grammar (`animation-timeline` / `animation-range` /
     * `timeline-scope` / `animation-trigger`) recovered from a sibling style rule
     * by `fromString` (L.W2 S1 — CC-6) via `recoverScrollOptions` (the
     * CSS-metadata-recovery seam); `undefined` when the input carried no scroll
     * grammar (the canonical time-clock animation). A read-only metadata field —
     * no hot-path impact, analogous to {@link propertyRegistry}. The compiler
     * (`compileToCSS`) reads it to EMIT the scroll longhands back out, closing the
     * round-trip's EMIT half.
     */
    scrollOptions?: CSSTimelineOptions;

    fromString(keyframes: string, transform?: TransformFunction<V>) {
        transform = this.beginIngest(transform);

        // Single grammar in value.js handles every input shape:
        // bare @keyframes, @property + @keyframes, .class +
        // @keyframes, multi-keyframes, mixed at-rules. No regex
        // pre-detection or fallback parser path.
        const source = keyframesSource(keyframes);
        this.propertyRegistry = new Map(source.resolved.properties);

        // L.W2 S1 (CC-6) — the scroll grammar recovered from the SAME parse.
        // Under `exactOptionalPropertyTypes`, a re-parse with no scroll grammar
        // must DELETE a stale field rather than assign `undefined` into the
        // optional.
        if (source.timeline !== undefined) this.scrollOptions = { ...source.timeline };
        else delete this.scrollOptions;

        // K.W7 S4 — surface the adapter's structured diagnostics (EMPTY_PARSE,
        // and any value.js PARSE_ERROR consumed through OnParseError) on the
        // animation. A fresh array per `fromString` so a re-parse does not
        // carry stale rows; the engine's own COMPOSITION_FALLBACK rows join it
        // at apply time. The channel is queryable; nothing is logged.
        this.diagnostics = [...source.resolved.diagnostics];

        // F.W8 — a sibling style rule's `animation` shorthand/longhands are the
        // option BASE, with the constructor-explicit options overriding it. The
        // base is EMPTY (a byte-identical no-op) without a style rule.
        if (Object.keys(source.options).length > 0) {
            this.setOptions({ ...source.options, ...this._ctorOptions });
        }

        for (const { start, vars, easing, composition } of source.stops()) {
            // The source is shared: the frame's vars and easing are this
            // animation's own objects over the same immutable values.
            this.addFrame(
                start,
                { ...vars } as Partial<V>,
                transform,
                easing && { ...easing },
                composition,
            );
        }

        this.parse();

        // D-LIB-1: register the parsed `@property` registry with the platform via
        // the CSS-metadata-recovery seam, so the native (WAAPI) path interpolates
        // a typed custom SMOOTHLY instead of discretely (the rAF JS path is the
        // verbatim fallback). Feature-detected — see `engine/css/metadata.ts`.
        // R.W3 §2A: thread `this.diagnostics` so a UA rejection surface a
        // `PROPERTY_REGISTER_REJECTED` row (the FAIL-EXPLICIT narrowing).
        registerPropertyDescriptors(this.propertyRegistry, this.diagnostics);

        return this;
    }
}
