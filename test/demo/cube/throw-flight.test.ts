import { describe, expect, it } from "vitest";
import { STEP_S, cameraFor, cloneDie, faceUp, newDie, stepPair, tableFor, throwDice, type Die } from "../../../demo/scenes/cube/dice/dicePhysics";
import { MAX_PLACE_ERROR, MAX_ROLL_ERROR, drawn, sampleDie, solveThrow, stateAt, turnBetween, type Pose } from "../../../demo/scenes/cube/dice/throwFlight";

/** The throw solved once: its samples draw it, and a catch finds it whole. */
const table = tableFor(cameraFor(900, 600));
const seeded = (seed: number) => () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const thrown = (seed: number): Die[] => {
    const s = table.side;
    const dice = [newDie([-0.9 * s, 0, s / 2], 2, 0.4), newDie([0.9 * s, 0, s / 2], 3, -0.5)];
    throwDice(dice, table, { rnd: seeded(seed) });
    return dice;
};
const SEEDS = Array.from({ length: 24 }, (_, i) => i + 1);
const apart = (a: Pose, b: Pose) => Math.hypot(a.p[0] - b.p[0], a.p[1] - b.p[1], a.p[2] - b.p[2]);
const loopToRest = (dice: Die[], dt: number) => {
    for (let i = 0; i < 3000 && stepPair(dice, table, dt); i++);
    return dice;
};

describe("a throw solved once", () => {
    it("ends as the frame loop ends it: the same faces up in the same places", () => {
        for (const seed of SEEDS) {
            const dice = thrown(seed);
            const flight = solveThrow(dice, table);
            const loop = loopToRest(dice.map(cloneDie), 1 / 120);
            const end = stateAt(flight, Infinity);
            end.forEach((d, i) => {
                expect(d.phase).toBe("rest");
                expect(faceUp(d.q).value).toBe(faceUp(loop[i]!.q).value);
                expect(apart(d, loop[i]!)).toBeLessThan(1e-6);
            });
        }
    });

    it("the samples draw every step within 0.25° and 0.25 px, by the browser's own rule, in under half the steps", () => {
        let kept = 0;
        let steps = 0;
        for (const seed of SEEDS)
            for (const poses of solveThrow(thrown(seed), table).poses) {
                const at = sampleDie(poses);
                kept += at.length;
                steps += poses.length;
                for (let n = 1; n < at.length; n++) {
                    const [a, b] = [at[n - 1]!, at[n]!];
                    // Never so far apart that the shorter way round is another turn.
                    expect(turnBetween(poses[a]!.q, poses[b]!.q)).toBeLessThan(Math.PI * 0.95);
                    for (let m = a; m <= b; m++) {
                        const d = drawn(poses[a]!, poses[b]!, (m - a) / (b - a));
                        expect(turnBetween(d.q, poses[m]!.q)).toBeLessThanOrEqual(MAX_ROLL_ERROR);
                        expect(apart(d, poses[m]!)).toBeLessThanOrEqual(MAX_PLACE_ERROR);
                    }
                }
            }
        expect(kept / steps).toBeLessThan(0.5);
    });

    it("a die caught at any instant is where it was drawn, and goes on with its speed and spin", () => {
        for (const seed of SEEDS) {
            const flight = solveThrow(thrown(seed), table);
            for (const f of [0, 0.13, 0.41, 0.77, 0.98]) {
                const t = f * flight.steps * STEP_S;
                const m = Math.min(flight.steps - 1, Math.floor(t / STEP_S + 1e-6));
                stateAt(flight, t).forEach((d, i) => {
                    const poses = flight.poses[i]!;
                    const at = drawn(poses[m]!, poses[m + 1]!, t / STEP_S - m);
                    // Inside one 1/240 s step a bounce may bend the path.
                    expect(turnBetween(d.q, at.q)).toBeLessThan(MAX_ROLL_ERROR * 2);
                    expect(apart(d, at)).toBeLessThan(table.side * 0.02);
                });
            }
            // On a whole step the state is the solve's own, and steps on to the same rest.
            const half = Math.floor(flight.steps / 2);
            const caught = stateAt(flight, half * STEP_S);
            caught.forEach((d, i) => expect(apart(d, flight.poses[i]![half]!)).toBe(0));
            const on = stateAt(solveThrow(caught, table), Infinity);
            on.forEach((d, i) => expect(apart(d, flight.poses[i]!.at(-1)!)).toBeLessThan(1e-6));
        }
    });
});
