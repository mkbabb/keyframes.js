/**
 * X.KF.W13X.esc3 — ESC-W13X-tl-1 (A2-KE-L1-9 consumer half · UIA-KF-099),
 * steps 1–2 (KF-W13.md addendum (g), COHESION §0er): ONE lane-track primitive.
 *
 * The banked defect: the one Timeline pane hosted two independent timeline
 * stacks, each with its own scrub, playhead, ruler and gesture code —
 * KeyframeTimeline (a rail slider, a tick ruler, a whole-pixel playhead, the
 * KF.W7 G2 pointer policy; the channel's own stops since FIFTY-FOURTH C) and
 * SequenceTimeline → SequenceLanes (a
 * hand-rolled master scrub, a playhead line, NO ruler, a second drag composable
 * with its own policy).
 *
 * (1) both adapters render the ONE primitive: the scrub slider each names is
 *     the LaneTrack's host, the playhead is the LaneTrack's, and the ruler is
 *     the LaneTrack's — the Sequence mode now carries one too;
 * (2) one pointer policy: a second contact (a pinch) ends a live re-time drag
 *     in the Sequence mode exactly as it ends a stop drag on the keyframe rail;
 * (3) one keyboard map: Shift+arrow on either scrub moves its page step.
 *
 * Step 3 (the rail from glass `Slider` draggable marks, O-59 / UIA-KF-280) is
 * ADOPT-AT-LANDING and not asserted here.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { defineComponent, h, markRaw, nextTick, reactive } from "vue";
import { mount } from "@vue/test-utils";
import { TooltipProvider } from "@mkbabb/glass-ui/tooltip";
import SequenceLanes from "../../../demo/components/instrument/timeline/components/SequenceLanes.vue";
import type { SequenceTimelineSource } from "../../../demo/composables/scene-facility/sequenceTimeline";

const { warmKfEngine, kfEngine } = await import("@kf-engine");
await warmKfEngine();
const KeyframeTimeline = (await import("../../../demo/components/instrument/timeline/KeyframeTimeline.vue")).default;

const mounts: Array<{ unmount: () => void }> = [];
afterEach(() => {
    while (mounts.length) mounts.pop()!.unmount();
    document.body.innerHTML = "";
});

/** The keyframe rail on a real channel (0 % and 100 %), its clock at 40 %. */
const mountTrack = () => {
    const onScrub = vi.fn();
    const target = document.createElement("div");
    document.body.appendChild(target);
    const { CSSKeyframesAnimation } = kfEngine();
    const animation = markRaw(
        new CSSKeyframesAnimation({ duration: 1000 } as never, target).fromString(
            "@keyframes lane { from { opacity: 0; } to { opacity: 1; } }",
        ),
    );
    animation.t = 400;
    const w = mount(
        defineComponent(() => () =>
            h(TooltipProvider, null, () =>
                h(KeyframeTimeline, {
                    animation,
                    playing: false,
                    onSeek: (t: number) => onScrub(t / 1000),
                }),
            ),
        ),
        { attachTo: document.body },
    );
    mounts.push(w);
    return { w, onScrub, animation };
};

const SPAN = 900;
function mountLanes() {
    const ats = reactive([0, 260, 520]);
    let progress = 0.4;
    const src: SequenceTimelineSource = {
        lanes: () => ats.map((at, index) => ({ index, at, span: SPAN, tone: "red" })),
        duration: () => Math.max(...ats) + SPAN,
        atMax: 1600,
        progress: () => progress,
        isScrubbing: () => false,
        reseat: (i, at) => void (ats[i] = Math.min(Math.max(at, 0), 1600)),
        scrub: vi.fn((p: number) => void (progress = p)),
        setScrubbing: vi.fn(),
        setScrubDir: vi.fn(),
        reset: vi.fn(),
        preview: vi.fn(),
        playReel: vi.fn(),
        isReeling: () => false,
    };
    const w = mount(SequenceLanes, { props: { source: src }, attachTo: document.body });
    mounts.push(w);
    return { w, src, ats };
}

/** Lay the column out (jsdom has no layout) and give the host its capture API. */
const layOut = (root: HTMLElement) => {
    const column = root.querySelector<HTMLElement>(".lane-track-column");
    const host = column?.closest<HTMLElement>('[role="slider"]') ?? null;
    if (column) {
        column.getBoundingClientRect = () =>
            ({ left: 100, width: 400, right: 500, top: 0, bottom: 48, height: 48, x: 100, y: 0 }) as DOMRect;
    }
    // the lanes' own boxes span the same column (a stack that projects a drag
    // onto a lane's box reads the same geometry)
    for (const lane of root.querySelectorAll<HTMLElement>(".seq-lane-track")) {
        lane.getBoundingClientRect = () =>
            ({ left: 100, width: 400, right: 500, top: 0, bottom: 32, height: 32, x: 100, y: 0 }) as DOMRect;
    }
    if (host) {
        const captured = new Set<number>();
        host.setPointerCapture = (id: number) => void captured.add(id);
        host.releasePointerCapture = (id: number) => void captured.delete(id);
        host.hasPointerCapture = (id: number) => captured.has(id);
    }
    return { column, host };
};

describe("(1) both timeline stacks render the one LaneTrack", () => {
    it("the keyframe rail: its scrub, playhead and ruler are the LaneTrack's", () => {
        const { w } = mountTrack();
        const scrub = w.get('[role="slider"][aria-label="Playhead — scrub the animation"]');
        expect(scrub.classes(), "the scrub is the LaneTrack's host").toContain("lane-track-scrub");
        expect(w.findAll(".lane-track")).toHaveLength(1);
        expect(scrub.findAll("[data-lane-track-playhead]")).toHaveLength(1);
        expect(scrub.findAll(".lane-track-tick-label").length).toBeGreaterThan(0);
    });

    it("the sequence lanes: the master scrub, the playhead and a ruler are the LaneTrack's", () => {
        const { w } = mountLanes();
        const scrub = w.get('[role="slider"][aria-label="Scrub the sequence master clock"]');
        expect(scrub.classes(), "the scrub is the LaneTrack's host").toContain("lane-track-scrub");
        expect(w.findAll(".lane-track")).toHaveLength(1);
        expect(scrub.findAll("[data-lane-track-playhead]")).toHaveLength(1);
        const ruler = scrub.findAll(".lane-track-tick-label").map((t) => t.text());
        // X-DS pass 16 (KF-C16-05): the quarters are graduated, the halves labelled.
        expect(ruler, "the sequence mode carries the one ruler, in ms").toEqual(["0", "710", "1420"]);
        // every lane rides the one column
        expect(scrub.findAll(".lane-track-column .seq-lane-track")).toHaveLength(3);
    });
});

describe("(2) one pointer policy", () => {
    it("the track's own press never reaches an enclosing sheet (a finger scrubs as a mouse does)", async () => {
        const { w } = mountTrack();
        await nextTick();
        const { host } = layOut(w.element as HTMLElement);
        const sheet = vi.fn();
        document.body.addEventListener("pointerdown", sheet);
        try {
            host!.dispatchEvent(new PointerEvent("pointerdown", { clientX: 200, pointerId: 5, bubbles: true, isPrimary: true, button: 0 }));
            expect(sheet, "the sheet never sees the scrub's press").not.toHaveBeenCalled();
            expect(host!.hasPointerCapture(5), "the track keeps the pointer").toBe(true);
        } finally {
            document.body.removeEventListener("pointerdown", sheet);
            host!.dispatchEvent(new PointerEvent("pointerup", { clientX: 200, pointerId: 5, bubbles: true }));
        }
    });

    it("a contact released where the track cannot hear it does not wedge the track", async () => {
        const { w, onScrub, animation } = mountTrack();
        await nextTick();
        const { host } = layOut(w.element as HTMLElement);
        // a press whose pointer another element takes: its release lands elsewhere
        host!.dispatchEvent(new PointerEvent("pointerdown", { clientX: 200, pointerId: 7, bubbles: true, isPrimary: true, button: 0 }));
        host!.releasePointerCapture(7);
        document.body.dispatchEvent(new PointerEvent("pointerup", { clientX: 200, pointerId: 7, bubbles: true }));
        // the next press is one finger, not a pinch: a stop drag begins and moves
        const stop = w.findAll<HTMLElement>(".timeline-stop")[1]!.element;
        stop.dispatchEvent(new PointerEvent("pointerdown", { clientX: 500, pointerId: 8, bubbles: true, isPrimary: true, button: 0 }));
        host!.dispatchEvent(new PointerEvent("pointermove", { clientX: 340, pointerId: 8, bubbles: true }));
        host!.dispatchEvent(new PointerEvent("pointerup", { clientX: 340, pointerId: 8, bubbles: true }));
        await nextTick();
        expect(animation.templateFrames.map((f) => (f.start as { value: number }).value)).toEqual([0, 0.6]);
        expect(onScrub).toHaveBeenCalled();
    });

    it("a second contact ends a live stop drag on the keyframe rail", async () => {
        const { w, animation } = mountTrack();
        await nextTick();
        const { host } = layOut(w.element as HTMLElement);
        const stop = w.findAll<HTMLElement>(".timeline-stop")[1]!.element;
        const at = (p: number) => 100 + (p / 100) * 400;
        stop.dispatchEvent(new PointerEvent("pointerdown", { clientX: at(100), pointerId: 1, bubbles: true, isPrimary: true, button: 0 }));
        stop.dispatchEvent(new PointerEvent("pointerdown", { clientX: at(90), pointerId: 2, bubbles: true, isPrimary: false, button: 0 }));
        host!.dispatchEvent(new PointerEvent("pointermove", { clientX: at(60), pointerId: 1, bubbles: true }));
        await nextTick();
        expect(
            animation.templateFrames.map((f) => (f.start as { value: number }).value),
            "the pinch ended the drag: the stop did not move",
        ).toEqual([0, 1]);
    });

    it("a second contact ends a live re-time drag in the sequence mode", async () => {
        const { w, ats } = mountLanes();
        const { host } = layOut(w.element as HTMLElement);
        const handle = w.findAll<HTMLElement>(".seq-lane-handle")[1]!.element;
        const at0 = ats[1]!;
        // the drawn centre of row 2's handle on the 400 px column
        const x0 = 100 + (parseFloat(handle.style.left) / 100) * 400;
        handle.dispatchEvent(new PointerEvent("pointerdown", { clientX: x0, pointerId: 1, bubbles: true, isPrimary: true, button: 0 }));
        handle.dispatchEvent(new PointerEvent("pointerdown", { clientX: x0 + 50, pointerId: 2, bubbles: true, isPrimary: false, button: 0 }));
        (host ?? window).dispatchEvent(new PointerEvent("pointermove", { clientX: x0 + 80, pointerId: 1, bubbles: true }));
        window.dispatchEvent(new PointerEvent("pointermove", { clientX: x0 + 80, pointerId: 1, bubbles: true }));
        await nextTick();
        expect(ats[1], "the pinch ended the drag: the row did not move").toBeCloseTo(at0, 0);
    });
});

describe("(3) one keyboard map", () => {
    it("Shift+arrow moves the page step on both scrubs", async () => {
        const t = mountTrack();
        await t.w.get('[aria-label="Playhead — scrub the animation"]').trigger("keydown", { key: "ArrowRight", shiftKey: true });
        expect(t.onScrub).toHaveBeenLastCalledWith(0.5);

        const s = mountLanes();
        await s.w.get('[aria-label="Scrub the sequence master clock"]').trigger("keydown", { key: "ArrowRight", shiftKey: true });
        expect(s.src.scrub).toHaveBeenLastCalledWith(0.65);
    });
});
