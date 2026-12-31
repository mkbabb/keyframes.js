/**
 * coastFlight: the rotation coast as keyframes. The coast turns about ONE axis
 * (θ(t) = ω₀/k·(1 − e^(−k·t))), so each keyframe is that turn, `rotate3d(axis,
 * θ)`, ahead of the attitude it began from. Two rotate3d about one axis
 * interpolate by their angle alone: between samples the axis cannot wobble and
 * whole turns are kept (a quaternion would take the shorter way round). What
 * is left is the angle's chord error, and it alone sets the sample count.
 */
import { knots } from "../flight";
import type { Vec3 } from "./arcball";

/** The turn a coast still owes, from the instant it is asked for. */
export interface TurnLeft {
    axis: Vec3;
    /** The angle turned (rad) `t` seconds on. */
    at: (t: number) => number;
    /** Seconds until it rests. */
    duration: number;
}

/** The most a sampled coast may stand from the solver (rad): 0.05°, a fifth of
 *  a pixel at the corner of a 250 px die. */
export const MAX_TURN_ERROR = (0.05 * Math.PI) / 180;
/** The grid the samples are chosen from (s). */
const GRID_S = 1 / 960;

export interface TurnSample {
    /** 0..1 of the duration. */
    offset: number;
    /** rad */
    angle: number;
}

export function sampleTurn(turn: TurnLeft, tolerance = MAX_TURN_ERROR): TurnSample[] {
    const n = Math.max(1, Math.ceil(turn.duration / GRID_S));
    const angle = Array.from({ length: n + 1 }, (_, i) => turn.at((i / n) * turn.duration));
    const kept = knots(n, (a, b) => {
        for (let m = a + 1; m < b; m++) {
            const chord = angle[a]! + ((angle[b]! - angle[a]!) * (m - a)) / (b - a);
            if (Math.abs(chord - angle[m]!) > tolerance) return false;
        }
        return true;
    });
    return kept.map((i) => ({ offset: i / n, angle: angle[i]! }));
}

/** The keyframes: `before` (the pan), the turn, then `after` (the attitude it
 *  began from, and the zoom). */
export const turnKeyframes = (turn: TurnLeft, before: string, after: string): Keyframe[] => {
    const [x, y, z] = turn.axis;
    return sampleTurn(turn).map(({ offset, angle }) => ({
        offset,
        transform: `${before} rotate3d(${x}, ${y}, ${z}, ${angle * (180 / Math.PI)}deg) ${after}`,
    }));
};
