/**
 * test/demo/instrument/timeline-expanded-surface.test.ts — X.KF.W13X.timeline,
 * UIA-KF-085: expanded, the timeline's glass Card had its material stripped by
 * class overrides (`border-0 shadow-none bg-transparent`, `p-2 px-0`) inside a
 * hand-dressed wash cell. The Card is the surface in both modes; expanded, it
 * floats over the stage at glass's floating tier.
 *
 * The cell and the one-timeline half (KFA-56 / UIA-KF-019) are served:
 * `evidence/W13X/timeline/cell.mjs` — BEFORE ×2 3 timelines in the cell, the
 * card transparent inside a 16px wash; AFTER ×2 1 timeline, the card painted.
 *
 * X-DS r6 pass 5 (KF-C5-01 · KF-C5-02) — unfolded on the desktop rail the
 * timeline is a section of the pane's one frame: no card of its own, its verbs
 * in the pane ribbon.
 * X-DS r6 pass 6 (KF-C6-01) — and at 390 too: the expanded cell over the
 * stage (the last place the timeline drew a Card, stacked on the controls
 * sheet over the cube) is deleted with the `sheet` prop, so the timeline has
 * one place at every width and never draws a card of its own.
 *
 * FIFTY-FOURTH C — the fold is gone with the redesign (one track height): the
 * timeline still draws no card of its own, and its verbs still go to the pane
 * ribbon.
 */
import { afterEach, describe, expect, it } from "vitest";
import { defineComponent, h, markRaw } from "vue";
import { mount } from "@vue/test-utils";
import { TooltipProvider } from "@mkbabb/glass-ui/tooltip";

const { warmKfEngine, kfEngine } = await import("@kf-engine");
await warmKfEngine();
const KeyframeTimeline = (await import("../../../demo/components/instrument/timeline/KeyframeTimeline.vue")).default;

afterEach(() => {
    document.body.innerHTML = "";
});

const mountTimeline = () => {
    const target = document.createElement("div");
    document.body.appendChild(target);
    const animation = markRaw(
        new (kfEngine().CSSKeyframesAnimation)({ duration: 1000 } as never, target).fromString(
            "@keyframes surface { from { opacity: 0; } to { opacity: 1; } }",
        ),
    );
    return mount(
        defineComponent(() => () => h(TooltipProvider, null, () => h(KeyframeTimeline, { animation }))),
        { attachTo: document.body },
    );
};

describe("UIA-KF-085 → KF-C6-01 — the timeline draws no card of its own", () => {
    it("in the pane: no card of its own, the content keeps its inset", () => {
        const w = mountTimeline();
        expect(w.find(".card").exists()).toBe(false);
        expect(w.find(".cartoon-surface").exists()).toBe(false);
        const layer = w.get("[data-slot=configurator-layer]");
        expect(layer.get(".configurator-section-label").text()).toBe("Timeline");
        expect(layer.get(".configurator-layer-body").classes()).toContain("pb-4");
        w.unmount();
    });

    it("the `sheet` prop is retired with the expanded cell, and `expanded` with the fold", () => {
        const props = Object.keys((KeyframeTimeline as { props?: object }).props ?? {});
        expect(props).not.toContain("sheet");
        expect(props).not.toContain("expanded");
    });
});

describe("KF-C2-04 — the timeline's verbs go where the timeline goes", () => {
    const verbsIn = (root: Element) => root.querySelectorAll("[data-timeline-verb]").length;

    it("in the pane: the verbs are in the pane ribbon, not in the timeline body", async () => {
        const ribbon = document.createElement("div");
        ribbon.id = "timeline-ribbon-target";
        document.body.appendChild(ribbon);
        const w = mountTimeline();
        await w.vm.$nextTick();
        expect(verbsIn(ribbon)).toBe(3);
        expect(verbsIn(w.element as Element)).toBe(0);
        w.unmount();
    });

    it("with no ribbon in the document: the verbs stay with the timeline", async () => {
        const w = mountTimeline();
        await w.vm.$nextTick();
        expect(verbsIn(w.element as Element)).toBe(3);
        w.unmount();
    });
});
