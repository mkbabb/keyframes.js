import type { SheetRung } from "./composables/useStageReserve";
import type { StageReserve } from "../transport/transportSource";

/** A phone, where the controls are a sheet; and a phone on its side, where the
 *  sheet is a side sheet that always shows its PEEK rung. */
export const PHONE_QUERY = "(max-width: 1023px)";
export const SHORT_PHONE_QUERY = "(max-width: 1023px) and (max-height: 500px)";

export const UPRIGHT_PHONE_QUERY = "(max-width: 1023px) and (min-height: 501px)";

/** The rungs as fractions of the screen (ControlsPaneWrapper says why these).
 *  An upright phone's sheet has no resting peek: 0. */
export const SHEET_DETENTS = {
    upright: { peek: 0, open: 0.36, full: 1 },
    short: { peek: 0.36, open: 0.46, full: 0.6 },
} as const;

/**
 * What the sheet takes of the stage at a rung (`useStageReserve` says what each
 * member is), given the size of a detent.
 */
export function reserveAt(side: "bottom" | "right", rung: SheetRung, peek: number, open: number, size: (t: number) => number): StageReserve {
    const upright = peek <= 0;
    const held = upright ? (rung === "peek" ? 0 : size(open)) : size(peek);
    const lift = !upright && rung === "open" ? Math.max(0, size(open) - held) : 0;
    return side === "bottom"
        ? { block: held, inline: 0, liftBlock: lift, liftInline: 0 }
        : { block: 0, inline: held, liftBlock: 0, liftInline: lift };
}
