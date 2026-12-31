/**
 * P2f — an upright phone's controls pane is mounted ahead of the press, a part
 * to an idle period, and is carried, not remounted.
 *
 * The first press used to mount the whole pane inside the sheet's own first
 * frame: a 140 to 190 ms task on a 4x phone before anything moved. Mounted on
 * the seat's intent it did no better there, since on a touch screen the hand
 * reaches the seat at the press. The pane is now mounted once the scene has
 * landed and the page is idle, in parts (`useMountTurns`), so no one task holds
 * a playing scene; a press that comes first takes the parts left by the frame.
 * The press opens the sheet alone, and the pane is carried in a frame after its
 * plate shows. It waits in a hidden park while the sheet is shut; parked, it
 * tells its readers it is not shown.
 *
 * The glass Sheet and Dialog are stubbed at their seams (the Dialog renders its
 * content only while open, as reka's does); the pane wrapper is real, and the
 * channel host is a stub that counts its mounts and shows the pane's
 * `paneShown` fact.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createApp, defineComponent, h, nextTick, onMounted, onUnmounted, reactive } from "vue";
import { usePaneShown } from "@components/instrument/pane/composables/usePaneShown";

vi.mock("@mkbabb/glass-ui/sheet", () => ({
    SheetContent: defineComponent({
        name: "SheetContentStub",
        inheritAttrs: false,
        props: ["side", "detents", "detent", "scroll"],
        emits: ["update:detent"],
        setup: (_p, { slots }) => () => h("div", { "data-stub": "SheetContent" }, slots.default?.()),
    }),
}));
vi.mock("@mkbabb/glass-ui/dialog", () => ({
    Dialog: defineComponent({
        props: ["open", "modal"],
        setup: (p, { slots }) => () => (p.open ? slots.default?.() : null),
    }),
    DialogTitle: defineComponent({ setup: (_p, { slots }) => () => h("h2", slots.default?.()) }),
}));
const hostMounts = { n: 0, gone: 0 };
vi.mock("@components/instrument/pane/channel-controls/ChannelControls.vue", () => ({
    default: defineComponent({
        name: "ChannelControlsStub",
        setup: () => {
            const shown = usePaneShown();
            onMounted(() => hostMounts.n++);
            onUnmounted(() => hostMounts.gone++);
            return () => h("div", { "data-stub": "ChannelControls", "data-shown": String(shown.value) });
        },
    }),
}));
vi.mock("@components/instrument/pane/RibbonBar.vue", () => ({
    default: defineComponent({ name: "RibbonBarStub", setup: () => () => h("div", { "data-stub": "RibbonBar" }) }),
}));
vi.mock("../../../demo/components/instrument/timeline/SequenceTimeline.vue", () => ({
    default: defineComponent({ name: "SequenceTimelineStub", setup: () => () => h("div") }),
}));

let viewport = { w: 390, h: 844 };
function matches(q: string): boolean {
    let ok = true;
    for (const [, kind, axis, px] of q.matchAll(/\((max|min)-(width|height): (\d+)px\)/g)) {
        const v = axis === "height" ? viewport.h : viewport.w;
        ok &&= kind === "max" ? v <= Number(px) : v >= Number(px);
    }
    return ok;
}
Object.defineProperty(window, "matchMedia", {
    configurable: true,
    value: (query: string) => ({
        matches: matches(query),
        media: query,
        addEventListener: () => {},
        removeEventListener: () => {},
        addListener: () => {},
        removeListener: () => {},
        onchange: null,
        dispatchEvent: () => false,
    }),
});

const { default: ControlsPaneWrapperBare } = await import("@components/instrument/pane/ControlsPaneWrapper.vue");
const { TooltipProvider } = await import("@mkbabb/glass-ui/tooltip");

let frames: FrameRequestCallback[] = [];
let idles: Array<() => void> = [];
beforeEach(() => {
    frames = [];
    idles = [];
    hostMounts.n = 0;
    hostMounts.gone = 0;
    vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => frames.push(cb));
    vi.stubGlobal("cancelAnimationFrame", () => {});
    vi.stubGlobal("requestIdleCallback", (cb: () => void) => idles.push(cb));
    vi.stubGlobal("cancelIdleCallback", () => {});
});
const mounted: Array<() => void> = [];
afterEach(() => {
    for (const m of mounted.splice(0)) m();
    vi.unstubAllGlobals();
});

const runFrames = async () => {
    const due = frames.splice(0);
    for (const cb of due) cb(performance.now());
    await nextTick();
};
const runIdle = async () => {
    const due = idles.splice(0);
    for (const cb of due) cb();
    await nextTick();
};

async function mountPhone(w = 390, ht = 844) {
    viewport = { w, h: ht };
    const storedControls = reactive({
        selectedAnimation: "a",
        selectedControl: "controls",
        isControlsPanelOpen: false,
    });
    const el = document.createElement("div");
    document.body.appendChild(el);
    const app = createApp(
        defineComponent({
            setup: () => () =>
                h(TooltipProvider, null, {
                    default: () =>
                        h(ControlsPaneWrapperBare as any, {
                            animationGroup: { animations: { a: { animation: { id: "a" }, layer: undefined } }, singleTarget: true },
                            blendAvailable: true,
                            storedControls,
                            isPlaying: false,
                            onSetControlsPanelOpen: (v: boolean) => {
                                storedControls.isControlsPanelOpen = v;
                            },
                        }),
                }),
        }),
    );
    app.mount(el);
    mounted.push(() => {
        app.unmount();
        el.remove();
    });
    await nextTick();
    return storedControls;
}

const host = () => document.querySelector<HTMLElement>('[data-stub="ChannelControls"]');
const inSheet = (node: Element | null) => !!node?.closest('[data-stub="SheetContent"]');
const parked = (node: Element | null) => !!node?.closest("[hidden]");
const shownFact = () => host()?.getAttribute("data-shown");
const ribbon = () => document.querySelector('[data-stub="RibbonBar"]');
/** The page idles until every part of the pane has had its turn. */
const settle = async () => {
    for (let i = 0; i < 8; i++) {
        await runFrames();
        await runIdle();
        await nextTick();
    }
};
/** The sheet's close: the plate's fade (no Web Animations here: it ends at once), then the dialog closes. */
const close = async (stored: { isControlsPanelOpen: boolean }) => {
    stored.isControlsPanelOpen = false;
    for (let i = 0; i < 4; i++) {
        await runFrames();
        await nextTick();
    }
};
/** Press Controls; the parts and the plate take their frames. */
const open = async (stored: { isControlsPanelOpen: boolean }) => {
    stored.isControlsPanelOpen = true;
    await nextTick();
    await nextTick();
};
const frames16 = async (n: number) => {
    for (let i = 0; i < n; i++) {
        await runFrames();
        await new Promise((r) => setTimeout(r, 0));
        await nextTick();
    }
};

describe("P2f — an upright phone's pane is mounted ahead in parts and carried into the sheet", () => {
    it("the pane is mounted at idle, unseen, one part to an idle period", async () => {
        await mountPhone();
        await runFrames();
        expect(idles.length).toBe(1);
        // The frame, and no part of it.
        await runIdle();
        expect(document.querySelector(".pane-frame")).not.toBeNull();
        expect(hostMounts.n).toBe(0);
        expect(ribbon()).toBeNull();
        // The channel's controls, then the ribbon: never both in one task.
        await nextTick();
        await runIdle();
        expect(hostMounts.n).toBe(1);
        expect(ribbon()).toBeNull();
        await nextTick();
        await runIdle();
        expect(ribbon()).not.toBeNull();
        expect(parked(host())).toBe(true);
        expect(inSheet(host())).toBe(false);
        expect(shownFact()).toBe("false");
    });

    it("the press mounts nothing of the pane, and carries it in once the plate shows; the close carries it back: one mount", async () => {
        const stored = await mountPhone();
        await settle();
        const pane = host();
        expect(pane).not.toBeNull();

        await open(stored);
        // The press's own frame: the sheet is there, the pane still parked.
        expect(document.querySelector('[data-stub="SheetContent"]')).not.toBeNull();
        expect(inSheet(pane)).toBe(false);
        await frames16(5);
        expect(host()).toBe(pane);
        expect(inSheet(pane)).toBe(true);
        expect(parked(pane)).toBe(false);
        expect(shownFact()).toBe("true");

        await close(stored);
        expect(host()).toBe(pane);
        expect(parked(pane)).toBe(true);
        expect(shownFact()).toBe("false");
        expect(hostMounts.n).toBe(1);
    });

    it("a press before the page has idled opens the sheet first and fills it by the frame, waiting on no idle period", async () => {
        const stored = await mountPhone();
        await open(stored);
        expect(document.querySelector('[data-stub="SheetContent"]')).not.toBeNull();
        expect(hostMounts.n).toBe(0);
        await frames16(8);
        expect(hostMounts.n).toBe(1);
        expect(inSheet(host())).toBe(true);
        expect(ribbon()).not.toBeNull();
        expect(shownFact()).toBe("true");
    });

    it("the landscape rail keeps its pane in the sheet, whole, as before", async () => {
        await mountPhone(844, 390);
        expect(inSheet(host())).toBe(true);
        expect(ribbon()).not.toBeNull();
        expect(shownFact()).toBe("true");
        expect(document.querySelector(".sheet-pane-park")).toBeNull();
    });

    // The stage tap that puts the sheet away: on a 4x phone it cost 5 frames
    // over 33 ms (largest 79) against production's 1, and the close unmounted
    // the whole pane in one task. The pane is parked instead (the frame count
    // itself is the browser's to measure).
    it("a stage tap that puts the sheet away unmounts nothing of the pane, open after open", async () => {
        const stored = await mountPhone();
        await settle();
        for (let round = 0; round < 3; round++) {
            await open(stored);
            await frames16(5);
            expect(inSheet(host())).toBe(true);
            await close(stored);
        }
        expect(hostMounts.gone).toBe(0);
        expect(hostMounts.n).toBe(1);
    });
});
