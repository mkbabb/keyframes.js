/**
 * X.KF.W13X.sections — the section-header rows' falsifiers (KF-W13 addenda (c)/(d);
 * AUDIT-2 A2-KE-L1-8 · A2-KE-L3-15; the RibbonBar limbs re-homed here by
 * `.timeline` / `.keyframes`: UIA-KF-173 · UIA-KF-175 · UIA-KF-179).
 *
 * (1) addendum (c) — every section action that sat alone on a body row (reset,
 *     refresh) rides its section's glass header (`ConfiguratorLayer #actions`,
 *     glass 10.1.0 O-68). Census: in the scene sources and the controls pane, a
 *     reset/refresh glyph appears only inside an `#actions` slot.
 * (2) the matrix Reset: MatrixEditor's "Transform matrix" layer carries it in
 *     `#actions`; CubeScene no longer hands the ribbon a lone Reset card.
 * (3) detached (addendum (c), shaped as fourier `f-w14v-detached.spec.ts`): every
 *     glass `Configurator` the demo mounts with a stage and an aside wears
 *     `layout="detached"` (the served `da` probe reads the band itself).
 * (4) A2-KE-L1-8 — the scene stage header is ONE component: every stage site
 *     renders `SceneStageHeader`; no stage paints a status badge (restraint).
 * (5) A2-KE-L3-15 · UIA-KF-179 → FIFTY-FOURTH C — the Timeline's verbs are ONE
 *     row: a centred glass dock of named seats, the Keyframes ribbon's idiom
 *     (owner [42]), never wrapping.
 * (6) UIA-KF-175 — Apply CSS is a toggle and says so (`aria-pressed`).
 * (7) UIA-KF-173 — the two clipboard verbs are named for what they copy.
 */
import { afterEach, describe, expect, it } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { createApp, h, markRaw, reactive } from "vue";
import {
    CHANNEL_COMMANDS_KEY,
    createChannelCommandSeat,
} from "../../../demo/components/instrument/transport/injectionKeys";
import RibbonBar from "@components/instrument/pane/RibbonBar.vue";
import KeyframeTimeline from "../../../demo/components/instrument/timeline/KeyframeTimeline.vue";
import { TooltipProvider } from "@mkbabb/glass-ui/tooltip";

const ROOT = process.cwd();
const read = (rel: string) => readFileSync(join(ROOT, rel), "utf8");
function vueFiles(dir: string): string[] {
    const out: string[] = [];
    for (const name of readdirSync(join(ROOT, dir))) {
        const rel = `${dir}/${name}`;
        if (statSync(join(ROOT, rel)).isDirectory()) out.push(...vueFiles(rel));
        else if (name.endsWith(".vue")) out.push(rel);
    }
    return out;
}
const withoutImports = (src: string) => src.replace(/^import[\s\S]*?from\s+["'][^"']+["'];?$/gm, "");
const withoutActions = (src: string) => src.replace(/<template #actions>[\s\S]*?<\/template>/g, "");
const withoutComments = (src: string) => src.replace(/<!--[\s\S]*?-->/g, "").replace(/^\s*\/\/.*$/gm, "");

describe("(1) addendum (c) — no reset/refresh action on a body row", () => {
    const files = [...vueFiles("demo/scenes"),
        // the pane's own two files (their directory was transport/controls-pane until A2-KE-L1-15 (a))
        "demo/components/instrument/pane/ControlsPaneWrapper.vue",
        "demo/components/instrument/pane/RibbonBar.vue",
    ];
    it.each(files)("%s", (rel) => {
        const body = withoutActions(withoutComments(withoutImports(read(rel))));
        expect(body).not.toMatch(/<(RotateCcw|RefreshCw|RotateCw)\b|h\((RotateCcw|RefreshCw|RotateCw)\b/);
        expect(body).not.toMatch(/>\s*Reset\s*</);
        expect(body).not.toMatch(/"\s*Reset\s*"\]/);
    });
});

describe("(2) the matrix Reset rides the Transform matrix header", () => {
    it("MatrixEditor's ConfiguratorLayer #actions raises resetMatrix; no body row holds it", () => {
        const src = read("demo/scenes/cube/matrix-editor/MatrixEditor.vue");
        const tpl = src.slice(src.indexOf("<template>"), src.lastIndexOf("</template>"));
        const actions = tpl.match(/<ConfiguratorLayer[^>]*label="Transform matrix"[\s\S]*?<template #actions>([\s\S]*?)<\/template>/)?.[1] ?? "";
        expect(actions, "a Transform matrix ConfiguratorLayer with an #actions slot").not.toBe("");
        expect(actions).toMatch(/emit\(\s*["']resetMatrix["']\s*\)/);
        expect(tpl.replace(actions, "")).not.toMatch(/resetMatrix/);
    });
    it("CubeScene wires the header's reset and hands the ribbon no lone Reset", () => {
        const src = read("demo/scenes/cube/CubeScene.vue");
        expect(src).toMatch(/onResetMatrix:\s*resetMatrix/);
        expect(src).not.toMatch(/const ribbonContent\b/);
    });
});

describe("(3) detached — every stage+aside Configurator wears layout=\"detached\"", () => {
    const files = vueFiles("demo").filter((f) => !f.startsWith("demo/components/ui/"));
    it("census", () => {
        const mounts = files.flatMap((rel) => [...read(rel).matchAll(/<Configurator\b[^>]*>/g)].map((m) => ({ rel, tag: m[0] })));
        for (const m of mounts) expect(m.tag, m.rel).toMatch(/layout="detached"/);
    });
});

describe("(4) A2-KE-L1-8 — one scene stage header", () => {
    const SITES = [
        "demo/scenes/spring/SpringTarget.vue",
        "demo/scenes/sequence/SequenceTarget.vue",
        "demo/scenes/easing/EasingTarget.vue",
        "demo/scenes/square/SquareScene.vue",
    ];
    it.each(SITES)("%s renders SceneStageHeader", (rel) => {
        const src = read(rel);
        expect(src).toMatch(/<SceneStageHeader\b/);
        expect(src).not.toMatch(/<CardHeader\b|<CardTitle\b/);
    });
    // owner-1112 (item 10, "remove the header like 'Spring'") — the stage
    // names nothing: the dock says which scene this is. The one header has
    // no title seat, no stage passes it a name, and no stage draws its own
    // display-rung heading (the @starting-style card's title row is gone too).
    it("no stage renders a title (owner-1112 item 10)", () => {
        const header = read("demo/scenes/SceneStageHeader.vue");
        expect(header).not.toMatch(/name="title"|CardTitle|\btitle\?:/);
        const stages = [...SITES, "demo/scenes/spring/StartingStyleTarget.vue"];
        for (const rel of stages) {
            const src = read(rel).replace(/<!--[\s\S]*?-->/g, "");
            const tags = [...src.matchAll(/<SceneStageHeader\b[^>]*>/g)].map((m) => m[0]);
            for (const tag of tags) expect(tag, rel).not.toMatch(/\stitle=|:title=/);
            expect(src, rel).not.toMatch(/<h2\b[^>]*text-display/);
        }
        expect(read("demo/scenes/spring/StartingStyleTarget.vue")).not.toMatch(/title="@starting-style"/);
    });
    it("no stage paints a status badge (restraint: the motion is the state)", () => {
        const owners = vueFiles("demo").filter((rel) => /class="status-badge\b/.test(read(rel)));
        expect(owners).toEqual([]);
    });
});

const mounted: { unmount: () => void; el: HTMLElement }[] = [];
afterEach(() => {
    for (const m of mounted.splice(0)) {
        m.unmount();
        m.el.remove();
    }
});
function mountRibbon(selectedControl: string, cssApplied = false) {
    const el = document.createElement("div");
    document.body.appendChild(el);
    const storedControls = reactive({ selectedControl, selectedAnimation: "a" });
    // X.KF.W13X.r4pane (A2-KE-L1-23) — the ribbon reads the selected channel's
    // typed commands from the seat its owner provides.
    const seat = createChannelCommandSeat();
    const noop = () => {};
    seat.publish({
        selectSurface: noop,
        keyframes: { cssApplied, applyCSS: noop, clearAppliedCSS: noop, copyKeyframes: noop, format: noop, copyCompiledCSS: noop },
        timeline: { removeSelectedKeyframe: noop, undo: noop, redo: noop },
    });
    const app = createApp({
        // The app mounts every surface under glass's TooltipProvider.
        render: () => h(TooltipProvider, null, { default: () => h(RibbonBar, { storedControls: storedControls as never }) }),
    });
    app.provide(CHANNEL_COMMANDS_KEY, seat);
    app.mount(el);
    mounted.push({ unmount: () => app.unmount(), el });
    return el;
}

describe("(5) A2-KE-L3-15 · UIA-KF-179 → FIFTY-FOURTH C — the Timeline verbs are one centred dock", () => {
    // X-DS pass 2 (KF-C2-04) — the row is KeyframeTimeline's own (it
    // teleports into the ribbon; timeline-expanded-surface pins where it
    // lands), so its structure is read off the timeline. FIFTY-FOURTH C —
    // the row is the Keyframes ribbon's idiom (owner [42]): one glass dock,
    // centred, each verb a seat with a tooltip and an accessible name.
    it("one dock, three named seats, centred, never wrapping", async () => {
        const { warmKfEngine, kfEngine } = await import("@kf-engine");
        await warmKfEngine();
        const target = document.createElement("div");
        document.body.appendChild(target);
        const animation = markRaw(
            new (kfEngine().CSSKeyframesAnimation)({ duration: 1000 } as never, target).fromString(
                "@keyframes verbs { from { opacity: 0; } to { opacity: 1; } }",
            ),
        );
        const el = document.createElement("div");
        document.body.appendChild(el);
        const app = createApp({
            render: () => h(TooltipProvider, null, () => h(KeyframeTimeline, { animation })),
        });
        app.mount(el);
        mounted.push({ unmount: () => app.unmount(), el });
        const seats = [...el.querySelectorAll<HTMLElement>("[data-timeline-verb]")];
        expect(seats.map((b) => b.getAttribute("aria-label"))).toEqual([
            "Add a keyframe at the playhead",
            "Remove this keyframe",
            "Copy keyframes",
        ]);
        const docks = new Set(seats.map((b) => b.closest(".glass-dock")));
        expect(docks.size, "one dock holds every verb").toBe(1);
        const row = seats[0]!.closest(".ribbon-dock")!;
        expect(row.className).toMatch(/justify-center/);
        expect(row.className).not.toMatch(/flex-wrap/);
    });
});

describe("(6) UIA-KF-175 — Apply CSS is a pressed-state toggle", () => {
    it.each([false, true])("cssApplied=%s → aria-pressed", (applied) => {
        const apply = mountRibbon("keyframes", applied).querySelector("button");
        expect(apply?.getAttribute("aria-pressed")).toBe(String(applied));
    });
});

describe("(7) UIA-KF-173 — the two clipboard verbs say what they copy", () => {
    it("Copy keyframes vs Copy compiled CSS", () => {
        const labels = [...mountRibbon("keyframes").querySelectorAll("button")].map((b) => b.getAttribute("aria-label"));
        expect(labels).toContain("Copy keyframes");
        expect(labels).toContain("Copy compiled CSS");
    });
});
