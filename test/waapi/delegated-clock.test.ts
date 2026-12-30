/**
 * A delegated play runs no frame loop. The compositor draws it, and the engine
 * reads the compositor's own clock: on a timer at each iteration boundary, and
 * whenever a caller asks for `t` or `paused`.
 *
 * jsdom has no WAAPI, so `Element.animate` is stubbed with a handle whose
 * `currentTime` runs on the faked clock, holds while paused, and which finishes
 * by itself, as the platform's does. `AnimationEvent` is stubbed too.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CSSKeyframesAnimation } from "../../src/animation/engine";
import { resolveEasing } from "../../src/animation/easing";
import type { InputAnimationOptions } from "../../src/animation/constants";

class ClockedHandle {
    playState: "running" | "paused" | "finished" | "idle" = "running";
    playbackRate = 1;
    finished: Promise<void>;
    private origin = performance.now();
    private held = 0;
    private end: number;
    private timer: ReturnType<typeof setTimeout> | undefined;
    private resolve!: () => void;
    private reject!: (error: unknown) => void;

    constructor(options: KeyframeAnimationOptions) {
        this.end =
            Number(options.delay ?? 0) + Number(options.duration) * (options.iterations ?? 1);
        this.finished = new Promise((resolve, reject) => {
            this.resolve = resolve;
            this.reject = reject;
        });
        this.schedule();
    }
    get currentTime(): number {
        return this.playState === "running"
            ? Math.min(this.held + performance.now() - this.origin, this.end)
            : this.held;
    }
    private schedule() {
        clearTimeout(this.timer);
        if (this.end === Infinity) return;
        this.timer = setTimeout(() => this.finish(), this.end - this.held);
    }
    pause() {
        this.held = this.currentTime;
        this.playState = "paused";
        clearTimeout(this.timer);
    }
    play() {
        if (this.playState === "running") return;
        this.origin = performance.now();
        this.playState = "running";
        this.schedule();
    }
    finish() {
        this.held = this.end;
        this.playState = "finished";
        this.resolve();
    }
    cancel() {
        clearTimeout(this.timer);
        this.playState = "idle";
        this.reject(new DOMException("cancelled", "AbortError"));
    }
}

let handles: ClockedHandle[] = [];
let raf: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
    vi.useFakeTimers({
        toFake: ["setTimeout", "clearTimeout", "requestAnimationFrame", "cancelAnimationFrame", "performance"],
    });
    handles = [];
    HTMLElement.prototype.animate = function (_frames, options) {
        const handle = new ClockedHandle(options as KeyframeAnimationOptions);
        handles.push(handle);
        return handle as unknown as globalThis.Animation;
    };
    vi.stubGlobal(
        "AnimationEvent",
        class extends Event {
            elapsedTime: number;
            constructor(type: string, init: AnimationEventInit) {
                super(type);
                this.elapsedTime = init.elapsedTime ?? 0;
            }
        },
    );
    raf = vi.spyOn(globalThis, "requestAnimationFrame");
});

afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    // @ts-expect-error — remove the stub
    delete HTMLElement.prototype.animate;
});

async function delegated(options: InputAnimationOptions) {
    const el = document.createElement("div");
    const anim = new CSSKeyframesAnimation({
        timingFunction: await resolveEasing("cubic-bezier(0.4, 0, 0.2, 1)"),
        ...options,
    });
    anim.setTargets(el);
    anim.fromString(`from { opacity: 0; } to { opacity: 1; }`);
    const events: string[] = [];
    for (const type of ["animationstart", "animationiteration", "animationend"]) {
        el.addEventListener(type, () => events.push(type.slice("animation".length)));
    }
    return { el, anim, events };
}

describe("a delegated play follows the compositor's clock", () => {
    it("asks for one frame, at the start, however long it runs", async () => {
        const { anim } = await delegated({ duration: 1000, iterationCount: Infinity });
        const playing = anim.play();
        await vi.advanceTimersByTimeAsync(5000);
        expect(handles).toHaveLength(1);
        expect(raf).toHaveBeenCalledTimes(1);
        anim.stop();
        await playing;
    });

    it("fires each boundary's event once and keeps `iteration` and `t` in step", async () => {
        const { anim, events } = await delegated({ duration: 1000, delay: 300, iterationCount: Infinity });
        const playing = anim.play();
        await vi.advanceTimersByTimeAsync(200);
        expect(events).toEqual([]);
        expect(anim.t).toBeCloseTo(-100, 6);
        await vi.advanceTimersByTimeAsync(150);
        expect(events).toEqual(["start"]);
        expect(anim.t).toBeCloseTo(50, 6);
        await vi.advanceTimersByTimeAsync(2000);
        // The engine opens every iteration with an `animationstart`, on both lanes.
        expect(events).toEqual(["start", "iteration", "start", "iteration", "start"]);
        expect(anim.iteration).toBe(2);
        expect(anim.t).toBeCloseTo(50, 6);
        anim.stop();
        await playing;
    });

    it("pause() holds the compositor and the clock at once, and resume() loses no time", async () => {
        const { anim, events } = await delegated({ duration: 1000, iterationCount: Infinity });
        const playing = anim.play();
        await vi.advanceTimersByTimeAsync(400);
        anim.pause();
        expect(handles[0]!.playState).toBe("paused");
        await vi.advanceTimersByTimeAsync(3000);
        expect(anim.t).toBeCloseTo(400, 6);
        expect(events).toEqual(["start"]);
        anim.resume();
        expect(handles[0]!.playState).toBe("running");
        await vi.advanceTimersByTimeAsync(599);
        expect(events).toEqual(["start"]);
        await vi.advanceTimersByTimeAsync(2);
        expect(events).toEqual(["start", "iteration", "start"]);
        anim.stop();
        await playing;
    });

    it("takes a pause and a play made on the handle as its own", async () => {
        const { anim, events } = await delegated({ duration: 1000, iterationCount: Infinity });
        const playing = anim.play();
        await vi.advanceTimersByTimeAsync(400);
        handles[0]!.pause();
        expect(anim.paused).toBe(true);
        expect(anim.playing()).toBe(false);
        handles[0]!.play();
        expect(anim.playing()).toBe(true);
        await vi.advanceTimersByTimeAsync(601);
        expect(events).toEqual(["start", "iteration", "start"]);
        anim.stop();
        await playing;
    });

    it("a finish closes the play whole: every event, then the rest frame, no handle left", async () => {
        const { el, anim, events } = await delegated({ duration: 100, iterationCount: 3, fillMode: "none" });
        await Promise.all([anim.play(), vi.advanceTimersByTimeAsync(400)]);
        expect(events).toEqual(["start", "iteration", "start", "iteration", "start", "end"]);
        expect(Number.parseFloat(el.style.opacity)).toBe(0);
        expect(handles[0]!.playState).toBe("idle");
        expect(anim.playing()).toBe(false);
    });

    it("a listener that stops the play mid-finish ends it there", async () => {
        const { el, anim, events } = await delegated({ duration: 100, iterationCount: 5 });
        el.addEventListener("animationiteration", () => anim.stop());
        const playing = anim.play();
        await vi.advanceTimersByTimeAsync(20);
        handles[0]!.finish();
        await playing;
        expect(events).toEqual(["start", "iteration"]);
        expect(anim.playing()).toBe(false);
    });

    it("the preference's own change event snaps it, between boundaries", async () => {
        let reduce = false;
        const listeners = new Set<(event: { matches: boolean }) => void>();
        const query = {
            get matches() {
                return reduce;
            },
            addEventListener: (_: string, fn: (event: { matches: boolean }) => void) => listeners.add(fn),
            removeEventListener: (_: string, fn: (event: { matches: boolean }) => void) => listeners.delete(fn),
        };
        vi.stubGlobal("matchMedia", () => query);
        const { el, anim, events } = await delegated({
            duration: 60_000,
            iterationCount: Infinity,
            respectReducedMotion: true,
        });
        const playing = anim.play();
        await vi.advanceTimersByTimeAsync(50);
        expect(anim.playing()).toBe(true);
        reduce = true;
        for (const fn of [...listeners]) fn({ matches: true });
        await playing;
        expect(anim.playing()).toBe(false);
        expect(events).toEqual(["start", "end"]);
        expect(Number.parseFloat(el.style.opacity)).toBe(1);
        expect(listeners.size).toBe(0);
    });
});
