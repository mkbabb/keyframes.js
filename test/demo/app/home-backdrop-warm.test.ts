/**
 * C3-KF-02 / C3-KF-03 (OD19 repair 3) — Home's backdrop (the hero Aurora) takes
 * the scenes' one load path. Its loader is registered under home's id, so
 * `loadScene(home)` (the switch's pre-transition await) resolves the backdrop
 * module, the idle warm covers it, and the dock's open Scene list warms
 * Home's row with the scenes' (never in the opening itself). A move into Home never fetches the chunk inside
 * the swap, and the new-state capture never holds a still-pending backdrop.
 */
import { describe, expect, it, vi } from "vitest";
import { defineComponent, h, nextTick } from "vue";
import { flushPromises, mount } from "@vue/test-utils";
import { TooltipProvider } from "@mkbabb/glass-ui/tooltip";
import ChromeDock from "@app/dock/ChromeDock.vue";
import { loadScene } from "../../../demo/app/scene/scenes";
import { HOME_SCENE_ID } from "@state";

const Glyph = defineComponent(() => () => h("span"));

describe("Home's backdrop is warmed and loaded like a scene", () => {
    it("loadScene(home) resolves the HeroAurora module before the transition", async () => {
        const mod = (await loadScene(HOME_SCENE_ID)) as { HERO_AURORA_OPACITY_CEILING?: number } | undefined;
        expect(mod?.HERO_AURORA_OPACITY_CEILING).toBeTypeOf("number");
    });

    it("the Scene list warms Home's row with the scenes', after it has landed and one to an idle period", async () => {
        const frames: FrameRequestCallback[] = [];
        const idles: Array<() => void> = [];
        const runAll = async (queue: Array<(t: number) => void>) => {
            for (const run of queue.splice(0)) run(performance.now());
            await flushPromises();
            await nextTick();
        };
        const warmed: string[] = [];
        const wrapper = mount(
            defineComponent(() => () =>
                h(TooltipProvider, null, () =>
                    h(ChromeDock, {
                        currentSceneId: "sequence",
                        scenes: [
                            { id: "sequence", label: "Sequence", icon: Glyph },
                            { id: "spring", label: "Spring", icon: Glyph },
                        ],
                        homeScene: { id: HOME_SCENE_ID, label: "Home", icon: Glyph },
                        isControlsPanelOpen: false,
                        onWarmScene: (id: string) => warmed.push(id),
                    }),
                ),
            ),
            { attachTo: document.body },
        );
        // The list's arrival, held open by hand.
        let land = (): void => {};
        const landed = new Promise<void>((resolve) => (land = resolve));
        const proto = Element.prototype as { getAnimations?: unknown };
        const before = proto.getAnimations;
        proto.getAnimations = function (this: Element) {
            return this.getAttribute("role") === "listbox"
                ? [{ effect: { getComputedTiming: () => ({ endTime: 200 }) }, finished: landed }]
                : [];
        };
        vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => frames.push(cb));
        vi.stubGlobal("requestIdleCallback", (cb: () => void) => idles.push(cb));
        vi.stubGlobal("cancelIdleCallback", () => {});
        try {
            // The keyboard opens reka's Select (jsdom has no pointer capture).
            await wrapper.find('[aria-label="Scene"]').trigger("keydown", { key: "Enter" });
            await flushPromises();
            for (let i = 0; i < 3; i++) {
                await runAll(frames);
                await runAll(idles);
            }
            expect(document.querySelector("[role=listbox]")).not.toBeNull();
            expect(warmed).toEqual([]);

            land();
            await flushPromises();
            for (let n = 1; n <= 3; n++) {
                await runAll(idles);
                expect(warmed).toHaveLength(n);
            }
            expect(warmed).toEqual([HOME_SCENE_ID, "sequence", "spring"]);
        } finally {
            wrapper.unmount();
            vi.unstubAllGlobals();
            if (before) proto.getAnimations = before;
            else delete proto.getAnimations;
        }
    });
});
