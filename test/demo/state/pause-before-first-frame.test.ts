/**
 * The perf study's kf-4 (27 Nov): `#/cube?play=0` read paused while the die
 * turned 72° a second.
 *
 * The cube lands playing (its entry plays), which arms the group's loop; the
 * link's `play=0` is read in the same turn and pauses the scene before that
 * loop has drawn its first frame. The eased stop only stopped a group that had
 * started, so the armed loop ran on under a transport offering Play, until a
 * hidden tab paused it. The witness drives the real scene machine and a real
 * group through the shell's one group adapter on a hand frame queue:
 *
 *  (1) a PAUSE between the PLAY and the loop's first frame withdraws the loop:
 *      the painted clock stands and no frame is queued;
 *  (2) a later PLAY starts it, by its eased start (the first frame moves less
 *      than a full frame's time, the next ones more).
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { CSSKeyframesAnimation } from "../../../src/animation/engine";
import { AnimationGroup } from "../../../src/animation/group";
import { warmKfEngine } from "../../../demo/kf-engine";
import { useSceneMachine } from "../../../demo/state/useSceneMachine";
import { createGroupAdapter, EASE_IN_MS } from "../../../demo/state/scenePlaybackAdapters";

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
    return { group: new AnimationGroup<any>(a), painted: () => Number(target.style.opacity || 0) * 5000 };
};

describe("kf-4 — a pause asked before the loop's first frame holds the scene still", () => {
    // A frame queue that honours a cancel, as the browser's does: the stop
    // withdraws a loop's first frame before it is drawn.
    let queue: Array<{ id: number; cb: FrameRequestCallback }>;
    let now: number;
    const frames = (n: number) => {
        for (let i = 0; i < n; i++) {
            now += FRAME;
            const due = queue;
            queue = [];
            for (const { cb } of due) cb(now);
        }
    };

    beforeEach(() => {
        queue = [];
        now = 1000;
        let id = 0;
        vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => {
            queue.push({ id: ++id, cb });
            return id;
        });
        vi.stubGlobal("cancelAnimationFrame", (handle: number) => {
            queue = queue.filter((f) => f.id !== handle);
        });
        Object.defineProperty(document, "timeline", { configurable: true, value: { get currentTime() { return now; } } });
    });
    afterEach(() => {
        vi.unstubAllGlobals();
        delete (document as { timeline?: unknown }).timeline;
    });

    it("the entry's play, then the link's pause in the same turn: the loop never runs", () => {
        const machine = useSceneMachine();
        const CUBE = "kf4-cube";
        const spin = spinGroup();
        const release = machine.register(CUBE, createGroupAdapter(() => spin.group));
        machine.dispatch({ type: "NAVIGATE", to: CUBE });
        machine.dispatch({ type: "SCENE_READY" });
        machine.dispatch({ type: "PLAY" });
        machine.dispatch({ type: "PAUSE" });
        expect(machine.status.value).toBe("paused");

        const at = spin.painted();
        frames(30);
        expect(spin.painted(), "the clock over half a second of a paused scene").toBe(at);
        expect(queue.length, "frames queued for a paused scene").toBe(0);
        expect(spin.group.playback.running, "the group's loop runs").toBe(false);

        // Play starts it, eased: the first frame drawn moves less than a full
        // frame's time, and it reaches full speed.
        machine.dispatch({ type: "PLAY" });
        const drawn: number[] = [spin.painted()];
        for (let i = 0; i < Math.ceil((EASE_IN_MS + 200) / FRAME); i++) {
            frames(1);
            drawn.push(spin.painted());
        }
        const steps = drawn.slice(1).map((t, k) => t - drawn[k]!);
        expect(steps.some((s) => s > 0), "the clock moves after Play").toBe(true);
        expect(steps.at(-1)!, "a frame at full speed").toBeCloseTo(FRAME, 0);
        release();
        spin.group.stop();
    });
});
