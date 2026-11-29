/**
 * FIFTY-FOURTH C (owner, 23 Nov) — "timeline functionality should be totally
 * re-designed, KISS, and actually show the current element, like if it's in
 * [its skin], etc--generalized facilities. A true demo of value.js, our CSS
 * compiler, and keyframes.js".
 *
 * The timeline is the channel. It draws no copy of the element (the copy lost
 * the skin its ancestors give it: a black die, an empty canvas) and keeps no
 * keyframes or engine of its own: its stops are the channel's template frames
 * where keyframes.js placed them, its playhead is the channel's clock, a press
 * seeks the channel through the transport's seek (so the scene's own element
 * moves, in any skin and any scene), its edits rewrite the channel's frames
 * and recompile them, and the frame under the track is the CSS of the moment:
 * keyframes.js's sample between stops, the stop's rule as value.js parsed it
 * on a stop.
 *
 * Born red: on master the Timeline takes `targets` and paints a clone with its
 * own imported keyframes; none of the assertions below hold.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { defineComponent, h, markRaw, nextTick, provide, shallowRef, unref, type ShallowRef } from "vue";
import { mount, type VueWrapper } from "@vue/test-utils";
import { TooltipProvider } from "@mkbabb/glass-ui/tooltip";

const toasts: Array<{ title: string; action?: unknown }> = [];
vi.mock("@mkbabb/glass-ui/toast", () => ({
    toast: (t: { title: string; action?: unknown }) => {
        toasts.push(t);
        return { id: "0", dismiss: () => {}, update: () => {} };
    },
    ToastAction: { name: "ToastAction", props: ["altText"], setup: () => () => null },
}));
const copied: string[] = [];
vi.mock("@composables/copyWithToast", () => ({
    copyWithToast: async (text: string) => {
        copied.push(text);
        return { ok: true };
    },
}));

const { warmKfEngine, kfEngine } = await import("@kf-engine");
await warmKfEngine();
const { PANE_SHOWN_KEY } = await import("@components/instrument/pane/composables/usePaneShown");
const { useSceneMachine } = await import("@state");
const KeyframeTimeline = (await import("../../../demo/components/instrument/timeline/KeyframeTimeline.vue")).default;
const { tidyNumbers, frameReserve, stopsOf, valueWords } = await import(
    "../../../demo/components/instrument/timeline/composables/useChannelTimeline"
);

const CSS = `@keyframes spin {
    0% { transform: rotateX(0deg); background-color: rgb(255 0 0); }
    50% { transform: rotateX(180deg); background-color: oklch(70% 0.1 200); }
    100% { transform: rotateX(360deg); background-color: rgb(255 0 0); }
}`;

let serial = 0;
/** A real channel over a real element: what the scene hands the pane. */
const channel = (css = CSS, options: Record<string, unknown> = {}) => {
    const target = document.createElement("div");
    target.className = "subject-under-test";
    document.body.appendChild(target);
    const { CSSKeyframesAnimation } = kfEngine();
    const animation = markRaw(new CSSKeyframesAnimation({ duration: 1000, ...options } as never, target).fromString(css));
    animation.name = `Spin${serial}`;
    animation.superKey = `timeline-test-${serial++}`;
    return { animation, target };
};

/** A channel of nested values over no element (the amiga's shape: the scene's
 *  renderer reads `rotation.y`, and keyframes.js samples it as a number). */
const objectChannel = (): Ch => {
    const { CSSKeyframesAnimation } = kfEngine();
    const animation = markRaw(
        new CSSKeyframesAnimation<{ rotation: { y: number } }>({ duration: 1000, timingFunction: "linear" } as never).fromKeyframes(
            {
                "0%": { rotation: { y: 0 } },
                "50%": { rotation: { y: 3 } },
                "100%": { rotation: { y: 0 } },
            },
            () => {},
        ),
    );
    animation.name = `Ball${serial}`;
    animation.superKey = `timeline-test-${serial++}`;
    return { animation, target: null as never } as unknown as Ch;
};

let queue: FrameRequestCallback[] = [];
let now = 0;
beforeEach(() => {
    queue = [];
    now = 0;
    toasts.length = 0;
    copied.length = 0;
    vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => {
        queue.push(cb);
        return queue.length;
    });
    vi.stubGlobal("cancelAnimationFrame", () => {});
});
const mounts: Array<{ unmount: () => void }> = [];
afterEach(() => {
    while (mounts.length) mounts.pop()!.unmount();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    document.body.innerHTML = "";
});

const frames = async (n: number) => {
    for (let i = 0; i < n; i++) {
        now += 1000 / 60;
        const due = queue;
        queue = [];
        for (const cb of due) cb(now);
        await nextTick();
    }
};

type Ch = ReturnType<typeof channel>;
interface Mounted {
    w: VueWrapper;
    ch: Ch;
    seeks: number[];
    events: string[];
    updates: number;
}

/** Mount the timeline on a channel; a seek moves the channel's clock, as the
 *  transport's seek does. */
const mountTimeline = (opts: { ch?: Ch; playing?: boolean | ShallowRef<boolean>; shown?: ShallowRef<boolean> } = {}) => {
    const ch = opts.ch ?? channel();
    const m: Mounted = { w: null as never, ch, seeks: [], events: [], updates: 0 };
    const w = mount(
        defineComponent(() => {
            if (opts.shown) provide(PANE_SHOWN_KEY, opts.shown);
            return () =>
                h(TooltipProvider, null, () =>
                    h(KeyframeTimeline, {
                        animation: ch.animation,
                        playing: unref(opts.playing) ?? false,
                        onScrubStart: () => m.events.push("scrubStart"),
                        onScrubEnd: () => m.events.push("scrubEnd"),
                        onSeek: (t: number) => {
                            m.seeks.push(t);
                            ch.animation.t = t;
                        },
                        onKeyframesUpdate: () => void m.updates++,
                    }),
                );
        }),
        { attachTo: document.body },
    );
    m.w = w;
    mounts.push(w);
    return m;
};

/** Lay the time column out (jsdom has no layout) and give the host capture. */
const layOut = (root: Element) => {
    const column = root.querySelector<HTMLElement>(".lane-track-column")!;
    const host = column.closest<HTMLElement>('[role="slider"]')!;
    column.getBoundingClientRect = () =>
        ({ left: 100, width: 400, right: 500, top: 0, bottom: 48, height: 48, x: 100, y: 0 }) as DOMRect;
    const captured = new Set<number>();
    host.setPointerCapture = (id: number) => void captured.add(id);
    host.releasePointerCapture = (id: number) => void captured.delete(id);
    host.hasPointerCapture = (id: number) => captured.has(id);
    return { column, host };
};
const xAt = (percent: number) => 100 + (percent / 100) * 400;
const press = (el: Element, type: string, percent: number, pointerId = 1, isPrimary = true) =>
    el.dispatchEvent(new PointerEvent(type, { clientX: xAt(percent), pointerId, bubbles: true, isPrimary, button: 0 }));

const track = (m: Mounted) => m.w.get('[role="slider"][aria-label="Playhead — scrub the animation"]');
const stopEls = (m: Mounted) => m.w.findAll<HTMLElement>(".timeline-stop");
const frameText = (m: Mounted) => m.w.find("[data-timeline-frame]").element.textContent ?? "";
const starts = (ch: Ch) => ch.animation.templateFrames.map((f) => (f.start as { value: number }).value * 100);
const verb = (m: Mounted, name: string) => m.w.get(`[data-timeline-verb="${name}"]`);
/** Rest the playhead at `percent` the way a hand does: a press on the track. */
const restAt = async (m: Mounted, percent: number) => {
    const { host } = layOut(m.w.element);
    press(host, "pointerdown", percent);
    press(host, "pointerup", percent);
    await frames(2);
};

describe("FIFTY-FOURTH C — the timeline is the channel", () => {
    it("(1) draws the channel's own stops, and no copy of its element", async () => {
        const m = mountTimeline();
        await nextTick();
        expect(stopEls(m).map((s) => s.attributes("aria-valuetext"))).toEqual(["0%", "50%", "100%"]);
        expect(m.w.find("[data-timeline-preview-subject]").exists(), "no clone of the subject").toBe(false);
        expect(m.w.find(".subject-under-test").exists(), "the element is never copied into the pane").toBe(false);
        expect(m.w.find(".timeline-preview-stage").exists()).toBe(false);
    });

    it("(2) a press on the track seeks the channel through the transport's seek", async () => {
        const m = mountTimeline();
        await nextTick();
        const { host } = layOut(m.w.element);
        press(host, "pointerdown", 25);
        press(host, "pointermove", 40);
        press(host, "pointerup", 40);
        expect(m.events).toEqual(["scrubStart", "scrubEnd"]);
        expect(m.seeks).toEqual([250, 400]);
        expect(m.ch.animation.t).toBe(400);
    });

    it("(3) the playhead is the channel's clock", async () => {
        const m = mountTimeline({ playing: true });
        await nextTick();
        m.ch.animation.t = 400;
        await frames(2);
        expect(track(m).attributes("aria-valuenow")).toBe("40");
        m.ch.animation.t = 650;
        await frames(2);
        expect(track(m).attributes("aria-valuenow")).toBe("65");
    });

    it("(4) the frame: keyframes.js's sample between stops, the stop's own rule (value.js's parse) on one", async () => {
        const m = mountTimeline();
        await nextTick();
        await restAt(m, 25);
        const sample = { ...m.ch.animation.at(0.25) } as Record<string, string>;
        expect(frameText(m)).toContain("25% {");
        expect(frameText(m)).toContain(`transform: ${tidyNumbers(sample.transform!)};`);
        expect(frameText(m)).toContain(`background-color: ${tidyNumbers(sample["background-color"]!)};`);

        await restAt(m, 50);
        expect(stopEls(m)[1]!.attributes("aria-current"), "the stop the playhead rests on says so").toBe("true");
        expect(frameText(m)).toContain("50% {");
        // the authored colour as written (value.js), not the mixing space's
        expect(frameText(m)).toContain("background-color: oklch(70% 0.1 200deg);");
        expect(frameText(m)).toContain("transform: rotateX(180deg);");
        // one line per animated property in both states: the box holds its height
        expect(m.w.findAll("[data-timeline-frame] > div")).toHaveLength(4);
    });

    it("(5) dragging a stop recompiles the channel live, between its neighbours, and commits once", async () => {
        const m = mountTimeline();
        await nextTick();
        const { host } = layOut(m.w.element);
        const before = { ...m.ch.animation.at(0.5) };
        const mid = stopEls(m)[1]!.element;
        press(mid, "pointerdown", 50);
        press(host, "pointermove", 70);
        await nextTick();
        expect(starts(m.ch)).toEqual([0, 70, 100]);
        expect({ ...m.ch.animation.at(0.7) }, "the pose moved with the stop").toEqual(before);
        expect(m.updates, "a drag's frame is not a commit").toBe(0);
        press(host, "pointermove", 140);
        await nextTick();
        expect(starts(m.ch), "never onto or past a neighbour").toEqual([0, 99, 100]);
        press(host, "pointerup", 140);
        await nextTick();
        expect(m.updates).toBe(1);
        expect(m.seeks.length, "a held playhead is re-posed in place").toBeGreaterThan(0);
    });

    it("(5b) a drag held against its bound recompiles nothing and commits nothing", async () => {
        const m = mountTimeline();
        await nextTick();
        const { host } = layOut(m.w.element);
        const end = stopEls(m)[2]!.element;
        const frameId = m.ch.animation.frameId;
        press(end, "pointerdown", 100);
        press(host, "pointermove", 130);
        press(host, "pointermove", 160);
        press(host, "pointerup", 160);
        await nextTick();
        expect(starts(m.ch)).toEqual([0, 50, 100]);
        expect(m.ch.animation.frameId, "no recompile").toBe(frameId);
        expect(m.updates).toBe(0);
        expect((m.w.findComponent(KeyframeTimeline).vm as unknown as { undo: () => void }).undo).toBeTypeOf("function");
    });

    it("(6) a tap on a stop holds the scene there", async () => {
        const machine = useSceneMachine();
        const dispatch = vi.spyOn(machine, "dispatch");
        const m = mountTimeline({ playing: true });
        await nextTick();
        const { host } = layOut(m.w.element);
        const mid = stopEls(m)[1]!.element;
        press(mid, "pointerdown", 50);
        press(host, "pointerup", 50);
        expect(dispatch).toHaveBeenCalledWith({ type: "PAUSE" });
        // the clock walks there (see (15)) and lands on the stop exactly
        await frames(40);
        expect(m.seeks.at(-1)).toBe(500);
        expect(starts(m.ch), "a tap moves nothing").toEqual([0, 50, 100]);

        // the end stop: a looping channel seeked to its very end would land on
        // the next iteration's start, so it is held a hair short of it
        const end = stopEls(m)[2]!.element;
        press(end, "pointerdown", 100);
        press(host, "pointerup", 100);
        await frames(40);
        expect(m.seeks.at(-1)).toBeLessThan(1000);
        expect(m.seeks.at(-1)).toBeGreaterThan(999.8);
    });

    it("(7) Add holds the moment's own values; Remove takes the stop the playhead rests on; both undo", async () => {
        const m = mountTimeline();
        await nextTick();
        await restAt(m, 25);
        const sample = { ...m.ch.animation.at(0.25) } as Record<string, string>;
        expect(verb(m, "remove").attributes("aria-disabled"), "off a stop there is nothing to remove").toBe("true");
        await verb(m, "add").trigger("click");
        await frames(2);
        expect(starts(m.ch)).toEqual([0, 25, 50, 100]);
        const added = m.ch.animation.templateFrames[1]!;
        expect(added.vars.transform, "the stop holds the moment's own value").toBe(tidyNumbers(sample.transform!));
        expect({ ...m.ch.animation.at(0.25) }, "so the pose there is unchanged").toEqual(
            Object.fromEntries(Object.entries(sample).map(([k, v]) => [k, tidyNumbers(v)])),
        );
        expect(m.updates).toBe(1);

        // resting on the new stop: Add steps back, Remove steps up
        expect(verb(m, "add").attributes("aria-disabled")).toBe("true");
        expect(verb(m, "remove").attributes("aria-disabled")).toBeUndefined();
        await verb(m, "remove").trigger("click");
        expect(starts(m.ch)).toEqual([0, 50, 100]);
        // the toast mounts off the press's frame
        await frames(2);
        expect(toasts.at(-1)?.title).toBe("Removed keyframe 25%");
        expect(toasts.at(-1)?.action, "the toast carries Undo").toBeDefined();

        const tl = m.w.findComponent(KeyframeTimeline).vm as unknown as { undo: () => void; redo: () => void };
        tl.undo();
        expect(starts(m.ch)).toEqual([0, 25, 50, 100]);
        tl.undo();
        expect(starts(m.ch)).toEqual([0, 50, 100]);
        tl.redo();
        expect(starts(m.ch)).toEqual([0, 25, 50, 100]);
    });

    it("(8) never fewer than two stops", async () => {
        const m = mountTimeline({ ch: channel("@keyframes two { from { opacity: 0; } to { opacity: 1; } }") });
        await nextTick();
        await restAt(m, 100);
        expect(verb(m, "remove").attributes("aria-disabled")).toBe("true");
        await stopEls(m)[1]!.trigger("keydown", { key: "Delete" });
        expect(starts(m.ch)).toEqual([0, 100]);
    });

    it("(9) keys: a stop moves by 1 and by 10, Enter goes to it, Delete removes it", async () => {
        const m = mountTimeline();
        await nextTick();
        const mid = () => stopEls(m)[1]!;
        await mid().trigger("keydown", { key: "ArrowRight" });
        expect(starts(m.ch)).toEqual([0, 51, 100]);
        // a stop's keystroke does not also scrub the track: the playhead is
        // only re-posed where it stands (0), never moved by the key
        expect(m.events).toEqual([]);
        expect(m.seeks.every((t) => t === 0)).toBe(true);
        await mid().trigger("keydown", { key: "ArrowLeft", shiftKey: true });
        expect(starts(m.ch)).toEqual([0, 41, 100]);
        await mid().trigger("keydown", { key: "Enter" });
        await frames(40);
        expect(m.seeks.at(-1)).toBe(410);
        await mid().trigger("keydown", { key: "Delete" });
        // the pose at the held playhead blends out over a few frames (see (17))
        await frames(30);
        expect(starts(m.ch)).toEqual([0, 100]);
        // the track itself is the one scrub: Shift+arrow is its page step
        m.ch.animation.t = 400;
        await frames(2);
        await track(m).trigger("keydown", { key: "ArrowRight", shiftKey: true });
        expect(m.seeks.at(-1)).toBe(500);
        await track(m).trigger("keydown", { key: "End" });
        // the end, held a hair short of the loop's wrap (see (6))
        expect(m.seeks.at(-1)).toBeGreaterThan(999.8);
        expect(m.seeks.at(-1)).toBeLessThan(1000);
        await track(m).trigger("keydown", { key: "Home" });
        expect(m.seeks.at(-1)).toBe(0);
    });

    it("(10) the undo trail belongs to the channel and outlives the pane's mount", async () => {
        const ch = channel();
        const first = mountTimeline({ ch });
        await nextTick();
        await stopEls(first)[1]!.trigger("keydown", { key: "ArrowRight" });
        expect(starts(ch)).toEqual([0, 51, 100]);
        first.w.unmount();
        mounts.splice(mounts.indexOf(first.w), 1);

        const again = mountTimeline({ ch });
        await nextTick();
        expect(stopEls(again).map((s) => s.attributes("aria-valuetext"))).toEqual(["0%", "51%", "100%"]);
        (again.w.findComponent(KeyframeTimeline).vm as unknown as { undo: () => void }).undo();
        expect(starts(ch)).toEqual([0, 50, 100]);
    });

    it("(11) a parked pane reads no frame of the clock, and reads it again once shown", async () => {
        const ch = channel();
        let reads = 0;
        Object.defineProperty(ch.animation, "effectiveT", {
            configurable: true,
            get: () => {
                reads++;
                return 250;
            },
        });
        const shown = shallowRef(false);
        mountTimeline({ ch, playing: true, shown });
        await nextTick();
        const atMount = reads;
        expect(atMount, "once at mount, never a loop's worth").toBeLessThanOrEqual(1);
        await frames(10);
        expect(reads).toBe(atMount);

        shown.value = true;
        await nextTick();
        await frames(10);
        expect(reads - atMount).toBeGreaterThanOrEqual(9);

        shown.value = false;
        await nextTick();
        const at = reads;
        await frames(10);
        expect(reads).toBe(at);
    });

    it("(12) the verbs are three named seats with tooltips; nothing else of the old card remains", async () => {
        const m = mountTimeline();
        await nextTick();
        const seats = m.w.findAll("[data-timeline-verb]");
        expect(seats.map((s) => s.attributes("aria-label"))).toEqual([
            "Add a keyframe at the playhead",
            "Remove this keyframe",
            "Copy keyframes",
        ]);
        // each is a tooltip's trigger (reka stamps its open state on it)
        for (const s of seats) expect(s.attributes("data-state")).toMatch(/closed|open/);
        const words = m.w.text();
        for (const gone of ["Snapshot", "Import", "Export", "Clear all", "Unfold", "Fold"]) {
            expect(words).not.toContain(gone);
        }
        expect(m.w.find('input[aria-label="Keyframe label"]').exists()).toBe(false);
        await verb(m, "copy").trigger("click");
        await vi.waitFor(() => expect(copied.at(-1)).toMatch(/@keyframes/), { timeout: 10_000 });
    });
    it("(13) every channel: a nested value reads its stop's own value, and Add holds the moment in the channel's shape", async () => {
        const m = mountTimeline({ ch: objectChannel() });
        await nextTick();
        // on the end stop the frame is the stop's declared value, not the
        // sample a hair short of the loop's end
        await restAt(m, 100);
        expect(frameText(m)).toContain("100% {");
        expect(frameText(m)).toContain("rotation.y: 0;");

        await restAt(m, 25);
        const y = (m.ch.animation.at(0.25) as unknown as Record<string, number>)["rotation.y"]!;
        expect(frameText(m)).toContain(`rotation.y: ${tidyNumbers(String(y))};`);
        expect(verb(m, "add").attributes("aria-disabled"), "Add is offered on every channel").toBeUndefined();
        await verb(m, "add").trigger("click");
        await frames(2);
        expect(starts(m.ch)).toEqual([0, 25, 50, 100]);
        // written as the scene wrote its own stops: nested, a number
        expect(m.ch.animation.templateFrames[1]!.vars).toEqual({ rotation: { y: Number(tidyNumbers(String(y))) } });
        expect(frameText(m)).toContain(`rotation.y: ${tidyNumbers(String(y))};`);
    });

    it("(14) the frame never reads engine dust: a value that rounds to nothing is 0", () => {
        expect(tidyNumbers("translateX(-3.9173e-8px)")).toBe("translateX(0px)");
        expect(tidyNumbers("-0.0000123")).toBe("0");
        expect(tidyNumbers("rotateX(133.91845deg)")).toBe("rotateX(133.9deg)");
        expect(tidyNumbers("#52e898"), "a hex colour is not a number").toBe("#52e898");
    });
});

/** A channel whose middle stop is off the line between its neighbours, so
 *  removing it changes the pose at its place (90° there, 180° without it). */
const BENT = `@keyframes bent {
    0% { transform: rotateX(0deg); }
    50% { transform: rotateX(90deg); }
    100% { transform: rotateX(360deg); }
}`;
const linear = (css: string) => channel(css, { timingFunction: "linear" });
/** The angle the channel paints at `p` (the pose a held playhead shows). */
const angleAt = (ch: Ch, p: number) =>
    Number(/rotateX\((-?[\d.e-]+)deg\)/.exec(String((ch.animation.at(p) as Record<string, string>).transform))![1]);
/** Each step of a walk, as a share of its whole travel. */
const shares = (path: number[], travel: number) => path.slice(1).map((v, i) => Math.abs(v - path[i]!) / travel);

describe("nothing teleports: a press on a keyframe walks, an edit blends (review, blocker 3)", () => {
    it("(15) a tap on a stop while paused walks the clock there, and the stop answers at once", async () => {
        const m = mountTimeline();
        await nextTick();
        const { host } = layOut(m.w.element);
        press(stopEls(m)[1]!.element, "pointerdown", 50);
        press(host, "pointerup", 50);
        await nextTick();
        expect(stopEls(m)[1]!.attributes("data-state"), "the stop is current from the press").toBe("current");
        await frames(40);
        const walk = [0, ...m.seeks];
        expect(walk.at(-1)).toBe(500);
        expect(m.seeks.length, "a walk, not a jump: five frames or more").toBeGreaterThanOrEqual(5);
        expect(Math.max(...shares(walk, 500)), "no frame covers two fifths of the way").toBeLessThanOrEqual(0.4);
        expect(walk.every((v, i) => i === 0 || v >= walk[i - 1]!), "it never turns back").toBe(true);
        expect(stopEls(m)[1]!.attributes("data-state")).toBe("current");
    });

    it("(16) a tap while playing leaves at the loop's speed: it carries on a moment, then settles on the stop", async () => {
        const m = mountTimeline({ playing: true });
        await nextTick();
        const { host } = layOut(m.w.element);
        m.ch.animation.t = 600;
        await frames(2);
        press(stopEls(m)[1]!.element, "pointerdown", 50);
        press(host, "pointerup", 50);
        await frames(40);
        expect(m.seeks[0], "the first frame goes on the way the loop was going").toBeGreaterThan(600);
        expect(m.seeks.at(-1)).toBe(500);
        const walk = [600, ...m.seeks];
        expect(Math.max(...walk.slice(1).map((v, i) => Math.abs(v - walk[i]!))), "no frame jumps").toBeLessThan(45);
    });

    it("(17) Remove on the stop the playhead rests on blends the pose, then the stop is gone", async () => {
        const m = mountTimeline({ ch: linear(BENT) });
        await nextTick();
        await restAt(m, 50);
        expect(angleAt(m.ch, 0.5)).toBe(90);
        const updates = m.updates;
        await verb(m, "remove").trigger("click");
        await nextTick();
        expect(stopEls(m).map((s) => s.attributes("aria-valuetext")), "the stop leaves the track at once").toEqual(["0%", "100%"]);
        expect(angleAt(m.ch, 0.5), "but the pose does not jump").toBe(90);
        const path = [90];
        for (let i = 0; i < 30; i++) {
            await frames(1);
            path.push(angleAt(m.ch, 0.5));
        }
        expect(path.at(-1)).toBe(180);
        expect(path.filter((v, i) => i > 0 && v !== path[i - 1]).length, "five frames or more").toBeGreaterThanOrEqual(5);
        expect(Math.max(...shares(path, 90)), "no frame covers two fifths of the way").toBeLessThanOrEqual(0.4);
        expect(starts(m.ch)).toEqual([0, 100]);
        expect(m.updates - updates, "one commit, at its end").toBe(1);
        expect(m.seeks.at(-1), "the held playhead was re-posed in place").toBe(500);
    });

    it("(18) Undo blends back, and the restored stop holds its own declared value", async () => {
        const m = mountTimeline({ ch: linear(BENT) });
        await nextTick();
        await restAt(m, 50);
        await verb(m, "remove").trigger("click");
        await frames(30);
        expect(angleAt(m.ch, 0.5)).toBe(180);
        const tl = m.w.findComponent(KeyframeTimeline).vm as unknown as { undo: () => void };
        tl.undo();
        await nextTick();
        expect(starts(m.ch)).toEqual([0, 50, 100]);
        expect(angleAt(m.ch, 0.5), "the pose does not jump back").toBe(180);
        const path = [180];
        for (let i = 0; i < 30; i++) {
            await frames(1);
            path.push(angleAt(m.ch, 0.5));
        }
        expect(path.at(-1)).toBe(90);
        expect(Math.max(...shares(path, 90))).toBeLessThanOrEqual(0.4);
        expect(frameText(m)).toContain("50% {");
        expect(frameText(m)).toContain("transform: rotateX(90deg);");
    });

    it("(19) the toast's Undo brings back the stop it names, though another edit came after", async () => {
        const m = mountTimeline({ ch: linear(BENT) });
        await nextTick();
        await restAt(m, 50);
        await verb(m, "remove").trigger("click");
        await frames(30);
        const named = toasts.at(-1)!;
        expect(named.title).toBe("Removed keyframe 50%");
        // another edit: the end stop moves in by one (it changes the pose at
        // the held playhead, which blends: see (35))
        await stopEls(m)[1]!.trigger("keydown", { key: "ArrowLeft" });
        expect(stopEls(m).map((s) => s.attributes("aria-valuetext"))).toEqual(["0%", "99%"]);
        await frames(30);
        expect(starts(m.ch)).toEqual([0, 99]);
        (named.action as { props: { onClick: () => void } }).props.onClick();
        await frames(30);
        expect(starts(m.ch), "the 50% stop is back, and the later move stands").toEqual([0, 50, 99]);
        expect(m.ch.animation.templateFrames[1]!.vars.transform).toBeDefined();
    });

    it("(24) a stop comes and goes by fading where it stands, never in one frame", async () => {
        const m = mountTimeline({ ch: linear(BENT) });
        await nextTick();
        expect(m.w.findAll(".timeline-stop[data-born]"), "the stops the pane opened with are simply there").toHaveLength(0);
        await restAt(m, 25);
        await verb(m, "add").trigger("click");
        await nextTick();
        const added = stopEls(m).find((s) => s.attributes("aria-valuetext") === "25%")!;
        expect(added.attributes("data-born"), "the new stop fades in").toBe("");
        await frames(4);
        await restAt(m, 50);
        await verb(m, "remove").trigger("click");
        await nextTick();
        const gone = m.w.findAll(".timeline-stop-gone");
        expect(gone, "the removed stop fades out where it stood").toHaveLength(1);
        expect(gone[0]!.attributes("style")).toContain("left: 50%");
        expect(gone[0]!.attributes("aria-hidden"), "inert, and no longer a stop").toBe("true");
        expect(stopEls(m).map((s) => s.attributes("aria-valuetext"))).toEqual(["0%", "25%", "100%"]);
        await new Promise((r) => setTimeout(r, 250));
        expect(m.w.findAll(".timeline-stop-gone")).toHaveLength(0);
    });

    it("(20) after Delete by key, focus moves to the next stop, not to the page", async () => {
        const m = mountTimeline();
        await nextTick();
        const mid = stopEls(m)[1]!.element;
        mid.focus();
        await stopEls(m)[1]!.trigger("keydown", { key: "Delete" });
        await frames(2);
        const last = stopEls(m).at(-1)!.element;
        expect(document.activeElement).toBe(last);
    });
});

describe("an edit inside a blend leaves from the pose on screen (re-judge, blocker)", () => {
    // Born red on a3b1c3cc: an edit pressed while a blend ran first ended that
    // blend on its last frame, so the element leapt to the old blend's end
    // before the new blend began (Remove, then Mod+Z 90 ms later: 88° in one
    // frame; Mod+Z twice: 93°).
    type Exposed = { undo: () => void; redo: () => void };
    const exposed = (m: Mounted) => m.w.findComponent(KeyframeTimeline).vm as unknown as Exposed;
    /** The pose at the held playhead on each of `n` frames, after `start`. */
    const trail = async (m: Mounted, p: number, start: number, n: number) => {
        const path = [start];
        for (let i = 0; i < n; i++) {
            await frames(1);
            path.push(angleAt(m.ch, p));
        }
        return path;
    };
    /** The stops drawn on the track (a blend's own stop is never drawn). */
    const drawn = (m: Mounted) => stopEls(m).map((s) => s.attributes("aria-valuetext"));
    const largestStep = (path: number[]) => Math.max(...path.slice(1).map((v, i) => Math.abs(v - path[i]!)));
    /** A lone blend's largest step over `travel` (degrees): smoothstep's
     *  steepest slope, 1.5, times one frame's share of the 240 ms. */
    const loneStep = (travel: number) => 1.5 * ((1000 / 60) / 240) * travel;

    for (const k of [1, 5, 9]) {
        it(`(28) Remove, then Undo ${k} frame(s) into its blend: the pose holds through the press, then blends back`, async () => {
            const m = mountTimeline({ ch: linear(BENT) });
            await nextTick();
            await restAt(m, 50);
            const updates = m.updates;
            await verb(m, "remove").trigger("click");
            await nextTick();
            const out = await trail(m, 0.5, 90, k);
            const shown = out.at(-1)!;
            expect(shown, "the blend is under way").toBeGreaterThan(90);
            expect(shown).toBeLessThan(180);
            exposed(m).undo();
            await nextTick();
            expect(starts(m.ch), "the stop is back at once").toEqual([0, 50, 100]);
            expect(angleAt(m.ch, 0.5), "the press moves nothing: the pose on screen holds").toBe(shown);
            const back = await trail(m, 0.5, shown, 30);
            expect(back.at(-1)).toBe(90);
            const path = [...out, ...back.slice(1)];
            expect(
                largestStep(path),
                `no frame turns further than a lone blend's steepest frame: ${path.map((v) => v.toFixed(1)).join(" ")}`,
            ).toBeLessThanOrEqual(loneStep(90) + 1e-9);
            expect(back.filter((v, i) => i > 0 && v !== back[i - 1]).length, "back over five frames or more").toBeGreaterThanOrEqual(5);
            expect(frameText(m)).toContain("transform: rotateX(90deg);");
            expect(m.updates - updates, "the blend let go is never committed: one commit, at the end").toBe(1);
            expect(m.seeks.at(-1), "the held playhead was re-posed in place").toBe(500);
        });
    }

    it("(29) Undo, then Redo inside its blend: the pose turns back mid-way, from where it stands", async () => {
        const m = mountTimeline({ ch: linear(BENT) });
        await nextTick();
        await restAt(m, 50);
        await verb(m, "remove").trigger("click");
        await frames(30);
        expect(angleAt(m.ch, 0.5)).toBe(180);
        exposed(m).undo();
        await nextTick();
        const out = await trail(m, 0.5, 180, 5);
        const shown = out.at(-1)!;
        expect(shown).toBeLessThan(180);
        expect(shown).toBeGreaterThan(90);
        exposed(m).redo();
        await nextTick();
        expect(drawn(m), "the stop leaves the track at once").toEqual(["0%", "100%"]);
        expect(angleAt(m.ch, 0.5), "the press moves nothing").toBe(shown);
        const back = await trail(m, 0.5, shown, 30);
        expect(back.at(-1)).toBe(180);
        expect(starts(m.ch)).toEqual([0, 100]);
        const path = [...out, ...back.slice(1)];
        expect(largestStep(path), path.map((v) => v.toFixed(1)).join(" ")).toBeLessThanOrEqual(loneStep(90) + 1e-9);
    });

    it("(30) Undo twice inside a blend (glass runs Mod+Shift+Z as Mod+Z): each leaves from the pose on screen", async () => {
        const m = mountTimeline({ ch: linear(BENT) });
        await nextTick();
        await restAt(m, 40);
        // linear 0 → 90 over 0–50 %: 72° at 40 %
        expect(angleAt(m.ch, 0.4)).toBeCloseTo(72, 9);
        // the 50 % stop to 60 %: a key's move at rest blends the pose to 60°
        // (see (35))
        await stopEls(m)[1]!.trigger("keydown", { key: "ArrowRight", shiftKey: true });
        expect(drawn(m)).toEqual(["0%", "60%", "100%"]);
        expect(angleAt(m.ch, 0.4), "the press moves nothing").toBeCloseTo(72, 9);
        await frames(30);
        expect(starts(m.ch)).toEqual([0, 60, 100]);
        expect(angleAt(m.ch, 0.4)).toBeCloseTo(60, 9);
        // Delete it: 0 → 360 over the loop, 144° at 40 %, blended
        await stopEls(m)[1]!.trigger("keydown", { key: "Delete" });
        await frames(30);
        expect(angleAt(m.ch, 0.4)).toBeCloseTo(144, 9);
        const tl = exposed(m);
        tl.undo();
        await nextTick();
        const out = await trail(m, 0.4, angleAt(m.ch, 0.4), 5);
        const shown = out.at(-1)!;
        expect(shown).toBeLessThan(144);
        expect(shown).toBeGreaterThan(60);
        tl.undo();
        await nextTick();
        expect(drawn(m), "the move is undone too").toEqual(["0%", "50%", "100%"]);
        expect(angleAt(m.ch, 0.4), "the second press moves nothing").toBe(shown);
        const back = await trail(m, 0.4, shown, 30);
        expect(back.at(-1)).toBeCloseTo(72, 9);
        expect(starts(m.ch)).toEqual([0, 50, 100]);
        const path = [...out, ...back.slice(1)];
        expect(largestStep(path), path.map((v) => v.toFixed(1)).join(" ")).toBeLessThanOrEqual(loneStep(84) + 1e-9);
    });

    it("(31) Add inside a blend: the new stop holds the pose the blend was going to, and the pose blends on there", async () => {
        const m = mountTimeline({ ch: linear(BENT) });
        await nextTick();
        await restAt(m, 50);
        await verb(m, "remove").trigger("click");
        await nextTick();
        const out = await trail(m, 0.5, 90, 5);
        const shown = out.at(-1)!;
        expect(verb(m, "add").attributes("aria-disabled"), "the removed stop's place is free").toBeUndefined();
        await verb(m, "add").trigger("click");
        await nextTick();
        expect(drawn(m)).toEqual(["0%", "50%", "100%"]);
        expect(angleAt(m.ch, 0.5), "the press moves nothing").toBe(shown);
        const back = await trail(m, 0.5, shown, 30);
        expect(back.at(-1)).toBe(180);
        expect(starts(m.ch)).toEqual([0, 50, 100]);
        expect(m.ch.animation.templateFrames[1]!.vars.transform, "the stop holds its own value").toBe("rotateX(180deg)");
        const path = [...out, ...back.slice(1)];
        expect(largestStep(path), path.map((v) => v.toFixed(1)).join(" ")).toBeLessThanOrEqual(loneStep(90) + 1e-9);
    });

    it("(32) a key's move inside a blend leaves from the pose on screen", async () => {
        const m = mountTimeline({ ch: linear(BENT) });
        await nextTick();
        await restAt(m, 50);
        await verb(m, "remove").trigger("click");
        await nextTick();
        const out = await trail(m, 0.5, 90, 5);
        const shown = out.at(-1)!;
        await stopEls(m)[1]!.trigger("keydown", { key: "ArrowLeft", shiftKey: true });
        expect(drawn(m)).toEqual(["0%", "90%"]);
        expect(angleAt(m.ch, 0.5), "the press moves nothing").toBe(shown);
        const back = await trail(m, 0.5, shown, 30);
        // 0 → 360 over 0–90 %: 200° at 50 %
        expect(back.at(-1)).toBeCloseTo(200, 9);
        expect(starts(m.ch)).toEqual([0, 90]);
        const path = [...out, ...back.slice(1)];
        expect(largestStep(path), path.map((v) => v.toFixed(1)).join(" ")).toBeLessThanOrEqual(loneStep(110) + 1e-9);
    });

    it("(33) a press that changes nothing leaves the blend running", async () => {
        const m = mountTimeline({ ch: linear(BENT) });
        await nextTick();
        await restAt(m, 50);
        await verb(m, "remove").trigger("click");
        await nextTick();
        const out = await trail(m, 0.5, 90, 5);
        // redo has nothing to bring back; the end stop cannot pass 100 %
        exposed(m).redo();
        await stopEls(m)[1]!.trigger("keydown", { key: "ArrowRight" });
        await nextTick();
        expect(angleAt(m.ch, 0.5)).toBe(out.at(-1));
        const on = await trail(m, 0.5, out.at(-1)!, 30);
        expect(on.at(-1)).toBe(180);
        const path = [...out, ...on.slice(1)];
        expect(largestStep(path)).toBeLessThanOrEqual(loneStep(90) + 1e-9);
        expect(on.filter((v, i) => i > 0 && v !== on[i - 1]).length, "the blend ran on").toBeGreaterThanOrEqual(5);
    });
});

describe("a hand on the clock inside a blend never ends it in one frame (third reading, blocker 1)", () => {
    // Born red on fc384d1a: a tap on a stop, a scrub or Play inside a blend
    // first ended the blend on its last frame (Remove, then a tap on the 100 %
    // keyframe 135 to 180 ms later: 32 to 59° in one frame; then Play: 26 to
    // 45°), and a key's move of the stop the playhead rests on re-posed it in
    // one frame (41°).
    type Exposed = { undo: () => void; redo: () => void };
    const exposed = (m: Mounted) => m.w.findComponent(KeyframeTimeline).vm as unknown as Exposed;
    /** The pose on screen: the channel at its clock, wherever that is. */
    const poseNow = (m: Mounted) => angleAt(m.ch, m.ch.animation.t / 1000);
    /** The pose on screen on each of `n` frames. */
    const film = async (m: Mounted, n: number, tick?: () => void) => {
        const path: number[] = [];
        for (let i = 0; i < n; i++) {
            tick?.();
            await frames(1);
            path.push(poseNow(m));
        }
        return path;
    };
    const drawn = (m: Mounted) => stopEls(m).map((s) => s.attributes("aria-valuetext"));
    const largestStep = (path: number[]) => Math.max(...path.slice(1).map((v, i) => Math.abs(v - path[i]!)));
    const show = (path: number[]) => path.map((v) => v.toFixed(1)).join(" ");
    /** A lone blend's largest step over `travel` (degrees). */
    const loneStep = (travel: number) => 1.5 * ((1000 / 60) / 240) * travel;
    /** A lone walk's largest step: the Hermite's steepest slope, 1.5, times
     *  one frame's share of a walk over `distance` of the loop, of `travel`°. */
    const walkStep = (travel: number, distance: number) => 1.5 * ((1000 / 60) / (200 + 250 * distance)) * travel;
    /** Remove the stop the playhead rests on at 50 %, and film `k` frames of
     *  its blend (90° toward 180°). */
    const removeInto = async (m: Mounted, k: number) => {
        await restAt(m, 50);
        await verb(m, "remove").trigger("click");
        await nextTick();
        const out = [poseNow(m), ...(await film(m, k))];
        const shown = out.at(-1)!;
        expect(shown, "the blend is under way").toBeGreaterThan(90);
        expect(shown).toBeLessThan(180);
        return out;
    };

    for (const k of [1, 5, 9]) {
        it(`(35) Remove, then a tap on a stop ${k} frame(s) into its blend: the die walks on from the pose on screen`, async () => {
            const m = mountTimeline({ ch: linear(BENT) });
            await nextTick();
            const updates = m.updates;
            const out = await removeInto(m, k);
            const shown = out.at(-1)!;
            const { host } = layOut(m.w.element);
            press(stopEls(m).at(-1)!.element, "pointerdown", 100);
            press(host, "pointerup", 100);
            await nextTick();
            expect(poseNow(m), "the press moves nothing").toBe(shown);
            const on = await film(m, 40);
            const path = [...out, ...on];
            // 180° to walk (50 % to 100 % of 0 → 360), and what was left of the blend
            expect(largestStep(path), `no frame leaps: ${show(path)}`).toBeLessThanOrEqual(loneStep(90) + walkStep(180, 0.5));
            expect(on.filter((v, i) => i > 0 && v !== on[i - 1]).length, "a walk of frames").toBeGreaterThanOrEqual(5);
            expect(m.seeks.at(-1), "on the stop").toBeGreaterThan(999.8);
            expect(on.at(-1)).toBeCloseTo(360, 0);
            expect(starts(m.ch), "the blend's own stop is gone").toEqual([0, 100]);
            expect(m.updates - updates, "one commit").toBe(1);
        });
    }

    for (const k of [1, 5]) {
        it(`(36) Remove, then Play ${k} frame(s) into its blend: the blend eases out while the clock runs`, async () => {
            const playing = shallowRef(false);
            const m = mountTimeline({ ch: linear(BENT), playing });
            await nextTick();
            const updates = m.updates;
            const out = await removeInto(m, k);
            const shown = out.at(-1)!;
            playing.value = true;
            await nextTick();
            expect(poseNow(m), "the press moves nothing").toBe(shown);
            const seeks = m.seeks.length;
            // the scene's clock runs on: one loop a second
            const on = await film(m, 25, () => (m.ch.animation.t += 1000 / 60));
            const path = [...out, ...on];
            // what was left of the blend, and a frame of the clock (a 60th of
            // the loop) where the blend's own stop makes the motion steepest:
            // from 90° at most at 50 % to 360° at 100 %
            expect(largestStep(path), `no frame leaps: ${show(path)}`).toBeLessThanOrEqual(
                loneStep(90) + (360 - 90) / 0.5 / 60,
            );
            expect(m.seeks.length, "the playing clock is the scene's: no seek").toBe(seeks);
            expect(starts(m.ch), "the blend's own stop is gone").toEqual([0, 100]);
            expect(on.at(-1), "the channel's own motion").toBeCloseTo((m.ch.animation.t / 1000) * 360, 6);
            expect(m.updates - updates, "one commit").toBe(1);
        });
    }

    it("(37) Remove, then a scrub that takes the playhead where it stands: the blend runs on under the hand", async () => {
        const m = mountTimeline({ ch: linear(BENT) });
        await nextTick();
        const updates = m.updates;
        const out = await removeInto(m, 3);
        const shown = out.at(-1)!;
        const { host } = layOut(m.w.element);
        press(host, "pointerdown", 50);
        await nextTick();
        expect(poseNow(m), "the press moves nothing").toBe(shown);
        const on = await film(m, 30);
        press(host, "pointerup", 50);
        await frames(2);
        const path = [...out, ...on];
        expect(largestStep(path), `no frame leaps: ${show(path)}`).toBeLessThanOrEqual(loneStep(90) + 1e-9);
        expect(on.at(-1)).toBe(180);
        expect(starts(m.ch)).toEqual([0, 100]);
        expect(m.updates - updates, "one commit").toBe(1);
    });

    it("(38) a drag inside a blend: its undo brings back the frames before it, never the blend's own stop", async () => {
        const m = mountTimeline({ ch: linear(BENT) });
        await nextTick();
        const updates = m.updates;
        const out = await removeInto(m, 3);
        const { host } = layOut(m.w.element);
        press(stopEls(m).at(-1)!.element, "pointerdown", 100);
        const during: number[] = [];
        for (const p of [98, 95, 92, 90]) {
            press(host, "pointermove", p);
            await frames(1);
            during.push(poseNow(m));
        }
        press(host, "pointerup", 90);
        const after = await film(m, 40);
        const path = [...out, ...during, ...after];
        // the drag moves a stop away from the held playhead: what shows there
        // is the blend's, then a blend on to the dragged channel's pose
        expect(largestStep(path), `no frame leaps: ${show(path)}`).toBeLessThanOrEqual(loneStep(90) + 1e-9);
        expect(m.updates - updates, "one commit").toBe(1);
        expect(drawn(m)).toEqual(["0%", "90%"]);
        expect(starts(m.ch), "the blend's own stop is gone").toEqual([0, 90]);
        // 0 → 360 over 0–90 %: 200° at 50 %
        expect(poseNow(m)).toBeCloseTo(200, 9);
        expect(out.at(-1)).toBeLessThan(180);
        exposed(m).undo();
        await frames(30);
        expect(starts(m.ch), "the drag undone").toEqual([0, 100]);
        expect(poseNow(m)).toBe(180);
        exposed(m).undo();
        await frames(30);
        expect(starts(m.ch), "the removal undone").toEqual([0, 50, 100]);
        // the channel as it was: 0 → 90 → 360
        expect(poseNow(m)).toBe(90);
        expect(angleAt(m.ch, 0.25)).toBeCloseTo(45, 9);
        expect(angleAt(m.ch, 0.75)).toBeCloseTo(225, 9);
    });

    it("(39) a key's move of the stop the playhead rests on blends the pose (Shift+Arrow)", async () => {
        const m = mountTimeline({ ch: linear(BENT) });
        await nextTick();
        await restAt(m, 50);
        expect(poseNow(m)).toBe(90);
        const updates = m.updates;
        await stopEls(m)[1]!.trigger("keydown", { key: "ArrowRight", shiftKey: true });
        await nextTick();
        expect(drawn(m), "the stop moves at once").toEqual(["0%", "60%", "100%"]);
        expect(poseNow(m), "the press moves nothing").toBe(90);
        const on = [90, ...(await film(m, 30))];
        // 0 → 90 over 0–60 %: 75° at 50 %
        expect(on.at(-1)).toBeCloseTo(75, 9);
        expect(on.filter((v, i) => i > 0 && v !== on[i - 1]).length, "a blend of frames").toBeGreaterThanOrEqual(5);
        expect(largestStep(on), show(on)).toBeLessThanOrEqual(loneStep(15) + 1e-9);
        expect(starts(m.ch)).toEqual([0, 60, 100]);
        expect(m.updates - updates, "one commit").toBe(1);
        expect(m.seeks.at(-1), "the held playhead was re-posed in place").toBe(500);
        exposed(m).undo();
        await frames(30);
        expect(starts(m.ch)).toEqual([0, 50, 100]);
        expect(poseNow(m)).toBe(90);
    });

    it("(44) a blend's frames re-render nothing in the pane: the frame reads the edit's result from the press", async () => {
        // Born red on fc384d1a: each blend frame re-rendered the pane, its
        // frame block reading the passing mix (a phone at 4x: frames of 42 to
        // 67 ms after Remove or Undo)
        const m = mountTimeline({ ch: linear(BENT) });
        await nextTick();
        await restAt(m, 50);
        await verb(m, "remove").trigger("click");
        await frames(30);
        exposed(m).undo();
        await nextTick();
        expect(frameText(m), "the restored stop's own rule, at once").toContain("50% {");
        expect(frameText(m)).toContain("transform: rotateX(90deg);");
        await frames(1);
        let mutations = 0;
        const watch = new MutationObserver((records) => (mutations += records.length));
        watch.observe(m.w.find("[data-timeline]").element, { subtree: true, childList: true, characterData: true, attributes: true });
        const path = [poseNow(m), ...(await film(m, 10))];
        await nextTick();
        watch.disconnect();
        expect(path.filter((v, i) => i > 0 && v !== path[i - 1]).length, "the blend runs").toBeGreaterThanOrEqual(5);
        expect(mutations, "and the pane is still").toBe(0);
        await frames(20);
        expect(poseNow(m)).toBe(90);
        expect(frameText(m)).toContain("transform: rotateX(90deg);");
    });
});

describe("reduced motion: the element fades, it never travels and never cuts (owner's motion law)", () => {
    /** The fades asked of the channel's element, each finished by hand. */
    let fades: Array<{ el: Element; keyframes: Keyframe[]; finish: () => void }> = [];
    beforeEach(() => {
        fades = [];
        vi.stubGlobal("matchMedia", (query: string) => ({
            matches: query.includes("prefers-reduced-motion: reduce"),
            media: query,
            onchange: null,
            addEventListener: () => {},
            removeEventListener: () => {},
            addListener: () => {},
            removeListener: () => {},
            dispatchEvent: () => false,
        }));
        // jsdom has no Web Animations: a fade is recorded, and finished by hand
        Object.defineProperty(HTMLElement.prototype, "animate", {
            configurable: true,
            writable: true,
            value: function (this: HTMLElement, keyframes: Keyframe[]) {
                let finish = () => {};
                const finished = new Promise<void>((r) => (finish = r));
                fades.push({ el: this, keyframes, finish });
                return { finished, cancel: () => {} } as unknown as Animation;
            },
        });
    });
    afterEach(() => {
        delete (HTMLElement.prototype as { animate?: unknown }).animate;
    });
    const opacities = (k: Keyframe[]) => k.map((f) => Number(f.opacity));

    it("(26) a tap on a stop fades the element out, seats the clock on the stop unseen, and fades it in", async () => {
        const m = mountTimeline();
        await nextTick();
        const { host } = layOut(m.w.element);
        press(stopEls(m)[1]!.element, "pointerdown", 50);
        press(host, "pointerup", 50);
        await nextTick();
        expect(stopEls(m)[1]!.attributes("data-state"), "the stop answers the press").toBe("current");
        expect(fades).toHaveLength(1);
        expect(fades[0]!.el, "the channel's own element fades").toBe(m.ch.target);
        expect(opacities(fades[0]!.keyframes)).toEqual([1, 0]);
        await frames(30);
        expect(m.seeks, "no walk: the clock waits while the element is seen").toEqual([]);
        fades[0]!.finish();
        await nextTick();
        await nextTick();
        expect(m.seeks, "one seat, on the stop, unseen").toEqual([500]);
        expect(fades).toHaveLength(2);
        expect(opacities(fades[1]!.keyframes), "and back in").toEqual([0, 1]);
        await frames(30);
        expect(m.seeks).toEqual([500]);
    });

    it("(27) Remove holds the old pose until the element is unseen, then the new one is there", async () => {
        const m = mountTimeline({ ch: linear(BENT) });
        await nextTick();
        await restAt(m, 50);
        expect(angleAt(m.ch, 0.5)).toBe(90);
        await verb(m, "remove").trigger("click");
        await nextTick();
        expect(stopEls(m).map((s) => s.attributes("aria-valuetext")), "the stop leaves the track at once").toEqual(["0%", "100%"]);
        const path = [angleAt(m.ch, 0.5)];
        for (let i = 0; i < 20; i++) {
            await frames(1);
            path.push(angleAt(m.ch, 0.5));
        }
        expect(new Set(path), "the old pose holds while the element is seen").toEqual(new Set([90]));
        const fade = fades.find((f) => f.el === m.ch.target)!;
        expect(opacities(fade.keyframes)).toEqual([1, 0]);
        fade.finish();
        await nextTick();
        await nextTick();
        expect(angleAt(m.ch, 0.5), "the new pose, unseen").toBe(180);
        expect(starts(m.ch)).toEqual([0, 100]);
        expect(opacities(fades.at(-1)!.keyframes), "and back in").toEqual([0, 1]);
    });

    it("(34) Remove, then Undo while the element still shows: the pose it shows never changes", async () => {
        const m = mountTimeline({ ch: linear(BENT) });
        await nextTick();
        await restAt(m, 50);
        await verb(m, "remove").trigger("click");
        await nextTick();
        await frames(2);
        const fade = fades.find((f) => f.el === m.ch.target)!;
        expect(opacities(fade.keyframes), "the element is fading out").toEqual([1, 0]);
        const tl = m.w.findComponent(KeyframeTimeline).vm as unknown as { undo: () => void };
        tl.undo();
        await nextTick();
        expect(starts(m.ch)).toEqual([0, 50, 100]);
        const path = [angleAt(m.ch, 0.5)];
        for (let i = 0; i < 10; i++) {
            await frames(1);
            path.push(angleAt(m.ch, 0.5));
        }
        expect(new Set(path), "the pose holds while the element is seen").toEqual(new Set([90]));
        fade.finish();
        await nextTick();
        await nextTick();
        expect(angleAt(m.ch, 0.5)).toBe(90);
        expect(opacities(fades.at(-1)!.keyframes), "and back in").toEqual([0, 1]);
    });
    // Born red on fc384d1a: a hand on the clock inside a fade landed what the
    // fade owed at once, while the element still showed (a tap 82 ms after
    // Remove: 135° at 70 %; a second tap 94 ms into the first's fade: 89° at
    // 54 %), and a key's move at rest re-posed the die in full view.
    const drawnStops = (m: Mounted) => stopEls(m).map((s) => s.attributes("aria-valuetext"));
    const outs = () => fades.filter((f) => opacities(f.keyframes)[1] === 0);
    /** The pose at the held playhead on each of `n` frames. */
    const held = async (m: Mounted, p: number, n: number) => {
        const path = [angleAt(m.ch, p)];
        for (let i = 0; i < n; i++) {
            await frames(1);
            path.push(angleAt(m.ch, p));
        }
        return path;
    };

    it("(40) Remove, then a tap on a stop while the element fades out: the pose and the seat land unseen, together", async () => {
        const m = mountTimeline({ ch: linear(BENT) });
        await nextTick();
        await restAt(m, 50);
        await verb(m, "remove").trigger("click");
        await nextTick();
        await frames(2);
        const seeks = m.seeks.length;
        const { host } = layOut(m.w.element);
        press(stopEls(m).at(-1)!.element, "pointerdown", 100);
        press(host, "pointerup", 100);
        await nextTick();
        expect(stopEls(m).at(-1)!.attributes("data-state"), "the stop answers the press").toBe("current");
        expect(new Set(await held(m, 0.5, 10)), "the pose holds while the element is seen").toEqual(new Set([90]));
        expect(m.seeks.slice(seeks), "the clock waits while the element is seen").toEqual([]);
        expect(outs(), "the tap joins the fade going out").toHaveLength(1);
        outs()[0]!.finish();
        await nextTick();
        await nextTick();
        expect(m.seeks.at(-1), "seated on the stop, unseen").toBeGreaterThan(999.8);
        expect(starts(m.ch)).toEqual([0, 100]);
        expect(angleAt(m.ch, 0.5), "and the new pose is there").toBe(180);
        expect(opacities(fades.at(-1)!.keyframes), "and back in").toEqual([0, 1]);
    });

    it("(41) a second tap while the first tap's fade goes out: one seat, on the stop last tapped, unseen", async () => {
        const m = mountTimeline();
        await nextTick();
        const { host } = layOut(m.w.element);
        press(stopEls(m)[1]!.element, "pointerdown", 50);
        press(host, "pointerup", 50);
        await nextTick();
        await frames(3);
        press(stopEls(m)[2]!.element, "pointerdown", 100);
        press(host, "pointerup", 100);
        await nextTick();
        expect(stopEls(m)[2]!.attributes("data-state")).toBe("current");
        await frames(10);
        expect(m.seeks, "the clock waits while the element is seen").toEqual([]);
        expect(outs(), "the second tap joins the fade going out").toHaveLength(1);
        outs()[0]!.finish();
        await nextTick();
        await nextTick();
        expect(m.seeks).toHaveLength(1);
        expect(m.seeks[0]).toBeGreaterThan(999.8);
        expect(opacities(fades.at(-1)!.keyframes), "and back in").toEqual([0, 1]);
    });

    it("(42) a key's move of the stop the playhead rests on fades: the pose changes unseen", async () => {
        const m = mountTimeline({ ch: linear(BENT) });
        await nextTick();
        await restAt(m, 50);
        await stopEls(m)[1]!.trigger("keydown", { key: "ArrowRight", shiftKey: true });
        await nextTick();
        expect(drawnStops(m), "the stop moves at once").toEqual(["0%", "60%", "100%"]);
        expect(new Set(await held(m, 0.5, 10)), "the pose holds while the element is seen").toEqual(new Set([90]));
        expect(outs()).toHaveLength(1);
        outs()[0]!.finish();
        await nextTick();
        await nextTick();
        // 0 → 90 over 0–60 %: 75° at 50 %
        expect(angleAt(m.ch, 0.5)).toBeCloseTo(75, 9);
        expect(starts(m.ch)).toEqual([0, 60, 100]);
        expect(opacities(fades.at(-1)!.keyframes), "and back in").toEqual([0, 1]);
    });

    it("(43) Remove, then Play while the element fades out: the new pose still lands unseen", async () => {
        const playing = shallowRef(false);
        const m = mountTimeline({ ch: linear(BENT), playing });
        await nextTick();
        await restAt(m, 50);
        await verb(m, "remove").trigger("click");
        await nextTick();
        await frames(2);
        playing.value = true;
        await nextTick();
        expect(new Set(await held(m, 0.5, 5)), "the pose holds while the element is seen").toEqual(new Set([90]));
        outs()[0]!.finish();
        await nextTick();
        await nextTick();
        expect(angleAt(m.ch, 0.5)).toBe(180);
        expect(starts(m.ch)).toEqual([0, 100]);
        expect(opacities(fades.at(-1)!.keyframes), "and back in").toEqual([0, 1]);
    });
});

describe("a swipe scrolls unless the band was tapped first (review, should-fix 6)", () => {
    it("(25) a finger's swipe across the band moves nothing; along it, it scrubs; lifted where it landed, it seeks", async () => {
        const m = mountTimeline();
        await nextTick();
        const { host } = layOut(m.w.element);
        const finger = (el: Element, type: string, percent: number, y: number, pointerId: number) =>
            el.dispatchEvent(
                new PointerEvent(type, { clientX: xAt(percent), clientY: y, pointerId, pointerType: "touch", bubbles: true, isPrimary: true, button: 0 }),
            );
        // across: the page takes it (the browser cancels the pointer)
        finger(host, "pointerdown", 30, 24, 3);
        finger(host, "pointermove", 30.5, 40, 3);
        finger(host, "pointercancel", 30.5, 60, 3);
        expect(m.seeks, "a swipe across the band seeks nothing").toEqual([]);
        expect(m.events).toEqual([]);
        // along: it scrubs from where the finger is (the row the finger landed
        // on gives up its hold as the host takes the pointer: not an end)
        const row = host.querySelector(".lane-track-row")!;
        finger(row, "pointerdown", 30, 24, 4);
        finger(host, "pointermove", 40, 25, 4);
        finger(row, "lostpointercapture", 40, 25, 4);
        finger(host, "pointermove", 50, 25, 4);
        finger(host, "pointerup", 50, 25, 4);
        expect(m.events).toEqual(["scrubStart", "scrubEnd"]);
        expect(m.seeks).toEqual([400, 500]);
        // a tap seeks where it landed
        finger(host, "pointerdown", 70, 24, 5);
        finger(host, "pointerup", 70, 24, 5);
        expect(m.seeks.at(-1)).toBe(700);
        // a swipe across that began on a stop is not a tap on the stop
        finger(stopEls(m)[1]!.element, "pointerdown", 50, 24, 6);
        finger(host, "pointercancel", 50, 70, 6);
        await frames(30);
        expect(m.seeks.at(-1), "no walk to the stop").toBe(700);
    });
});

describe("the frame's height holds (review, blocker 1)", () => {
    const VAR = `@keyframes rot {
        0% { transform: rotateX(0deg) rotateY(0turn); background-color: rgb(255 0 0); }
        100% { transform: rotateX(var(--rotationX)) rotateY(1turn); background-color: oklch(70% 0.1 200); }
    }`;

    it("(21) a function, a var() or a colour is one word: the frame never breaks a line inside one", () => {
        expect(valueWords("rotateX(var(--rotationX)) rotateY(1turn)")).toEqual(["rotateX(var(--rotationX))", "rotateY(1turn)"]);
        expect(valueWords("oklch(66.21% 0.2112 294.4deg)")).toEqual(["oklch(66.21% 0.2112 294.4deg)"]);
    });

    /** The cube's way: the element carries the custom property its end stop reads. */
    const varChannel = () => {
        const ch = linear(VAR);
        ch.target.style.setProperty("--rotationX", "360deg");
        return ch;
    };

    it("(22) the reserve holds each line at its widest: every stop's rule and the moment across the loop", () => {
        const { animation } = varChannel();
        const stops = stopsOf(animation);
        const layers = frameReserve(animation, stops);
        // the stop's declared `var()` is wider than any computed degrees in
        // its place, so it is what that place holds
        const transforms = layers.map((l) => l.lines.find((x) => x.property === "transform")!.value);
        expect(transforms.some((v) => v.includes("var(--rotationX)")), "the stop's own rule").toBe(true);
        // a colour declared in one space and mixed in another holds both forms'
        // widest words
        const colours = layers.map((l) => l.lines.find((x) => x.property === "background-color")!.value);
        for (let i = 0; i <= 100; i += 3) {
            const moment = tidyNumbers(String((animation.at(i / 100) as Record<string, string>)["background-color"]));
            const words = valueWords(moment);
            const held = colours.map((c) => valueWords(c)).find((w) => w.length === words.length)!;
            words.forEach((w, k) => expect(held[k]!.length).toBeGreaterThanOrEqual(w.length));
        }
        // each place holds its widest word across the loop: no moment is wider
        for (let i = 0; i <= 100; i += 3) {
            const moment = tidyNumbers(String((animation.at(i / 100) as Record<string, string>).transform));
            const words = valueWords(moment);
            const held = layers.map((l) => valueWords(l.lines.find((x) => x.property === "transform")!.value)).find((w) => w.length === words.length)!;
            words.forEach((w, k) => expect(held[k]!.length).toBeGreaterThanOrEqual(w.length));
        }
    });

    it("(23) the reserve lies unseen in the frame's own cell; the live rule's words are whole", async () => {
        const m = mountTimeline({ ch: varChannel() });
        await nextTick();
        const reserve = m.w.findAll("[data-timeline-frame-reserve]");
        expect(reserve.length).toBeGreaterThanOrEqual(1);
        for (const r of reserve) expect(r.attributes("aria-hidden")).toBe("true");
        // the live rule is outside the reserve, and AT reads only it
        expect(m.w.find("[data-timeline-frame]").element.closest("[data-timeline-frame-reserve]")).toBeNull();
        await restAt(m, 100);
        const words = m.w.findAll("[data-timeline-frame] .timeline-frame-word").map((w) => w.text());
        expect(words).toContain("rotateX(var(--rotationX))");
    });
});
