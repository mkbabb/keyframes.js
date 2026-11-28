/**
 * `compile/emit/selector.ts` — THE keyframe-selector serializer (X.KF.W8
 * MISS-β2 · G3; published K-D6). One body for `50%` / `entry` / `entry 50%`.
 *
 * A value-free LEAF: its only value.js edge is the erased `import type` of
 * the selector union, so the LIGHT `.` barrel publishes it without spending
 * its value.js-free boundary (`proof:boundary`). `css-text.ts`'s emitters and
 * `format/format.ts` import it from here, and the demo's timeline merge key
 * reads it off the published barrel; there is no second body.
 */
import type { KeyframeSelector } from "@mkbabb/value.js/css";

/** A stored fraction as the percent it was written as: `0.07 * 100` is
 *  `7.000000000000001` in binary floating point, and the stop was `7%`. */
const percentText = (fraction: number): string => `${Number((fraction * 100).toFixed(10))}%`;

export const serializeSelector = (selector: KeyframeSelector): string => {
    if (selector.kind === "percent") return percentText(selector.value);
    return selector.offset === undefined
        ? selector.name
        : `${selector.name} ${percentText(selector.offset)}`;
};
