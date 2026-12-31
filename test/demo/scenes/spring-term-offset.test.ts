/**
 * A spring parameter's explanation is placed when it opens, not while a slider
 * is dragged.
 *
 * The distance from the word to the pane's outer edge was read in the facet's
 * render, so every value a dragged slider wrote forced a layout: 102 in one
 * drag at 1440, for two popovers that were shut.
 */
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { computed, defineComponent, h, nextTick, provide, ref } from "vue";
import { mount } from "@vue/test-utils";
import { TooltipProvider } from "@mkbabb/glass-ui/tooltip";
import { FOLD_EDGES_KEY } from "@components/instrument/pane/composables/useFoldLanding";
import { warmKfEngine } from "../../../demo/kf-engine";
import SpringPhysicsFacet from "../../../demo/scenes/spring/SpringPhysicsFacet.vue";

beforeAll(async () => {
    await warmKfEngine();
});
afterEach(() => vi.restoreAllMocks());

function mountFacet() {
    const demo = {
        response: ref(0.5),
        dampingFraction: ref(0.86),
        tracks: [],
        seedKeyframes: async () => ({ stops: 0, undo: () => {} }),
    };
    const wrapper = mount(
        defineComponent({
            setup() {
                // The desktop rail: the explanation stands past the pane's edge.
                provide(FOLD_EDGES_KEY, computed(() => ({ footed: new Set<string>(), headed: new Set<string>() })));
                return () =>
                    h(TooltipProvider, null, () => h("div", { class: "pane-frame" }, [h(SpringPhysicsFacet as never, { demo })]));
            },
        }),
        { attachTo: document.body },
    );
    return { demo, wrapper };
}

describe("the parameter's explanation is measured as it opens", () => {
    it("a dragged value reads no box; opening the word reads the word's", async () => {
        const { demo, wrapper } = mountFacet();
        await nextTick();
        const read: Element[] = [];
        vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
            read.push(this);
            return new DOMRect();
        });
        const words = () => read.filter((el) => el.matches(".param-term, .pane-frame"));
        for (const v of [0.6, 0.7, 0.8]) {
            demo.response.value = v;
            await nextTick();
        }
        expect(wrapper.text()).toContain("0.8");
        expect(words()).toHaveLength(0);

        await wrapper.find(".param-term").trigger("pointerdown", { pointerType: "mouse" });
        await nextTick();
        expect(words().length).toBeGreaterThan(0);
        wrapper.unmount();
    });
});
