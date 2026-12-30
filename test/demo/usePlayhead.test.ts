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

    const mount = (playing: boolean) => {
        const el = document.createElement("div");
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
        const drawn = () => (el.dataset.playhead === undefined ? null : Number(el.style.getPropertyValue("--playhead")) * 5000);
        return { el, t, live, held, model, run, drawn, scope };
    };

    it("playing and untouched, every frame is drawn and the model is written about once a second", async () => {
        const h = mount(true);
        expect(await h.run(120)).toBeLessThanOrEqual(3);
        expect(h.drawn()).toBeCloseTo(h.t.value, 6);
        expect(h.t.value - h.model.value).toBeLessThanOrEqual(1017);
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
