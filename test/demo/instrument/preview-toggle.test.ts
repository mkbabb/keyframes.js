/**
 * X.KF.W13W.e · OA-61 (KF-W13.md §0cq :485-490) → X-DS pass 1 · KF-P1-01
 * (value.js X-DS.md; the owner, 2026-10-06: "visibility icon is just floating
 * meaninglessly") — ONE eye toggle for the ball preview, in every view that
 * carries it, SEATED in the ribbon's transport row.
 *
 * (1) census: the eye / eye-off glyph pair is imported by exactly one demo
 *     component, PlaybackRibbon — no duplicate toggle survives;
 * (2) every PlaybackRibbon mount binds the preview state (every view offers it);
 * (3) the eye has a home: it is a labelled Button, the ball track's dashed
 *     end disc (OD19-K4; it sat beside Reverse in a transport row), in
 *     flow — no out-of-flow eye remains on the
 *     preview; hidden keeps the preview's box (visibility, never display / v-if);
 * (4) the hide/show is a cross-fade + scale on the engine's own spring
 *     (`springTimingFunction(...).css`), and reduced motion keeps the fade
 *     and drops the travel (no scale, the row's height changes unanimated);
 * (5) behaviour: the wrapper carries the state and keeps the slotted preview
 *     mounted while hidden; it renders no control of its own (the press is the
 *     ribbon's, asserted in playback-ribbon-contract "OA-10").
 * Born RED at the pre-cure bytes (OA-61: no PreviewToggle; X-DS: the eye
 * absolutely positioned over the ghost dot).
 */
import { describe, expect, it } from "vitest";
import { h } from "vue";
import { mount } from "@vue/test-utils";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";

const ROOT = join(__dirname, "../../..");
const DEMO = join(ROOT, "demo");
const TOGGLE = "demo/components/playback/PreviewToggle.vue";
const RIBBON = "demo/components/playback/PlaybackRibbon.vue";

function walk(dir: string, out: string[] = []): string[] {
    for (const name of readdirSync(dir)) {
        const p = join(dir, name);
        if (statSync(p).isDirectory()) walk(p, out);
        else if (/\.(vue|ts)$/.test(name)) out.push(p);
    }
    return out;
}
const read = (rel: string) => readFileSync(join(ROOT, rel), "utf8");

describe("OA-61 · KF-P1-01 — one seated eye toggle for the ball preview", () => {
    it("(1) exactly one demo component imports the eye / eye-off glyphs", () => {
        const sites = walk(DEMO)
            .filter((p) => /import\s*\{[^}]*\bEye(Off)?\b[^}]*\}\s*from\s*"@lucide\/vue"/.test(readFileSync(p, "utf8")))
            .map((p) => relative(ROOT, p));
        expect(sites).toEqual([RIBBON]);
    });

    // X.KF.W13X.r4ribbon (A2-KE-L1-24) — the ribbon has ONE mount (RibbonBar,
    // off the ribbon seat); what used to be three mounts is three publishers of
    // a binding, and each binding carries the preview state.
    it("(2) the one PlaybackRibbon mount is bound off the seat, and every published binding carries the preview state", () => {
        const mounts = walk(DEMO)
            .filter((p) => /h\(PlaybackRibbon|<PlaybackRibbon\b/.test(readFileSync(p, "utf8")))
            .map((p) => relative(ROOT, p));
        expect(mounts).toEqual(["demo/components/instrument/pane/RibbonBar.vue"]);
        expect(read(mounts[0]!)).toMatch(/<PlaybackRibbon v-if="ribbon" v-bind="ribbon" \/>/);
        const publishers = walk(DEMO).filter((p) => /"onUpdate:preview"/.test(readFileSync(p, "utf8")));
        expect(publishers.map((p) => relative(ROOT, p)).sort()).toEqual([
            "demo/components/instrument/pane/channel-controls/ChannelControls.vue",
            "demo/components/instrument/transport/injectionKeys.ts",
            "demo/scenes/easing/EasingScene.vue",
            "demo/scenes/spring/SpringScene.vue",
        ]);
        for (const p of publishers.filter((p) => p.endsWith(".vue"))) {
            const src = readFileSync(p, "utf8");
            expect([relative(ROOT, p), /\bpreview:/.test(src), /ballPreview/.test(src)]).toEqual([relative(ROOT, p), true, true]);
        }
        // OD19-K4 — the toggle wraps the visualizer's stage (the discs stay).
        expect(read("demo/components/playback/AnimationVisualizer.vue")).toMatch(/<PreviewToggle\b/);
    });

    it("(3) the eye is seated as the ball track's end disc, in flow; hidden collapses its row", () => {
        const src = read(TOGGLE);
        // No control, and nothing out of flow, is left on the preview itself.
        expect(src).not.toMatch(/<Button\b|preview-toggle__eye/);
        expect(src).not.toMatch(/position:\s*absolute/);
        const hidden = src.match(/\[data-state="hidden"\] \.preview-toggle__body\s*\{([^}]*)\}/)![1]!;
        expect(hidden).toMatch(/visibility:\s*hidden/);
        expect(hidden).not.toMatch(/display:/);
        expect(src).not.toMatch(/v-if="state === 'hidden'|v-show/);
        // X-DS pass 1, C1 (KF-C1-04) — the hidden preview stays mounted but its
        // row collapses (1fr → 0fr on the same spring), leaving no empty slab.
        const root = src.match(/\.preview-toggle\[data-state="hidden"\]\s*\{([^}]*)\}/)![1]!;
        expect(root).toMatch(/grid-template-rows:\s*0fr/);
        expect(src).toMatch(/grid-template-rows var\(--preview-toggle-ms\) var\(--preview-ease\)/);

        // The ribbon: Reverse and the eye are labelled glass `quiet` Buttons.
        // X-DS pass 1, C1 (KF-C1-03): the eye is subordinate to Reverse and
        // does not wear Reverse's skin. OD19-K4 (the owner, 2026-10-19) — the
        // verb row is folded into the ball track: Reverse is the start disc
        // (the visualizer's `start` slot), the eye the dashed ghost disc (its
        // `end` slot); no separate row of verbs remains.
        const ribbon = read(RIBBON);
        const template = ribbon.slice(0, ribbon.indexOf("<script"));
        expect(template).not.toMatch(/-ms-\[calc\(0\.5rem_\+_1px\)\]/);
        const start = template.match(/<template #start>[\s\S]*?<\/template>/)![0];
        const end = template.match(/<template v-if="showEye" #end>[\s\S]*?<\/template>/)![0];
        expect(start).toMatch(/<span class="sr-only">Reverse<\/span>/);
        expect(start.match(/class="btn-playback [^"]*"/g)).toHaveLength(1);
        expect(end).toMatch(/aria-label="Ball preview"/);
        expect(end).toMatch(/:aria-pressed="preview !== 'hidden'"/);
        expect(end).not.toMatch(/btn-playback/);
        expect(end).toMatch(/border-dashed/);
        expect([start, end].map((t) => t.match(/emphasis="quiet"/g)?.length)).toEqual([1, 1]);
        expect(ribbon).not.toMatch(/position:\s*absolute/);
    });

    it("(4) cross-fade + scale on the engine's spring; reduced motion fades with no travel", () => {
        const src = read(TOGGLE);
        expect(src).toMatch(/springTimingFunction\([^)]*\)\.css/);
        expect(src).toMatch(/opacity var\(--preview-toggle-ms\) var\(--preview-ease\)/);
        expect(src).toMatch(/transform var\(--preview-toggle-ms\) var\(--preview-ease\)/);
        expect(src).toMatch(/transform:\s*scale\(/);
        const prm = src.match(/@media \(prefers-reduced-motion: reduce\)\s*\{([\s\S]*?)\n\}/)![1]!;
        // The body fades (opacity is a transitioned property)...
        expect(prm).toMatch(/\.preview-toggle__body\s*\{[^}]*transition:\s*opacity\s/);
        // ...and nothing travels: no transform or row-height leg runs, and the
        // hidden body keeps its size.
        expect(prm).not.toMatch(/transition:[^;]*\btransform\b/);
        expect(prm).not.toMatch(/grid-template-rows\s+var\(/);
        expect(prm).toMatch(/\[data-state="hidden"\] \.preview-toggle__body\s*\{[^}]*transform:\s*none/);
    });

    it("(5) the wrapper carries the state, keeps the preview mounted while hidden, and renders no control", async () => {
        const { default: PreviewToggle } = await import("../../../demo/components/playback/PreviewToggle.vue");
        const w = mount(PreviewToggle, {
            props: { state: "shown" },
            slots: { default: () => h("div", { "data-preview": "" }) },
            attachTo: document.body,
        });
        expect(w.find(".preview-toggle").attributes("data-state")).toBe("shown");
        await w.setProps({ state: "hidden" });
        expect(w.find(".preview-toggle").attributes("data-state")).toBe("hidden");
        expect(w.find("[data-preview]").exists()).toBe(true);
        expect(w.find("button").exists()).toBe(false);
        w.unmount();

        const bare = mount(PreviewToggle, { slots: { default: () => h("div", { "data-preview": "" }) } });
        expect(bare.find("button").exists()).toBe(false);
        expect(bare.find(".preview-toggle").attributes("data-state")).toBe("shown");
        bare.unmount();
    });
});
