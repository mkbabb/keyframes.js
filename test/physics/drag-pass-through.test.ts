import { describe, expect, it } from "vitest";
import { Draggable, drag2D } from "../../src/animation/orchestration/drag";
import { SpringProgress, springKeyframes } from "../../src/animation/physics/spring";

/** Dispatch a PointerEvent with a deterministic `timeStamp` (ms). */
function firePointer(
    el: HTMLElement,
    type: string,
    { pointerId = 1, clientX = 0, clientY = 0, t }: {
        pointerId?: number;
        clientX?: number;
        clientY?: number;
        t: number;
    },
): void {
    const e = new PointerEvent(type, { pointerId, clientX, clientY });
    Object.defineProperty(e, "timeStamp", { value: t, configurable: true });
    el.dispatchEvent(e);
}

function makeEl(): HTMLElement {
    const el = document.createElement("div");
    document.body.appendChild(el);
    return el;
}

/** An accelerating pointer path: x(t) = 0.01·t² px, a move every 16 ms. */
const path = (t: number): number => 0.01 * t * t;
const MOVES = Array.from({ length: 11 }, (_, i) => i * 16); // 0 … 160 ms

/** The estimator over a window: Δx / Δt across the samples it keeps, in px/s. */
function windowSpeed(windowMs: number, upAt: number): number {
    const kept = [...MOVES.filter((t) => t > 0), upAt].filter((t) => t >= upAt - windowMs);
    const first = kept[0]!;
    return ((path(upAt) - path(first)) / (upAt - first)) * 1000;
}

describe("Draggable passThrough — the pointer written straight through", () => {
    it("while held, the value is the pointer's on every move, with no lag", () => {
        const el = makeEl();
        const d = new Draggable({ axis: "x", passThrough: true });
        d.attach(el);
        const seen: number[] = [];
        d.subscribe((v) => seen.push(v));

        firePointer(el, "pointerdown", { clientX: 0, t: 0 });
        for (const x of [10, 35, 80, 140, 210, 205, 190]) {
            const before = seen.length;
            firePointer(el, "pointermove", { clientX: x, t: 0 });
            expect(d.value).toBe(x);
            expect(d.spring.target).toBe(x);
            expect(d.velocity).toBe(0);
            expect(d.spring.settled).toBe(true);
            // Each move emits the pointer's value once.
            expect(seen.length).toBe(before + 1);
            expect(seen[seen.length - 1]).toBe(x);
            // A frame that runs while held does not move it: nothing chases.
            d.spring.tickDt(16);
            expect(d.value).toBe(x);
        }
        d.dispose();
    });

    it("at release, the spring starts with the estimator's speed over velocityWindow", () => {
        for (const velocityWindow of [80, 100]) {
            const el = makeEl();
            const spring = new SpringProgress({ response: 0.4, dampingFraction: 0.8 });
            const d = new Draggable({ axis: "x", passThrough: true, velocityWindow, spring });
            d.attach(el);

            firePointer(el, "pointerdown", { clientX: path(0), t: 0 });
            for (const t of MOVES.slice(1)) {
                firePointer(el, "pointermove", { clientX: path(t), t });
                expect(d.value).toBe(path(t));
            }
            firePointer(el, "pointerup", { clientX: path(160), t: 160 });

            const expected = windowSpeed(velocityWindow, 160);
            expect(d.dragging).toBe(false);
            expect(d.value).toBe(path(160));
            expect(d.velocity).toBeCloseTo(expected, 9);
            expect(d.settled).toBe(false);

            // The spring runs from release: the keyframes built from the release
            // state are the trajectory the spring itself steps.
            const kf = springKeyframes({
                response: 0.4,
                dampingFraction: 0.8,
                initial: d.value,
                initialVelocity: d.velocity,
                target: d.spring.target,
                tolerance: 0.01,
            });
            d.spring.tickDt(50);
            expect(d.value).toBeGreaterThan(path(160)); // it carries on past the hand
            expect(d.value).toBeCloseTo(kf.at(0.05).value, 9);
            expect(d.velocity).toBeCloseTo(kf.at(0.05).velocity, 9);
            d.dispose();
        }
        // The two windows read different speeds off the same accelerating path.
        expect(windowSpeed(80, 160)).not.toBeCloseTo(windowSpeed(100, 160), 0);
    });

    it("with snap, the release heads for the snap target at the release speed", () => {
        const el = makeEl();
        const d = new Draggable({ axis: "x", passThrough: true, snap: [0, 300, 600] });
        d.attach(el);
        firePointer(el, "pointerdown", { clientX: 100, t: 0 });
        firePointer(el, "pointermove", { clientX: 150, t: 50 });
        expect(d.value).toBe(150);
        firePointer(el, "pointerup", { clientX: 200, t: 100 });
        expect(d.value).toBe(200);
        expect(d.velocity).toBeCloseTo(1000, 9);
        expect(d.spring.target).toBe(300); // 200 + 1000/5 projects to 400 → 300
        d.dispose();
    });

    it("with bounds, the held value is rubber-banded and the release leaves from it", () => {
        const el = makeEl();
        const d = new Draggable({
            axis: "x",
            passThrough: true,
            bounds: { min: 0, max: 100 },
            rubberBand: 0.5,
        });
        d.attach(el);
        firePointer(el, "pointerdown", { clientX: 50, t: 0 });
        firePointer(el, "pointermove", { clientX: 140, t: 50 });
        expect(d.value).toBe(120); // 100 + 40 · 0.5
        firePointer(el, "pointerup", { clientX: 140, t: 100 });
        // No jump at release: the spring leaves from the value on show …
        expect(d.value).toBe(120);
        // … and settles back inside the bounds.
        expect(d.spring.target).toBe(100);
        d.dispose();
    });

    it("with snap, the release emission already reads the snap target", () => {
        const el = makeEl();
        const d = new Draggable({ axis: "x", passThrough: true, snap: [0, 300, 600] });
        d.attach(el);
        const released: Array<{ value: number; velocity: number; target: number }> = [];
        d.subscribe((value, velocity) => {
            if (!d.dragging) released.push({ value, velocity, target: d.spring.target });
        });
        firePointer(el, "pointerdown", { clientX: 100, t: 0 });
        firePointer(el, "pointermove", { clientX: 150, t: 50 });
        firePointer(el, "pointerup", { clientX: 200, t: 100 });

        expect(released).toHaveLength(1);
        // The target is final at the emission: 200 + 1000/5 projects to 400 → 300.
        expect(released[0]!.target).toBe(300);
        // The emitted state is the release itself: the value on show at the hand's speed.
        expect(released[0]!.value).toBe(200);
        expect(released[0]!.velocity).toBeCloseTo(1000, 9);
        expect(d.spring.target).toBe(300);
        d.dispose();
    });

    it("with bounds, the release emission already reads the bound it settles to", () => {
        const el = makeEl();
        const d = new Draggable({
            axis: "x",
            passThrough: true,
            bounds: { min: 0, max: 100 },
            rubberBand: 0.4,
        });
        d.attach(el);
        const released: Array<{ value: number; velocity: number; target: number }> = [];
        d.subscribe((value, velocity) => {
            if (!d.dragging) released.push({ value, velocity, target: d.spring.target });
        });
        firePointer(el, "pointerdown", { clientX: 50, t: 0 });
        firePointer(el, "pointermove", { clientX: 150, t: 50 });
        firePointer(el, "pointerup", { clientX: 200, t: 100 });

        expect(released).toHaveLength(1);
        expect(released[0]!.target).toBe(100);
        // The emission leaves from the banded value on show, 100 + 100 · 0.4.
        expect(released[0]!.value).toBe(140);
        expect(released[0]!.velocity).toBe(d.velocity);
        expect(d.value).toBe(140);
        expect(d.spring.target).toBe(100);
        d.dispose();
    });

    it("released in the rubber-band zone, the release speed is the banded value's speed", () => {
        // The pointer runs at 625 px/s, all of it past max: the value on show
        // moves at rubberBand × that, 250/s.
        const bounds = { min: 0, max: 100 };
        const rubberBand = 0.4;
        const band = (x: number): number => (x > bounds.max ? bounds.max + (x - bounds.max) * rubberBand : x);
        const pointer = (t: number): number => 150 + 0.625 * t;
        const release = (options: { passThrough: boolean; max: number }) => {
            const el = makeEl();
            const d = new Draggable({
                axis: "x",
                passThrough: options.passThrough,
                bounds: { min: bounds.min, max: options.max },
                rubberBand,
            });
            d.attach(el);
            let emitted: number | undefined;
            d.subscribe((_, velocity) => {
                if (!d.dragging) emitted = velocity;
            });
            firePointer(el, "pointerdown", { clientX: pointer(0), t: 0 });
            for (const t of MOVES.slice(1)) firePointer(el, "pointermove", { clientX: pointer(t), t });
            firePointer(el, "pointerup", { clientX: pointer(160), t: 160 });
            const out = { value: d.value, velocity: d.velocity, emitted };
            d.dispose();
            return out;
        };

        // The estimator over the default 100 ms window keeps the samples from 64 ms on.
        const bandedSpeed = ((band(pointer(160)) - band(pointer(64))) / (160 - 64)) * 1000;
        const pointerSpeed = ((pointer(160) - pointer(64)) / (160 - 64)) * 1000;
        expect(bandedSpeed).toBeCloseTo(250, 9);
        expect(pointerSpeed).toBeCloseTo(625, 9);

        const held = release({ passThrough: true, max: bounds.max });
        expect(held.value).toBe(band(pointer(160)));
        expect(held.velocity).toBeCloseTo(bandedSpeed, 9);
        expect(held.emitted).toBeCloseTo(bandedSpeed, 9);

        // Inside the bounds nothing is banded: the release speed is the pointer's.
        expect(release({ passThrough: true, max: 1000 }).velocity).toBeCloseTo(pointerSpeed, 9);
        // Without passThrough the release speed is the pointer's, as before.
        expect(release({ passThrough: false, max: bounds.max }).velocity).toBeCloseTo(pointerSpeed, 9);
    });

    it("drag2D takes it per axis", () => {
        const el = makeEl();
        const h = drag2D(el, { x: { passThrough: true }, y: { passThrough: true } });
        firePointer(el, "pointerdown", { clientX: 0, clientY: 0, t: 0 });
        firePointer(el, "pointermove", { clientX: 30, clientY: -20, t: 16 });
        expect(h.x.value).toBe(30);
        expect(h.y.value).toBe(-20);
        h.dispose();
    });
});

describe("Draggable without passThrough — unchanged", () => {
    it("the pointer is a live spring target the spring chases", () => {
        const el = makeEl();
        const d = new Draggable({ axis: "x" });
        d.attach(el);
        firePointer(el, "pointerdown", { clientX: 0, t: 0 });
        firePointer(el, "pointermove", { clientX: 120, t: 16 });
        expect(d.spring.target).toBe(120);
        // The value lags the pointer until the spring steps toward it.
        expect(d.value).toBe(0);
        d.spring.tickDt(16);
        expect(d.value).toBeGreaterThan(0);
        expect(d.value).toBeLessThan(120);
        d.dispose();
    });

    it("velocityWindow is per Draggable", () => {
        const speeds = [80, 100].map((velocityWindow) => {
            const el = makeEl();
            const d = new Draggable({ axis: "x", velocityWindow });
            d.attach(el);
            firePointer(el, "pointerdown", { clientX: 0, t: 0 });
            for (const t of MOVES.slice(1)) firePointer(el, "pointermove", { clientX: path(t), t });
            firePointer(el, "pointerup", { clientX: path(160), t: 160 });
            const v = d.velocity;
            d.dispose();
            return v;
        });
        expect(speeds[0]).toBeCloseTo(windowSpeed(80, 160), 9);
        expect(speeds[1]).toBeCloseTo(windowSpeed(100, 160), 9);
    });
});
