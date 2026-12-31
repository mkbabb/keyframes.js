/**
 * The stage keeps the sheet's room from the page's first render.
 *
 * It was kept once the sheet had been measured, some frames after the first
 * paint: opened with `?sheet=1` on a phone the stage jumped up by half the
 * sheet (a layout shift of 0.62). A landscape phone's side sheet stands at its
 * peek on every scene, so its room is kept too.
 */
import { describe, expect, it } from "vitest";
import { nextTick } from "vue";
import { mount } from "@vue/test-utils";

let screen = { w: 390, h: 844 };
Object.defineProperty(window, "matchMedia", {
    configurable: true,
    value: (media: string) => ({
        media,
        matches: [...media.matchAll(/\((max|min)-(width|height): (\d+)px\)/g)].every(([, kind, axis, px]) => {
            const v = axis === "height" ? screen.h : screen.w;
            return kind === "max" ? v <= Number(px) : v >= Number(px);
        }),
        addEventListener: () => {},
        removeEventListener: () => {},
    }),
});

const { default: Group } = await import("@components/instrument/transport/AnimationControlsGroup.vue");
const { TooltipProvider } = await import("@mkbabb/glass-ui/tooltip");
const { warmKfEngine, kfEngine } = await import("../../../demo/kf-engine");
const { getStoredAnimationGroupControlOptions, _resetAnimationGroupsControlOptionsStore } = await import("../../../demo/state/controlOptionsStore");
const { h } = await import("vue");
await warmKfEngine();

type Kept = { block: string; inline: string; lift: string };

async function firstRender(w: number, ht: number, open: boolean, hideControls = false): Promise<Kept> {
    screen = { w, h: ht };
    Object.defineProperty(window, "innerWidth", { value: w, configurable: true });
    Object.defineProperty(window, "innerHeight", { value: ht, configurable: true });
    _resetAnimationGroupsControlOptionsStore();
    getStoredAnimationGroupControlOptions("cube").isControlsPanelOpen = open;
    const wrapper = mount({
        render: () => h(TooltipProvider, null, () => h(Group, { animationGroup: new (kfEngine().AnimationGroup)(), superKey: "cube", hideControls, hasControlSurfaces: false })),
    });
    // Before any tick: what the first paint is laid out from.
    const style = wrapper.find<HTMLElement>(".controls-layout").element.style;
    const kept = { block: style.getPropertyValue("--stage-sheet-reserve-block"), inline: style.getPropertyValue("--stage-sheet-reserve-inline"), lift: style.getPropertyValue("--stage-sheet-lift-inline") };
    await nextTick();
    wrapper.unmount();
    return kept;
}

describe("the sheet's room at the first render", () => {
    it("an upright phone whose address opens the sheet keeps its open size", async () => {
        const kept = await firstRender(390, 800, true);
        expect(kept).toEqual({ block: `${0.36 * 800}px`, inline: "0px", lift: "0px" });
    });
    it("an upright phone with the sheet shut keeps nothing", async () => {
        expect(await firstRender(390, 800, false)).toEqual({ block: "0px", inline: "0px", lift: "0px" });
    });
    it("a landscape phone keeps the side sheet's peek, and lifts by the rest when open", async () => {
        expect(await firstRender(800, 390, false)).toEqual({ block: "0px", inline: `${0.36 * 800}px`, lift: "0px" });
        const open = await firstRender(800, 390, true);
        expect(open.inline).toBe(`${0.36 * 800}px`);
        expect(parseFloat(open.lift)).toBeCloseTo(0.1 * 800, 5);
    });
    it("Home and a desk keep nothing", async () => {
        expect(await firstRender(390, 800, true, true)).toEqual({ block: "0px", inline: "0px", lift: "0px" });
        expect(await firstRender(1440, 900, true)).toEqual({ block: "0px", inline: "0px", lift: "0px" });
    });
});
