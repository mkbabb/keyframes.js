/**
 * FIFTY-FIFTH (owner, 23 Nov 2026, of the easing picker's dropdown): "this
 * should be wider and searchable, too. On desktop and mobile."
 *
 * The dropdown picker (`EasingCatalogue`, `density="menu"`) gains a search
 * field: a curve is found by a part of its name or its family, every word of
 * the query counting; the rows land through the filter's own fade; Enter picks
 * the first curve shown; a query that finds nothing says so. The stage gallery
 * (`density="stage"`) has no field. Read off real mounts over the real
 * catalogue data (`EASING_GROUPS`), never the source text. Born red on
 * 2a11fb1f: the catalogue had no search.
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createApp, h, nextTick } from "vue";
import { TooltipProvider } from "@mkbabb/glass-ui/tooltip";
import { warmKfEngine } from "../../../demo/kf-engine";
import { EASING_GROUPS } from "../../../demo/utils/reference-data/easingGroups";
import { namedEasing } from "../../../demo/utils/reference-data/timingCurveUtils";

class OnScreenIntersectionObserver {
    constructor(private readonly cb: (e: { target: Element; isIntersecting: boolean }[]) => void) {}
    observe(target: Element) {
        this.cb([{ target, isIntersecting: true }]);
    }
    unobserve() {}
    disconnect() {}
    takeRecords() {
        return [];
    }
}
class InertResizeObserver {
    observe() {}
    unobserve() {}
    disconnect() {}
}

const GROUPS = EASING_GROUPS.filter((g) => g.family !== "Custom");
/** The tiles' plots: a named curve, or a straight line for a draft kind
 *  (`steps`), as the dropdown's own `curveFnFor` gives a stored draft. */
const curveFor = (name: string) => {
    try {
        return namedEasing(name);
    } catch {
        return (t: number) => t;
    }
};
const settle = async () => {
    for (let i = 0; i < 6; i++) await nextTick();
    // The filter's fade: out, swap, in (the stub resolves at once).
    await new Promise((r) => setTimeout(r, 0));
    for (let i = 0; i < 6; i++) await nextTick();
};

describe("FIFTY-FIFTH — the dropdown easing picker is searchable", () => {
    let host: HTMLElement;
    beforeAll(async () => {
        if (!("getAnimations" in Element.prototype))
            Object.defineProperty(Element.prototype, "getAnimations", {
                configurable: true,
                value: () => [],
            });
        if (!("animate" in Element.prototype))
            Object.defineProperty(Element.prototype, "animate", {
                configurable: true,
                value: () => ({
                    finished: Promise.resolve(),
                    playState: "finished",
                    cancel() {},
                    finish() {},
                    play() {},
                    pause() {},
                    commitStyles() {},
                    persist() {},
                    addEventListener() {},
                    removeEventListener() {},
                }),
            });
        await warmKfEngine();
    });
    beforeEach(() => {
        vi.stubGlobal("ResizeObserver", InertResizeObserver);
        vi.stubGlobal("IntersectionObserver", OnScreenIntersectionObserver);
        vi.stubGlobal("matchMedia", (query: string) => ({
            matches: /min-width/.test(query),
            media: query,
            onchange: null,
            addEventListener() {},
            removeEventListener() {},
            addListener() {},
            removeListener() {},
            dispatchEvent: () => false,
        }));
        host = document.createElement("div");
        document.body.appendChild(host);
    });
    afterEach(() => {
        vi.unstubAllGlobals();
        host.remove();
    });

    const mount = async (density: "menu" | "stage") => {
        const { default: EasingCatalogue } = await import(
            "../../../demo/components/EasingCatalogue/EasingCatalogue.vue"
        );
        const picked: string[] = [];
        const app = createApp({
            render: () =>
                h(TooltipProvider, null, {
                    default: () =>
                        h(EasingCatalogue, {
                            modelValue: "linear",
                            groups: GROUPS,
                            curveFor,
                            label: "Easing curves",
                            density,
                            "onUpdate:modelValue": (v: string) => picked.push(v),
                        }),
                }),
        });
        app.mount(host);
        await settle();
        return { app, picked };
    };
    const field = () => host.querySelector<HTMLInputElement>("input[data-catalogue-search]");
    const shown = () =>
        [...host.querySelectorAll<HTMLElement>(".specimen-tile")].map((t) => t.getAttribute("data-value") ?? t.querySelector(".tile-name")!.textContent!.trim());
    const type = async (text: string) => {
        const input = field()!;
        input.value = text;
        input.dispatchEvent(new Event("input"));
        await settle();
    };
    const ALL_NAMES = GROUPS.flatMap((g) => g.items.map((i) => i.name));

    it("the dropdown has one search field, named; the stage gallery has none", async () => {
        const menu = await mount("menu");
        try {
            const input = field();
            expect(input).not.toBeNull();
            expect(input!.type).toBe("search");
            expect(input!.getAttribute("aria-label")).toBe("Search curves");
            expect(input!.placeholder).toBe("Search curves");
            expect(shown()).toEqual(ALL_NAMES);
        } finally {
            menu.app.unmount();
        }
        const stage = await mount("stage");
        try {
            expect(field()).toBeNull();
        } finally {
            stage.app.unmount();
        }
    });

    it("finds by a part of the name, every word counting, and by family", async () => {
        const { app } = await mount("menu");
        try {
            await type("expo");
            const expo = ALL_NAMES.filter((n) => n.includes("expo"));
            expect(expo).toHaveLength(3);
            expect(shown()).toEqual(expo);

            await type("in out");
            const inOut = ALL_NAMES.filter((n) => n.includes("in") && n.includes("out"));
            expect(inOut.length).toBeGreaterThan(1);
            expect(shown()).toEqual(inOut);

            const back = GROUPS.find((g) => g.family === "Back")!;
            await type("BACK");
            expect(shown()).toEqual(
                ALL_NAMES.filter((n) => n.includes("back") || back.items.some((i) => i.name === n)),
            );
            // Each family that has a match keeps its heading over its rows.
            expect(host.querySelectorAll(".catalogue-family").length).toBeGreaterThan(0);

            await type("");
            expect(shown()).toEqual(ALL_NAMES);
        } finally {
            app.unmount();
        }
    });

    // The judge's blocker on 06449b14: emptying the field released the
    // drawer's height hold on the keystroke, while the old rows stayed until
    // the fade-out ended, so the popover fell to the old rows' height (384 →
    // 156 px at the desk) and jumped back when the whole list landed. The
    // hold now holds through the fade-out and goes once the whole list has
    // landed and settled. Born red on 06449b14.
    it("emptying the field keeps the drawer's height until the whole list lands", async () => {
        const { app } = await mount("menu");
        const instant = Object.getOwnPropertyDescriptor(Element.prototype, "animate")!;
        const setAnimate = (value: unknown) =>
            Object.defineProperty(Element.prototype, "animate", { ...instant, value });
        try {
            const drawer = host.querySelector<HTMLElement>(".specimen-drawer")!;
            expect(drawer).not.toBeNull();
            Object.defineProperty(drawer, "offsetHeight", { configurable: true, get: () => 384 });
            await type("qq");
            expect(shown()).toEqual([]);
            expect(drawer.style.minBlockSize).toBe("384px");

            // The next fade-out waits on the test, so the swap is caught
            // with the old rows still showing.
            let endFade: () => void = () => {};
            const fadedOut = new Promise<void>((r) => (endFade = r));
            setAnimate(function (this: Element, frames: Keyframe[], opts: unknown) {
                const last = frames[frames.length - 1];
                const anim = (instant.value as (f: Keyframe[], o: unknown) => Animation).call(this, frames, opts);
                if (last?.opacity !== 0) return anim;
                return { ...anim, cancel() {}, finished: fadedOut.then(() => anim) } as unknown as Animation;
            });
            const input = field()!;
            input.value = "";
            input.dispatchEvent(new Event("input"));
            for (let i = 0; i < 6; i++) await nextTick();
            await new Promise((r) => setTimeout(r, 0));
            // Mid fade-out: the old rows (the "nothing found" line) are still
            // there, and so is the height they are held at.
            expect(host.querySelector('[role="status"].catalogue-empty')).not.toBeNull();
            expect(drawer.style.minBlockSize, "the hold stays while the old rows fade").toBe("384px");

            endFade();
            await settle();
            expect(shown()).toEqual(ALL_NAMES);
            // The hold goes once the landed rows have settled (a few frames).
            await vi.waitFor(() => expect(drawer.style.minBlockSize).toBe(""), { timeout: 2000 });
            // and the grid, kept clear while its rows swapped, fades back in:
            // nothing leaves it hidden.
            await settle();
            expect(host.querySelector<HTMLElement>(".specimen-grid-group")!.style.opacity).toBe("");
        } finally {
            Object.defineProperty(Element.prototype, "animate", instant);
            app.unmount();
        }
    });

    /** The family filter's own update, as glass's Select (the menu's filter)
     *  emits it on a pick. */
    const pickFamily = (app: ReturnType<typeof createApp>, family: string) => {
        type Node = { props?: Record<string, unknown> | null; component?: { subTree: Node } | null; children?: unknown };
        const find = (node: Node | null | undefined): ((v: string) => unknown) | null => {
            if (!node) return null;
            const update = node.props?.["onUpdate:modelValue"];
            if (node.props?.["aria-label"] === "Filter curves by family" && typeof update === "function")
                return update as (v: string) => unknown;
            if (node.component) return find(node.component.subTree);
            if (Array.isArray(node.children)) for (const child of node.children) {
                const hit = find(child as Node);
                if (hit) return hit;
            }
            return null;
        };
        const update = find((app as unknown as { _instance: { subTree: Node } })._instance.subTree);
        expect(update, "the family filter").not.toBeNull();
        return update!(family);
    };

    // The re-judge on 280f40bb: a family pick at the desk dropped the
    // popover's plate up to 155 px in one frame (Sine 384 → 252, Steps 384 →
    // 229), and the way back to All grew it 78 px in one: the swap held no
    // height, so the plate took the new rows' height the frame they landed.
    // The drawer now keeps its height through the swap and, once the new rows
    // have settled, eases to theirs. Born red on 280f40bb.
    it("a family pick holds the drawer's height through the swap, then eases it to the new rows'", async () => {
        const { app } = await mount("menu");
        const instant = Object.getOwnPropertyDescriptor(Element.prototype, "animate")!;
        const setAnimate = (value: unknown) =>
            Object.defineProperty(Element.prototype, "animate", { ...instant, value });
        try {
            const drawer = host.querySelector<HTMLElement>(".specimen-drawer")!;
            // As tall as its rows: 384 px for the whole list, 252 for one family's row.
            Object.defineProperty(drawer, "offsetHeight", {
                configurable: true,
                get: () => (host.querySelectorAll(".specimen-tile").length > 6 ? 384 : 252),
            });
            const eases: { frames: Keyframe[]; opts: KeyframeAnimationOptions }[] = [];
            let endFade: () => void = () => {};
            const fadedOut = new Promise<void>((r) => (endFade = r));
            setAnimate(function (this: Element, frames: Keyframe[], opts: KeyframeAnimationOptions) {
                if (this === drawer) eases.push({ frames, opts });
                const anim = (instant.value as (f: Keyframe[], o: unknown) => Animation).call(this, frames, opts);
                if (frames[frames.length - 1]?.opacity !== 0) return anim;
                return { ...anim, cancel() {}, finished: fadedOut.then(() => anim) } as unknown as Animation;
            });
            void pickFamily(app, "Sine");
            for (let i = 0; i < 6; i++) await nextTick();
            await new Promise((r) => setTimeout(r, 0));
            // Mid fade-out: the whole list still shows, held at its height.
            expect(shown()).toEqual(ALL_NAMES);
            expect(drawer.style.minBlockSize, "held from below").toBe("384px");
            expect(drawer.style.maxBlockSize, "and from above").toBe("384px");

            endFade();
            await settle();
            const sine = GROUPS.find((g) => g.family === "Sine")!.items.map((i) => i.name);
            expect(shown()).toEqual(sine);
            // The hold goes once the new rows have settled, and the drawer
            // eases from the held height to theirs, never a step.
            await vi.waitFor(() => expect(drawer.style.minBlockSize).toBe(""), { timeout: 2000 });
            expect(eases).toHaveLength(1);
            const [from, to] = eases[0]!.frames;
            expect(from).toMatchObject({ minBlockSize: "384px", maxBlockSize: "384px" });
            expect(to).toMatchObject({ minBlockSize: "252px", maxBlockSize: "252px" });
            expect(Number(eases[0]!.opts.duration)).toBeGreaterThanOrEqual(350);
            expect(Number(eases[0]!.opts.duration)).toBeLessThanOrEqual(450);
            expect(host.querySelector<HTMLElement>(".specimen-grid-group")!.style.opacity, "the grid shows").toBe("");
        } finally {
            Object.defineProperty(Element.prototype, "animate", instant);
            app.unmount();
        }
    });

    // The judge on aca0d3a2: a family pick's blank plate, between the old rows
    // leaving and the new ones arriving, ran 83 to 192 ms at the desk under
    // load against production's 41 to 92. The new rows were landed on their
    // placeholder sizes, then waited until the drawer's height had held for
    // two frames (three frames at least) before they faded in. They are now
    // laid out at their rendered sizes from the first layout, so they land
    // and fade in, and the plate starts its glide, as soon as the old rows
    // are gone, with no frame waited between. Born red on aca0d3a2.
    it("a family pick's new rows land and fade in as the old ones finish fading, no frame waited", async () => {
        const { app } = await mount("menu");
        const instant = Object.getOwnPropertyDescriptor(Element.prototype, "animate")!;
        const setAnimate = (value: unknown) =>
            Object.defineProperty(Element.prototype, "animate", { ...instant, value });
        try {
            const drawer = host.querySelector<HTMLElement>(".specimen-drawer")!;
            const group = host.querySelector<HTMLElement>(".specimen-grid-group")!;
            Object.defineProperty(drawer, "offsetHeight", {
                configurable: true,
                get: () => (host.querySelectorAll(".specimen-tile").length > 6 ? 384 : 252),
            });
            const started: string[] = [];
            let endFade: () => void = () => {};
            const fadedOut = new Promise<void>((r) => (endFade = r));
            setAnimate(function (this: Element, frames: Keyframe[], opts: KeyframeAnimationOptions) {
                const last = frames[frames.length - 1];
                if (this === group && last?.opacity === 1) started.push("rows fade in");
                if (this === drawer && "minBlockSize" in (last ?? {})) started.push("plate glides");
                const anim = (instant.value as (f: Keyframe[], o: unknown) => Animation).call(this, frames, opts);
                if (last?.opacity !== 0) return anim;
                return { ...anim, cancel() {}, finished: fadedOut.then(() => anim) } as unknown as Animation;
            });
            void pickFamily(app, "Sine");
            for (let i = 0; i < 6; i++) await nextTick();
            await new Promise((r) => setTimeout(r, 0));
            expect(shown(), "mid fade-out: the old rows").toEqual(ALL_NAMES);
            // From here no frame is drawn: whatever waits on one waits for good.
            const frames: FrameRequestCallback[] = [];
            vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => frames.push(cb));
            endFade();
            for (let i = 0; i < 6; i++) await nextTick();
            await new Promise((r) => setTimeout(r, 0));
            for (let i = 0; i < 6; i++) await nextTick();
            const sine = GROUPS.find((g) => g.family === "Sine")!.items.map((i) => i.name);
            expect(shown(), "the new rows are in").toEqual(sine);
            expect(started, "with no frame drawn since the old rows went").toEqual(["plate glides", "rows fade in"]);
            expect(group.style.opacity, "the grid is no longer held clear").toBe("");
            expect(drawer.style.minBlockSize, "the hold is gone").toBe("");
        } finally {
            Object.defineProperty(Element.prototype, "animate", instant);
            app.unmount();
        }
    });

    it("a query that finds nothing says so; Enter picks the first curve shown", async () => {
        const { app, picked } = await mount("menu");
        try {
            await type("zzz");
            expect(shown()).toEqual([]);
            const status = host.querySelector('[role="status"].catalogue-empty');
            expect(status?.textContent).toContain("zzz");

            await type("sine");
            const first = ALL_NAMES.find((n) => n.includes("sine"))!;
            field()!.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
            await settle();
            expect(picked).toEqual([first]);
        } finally {
            app.unmount();
        }
    });
});
