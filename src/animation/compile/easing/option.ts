/**
 * compile/easing/option.ts — the heavy-surface easing-input resolver
 * (carved off `frame-compiler.ts` in R.W2b; relocated into the `compile/easing/`
 * sub-zone beside `registry.ts` in U.C8 — the owner's named example carve).
 *
 * `resolveEasingOption` normalizes the four heavy-surface easing inputs (a
 * callable, a typed `Easing`, a registry name, or a `cubic-bezier()` literal) to
 * a typed `Easing`, attaching the faithful CSS twin where one exists. `addFrame`
 * (per-stop `timingFunction`) + `engine/options.ts` (the animation default) both
 * drive it; it is re-exported THROUGH `frame-compiler.ts` so the import path is
 * unchanged. HEAVY (the registry resolver + the CSS-twin lookup).
 */
import { AnimationOptionError } from "../../internal/errors";
import type { Easing, InputAnimationOptions, TimingFunction } from "../../constants";
import { cssTwinFor, resolveTimingFunction } from "./registry";

/**
 * CSS literals already resolved, by text, so animations given the same text
 * share one curve (and what is worked out per curve, such as its keyframe
 * stops). Bounded: an editor writes a new literal on every drag.
 */
const literals = new Map<string, Readonly<Easing>>();
const MAX_LITERALS = 256;

/**
 * Resolve heavy-surface easing input — a callable, a typed `Easing`, a registry
 * name, or a `cubic-bezier()` literal — to a typed `Easing`. Fail-explicit:
 * unresolvable input throws; there is no silent fallback to a default curve.
 */
export const resolveEasingOption = (
    option: string,
    input: NonNullable<InputAnimationOptions["timingFunction"]>,
): Easing => {
    if (typeof input === "function") return { fn: input };
    if (typeof input === "object") {
        if (typeof (input as Easing).fn === "function") {
            return input as Easing;
        }
        throw new AnimationOptionError(
            option,
            input,
            "an Easing must carry a callable `fn`",
        );
    }
    if (typeof input !== "string") {
        throw new AnimationOptionError(
            option,
            input,
            "a timing-function name or CSS timing-function literal must be a string",
        );
    }
    // A fresh wrapper each time: the animation tells an inherited easing from
    // a declared one by the wrapper's identity.
    const known = literals.get(input);
    if (known !== undefined) return { ...known };
    let fn: TimingFunction;
    try {
        fn = resolveTimingFunction(input);
    } catch {
        // J.W1 S8 — the stable structured code rides the typed throw so a
        // programmatic consumer can branch on the reason (the K3-internal
        // row; the full diagnostics channel stays a K.W0 seed).
        throw new AnimationOptionError(
            option,
            input,
            "unknown timing function — pass a callable TimingFunction, a " +
                "typed Easing, a registry name, or a cubic-bezier() literal",
            "UNKNOWN_TIMING_FN",
        );
    }
    // Attach the faithful CSS twin when one exists (CSS keyword,
    // cubic-bezier()/steps() literal) so a WAAPI delegation runs the true
    // curve; value.js bespoke names (easeOutCubic, …) get none and stay on
    // the rAF path.
    const css = cssTwinFor(input);
    const easing: Easing = css ? { fn, css } : { fn };
    if (literals.size >= MAX_LITERALS) literals.clear();
    literals.set(input, easing);
    return { ...easing };
};
