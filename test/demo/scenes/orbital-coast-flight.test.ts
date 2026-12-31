import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mount } from "@vue/test-utils";
import { nextTick, ref } from "vue";
import OrbitalDrag from "../../../demo/scenes/cube/orbital-drag/OrbitalDrag.vue";
import { quatAngleBetween, quatFromAxisAngle, quatMultiply, type Quat, type Vec3 } from "../../../demo/scenes/cube/orbital-drag/arcball";
import { MAX_TURN_ERROR, sampleTurn } from "../../../demo/scenes/cube/orbital-drag/coastFlight";
import { MAX_COAST_RATE, ROTATE_FRICTION, coastDuration, coastTravel } from "../../../demo/scenes/cube/orbital-drag/composables/inertiaDecay";
import { defaultTransformState } from "../../../demo/scenes/cube/orbital-drag/transform";
import { shown } from "./orbit-shown";

/**
 * The coast in flight: once let go, the turn is solved once and handed to the
 * browser (jsdom has no Web Animations, so a stand-in keeps what it is given
 * and is read as a browser reads it: rotate3d by its angle along the segment).
 */
const DEG = Math.PI / 180;
/** The catch may stand this far from the solver (rad): rounding only. */
const CATCH_TOLERANCE = 1e-6;

const k = ROTATE_FRICTION;
const turned = (w0: number, t: number) => (w0 / k) * (1 - Math.exp(-k * t));

describe("the samples of a coast", () => {
    it.each([1, 6, 15, MAX_COAST_RATE])("ω₀ = %d rad/s: every instant within 0.05° of the solver (1 % over, between the grid), and no sample spare", (w0) => {
        const duration = coastDuration(w0);
        const turn = { axis: [0, 1, 0] as Vec3, duration, at: (t: number) => turned(w0, t) };
        const samples = sampleTurn(turn);
        let worst = 0;
        let i = 0;
        for (let n = 0; n <= 20_000; n++) {
            const u = n / 20_000;
            while (i < samples.length - 2 && samples[i + 1]!.offset < u) i++;
            const a = samples[i]!;
            const b = samples[i + 1]!;
            const at = a.angle + ((b.angle - a.angle) * (u - a.offset)) / (b.offset - a.offset);
            worst = Math.max(worst, Math.abs(at - turned(w0, u * duration)));
        }
        expect(worst).toBeLessThanOrEqual(MAX_TURN_ERROR * 1.01);
        // The error is spent, not left over: the count comes from it.
        expect(worst).toBeGreaterThan(MAX_TURN_ERROR * 0.8);
        expect(samples.length).toBeLessThan(110);
        expect(samples.at(-1)!.offset).toBe(1);
        expect(samples.at(-1)!.angle).toBeCloseTo(coastTravel(w0), 9);
    });
});

interface Run {
    keyframes: Keyframe[];
    duration: number;
    startTime: number;
    onfinish: (() => void) | null;
    cancelled: boolean;
}
let now = 0;
let queue: FrameRequestCallback[] = [];
let runs: Run[] = [];

beforeEach(() => {
    now = 1000;
    queue = [];
    runs = [];
    vi.spyOn(performance, "now").mockImplementation(() => now);
    vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => queue.push(cb));
    vi.stubGlobal("cancelAnimationFrame", () => (queue = []));
    Object.defineProperty(Element.prototype, "animate", {
        configurable: true,
        writable: true,
        value: (keyframes: Keyframe[], { duration }: { duration: number }) => {
            const run: Run & { cancel: () => void } = { keyframes, duration, startTime: NaN, onfinish: null, cancelled: false, cancel: () => (run.cancelled = true) };
            runs.push(run);
            return run;
        },
    });
});
afterEach(() => {
    delete (Element.prototype as { animate?: unknown }).animate;
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
});

const frame = (dt = 1000 / 120) => {
    now += dt;
    const due = queue;
    queue = [];
    for (const cb of due) cb(now);
};
const ptr = (type: string, x: number, y: number) => {
    const e = new PointerEvent(type, { clientX: x, clientY: y, pointerId: 1, pointerType: "mouse", bubbles: true });
    Object.defineProperty(e, "timeStamp", { value: now });
    return e;
};

/** Flick to the right and up, let go, and run the frame that hands over. */
const flick = async () => {
    const model = ref(structuredClone(defaultTransformState));
    const w = mount(OrbitalDrag, {
        props: { applyTransformToContainer: true, modelValue: model.value, "onUpdate:modelValue": (v: typeof model.value) => (model.value = v) },
        attachTo: document.body,
    });
    await nextTick();
    const el = w.element as HTMLElement;
    el.dispatchEvent(ptr("pointerdown", 0, 0));
    for (let i = 1; i <= 12; i++) {
        frame();
        document.dispatchEvent(ptr("pointermove", i * 7, i * -3));
    }
    frame();
    document.dispatchEvent(ptr("pointerup", 84, -36));
    frame();
    return { w, el, model };
};

const TURN = /rotate3d\(([^)]+)deg\)/g;
/** The attitude the browser draws `ms` into a run. */
const drawnAt = (run: Run, ms: number): Quat => {
    const u = ms / run.duration;
    const i = Math.max(1, run.keyframes.findIndex((f) => f.offset! >= u));
    const [a, b] = [run.keyframes[i - 1]!, run.keyframes[i]!];
    const turns = (f: Keyframe) => [...String(f.transform).matchAll(TURN)].map((m) => m[1]!.split(",").map(Number));
    const [ta, qa] = turns(a);
    const [tb, qb] = turns(b);
    // One axis and one start throughout: only the angle moves.
    expect(tb!.slice(0, 3)).toEqual(ta!.slice(0, 3));
    expect(qb).toEqual(qa);
    const deg = ta![3]! + ((tb![3]! - ta![3]!) * (u - a.offset!)) / (b.offset! - a.offset!);
    return quatMultiply(quatFromAxisAngle(ta!.slice(0, 3) as Vec3, deg * DEG), quatFromAxisAngle(qa!.slice(0, 3) as Vec3, qa![3]! * DEG));
};

describe("the coast in flight", () => {
    it("the frame that lets go hands the turn over once, from its own pose and clock, and asks for no more frames", async () => {
        const { w, el } = await flick();
        expect(runs).toHaveLength(1);
        expect(queue).toHaveLength(0);
        expect(runs[0]!.startTime).toBe(now);
        expect(quatAngleBetween(drawnAt(runs[0]!, 0), shown(el).quaternion)).toBeLessThan(1e-6);
        w.unmount();
        expect(runs[0]!.cancelled).toBe(true);
    });

    it.each([3, 61, 407.3, 1200])("a hand %d ms on catches the pose of that instant, and holds it", async (ms) => {
        const { w, el } = await flick();
        const run = runs[0]!;
        const axisAndRate = drawnAt(run, 0);
        const seen = drawnAt(run, ms);
        now += ms;
        el.dispatchEvent(ptr("pointerdown", 0, 0));
        expect(run.cancelled).toBe(true);
        const caught = shown(el).quaternion;
        // What the browser drew is within the samples' error of what is held.
        expect(quatAngleBetween(caught, seen)).toBeLessThan(MAX_TURN_ERROR + CATCH_TOLERANCE);
        expect(quatAngleBetween(caught, axisAndRate)).toBeGreaterThan(0.001);
        frame();
        expect(quatAngleBetween(shown(el).quaternion, caught)).toBeLessThan(CATCH_TOLERANCE);
        expect(runs).toHaveLength(1);
        w.unmount();
    });

    it("the caught pose is the solver's, as a coast without flight has it", async () => {
        const a = await flick();
        now += 333;
        a.el.dispatchEvent(ptr("pointerdown", 0, 0));
        const caught = shown(a.el).quaternion;
        a.w.unmount();
        // The same hand on a page without Web Animations: the loop's own coast.
        delete (Element.prototype as { animate?: unknown }).animate;
        now = 1000;
        queue = [];
        const b = await flick();
        frame(333);
        expect(quatAngleBetween(shown(b.el).quaternion, caught)).toBeLessThan(CATCH_TOLERANCE);
        b.w.unmount();
    });

    it("left alone it rests where the solver rests, and the model has it", async () => {
        const { w, el, model } = await flick();
        const run = runs[0]!;
        now += run.duration + 400;
        run.onfinish!();
        expect(run.cancelled).toBe(true);
        expect(quatAngleBetween(shown(el).quaternion, drawnAt(run, run.duration))).toBeLessThan(CATCH_TOLERANCE);
        expect(quatAngleBetween(model.value.quaternion as Quat, shown(el).quaternion)).toBeLessThan(CATCH_TOLERANCE);
        expect(queue).toHaveLength(0);
        w.unmount();
    });

    it("the wheel turns a coasting die without stopping it: the loop takes it, then hands it back", async () => {
        const { w, el } = await flick();
        frame(100);
        const e = new WheelEvent("wheel", { deltaY: 4, bubbles: true, cancelable: true });
        Object.defineProperty(e, "timeStamp", { value: now });
        el.dispatchEvent(e);
        const before = drawnAt(runs[0]!, 100);
        frame();
        expect(runs[0]!.cancelled).toBe(true);
        expect(quatAngleBetween(shown(el).quaternion, before)).toBeLessThan(0.2);
        for (let i = 0; i < 60 && runs.length < 2; i++) frame();
        expect(runs).toHaveLength(2);
        expect(quatAngleBetween(drawnAt(runs[1]!, 0), shown(el).quaternion)).toBeLessThan(1e-6);
        w.unmount();
    });
});
