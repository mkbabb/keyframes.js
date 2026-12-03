/**
 * A seek owns the clock, even while the eased stop or start is walking it.
 *
 * Pause brings the loop to rest over EASE_OUT_MS by walking the group's clock
 * frame by frame from where it stood. A seek made in that window (a tap on a
 * keyframe pauses and goes to it in one gesture; a press on the timeline just
 * after Pause) was overwritten by the walk's next frame, so the scene came to
 * rest where the walk ended, not where the seek put it.
 *
 *  (1) Pause, then a seek in the same frame: the scene stands at the seek.
 *  (2) Pause, a few frames of the ramp, then a seek: the scene stands at the
 *      seek, no frame queued once it does.
 *  (3) Play from rest, then a seek during the eased start: the loop runs on
 *      from the seek, not from where the walk began.
 *
 * Real scene machine, real group, the shell's one group adapter, a hand frame
 * queue; the painted clock is read off the target (as leave-eased.test.ts).
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { CSSKeyframesAnimation } from "../../../src/animation/engine";
import { AnimationGroup } from "../../../src/animation/group";
import { warmKfEngine } from "../../../demo/kf-engine";
import { useSceneMachine } from "../../../demo/state/useSceneMachine";
import { createGroupAdapter, EASE_IN_MS, EASE_OUT_MS } from "../../../demo/state/scenePlaybackAdapters";

const FRAME = 1000 / 60;

beforeAll(async () => {
    await warmKfEngine();
});

/** One linear 5 s channel on opacity: the painted opacity × 5000 is the clock. */
const spinGroup = () => {
    const target = document.createElement("div");
    const a = new CSSKeyframesAnimation<{ opacity: number }>({
        duration: 5000,
        iterationCount: "infinite",
        timingFunction: "linear",
        useWAAPI: false,
    } as never).fromString(`from { opacity: 0; } to { opacity: 1; }`);
    a.name = "spin";
    a.setTargets(target);
    const group = new AnimationGroup<any>(a);
    return {
        group,
        painted: () => Number(target.style.opacity) * 5000,
        /** The channel's own seek (scene-facility `setProgress`): `t` ms into
         *  the iteration it stands in. */
        seek: (t: number) => group.seek(group.elapsedOf(a) - a.t + t).render(),
    };
};

describe("a seek owns the clock while an eased stop or start walks it", () => {
    let queue: FrameRequestCallback[];
    let now: number;
    const frames = (n: number) => {
        for (let i = 0; i < n; i++) {
            now += FRAME;
            const due = queue;
            queue = [];
            for (const cb of due) cb(now);
        }
    };

    beforeEach(() => {
        queue = [];
        now = 1000;
        let id = 0;
        vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => {
            queue.push(cb);
            return ++id;
        });
        vi.stubGlobal("cancelAnimationFrame", () => {});
        Object.defineProperty(document, "timeline", { configurable: true, value: { get currentTime() { return now; } } });
    });
    afterEach(() => {
        vi.unstubAllGlobals();
        delete (document as { timeline?: unknown }).timeline;
    });

    const playing = (machine: ReturnType<typeof useSceneMachine>, id: string) => {
        const spin = spinGroup();
        const release = machine.register(id, createGroupAdapter(() => spin.group));
        machine.dispatch({ type: "NAVIGATE", to: id });
        machine.dispatch({ type: "SCENE_READY" });
        machine.dispatch({ type: "PLAY" });
        frames(Math.ceil((EASE_IN_MS + 500) / FRAME));
        expect(spin.group.paused).toBe(false);
        return { ...spin, release };
    };
    const RAMP = Math.ceil(EASE_OUT_MS / FRAME) + 6;

    it("(1) a seek in Pause's own frame: the scene stands where it was sent", () => {
        const machine = useSceneMachine();
        const { group, painted, seek, release } = playing(machine, "seek-walk-1");
        machine.dispatch({ type: "PAUSE" });
        seek(2500);
        frames(RAMP);
        expect(painted()).toBeCloseTo(2500, 3);
        expect(queue.length, "no frame queued once it stands").toBe(0);
        release();
        group.stop();
    });

    it("(2) a seek a few frames into the ramp: the scene stands where it was sent", () => {
        const machine = useSceneMachine();
        const { group, painted, seek, release } = playing(machine, "seek-walk-2");
        machine.dispatch({ type: "PAUSE" });
        frames(3);
        seek(1200);
        frames(RAMP);
        expect(painted()).toBeCloseTo(1200, 3);
        expect(queue.length).toBe(0);
        release();
        group.stop();
    });

    it("(3) a seek during the eased start: the loop runs on from the seek", () => {
        const machine = useSceneMachine();
        const { group, painted, seek, release } = playing(machine, "seek-walk-3");
        machine.dispatch({ type: "PAUSE" });
        frames(RAMP);
        const rest = painted();
        machine.dispatch({ type: "PLAY" });
        frames(2);
        const target = (rest + 2500) % 5000;
        seek(target);
        frames(10);
        const ran = painted() - target;
        expect(ran, `ran on from the seek (painted ${painted().toFixed(1)}, seek ${target.toFixed(1)})`).toBeGreaterThan(0);
        expect(ran).toBeLessThan(12 * FRAME);
        release();
        group.stop();
    });
});
