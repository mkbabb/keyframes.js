/**
 * throwFlight: a throw solved once. From the instant no hand holds a die the
 * physics is settled: `solveThrow` runs dicePhysics' own fixed step to rest and
 * keeps every pose, `sampleDie` picks the ones the browser needs to draw the
 * same throw, and `stateAt` runs the same steps again to any instant, so a die
 * caught in the air is caught with its speed and spin.
 *
 * Between two samples the browser turns a matrix3d along the great arc at a
 * steady rate (its decomposition is a quaternion slerp) and moves the centre
 * in a line; `qSlerp` and `mix` here are that same rule, so the error the
 * samples are picked by is the error drawn.
 */
import { knots } from "../flight";
import { STEP_S, cloneDie, qSlerp, stepOnce, type Die, type Q, type Table, type V3 } from "./dicePhysics";

/** The most a sampled die may stand from the solver: its attitude (rad; 0.25°,
 *  a third of a pixel at the corner of a 100 px die) and its centre (px). */
export const MAX_ROLL_ERROR = (0.25 * Math.PI) / 180;
export const MAX_PLACE_ERROR = 0.25;
/** A solve ends here even if a die still moves (s): the next one goes on. */
const LONGEST_S = 10;

export interface Pose {
    p: V3;
    q: Q;
}
export interface Throw {
    /** The pair as it left the hand (never written). */
    from: Die[];
    table: Table;
    /** Steps of STEP_S to rest. */
    steps: number;
    /** Each die's pose at every step, 0..steps. */
    poses: Pose[][];
}

const moving = (dice: readonly Die[]) => dice.some((d) => d.phase !== "rest");

export function solveThrow(dice: readonly Die[], table: Table): Throw {
    const from = dice.map(cloneDie);
    const run = dice.map(cloneDie);
    const poses: Pose[][] = run.map((d) => [{ p: [...d.p], q: d.q }]);
    let steps = 0;
    while (moving(run) && steps * STEP_S < LONGEST_S) {
        stepOnce(run, table, STEP_S);
        steps++;
        run.forEach((d, i) => poses[i]!.push({ p: [...d.p], q: d.q }));
    }
    return { from, table: { ...table }, steps, poses };
}

/** The pair `t` seconds into the throw, whole: places, speeds, spins, landings. */
export function stateAt(thrown: Throw, t: number): Die[] {
    const run = thrown.from.map(cloneDie);
    const at = Math.max(0, t) / STEP_S;
    const whole = Math.min(thrown.steps, Math.floor(at + 1e-6));
    for (let i = 0; i < whole; i++) stepOnce(run, thrown.table, STEP_S);
    const rest = whole < thrown.steps ? (at - whole) * STEP_S : 0;
    if (rest > 1e-9) stepOnce(run, thrown.table, rest);
    return run;
}

const mix = (a: V3, b: V3, u: number): V3 => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u];

/** The angle between two attitudes (rad), exact near nothing. */
export const turnBetween = (a: Q, b: Q): number => {
    const same = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3] < 0 ? -1 : 1;
    const d = Math.hypot(a[0] - same * b[0], a[1] - same * b[1], a[2] - same * b[2], a[3] - same * b[3]);
    return 4 * Math.asin(Math.min(1, d / 2));
};

/** What the browser draws between two samples. */
export const drawn = (a: Pose, b: Pose, u: number): Pose => ({ p: mix(a.p, b.p, u), q: qSlerp(a.q, b.q, u) });

/** The steps to keep for one die, within the errors allowed. */
export const sampleDie = (poses: readonly Pose[], roll = MAX_ROLL_ERROR, place = MAX_PLACE_ERROR): number[] =>
    knots(poses.length - 1, (a, b) => {
        for (let m = a + 1; m < b; m++) {
            const at = drawn(poses[a]!, poses[b]!, (m - a) / (b - a));
            const is = poses[m]!;
            if (Math.hypot(at.p[0] - is.p[0], at.p[1] - is.p[1], at.p[2] - is.p[2]) > place) return false;
            if (turnBetween(at.q, is.q) > roll) return false;
        }
        return true;
    });
