/**
 * `engine/option-setters.ts` — the option-APPLY surface, lifted off the
 * `KeyframesAnimation` god-object (R.W2 — "Concern B"). Sits beside `./options`
 * (the pure normalizers): each free function NORMALIZES its input (via the
 * `./options` normalizer) and APPLIES it onto the animation's live `options`
 * object (+ the duration-ratio rescale / the color-space renormalize side
 * effects). The class keeps the fluent `setX(...)` delegate surface (each
 * returns `this` for chaining); the logic lives here.
 *
 * The fail-explicit contract: genuine omission (`undefined`/`null`) means "use
 * the default" and is always accepted; present-but-malformed input THROWS a
 * typed `AnimationOptionError` (raised inside the `./options` normalizer) naming
 * the option and the offending value — no silent fallback, no silently-preserved
 * previous value.
 */
import {
    normalizeBoolean,
    normalizeColorSpace,
    normalizeDelay,
    normalizeDirection,
    normalizeDuration,
    normalizeFillMode,
    normalizeHueMethod,
    normalizeIterationCount,
    normalizeTimingFunction,
} from "./options";
import { shouldReverse } from "./play-lifecycle";
import type { CssTimeUnit } from "@mkbabb/value.js/css";
import type { InputAnimationOptions, Vars } from "../constants";
import type { KeyframesAnimation } from "./animation";
import { compilerFor } from "./compiler-state";

/**
 * Apply the animation-level easing — AND PROPAGATE IT (X.KF.W5 B-13/B-14,
 * G-OPTSET).
 *
 * Until this cure the setter normalized and stopped: `addFrame` bakes
 * `options.timingFunction` into each template frame whose author omitted one,
 * and `createFrame` copies that onto the compiled segment, so a
 * `setTimingFunction` after authoring reached NEITHER — a playback no-op that
 * even a re-`parse()` could not recover, while the compiler's own contract says
 * *"No setter silently no-ops a change to compiled state"* and this file's says
 * *"no silently-preserved previous value"*.
 *
 * The propagation is EXACT, not a heuristic: a frame that INHERITED the
 * animation's easing holds the previous `Easing` OBJECT BY IDENTITY (that is
 * what `addFrame` stored), while an author-declared per-frame easing is a
 * different object resolved from its own input. So re-seating by identity moves
 * exactly the inherited frames and never touches a declared one — the same
 * live-options discipline `applyColorSpace`/`applyHueMethod` already keep with
 * their `renormalizeColors` re-derive.
 */
export function applyTimingFunction<V extends Vars>(
    anim: KeyframesAnimation<V>,
    timingFunction: InputAnimationOptions["timingFunction"],
): void {
    const previous = anim.options.timingFunction;
    const next = normalizeTimingFunction(timingFunction);
    anim.options.timingFunction = next;
    if (next === previous) return;

    for (const template of anim.templateFrames) {
        if (template.timingFunction === previous) template.timingFunction = next;
    }
    for (const frame of anim.frames) {
        if (frame.timingFunction === previous) frame.timingFunction = next;
    }
}

export function applyIterationCount<V extends Vars>(
    anim: KeyframesAnimation<V>,
    iterationCount: InputAnimationOptions["iterationCount"],
): void {
    anim.options.iterationCount = normalizeIterationCount(iterationCount);
    anim._playback.delegate?.observe();
}

/**
 * UIA-KF-177 — a time's authored unit pairs with the number it arrives with: a
 * bag that carries the number sets the unit it carries beside it, and a number
 * with no unit (a programmatic `setDuration(2000)`) clears any earlier one, so
 * a stale unit never re-spells a value the author did not write in it.
 */
function applyTimeUnit(
    options: { durationUnit?: CssTimeUnit; delayUnit?: CssTimeUnit },
    field: "durationUnit" | "delayUnit",
    unit: CssTimeUnit | undefined,
): void {
    if (unit === undefined) delete options[field];
    else options[field] = unit;
}

export function applyDuration<V extends Vars>(
    anim: KeyframesAnimation<V>,
    duration: InputAnimationOptions["duration"],
    unit?: InputAnimationOptions["durationUnit"],
): void {
    // Genuine omission: keep the current duration (the constructor always seeds
    // the default; a bare `setDuration()` is a no-op).
    const d = normalizeDuration(duration);
    if (d === undefined) return;

    const ratio = d / anim.options.duration;
    for (let i = 0; i < anim.frames.length; i++) {
        const frame = anim.frames[i]!;
        frame.time.start *= ratio;
        frame.time.stop *= ratio;
    }
    anim.options.duration = d;
    applyTimeUnit(anim.options, "durationUnit", unit);
    anim._playback.delegate?.observe();
}

export function applyDelay<V extends Vars>(
    anim: KeyframesAnimation<V>,
    delay: InputAnimationOptions["delay"],
    unit?: InputAnimationOptions["delayUnit"],
): void {
    anim.options.delay = normalizeDelay(delay);
    applyTimeUnit(anim.options, "delayUnit", delay == null ? undefined : unit);
}

export function applyDirection<V extends Vars>(
    anim: KeyframesAnimation<V>,
    direction: InputAnimationOptions["direction"],
): void {
    anim.options.direction = normalizeDirection(direction);
    // Immediately update reversed flag so mid-iteration direction changes take
    // effect. R.W2 F-3 (DRY): the three-way direction → reversal test is the
    // single `shouldReverse` predicate, shared with the play-start `onStart`.
    anim._playback.reversed = shouldReverse(anim.options.direction, anim._playback.iteration);
}

export function applyFillMode<V extends Vars>(
    anim: KeyframesAnimation<V>,
    fillMode: InputAnimationOptions["fillMode"],
): void {
    anim.options.fillMode = normalizeFillMode(fillMode);
}

export function applyUseWAAPI<V extends Vars>(
    anim: KeyframesAnimation<V>,
    useWAAPI: InputAnimationOptions["useWAAPI"],
): void {
    anim.options.useWAAPI = normalizeBoolean("useWAAPI", useWAAPI);
}

export function applyRespectReducedMotion<V extends Vars>(
    anim: KeyframesAnimation<V>,
    respectReducedMotion: InputAnimationOptions["respectReducedMotion"],
): void {
    anim.options.respectReducedMotion = normalizeBoolean(
        "respectReducedMotion",
        respectReducedMotion,
    );
    anim._playback.delegate?.observe();
}

export function applyColorSpace<V extends Vars>(
    anim: KeyframesAnimation<V>,
    colorSpace: InputAnimationOptions["colorSpace"],
): void {
    anim.options.colorSpace = normalizeColorSpace(colorSpace);
    // Honor the live-options contract: if frames are already compiled, the color
    // space is baked into their interp carriers — re-derive them so the change
    // takes effect (not a silent compile-stale no-op).
    if (anim.frames.length > 0) compilerFor<V>(anim).renormalizeColors();
}

export function applyHueMethod<V extends Vars>(
    anim: KeyframesAnimation<V>,
    hueMethod: InputAnimationOptions["hueMethod"],
): void {
    // Genuine omission leaves `hueMethod` unset (the color machinery picks the
    // space's default); a present-but-malformed value throws.
    const normalized = normalizeHueMethod(hueMethod);
    if (normalized === undefined) return;
    anim.options.hueMethod = normalized;
    // The hue-interpolation method is baked into compiled cylindrical-space
    // carriers; re-derive when frames already exist (live-options contract).
    if (anim.frames.length > 0) compilerFor<V>(anim).renormalizeColors();
}

export function applyComposite<V extends Vars>(
    anim: KeyframesAnimation<V>,
    composite: InputAnimationOptions["composite"],
): void {
    // Genuine omission (`undefined`) leaves the field unset — the serializer
    // treats it as the CSS default `replace` and omits the longhand. A present
    // value is stored verbatim (`replace` | `add` | `accumulate`), so a sibling
    // `.class { animation-composition: add }` ingested by `fromString`
    // round-trips on re-serialize.
    if (composite === undefined) return;
    anim.options.composite = composite;
}

/** Apply a whole option bag — the constructor + `fromString` base-merge path. */
export function applyOptions<V extends Vars>(
    anim: KeyframesAnimation<V>,
    options: InputAnimationOptions,
): void {
    applyTimingFunction(anim, options.timingFunction);
    applyDuration(anim, options.duration, options.durationUnit);
    applyIterationCount(anim, options.iterationCount);
    applyDelay(anim, options.delay, options.delayUnit);
    applyDirection(anim, options.direction);
    applyFillMode(anim, options.fillMode);
    applyUseWAAPI(anim, options.useWAAPI);
    applyRespectReducedMotion(anim, options.respectReducedMotion);
    applyColorSpace(anim, options.colorSpace);
    applyHueMethod(anim, options.hueMethod);
    applyComposite(anim, options.composite);
}
