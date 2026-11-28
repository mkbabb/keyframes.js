/**
 * X.KF.W13X.spring — the spring solver and physics rows' falsifiers.
 *
 * (1) KFA-38 + UIA-KF-204 — the scene is born at an honest rest. The solvers
 *     were built at value 0 with the target written to 1 and the chase intent
 *     born false, so the mount loop stopped at once and left an UNSETTLED
 *     field parked at 0 under a target of 1: the badge read "tracking", x read
 *     0.000, the marker sat at 1, and the first Play or facet write launched the
 *     stale chase. Born state: every solver settled at its target, the target
 *     at the ball, the readouts flushed from the solvers.
 */
import { beforeAll, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { mount } from "@vue/test-utils";
import { nextTick } from "vue";

import { withSetup } from "../../support/withSetup";
import { useSpringDemo } from "../../../demo/scenes/spring/useSpringDemo";
import SpringHeatmap, { overshoot } from "../../../demo/scenes/spring/SpringHeatmap.vue";
import { SPRING_BASE, SPRING_PRESETS } from "../../../demo/scenes/spring/springPresets";
import { SpringProgress } from "../../../src/animation/physics/spring";
import { useSceneMachine } from "../../../demo/state";
import { warmKfEngine } from "../../../demo/kf-engine";

function parkPausedOnSpring() {
    const machine = useSceneMachine();
    machine.dispatch({ type: "NAVIGATE", to: "spring" });
    machine.dispatch({ type: "SCENE_READY" });
    machine.dispatch({ type: "PAUSE" });
    return machine;
}

beforeAll(async () => {
    await warmKfEngine();
});

describe("(1) KFA-38 + UIA-KF-204 — born at an honest rest", () => {
    it("every solver is settled at its target, and the readouts say so", () => {
        parkPausedOnSpring();
        const [demo, app] = withSetup(() => useSpringDemo());
        try {
            expect(demo.liveSettled.value, "the badge's source reads settled").toBe(true);
            expect(demo.springLive.settled).toBe(true);
            expect(demo.target.value, "the target marker sits on the ball").toBe(demo.springLive.value);
            expect(demo.liveValue.value).toBe(demo.springLive.value);
            for (const t of demo.tracks) {
                expect(t.spring.settled, `${t.preset.name} is settled`).toBe(true);
                expect(t.settled.value).toBe(true);
                expect(t.spring.value).toBe(demo.target.value);
            }
        } finally {
            app.unmount();
        }
    });

    it("reset() returns the field to that same born rest", () => {
        const machine = parkPausedOnSpring();
        const [demo, app] = withSetup(() => useSpringDemo());
        // KFA-39 — reset() is the machine's RESET; its effect reaches the field
        // through the registered adapter, as the App registers it on mount.
        const release = machine.register("spring", demo.facility.playback);
        try {
            const born = demo.target.value;
            demo.reseat(1 - born);
            demo.reset();
            expect(demo.target.value).toBe(born);
            expect(demo.springLive.settled).toBe(true);
            expect(demo.liveSettled.value).toBe(true);
            expect(demo.springLive.value).toBe(born);
            for (const t of demo.tracks) expect(t.spring.settled).toBe(true);
        } finally {
            release();
            app.unmount();
        }
    });
});

// ── Source-level clauses over the spring SFCs' own style blocks ──────────────

const sfc = (name: string) => readFileSync(resolve(process.cwd(), `demo/scenes/spring/${name}`), "utf8");
const styleOf = (src: string) => src.slice(src.indexOf("<style"));
/** The declarations of the FIRST rule whose selector is exactly `sel`. */
const ruleBody = (css: string, sel: string): string => {
    const at = css.search(new RegExp(`(^|\\n)${sel.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s*\\{`));
    if (at < 0) return "";
    const open = css.indexOf("{", at);
    return css.slice(open + 1, css.indexOf("\n}", open));
};

describe("(2) UIA-KF-305 — the rail's focus ring follows a drawn radius", () => {
    it(".spring-rail declares a radius-role border-radius (the ring is a box-shadow on the host box)", () => {
        const body = ruleBody(styleOf(sfc("SpringTarget.vue")), ".spring-rail");
        expect(body, ".spring-rail rule present").not.toBe("");
        expect(body).toMatch(/border-radius:\s*var\(--radius-(field|control)\)/);
    });
});

describe("(3) UIA-KF-110 — the preset tiles never paint the page ground", () => {
    it("no bg-background on the tile, and no tile wash mixed into --background", () => {
        const src = sfc("SpringPhysicsFacet.vue");
        const cls = src.match(/class="(preset-cell[^"]*)"/)?.[1] ?? "";
        expect(cls, "the preset tile class list").toContain("preset-cell");
        expect(cls.split(/\s+/)).not.toContain("bg-background");
        const css = styleOf(src);
        for (const sel of [".preset-cell", ".preset-cell:hover", '.preset-cell[aria-checked="true"]']) {
            expect(ruleBody(css, sel), sel).not.toMatch(/var\(--background\)/);
        }
    });
});

describe("(4) UIA-KF-307 — the heatmap well is a surface tint, not the page ground", () => {
    it("the field's fill and its ramp never read --background", () => {
        const src = sfc("SpringHeatmap.vue");
        expect(ruleBody(styleOf(src), ".spring-heatmap"), ".spring-heatmap rule").not.toBe("");
        expect(ruleBody(styleOf(src), ".spring-heatmap")).not.toMatch(/var\(--background\)/);
        const mix = src.match(/const accentMix = [^;]*;/)?.[0] ?? "";
        expect(mix, "accentMix present").not.toBe("");
        expect(mix).not.toMatch(/var\(--background\)/);
    });
});

describe("(5) owner-1112 [45] — a preset tile is its name; what it feels like is a glass tooltip", () => {
    // Supersedes A2-KE-L3-12 + KF-C24-03 (the fitted '0.5 s · ζ 0.86' run):
    // the owner named that repeated line as clutter ("this UI is a bit
    // cluttered with text"); the values are already on the sliders above.
    it("the tile holds the name only, and the blurb rides a glass Tooltip, never a native title", () => {
        const src = sfc("SpringPhysicsFacet.vue");
        const item = src.slice(src.indexOf("<ToggleGroupItem"), src.indexOf("</ToggleGroupItem>"));
        expect(item).toMatch(/\{\{\s*t\.preset\.name\s*\}\}/);
        expect(item).not.toMatch(/preset-values|t\.preset\.response|t\.preset\.dampingFraction/);
        expect(item).not.toMatch(/:title=/);
        expect(src).toMatch(/<TooltipContent>\{\{\s*t\.preset\.blurb\s*\}\}<\/TooltipContent>/);
        // A wrapped tile and an unwrapped one share a row height (the track's
        // own align-items would otherwise centre the shorter tile).
        const grid = src.match(/class="(preset-grid[^"]*)"/)?.[1] ?? "";
        expect(grid.split(/\s+/)).toContain("items-stretch");
    });
});

describe("(5b) owner-1112 [45] fix round — the parameter's NAME is its explanation's trigger", () => {
    it("the word is a button inside glass's adaptive hover Popover; the slider track is not a trigger and is named by the word", () => {
        const src = sfc("SpringPhysicsFacet.vue");
        const tpl = src.slice(src.indexOf("<template>"), src.lastIndexOf("</template>"));
        const row = tpl.slice(tpl.indexOf('class="param-row"'), tpl.indexOf("</output>"));
        // Hover/focus preview on a fine pointer, tap-toggle with tap-away on touch.
        expect(row).toMatch(/<Popover trigger="hover"/);
        expect(row).toMatch(/<PopoverTrigger as-child>\s*<button[\s\S]*?class="param-term[\s\S]*?\{\{\s*p\.label\s*\}\}\s*<\/button>\s*<\/PopoverTrigger>/);
        // The slider sits OUTSIDE the trigger and is labelled by the word.
        const trigger = row.slice(row.indexOf("<PopoverTrigger"), row.indexOf("</PopoverTrigger>"));
        expect(trigger).not.toMatch(/<Slider/);
        expect(row).toMatch(/<Slider[\s\S]*?:aria-labelledby="`\$\{uid\}-\$\{p\.key\}`"/);
        // Placement: beside the pane on the desktop rail, above the word in the sheet.
        expect(row).toMatch(/:side="rail \? 'right' : 'top'"/);
        expect(tpl).not.toMatch(/<TooltipTrigger as-child>\s*<div[\s\S]{0,40}class="param-row"/);
    });
});

describe("(6) A2-KE-L3-9 + owner-1112 [46] — the facet's action rides its section header and says what it does", () => {
    it("the bake action is in a ConfiguratorLayer #actions slot, labelled, and no body row holds it", () => {
        const src = sfc("SpringPhysicsFacet.vue");
        const tpl = src.slice(src.indexOf("<template>"), src.lastIndexOf("</template>"));
        const actions = tpl.match(/<ConfiguratorLayer[\s\S]*?<template #actions>([\s\S]*?)<\/template>/)?.[1] ?? "";
        expect(actions, "a ConfiguratorLayer with an #actions slot").not.toBe("");
        expect(actions).toMatch(/@click\.stop="bakeToKeyframes"/);
        expect(actions).toMatch(/Bake to keyframes/);
        expect(tpl.replace(actions, "")).not.toMatch(/bakeToKeyframes|seedKeyframes/);
        // The handler seeds, confirms with a toast, and offers the undo the seed returns.
        const script = src.slice(src.indexOf("<script"));
        expect(script).toMatch(/await demo\.seedKeyframes\(\)/);
        expect(script).toMatch(/ToastAction[\s\S]*undo\(\)/);
    });
});

describe("(7) A2-KE-L3-8 — Re-seat sits beside its rail, not on a lone ribbon row", () => {
    it("the ribbon renders no Re-seat; the stage carries it next to the rail hint", () => {
        const scene = sfc("SpringScene.vue");
        const ribbon = scene.slice(scene.indexOf("const ribbonContent"), scene.indexOf("defineExpose("));
        expect(ribbon, "ribbonContent present").not.toBe("");
        expect(ribbon).not.toMatch(/toggleTarget\(\)/);
        const target = sfc("SpringTarget.vue");
        const tpl = target.slice(target.indexOf("<template>"), target.lastIndexOf("</template>"));
        expect(tpl).toMatch(/@click="demo\.toggleTarget\(\)"/);
        // the verb and the rail's hint share one row
        expect(tpl).toMatch(/id="spring-rail-hint"[\s\S]{0,400}demo\.toggleTarget\(\)/);
    });
});

describe("(8) KFA-211 — the solver's marks are 'live' only while the solver moves", () => {
    it("isLive reads the solver's settled state and the derby, never the sweep transport; the sampler has its own gate", () => {
        const src = sfc("SpringTarget.vue");
        const live = src.match(/const isLive = computed\(([\s\S]*?)\);/)?.[1] ?? "";
        expect(live, "isLive present").not.toBe("");
        expect(live).toMatch(/liveSettled/);
        expect(live).not.toMatch(/isPlaying/);
        const css = styleOf(src);
        expect(css).not.toMatch(/\.spring-target--live \.sampler-carriage/);
        expect(css).toMatch(/\.spring-target--sweeping \.sampler-carriage/);
    });
});

describe("(9) KFA-44 — Reverse runs the sweep backwards", () => {
    it("with Reverse on, the sweep phase falls frame over frame, continuously from where it was", () => {
        let clock = 1000;
        let queue = new Map<number, FrameRequestCallback>();
        let id = 1;
        const prevRaf = window.requestAnimationFrame;
        const prevCancel = window.cancelAnimationFrame;
        const nowSpy = vi.spyOn(performance, "now").mockImplementation(() => clock);
        window.requestAnimationFrame = ((cb: FrameRequestCallback) => { queue.set(id, cb); return id++; }) as typeof window.requestAnimationFrame;
        window.cancelAnimationFrame = ((h: number) => { queue.delete(h); }) as typeof window.cancelAnimationFrame;
        const frame = () => { clock += 16; const cur = queue; queue = new Map(); for (const cb of cur.values()) cb(clock); };
        const machine = parkPausedOnSpring();
        const [demo, app] = withSetup(() => useSpringDemo());
        try {
            demo.play();
            expect(machine.status.value).toBe("playing");
            // 40 frames (640 ms): the cycle is two horizons now (4000 ms at the
            // born response, ESC-spring-1), so the forward run is sized in its time.
            for (let i = 0; i < 40; i++) frame();
            const before = demo.springLive.phase;
            expect(before, "the sweep ran forward first").toBeGreaterThan(0.1);
            // The scene's Reverse act. At the pre-cure bytes the only reverse
            // write was the channel flag (SpringScene's onToggleReverse), so
            // that is what is exercised when the demo exposes no clock seam.
            const d = demo as { setReversed?: (r: boolean) => void };
            if (typeof d.setReversed === "function") d.setReversed(true);
            else demo.springEditAnim.reversed = true;
            frame();
            const first = demo.springLive.phase;
            expect(Math.abs(first - before), "continuous across the toggle").toBeLessThan(0.05);
            for (let i = 0; i < 10; i++) frame();
            expect(demo.springLive.phase, "the phase fell").toBeLessThan(first);
            expect(demo.springEditAnim.reversed).toBe(true);
        } finally {
            app.unmount();
            nowSpy.mockRestore();
            window.requestAnimationFrame = prevRaf;
            window.cancelAnimationFrame = prevCancel;
        }
    });
});

describe("(10) KFA-40 + UIA-KF-094 + KFA-41 — the derby lanes share the rail's axis, and their names are legible", () => {
    const src = sfc("SpringTarget.vue");
    const tpl = src.slice(src.indexOf("<template>"), src.lastIndexOf("</template>"));
    const css = styleOf(src);
    it("KFA-41 — a lane is the rail's full width (no tag gutter shortening its cqw axis) and the target crosses the lanes", () => {
        const lane = ruleBody(css, ".derby-lane");
        expect(lane, ".derby-lane rule").not.toBe("");
        expect(lane).not.toMatch(/padding-inline-end/);
        expect(ruleBody(css, ".derby-lane-rail")).not.toMatch(/right:\s*var\(--derby-tag-gutter\)/);
        expect(tpl).toMatch(/class="derby-target-tick"[^>]*railPct\(1\)/);
    });
    it("KFA-40 / UIA-KF-094 — no tag sits inside a lane; each tag is one unbroken line", () => {
        const laneBlock = tpl.match(/class="derby-lane"[\s\S]*?<\/div>/)?.[0] ?? "";
        expect(laneBlock, "the lane element").not.toBe("");
        expect(laneBlock).not.toMatch(/derby-lane-tag/);
        expect(ruleBody(css, ".derby-lane-tag")).toMatch(/white-space:\s*nowrap/);
        // the legend overlays the hint row, which steps back while the derby runs
        expect(tpl).toMatch(/'spring-rail-verbs--veiled': demo\.derbyActive\.value/);
    });
});

describe("(11) UIA-KF-308 (re-seated FIFTY-FOURTH) — the chart previews its hover; the current preset's mark is the ball's", () => {
    it("a hover reads 'ζ → peak %' in the header and reverts on leave; the hairline shows where; the current preset's pip is marked", async () => {
        const wrapper = mount(SpringHeatmap, { props: { response: 0.5, dampingFraction: 0.86 }, attachTo: document.body });
        try {
            const el = wrapper.get('[role="slider"]').element as HTMLElement;
            vi.spyOn(el, "clientWidth", "get").mockReturnValue(260);
            vi.spyOn(el, "clientHeight", "get").mockReturnValue(160);
            vi.spyOn(el, "getBoundingClientRect").mockReturnValue({ left: 0, top: 0, width: 260, height: 160 } as DOMRect);
            // no gesture: a bare mouse hover over damping 0.85 (x 130 of 260)
            el.dispatchEvent(new PointerEvent("pointermove", { bubbles: true, pointerId: 7, pointerType: "mouse", clientX: 130, clientY: 40 }));
            await nextTick();
            // owner-1112 hover law — the readout and the live reading share ONE
            // caption slot and cross-fade; neither leaves the layout, so no box moves.
            const caption = wrapper.get(".spring-heatmap-caption");
            const hover = wrapper.find("[data-heatmap-hover]");
            expect(hover.exists(), "a hover readout").toBe(true);
            expect(hover.text()).toBe(`ζ 0.85 → ${Math.round(overshoot(0.85) * 100)} %`);
            expect(caption.attributes("data-reading"), "the readout is showing").toBeDefined();
            expect(caption.find("[data-figure-legend]").exists(), "the live reading holds its place").toBe(true);
            expect(wrapper.get(".spring-heatmap-guide").classes()).toContain("is-shown");
            // a hover over a preset's damping names it
            el.dispatchEvent(new PointerEvent("pointermove", { bubbles: true, pointerId: 7, pointerType: "mouse", clientX: 50, clientY: 40 }));
            await nextTick();
            expect(hover.text()).toBe(`bouncy · ζ 0.45 → ${Math.round(overshoot(0.45) * 100)} %`);
            el.dispatchEvent(new PointerEvent("pointerleave", { bubbles: true, pointerId: 7 }));
            await nextTick();
            expect(caption.attributes("data-reading"), "the live reading is back").toBeUndefined();
            expect(wrapper.get(".spring-heatmap-guide").classes()).not.toContain("is-shown");
            expect(caption.find("[data-heatmap-hover]").exists(), "the readout stays in layout").toBe(true);
            expect(caption.find("[data-heatmap-hover]").text(), "it fades out on its last value").toContain("ζ 0.45");
            const current = wrapper.findAll(".spring-heatmap-pip.is-current");
            expect(current.map((p) => p.text())).toEqual(["smooth"]);
        } finally {
            wrapper.unmount();
        }
    });
});

describe("(12) KFA-154 (re-seated FIFTY-FOURTH) — the press glides to the finger, then the drag is the hand's", () => {
    it("a press glides the ball along the curve; a move during that glide takes over its target; then 1:1 through a stall; a lone write glides", async () => {
        vi.useFakeTimers({ toFake: ["requestAnimationFrame", "cancelAnimationFrame", "performance"] });
        const wrapper = mount(SpringHeatmap, { props: { response: 0.5, dampingFraction: 0.86 }, attachTo: document.body });
        try {
            const el = wrapper.get('[role="slider"]').element as HTMLElement;
            vi.spyOn(el, "clientWidth", "get").mockReturnValue(260);
            vi.spyOn(el, "clientHeight", "get").mockReturnValue(160);
            vi.spyOn(el, "getBoundingClientRect").mockReturnValue({ left: 0, top: 0, width: 260, height: 160 } as DOMRect);
            el.setPointerCapture = () => {};
            el.releasePointerCapture = () => {};
            const xOf = (zeta: number) => (zeta - 0.2) / 1.3;
            const ball = () => {
                const m = /translate\(([-\d.]+)cqw, ([-\d.]+)cqh\)/.exec(
                    wrapper.get(".spring-heatmap-marker").attributes("style") ?? "",
                );
                return { x: Number(m![1]) / 100, y: Number(m![2]) / 100 };
            };
            const onCurve = () => {
                const { x, y } = ball();
                expect(y).toBeCloseTo(1 - overshoot(0.2 + x * 1.3) / 0.6, 2);
            };
            const frames = async (n: number) => {
                for (let i = 0; i < n; i++) {
                    vi.advanceTimersByTime(16);
                    await nextTick();
                    onCurve();
                }
            };

            // The press at damping 0.45: the ball sets off from 0.86, it does not jump.
            el.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, isPrimary: true, button: 0, pointerId: 1, clientX: 50, clientY: 30 }));
            await wrapper.setProps({ dampingFraction: 0.45 });
            await nextTick();
            expect(ball().x, "a press is not a jump").toBeCloseTo(xOf(0.86), 2);
            await frames(3);
            const mid = ball().x;
            expect(mid).toBeLessThan(xOf(0.86) - 0.02);
            expect(mid).toBeGreaterThan(xOf(0.45) + 0.02);

            // A move while that glide runs: the glide takes the new target, no jump.
            el.dispatchEvent(new PointerEvent("pointermove", { bubbles: true, pointerId: 1, clientX: 230, clientY: 30 }));
            await wrapper.setProps({ dampingFraction: 1.35 });
            await nextTick();
            expect(ball().x, "retargeted from where it stood").toBeCloseTo(mid, 2);
            await frames(12);
            expect(ball().x, "it reaches the finger when the press's glide would have ended").toBeCloseTo(xOf(1.35), 3);

            // From there the drag is the hand's, 1:1, through a stall.
            vi.advanceTimersByTime(5000);
            el.dispatchEvent(new PointerEvent("pointermove", { bubbles: true, pointerId: 1, clientX: 130, clientY: 30 }));
            await wrapper.setProps({ dampingFraction: 0.85 });
            await nextTick();
            expect(ball().x, "after a stall, still the hand's").toBeCloseTo(xOf(0.85), 3);

            // Released, a lone write (a preset, a slider tap) glides.
            el.dispatchEvent(new PointerEvent("pointerup", { bubbles: true, pointerId: 1 }));
            vi.advanceTimersByTime(5000);
            await wrapper.setProps({ dampingFraction: 0.45 });
            await nextTick();
            expect(ball().x).toBeCloseTo(xOf(0.85), 2);
            await frames(24);
            expect(ball().x).toBeCloseTo(xOf(0.45), 3);
        } finally {
            wrapper.unmount();
            vi.useRealTimers();
        }
    });
});

describe("(13) KFA-42 — the derby starts from, and returns to, the pose the double-tap interrupted", () => {
    it("two tap-presses re-seat the field, yet the lanes launch together from the pre-gesture pose and the race restores it", () => {
        vi.useFakeTimers();
        let clock = 10_000;
        const nowSpy = vi.spyOn(performance, "now").mockImplementation(() => clock);
        const prevRaf = window.requestAnimationFrame;
        const prevCancel = window.cancelAnimationFrame;
        let queue = new Map<number, FrameRequestCallback>();
        let id = 1;
        window.requestAnimationFrame = ((cb: FrameRequestCallback) => { queue.set(id, cb); return id++; }) as typeof window.requestAnimationFrame;
        window.cancelAnimationFrame = ((h: number) => { queue.delete(h); }) as typeof window.cancelAnimationFrame;
        const frame = () => { clock += 16; const cur = queue; queue = new Map(); for (const cb of cur.values()) cb(clock); };
        parkPausedOnSpring();
        const [demo, app] = withSetup(() => useSpringDemo());
        try {
            const pose = demo.target.value;
            const d = demo as { beginRailPress?: () => void };
            const press = (v: number) => { d.beginRailPress?.(); demo.reseat(v); };
            press(0.5);
            for (let i = 0; i < 6; i++) frame(); // the first tap's chase runs ~100 ms
            press(0.5);
            for (let i = 0; i < 3; i++) frame();
            demo.derby();
            // common start: every lane is at the interrupted pose when the cascade begins
            for (const t of demo.tracks) expect(t.spring.value, `${t.preset.name} starts at the pose`).toBe(pose);
            // run the race out (timers + frames)
            for (let i = 0; i < 200; i++) { vi.advanceTimersByTime(16); frame(); }
            expect(demo.target.value, "the race restores the pre-gesture pose").toBe(pose);
        } finally {
            app.unmount();
            nowSpy.mockRestore();
            vi.useRealTimers();
            window.requestAnimationFrame = prevRaf;
            window.cancelAnimationFrame = prevCancel;
        }
    });
});

describe("(14) KFA-153 — the lane balls keep painting through the overlay's exit", () => {
    it("the ball map is never emptied by the ref callback's null; it clears after the leave", () => {
        const src = sfc("SpringTarget.vue");
        const setter = src.match(/const setDerbyBallEl = [\s\S]*?\n\};/)?.[0] ?? "";
        expect(setter, "setDerbyBallEl present").not.toBe("");
        expect(setter).not.toMatch(/derbyBallEls\.delete/);
        expect(src).toMatch(/<Transition name="derby" @after-leave="onDerbyAfterLeave">/);
        expect(src).toMatch(/const onDerbyAfterLeave = \(\): void => derbyBallEls\.clear\(\);/);
    });
});

describe("(15) KFA-102 — no derby lane pins at the rail end", () => {
    it("the rail's overshoot allowance holds every preset tracker's simulated peak and trough", () => {
        const src = sfc("SpringTarget.vue");
        const def = src.match(/const OVERSHOOT_ALLOWANCE = ([^;]+);/)?.[1] ?? "";
        expect(def, "OVERSHOOT_ALLOWANCE defined").not.toBe("");
        const allowance = /^[\d.]+$/.test(def.trim())
            ? Number(def)
            : Math.max(...SPRING_PRESETS.map((p) => overshoot(p.dampingFraction)));
        for (const preset of SPRING_PRESETS) {
            const s = new SpringProgress({ ...SPRING_BASE, response: preset.response, dampingFraction: preset.dampingFraction });
            s.target = 1;
            let peak = 0;
            for (let i = 0; i < 600 && !s.settled; i++) { s.tickDt(4); peak = Math.max(peak, s.value); }
            expect(peak - 1, `${preset.name} peak overshoot within the allowance`).toBeLessThanOrEqual(allowance + 1e-9);
        }
    });
});

/** A driven rAF clock whose timestamps are performance.now()'s (as in a browser). */
function drivenFrames() {
    let clock = 20_000;
    let queue = new Map<number, FrameRequestCallback>();
    let id = 1;
    const prevRaf = window.requestAnimationFrame;
    const prevCancel = window.cancelAnimationFrame;
    const nowSpy = vi.spyOn(performance, "now").mockImplementation(() => clock);
    window.requestAnimationFrame = ((cb: FrameRequestCallback) => { queue.set(id, cb); return id++; }) as typeof window.requestAnimationFrame;
    window.cancelAnimationFrame = ((h: number) => { queue.delete(h); }) as typeof window.cancelAnimationFrame;
    return {
        frame(dt = 16) { clock += dt; const cur = queue; queue = new Map(); for (const cb of cur.values()) cb(clock); },
        restore() { nowSpy.mockRestore(); window.requestAnimationFrame = prevRaf; window.cancelAnimationFrame = prevCancel; },
    };
}

describe("(16) KFA-103 — 'settled' fires when the ball visibly stops", () => {
    it("the badge's settled edge lands within 3 frames of the ball's last visibly-off-rest frame (≥ 0.5 px from its rest on a 551 px track)", () => {
        const f = drivenFrames();
        parkPausedOnSpring();
        const [demo, app] = withSetup(() => useSpringDemo());
        try {
            demo.reseat(1);
            const PX = 551; // the 1440 value track
            let lastVisibleStep = -1;
            let settledAt = -1;
            for (let i = 0; i < 400 && settledAt < 0; i++) {
                f.frame();
                const x = demo.springLive.value;
                if (Math.abs(x - demo.target.value) * PX >= 0.5) lastVisibleStep = i;
                if (demo.liveSettled.value) settledAt = i;
            }
            expect(settledAt, "settles").toBeGreaterThan(0);
            expect(settledAt - lastVisibleStep, `settled ${settledAt} vs last visible step ${lastVisibleStep}`).toBeLessThanOrEqual(3);
        } finally {
            app.unmount();
            f.restore();
        }
    });
});

describe("(17) KFA-151 + KFA-212 — the readout leaves rest the moment motion starts", () => {
    it("a re-seat reads 'tracking' and a moved x on the first frame that moves the ball; a derby launch the same", () => {
        vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
        const f = drivenFrames();
        parkPausedOnSpring();
        const [demo, app] = withSetup(() => useSpringDemo());
        try {
            f.frame();
            demo.reseat(1);
            f.frame(); // arm frame (dt 0)
            expect(demo.liveSettled.value, "tracking on the arm edge").toBe(false);
            f.frame(); // the first frame with dt > 0
            expect(demo.liveValue.value, "x has left 0 on the first moving frame").toBeGreaterThan(0);
            // back to rest at 0, then the derby: its live launch flushes the same way
            for (let i = 0; i < 300; i++) f.frame();
            demo.reseat(0);
            for (let i = 0; i < 300; i++) f.frame();
            demo.derby();
            const x0 = demo.liveValue.value;
            vi.advanceTimersByTime(4 * 110 + 1); // the live launch (the derby-arm edge)
            f.frame();
            f.frame();
            // the 6 Hz readout throttle stands (PROGRESS_READOUT_HZ); the ARM edge
            // is flushed, so the first moving frame is read out at once
            expect(demo.liveValue.value, "the derby's live launch reads out on its first moving frame").not.toBe(x0);
        } finally {
            app.unmount();
            f.restore();
            vi.useRealTimers();
        }
    });
});

describe("(18) KFA-213 → restraint (§0hz.canon K7) — the state is spoken, never painted", () => {
    it("the stage header carries no status badge; stateLabel is the spring's live region", () => {
        const src = sfc("SpringTarget.vue");
        expect(src).not.toMatch(/<SceneStageHeader[^>]*?:status=/);
        expect(src).toMatch(/<span class="sr-only" role="status">\{\{ stateLabel \}\}<\/span>/);
        const header = readFileSync(resolve(process.cwd(), "demo/scenes/SceneStageHeader.vue"), "utf8");
        expect(header).not.toMatch(/class="status-badge/);
    });
});
