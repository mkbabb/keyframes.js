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
import { defineComponent, h, markRaw, nextTick, provide, shallowRef, type ShallowRef } from "vue";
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
const { tidyNumbers } = await import("../../../demo/components/instrument/timeline/composables/useChannelTimeline");

const CSS = `@keyframes spin {
    0% { transform: rotateX(0deg); background-color: rgb(255 0 0); }
    50% { transform: rotateX(180deg); background-color: oklch(70% 0.1 200); }
    100% { transform: rotateX(360deg); background-color: rgb(255 0 0); }
}`;

let serial = 0;
/** A real channel over a real element: what the scene hands the pane. */
const channel = (css = CSS) => {
    const target = document.createElement("div");
    target.className = "subject-under-test";
    document.body.appendChild(target);
    const { CSSKeyframesAnimation } = kfEngine();
    const animation = markRaw(new CSSKeyframesAnimation({ duration: 1000 } as never, target).fromString(css));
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
const mountTimeline = (opts: { ch?: Ch; playing?: boolean; shown?: ShallowRef<boolean> } = {}) => {
    const ch = opts.ch ?? channel();
    const m: Mounted = { w: null as never, ch, seeks: [], events: [], updates: 0 };
    const w = mount(
        defineComponent(() => {
            if (opts.shown) provide(PANE_SHOWN_KEY, opts.shown);
            return () =>
                h(TooltipProvider, null, () =>
                    h(KeyframeTimeline, {
                        animation: ch.animation,
                        playing: opts.playing ?? false,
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
        expect(m.seeks.at(-1)).toBe(500);
        expect(starts(m.ch), "a tap moves nothing").toEqual([0, 50, 100]);

        // the end stop: a looping channel seeked to its very end would land on
        // the next iteration's start, so it is held a hair short of it
        const end = stopEls(m)[2]!.element;
        press(end, "pointerdown", 100);
        press(host, "pointerup", 100);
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
        expect(m.seeks.at(-1)).toBe(410);
        await mid().trigger("keydown", { key: "Delete" });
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
