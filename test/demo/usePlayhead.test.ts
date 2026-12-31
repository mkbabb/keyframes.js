import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { effectScope, nextTick, ref, shallowRef } from "vue";
import { usePlayhead } from "@composables/usePlayhead";

describe("usePlayhead: a playing clock on a glass Slider", () => {
    let now = 0;
    beforeEach(() => {
        now = 1000;
        vi.spyOn(performance, "now").mockImplementation(() => now);
    });
    afterEach(() => vi.restoreAllMocks());

    /** Glass's Slider, as far as the clock is concerned: a track with its fill, and a handle. */
    const PARTS = '<span class="slider-track"><span class="slider-range"></span></span><span class="slider-thumb"></span>';

    const mount = (playing: boolean) => {
        const el = document.createElement("div");
        el.innerHTML = PARTS;
        const t = ref(0);
        const live = ref(playing);
        const held = ref(false);
        const scope = effectScope();
        const model = scope.run(() =>
            usePlayhead(shallowRef(el), { value: () => t.value, max: () => 5000, playing: () => live.value, held: () => held.value }),
        )!;
        /** Run the clock at 60 Hz for `n` frames; how many frames wrote the model. */
        const run = async (n: number) => {
            let writes = 0;
            for (let i = 0; i < n; i++) {
                now += 1000 / 60;
                t.value += 1000 / 60;
                const was = model.value;
                await nextTick();
                if (model.value !== was) writes++;
            }
            return writes;
        };
        const part = (which: string) => el.querySelector<HTMLElement>(which)!;
        const drawn = () => (el.dataset.playhead === undefined ? null : Number(part(".slider-thumb").style.getPropertyValue("--playhead")) * 5000);
        return { el, t, live, held, model, run, part, drawn, scope };
    };

    it("playing and untouched, every frame is drawn and the model is written about once a second", async () => {
        const h = mount(true);
        expect(await h.run(120)).toBeLessThanOrEqual(3);
        expect(h.drawn()).toBeCloseTo(h.t.value, 6);
        expect(h.t.value - h.model.value).toBeLessThanOrEqual(1017);
        h.scope.stop();
    });

    it("a frame writes the fill and the handle alone: nothing around them carries the clock", async () => {
        const h = mount(true);
        await h.run(10);
        const at = h.part(".slider-thumb").style.getPropertyValue("--playhead");
        expect(Number(at)).toBeGreaterThan(0);
        expect(h.part(".slider-range").style.getPropertyValue("--playhead")).toBe(at);
        expect(h.el.style.getPropertyValue("--playhead")).toBe("");
        expect(h.part(".slider-track").style.getPropertyValue("--playhead")).toBe("");
        h.scope.stop();
    });

    it("the moment play stops, the model is the clock's own value and then the paint lets go", async () => {
        const h = mount(true);
        await h.run(30);
        h.t.value += 7;
        h.live.value = false;
        await nextTick();
        expect(h.model.value).toBe(h.t.value);
        expect(h.drawn() ?? h.t.value).toBeCloseTo(h.t.value, 6);
        await nextTick();
        expect(h.drawn()).toBeNull();
        h.scope.stop();
    });

    it("under a mouse the model carries the clock, about twenty writes a second", async () => {
        const h = mount(true);
        await h.run(10);
        h.el.dispatchEvent(new PointerEvent("pointerenter", { pointerType: "mouse" }));
        await nextTick();
        await nextTick();
        expect(h.drawn()).toBeNull();
        expect(h.model.value).toBe(h.t.value);
        expect(await h.run(60)).toBe(20);
        h.el.dispatchEvent(new PointerEvent("pointerleave", { pointerType: "mouse" }));
        await h.run(1);
        expect(h.drawn()).toBeCloseTo(h.t.value, 6);
        h.scope.stop();
    });

    it("the mouse gone, the fill sets out from where glass drew it and closes on the clock with no jump", async () => {
        const h = mount(true);
        // A band 200 px long with a 20 px handle, drawn 9 px (a twentieth of the travel) behind the clock.
        const box = (left: number, width: number) => () => ({ left, width }) as DOMRect;
        await h.run(60);
        h.el.dispatchEvent(new PointerEvent("pointerenter", { pointerType: "mouse" }));
        await h.run(30);
        const lag = 0.05 * 5000;
        h.el.querySelector<HTMLElement>(".slider-track")!.getBoundingClientRect = box(100, 200);
        h.el.querySelector<HTMLElement>(".slider-thumb")!.getBoundingClientRect = box(
            100 + 180 * ((h.t.value + 1000 / 60 - lag) / 5000),
            20,
        );
        const before = h.t.value + 1000 / 60 - lag;
        h.el.dispatchEvent(new PointerEvent("pointerleave", { pointerType: "mouse" }));
        await h.run(1);
        let last = h.drawn()!;
        expect(last).toBeCloseTo(before, 3);
        for (let i = 0; i < 24; i++) {
            await h.run(1);
            const step = h.drawn()! - last;
            // Always forward, and never more than the clock's own frame and a tenth of the gap.
            expect(step).toBeGreaterThan(0);
            expect(step).toBeLessThan(1000 / 60 + lag / 10);
            last = h.drawn()!;
        }
        expect(last).toBeCloseTo(h.t.value, 6);
        h.scope.stop();
    });

    it("a press takes the paint off at once, and at rest every value is the model's", async () => {
        const h = mount(true);
        await h.run(10);
        h.held.value = true;
        await nextTick();
        expect(h.model.value).toBe(h.t.value);
        h.live.value = false;
        await nextTick();
        await nextTick();
        expect(h.drawn()).toBeNull();
        expect(await h.run(20)).toBe(20);
        h.scope.stop();
    });
});
