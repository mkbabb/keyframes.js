/**
 * FORTY-SIXTH A (K-1) — what the dock-swap look is told about each dock and
 * seat across a page change (@app/dock/dockSwap), read before the swap and
 * after its update:
 *
 *   - A seat whose face changes (its name or its words: the scene seat's
 *     "Cube" to "Home", Play to Pause) is marked to trade, its old face out
 *     and then its new one in; a seat that shows the same face is not.
 *     Unmarked, the two faces cross-faded over each other, and the images were
 *     sized by the seat's gliding box ("Rotations" at half size over "≡").
 *   - A dock folded after the update folds (to the circle its height across),
 *     even when glass's morph keeps its box open and wider than it was painted
 *     before: marked as opening, its capsule widened the old, open dock for
 *     the whole clock and the folded circle stood in its place between two
 *     frames (Play with the dock open, 390).
 *   - A dock that grows, shrinks, opens or folds glides: two nested clips cut
 *     its plate to a capsule whose width goes from the width painted before
 *     the hold to the width after it, centred on the dock, by translations
 *     alone (the compositor runs them through a long frame), while the
 *     plate's image stands still.
 *   - Once the swap stands, each gliding dock's group is held where the
 *     platform laid it: glass's fold narrows the box beneath a folding plate
 *     when its morph ends, and where that falls inside the swap (390 at 4x)
 *     the platform moved the group to the narrowed box's left edge and the
 *     window stood 163 px aside until the swap ended. A swap that supersedes
 *     one holds its own groups, never the last one's place.
 *   - The marks go when the swap ends.
 *
 * jsdom has no layout: each dock's box is stubbed (its painted rect and its
 * layout height), as the browser would read them.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { clearDockSwap, dockWidths, glideGeometry, markDockSwap, pinDockGlides } from "../../../demo/app/dock/dockSwap";

/** A dock as the components render it: its swap group, glass's dock, its active layer of seats. */
function dock(name: string): { group: HTMLElement; glass: HTMLElement; layer: HTMLElement } {
    const group = document.createElement("div");
    group.dataset.dockSwap = name;
    const glass = document.createElement("div");
    glass.className = "glass-dock";
    const layer = document.createElement("div");
    layer.className = "dock-layer is-active";
    glass.append(layer);
    group.append(glass);
    document.body.append(group);
    return { group, glass, layer };
}

function seat(layer: HTMLElement, label: string, words = ""): HTMLElement {
    const b = document.createElement("button");
    b.setAttribute("aria-label", label);
    b.textContent = words;
    layer.append(b);
    return b;
}

/** Stub the painted box (centred on `centre` across) and the layout height a browser would read. */
function box(el: HTMLElement, width: number, height: number, centre = 720): void {
    const left = centre - width / 2;
    el.getBoundingClientRect = () => ({ x: left, y: 0, left, top: 0, right: left + width, bottom: height, width, height, toJSON() {} }) as DOMRect;
    Object.defineProperty(el, "offsetHeight", { configurable: true, get: () => height });
}

type Written = Record<"span" | "plate" | "g0" | "g1" | "p0" | "p1" | "i0" | "i1", number>;

/** A gliding dock's geometry as the marks wrote it (px numbers). */
function written(name: string): Written {
    const root = document.documentElement;
    const read = (key: keyof Written) => parseFloat(root.style.getPropertyValue(`--kf-dock-${key}-${name}`));
    return { span: read("span"), plate: read("plate"), g0: read("g0"), g1: read("g1"), p0: read("p0"), p1: read("p1"), i0: read("i0"), i1: read("i1") };
}

/** The window the two clips leave at either end of the glide: its width and its centre across, for a group laid at `boxLeft`. */
function windowAt(g: Written, end: 0 | 1, boxLeft: number): { width: number; centre: number } {
    const left = boxLeft + (end === 0 ? g.g0 : g.g1);
    const width = g.span - Math.abs(end === 0 ? g.p0 : g.p1);
    return { width, centre: left + width / 2 };
}

afterEach(() => {
    clearDockSwap();
    document.body.replaceChildren();
});

describe("the dock-swap marks", () => {
    it("marks a seat whose face changes to trade, and leaves one that holds its face", () => {
        const { glass, layer } = dock("chrome-dock");
        box(glass, 450, 56);
        const scene = seat(layer, "Scene", "Cube");
        const play = seat(layer, "Play animation");
        const account = seat(layer, "Account", "A");
        const before = dockWidths();
        scene.textContent = "Home";
        play.setAttribute("aria-label", "Pause animation");
        box(glass, 322, 56);
        markDockSwap(before);
        expect(scene.hasAttribute("data-dock-trade")).toBe(true);
        expect(play.hasAttribute("data-dock-trade")).toBe(true);
        expect(account.hasAttribute("data-dock-trade")).toBe(false);
        expect(document.documentElement.dataset.dockShrinks).toBe("chrome-dock");
        clearDockSwap();
        expect(document.querySelectorAll("[data-dock-trade]")).toHaveLength(0);
        expect(document.documentElement.dataset.dockShrinks).toBeUndefined();
    });

    it("folds a dock folded after the update to the circle its height across, though glass keeps its box open", () => {
        const { group, glass, layer } = dock("chrome-dock");
        seat(layer, "Scene", "Home");
        // Glass's fold began at the press: folded and morphing at the first
        // reading, still painted at the open dock's width.
        glass.classList.add("collapsed");
        glass.setAttribute("data-morphing", "");
        box(glass, 243, 60, 195);
        box(group, 243, 66, 195);
        const before = dockWidths();
        // After the update glass's morph runs on in a box laid out for the
        // cube's seats, wider than the dock was painted.
        box(glass, 383, 60, 195);
        box(group, 383, 66, 195);
        markDockSwap(before);
        const root = document.documentElement;
        expect(root.dataset.dockFolds).toBe("chrome-dock");
        expect(root.dataset.dockOpens).toBeUndefined();
        expect(root.dataset.dockGlides).toBe("chrome-dock");
        const g = written("chrome-dock");
        // From the open dock as it was painted to the circle, on the dock's centre.
        expect(windowAt(g, 0, 195 - 383 / 2)).toEqual({ width: 243, centre: 195 });
        expect(windowAt(g, 1, 195 - 383 / 2)).toEqual({ width: 60, centre: 195 });
        expect(g.plate).toBe(60);
        clearDockSwap();
        expect(root.style.getPropertyValue("--kf-dock-span-chrome-dock")).toBe("");
        expect(root.dataset.dockGlides).toBeUndefined();
    });

    it("opens a dock glass unfolds as the page changes, from the width it was painted at", () => {
        const { group, glass } = dock("transport-dock");
        glass.classList.add("collapsed");
        box(glass, 60, 60, 422);
        box(group, 60, 60, 422);
        const before = dockWidths();
        glass.classList.remove("collapsed");
        glass.setAttribute("data-morphing", "");
        // Glass's morph has begun: painted between the circle and the bar, in the bar's box.
        box(glass, 120, 60, 422);
        box(group, 275, 60, 422);
        markDockSwap(before);
        const root = document.documentElement;
        expect(root.dataset.dockOpens).toBe("transport-dock");
        expect(root.dataset.dockFolds).toBeUndefined();
        const g = written("transport-dock");
        expect(windowAt(g, 0, 422 - 275 / 2)).toEqual({ width: 60, centre: 422 });
        expect(windowAt(g, 1, 422 - 275 / 2)).toEqual({ width: 275, centre: 422 });
    });

    it("opens a dock whose open glass began before the swap read it: painted at the circle, laid out as the bar", () => {
        const { group, glass } = dock("transport-dock");
        // The tap lifted glass's fold and its morph began: painted at the
        // circle in a box already laid out for the bar (844 x 390, Home's Play).
        glass.setAttribute("data-morphing", "");
        box(glass, 60, 60, 422);
        box(group, 157, 60, 422);
        const before = dockWidths();
        box(group, 275, 60, 422);
        markDockSwap(before);
        const root = document.documentElement;
        expect(root.dataset.dockOpens).toBe("transport-dock");
        const g = written("transport-dock");
        expect(windowAt(g, 0, 422 - 275 / 2)).toEqual({ width: 60, centre: 422 });
        expect(windowAt(g, 1, 422 - 275 / 2)).toEqual({ width: 275, centre: 422 });
    });

    it("glides a dock that grows from where it stood, and leaves one whose width holds", () => {
        const top = dock("chrome-dock");
        const bottom = dock("transport-dock");
        box(top.glass, 317, 56, 720);
        box(top.group, 317, 62.9, 720);
        box(bottom.glass, 56, 56, 720);
        box(bottom.group, 56, 62.9, 720);
        const before = dockWidths();
        box(top.glass, 445, 56, 720);
        box(top.group, 445, 62.9, 720);
        markDockSwap(before);
        const root = document.documentElement;
        expect(root.dataset.dockGrows).toBe("chrome-dock");
        expect(root.dataset.dockGlides).toBe("chrome-dock");
        const g = written("chrome-dock");
        expect(windowAt(g, 0, 720 - 445 / 2)).toEqual({ width: 317, centre: 720 });
        expect(windowAt(g, 1, 720 - 445 / 2)).toEqual({ width: 445, centre: 720 });
        expect(g.plate).toBe(56);
        expect(root.style.getPropertyValue("--kf-dock-span-transport-dock")).toBe("");
    });
});

describe("the glide's place", () => {
    /** The platform's place for each group (`::view-transition-group(name)`'s transform), and a running transition. */
    function platform(at: Record<string, string>): void {
        const real = window.getComputedStyle.bind(window);
        vi.spyOn(window, "getComputedStyle").mockImplementation((el: Element, pseudo?: string | null) => {
            const name = /^::view-transition-group\((.+)\)$/.exec(pseudo ?? "")?.[1];
            return name ? ({ transform: at[name] ?? "none" } as CSSStyleDeclaration) : real(el, pseudo);
        });
        const root = document.documentElement;
        const matches = root.matches.bind(root);
        vi.spyOn(root, "matches").mockImplementation((sel: string) => (sel === ":active-view-transition" ? true : matches(sel)));
    }

    afterEach(() => vi.restoreAllMocks());

    it("holds a folding dock's group where the swap laid it, and lets it go when the swap ends", () => {
        const top = dock("chrome-dock");
        box(top.glass, 245, 60, 195);
        box(top.group, 386, 66, 195);
        top.glass.setAttribute("data-morphing", "");
        const before = dockWidths();
        top.glass.classList.add("collapsed");
        markDockSwap(before);
        const root = document.documentElement;
        expect(root.dataset.dockFolds).toBe("chrome-dock");
        platform({ "chrome-dock": "matrix(1, 0, 0, 1, 2, 12)" });
        pinDockGlides();
        expect(root.dataset.dockPinned).toBe("chrome-dock");
        expect(root.style.getPropertyValue("--kf-dock-at-chrome-dock")).toBe("matrix(1, 0, 0, 1, 2, 12)");
        clearDockSwap();
        expect(root.dataset.dockPinned).toBeUndefined();
        expect(root.style.getPropertyValue("--kf-dock-at-chrome-dock")).toBe("");
    });

    it("holds only gliding docks the platform has laid, and a swap that supersedes one drops its hold", () => {
        const top = dock("chrome-dock");
        const bottom = dock("transport-dock");
        box(top.glass, 317, 56, 720);
        box(top.group, 317, 62.9, 720);
        box(bottom.glass, 56, 56, 720);
        box(bottom.group, 56, 62.9, 720);
        const before = dockWidths();
        box(top.glass, 445, 56, 720);
        box(top.group, 445, 62.9, 720);
        markDockSwap(before);
        const root = document.documentElement;
        // An engine that reports no place for the group: the platform's place stands.
        platform({});
        pinDockGlides();
        expect(root.dataset.dockPinned).toBeUndefined();
        vi.restoreAllMocks();
        platform({ "chrome-dock": "matrix(1, 0, 0, 1, 497.5, 12)", "transport-dock": "matrix(1, 0, 0, 1, 692, 800)" });
        pinDockGlides();
        // The transport's width held: it does not glide, so it is not held.
        expect(root.dataset.dockPinned).toBe("chrome-dock");
        // The next swap's update: the last swap's hold goes before this one stands.
        markDockSwap(dockWidths());
        expect(root.dataset.dockPinned).toBeUndefined();
    });

    it("holds nothing when no View Transition runs", () => {
        const top = dock("chrome-dock");
        box(top.glass, 317, 56, 720);
        box(top.group, 317, 62.9, 720);
        const before = dockWidths();
        box(top.glass, 445, 56, 720);
        box(top.group, 445, 62.9, 720);
        markDockSwap(before);
        pinDockGlides();
        expect(document.documentElement.dataset.dockPinned).toBeUndefined();
    });
});

describe("the glide's geometry", () => {
    it("cuts a capsule from c0 to c1 on the dock's centre, the image standing still", () => {
        const cases: [number, number, number, number][] = [
            [317, 445, 0, 445],
            [445, 317, 0, 317],
            [60, 275, 0, 275],
            [243, 60, 0, 383],
            [56, 329, 12, 329],
        ];
        for (const [c0, c1, dx, box] of cases) {
            const g = glideGeometry(c0, c1, dx, box);
            // The window at any point of the glide, c(t) = c0 + (c1 - c0) e for an eased e:
            // every translation is linear in e, so the three layers stay in step.
            for (const e of [0, 0.25, 0.5, 0.75, 1, 1.05]) {
                const lerp = (a: number, b: number) => a + (b - a) * e;
                const gx = lerp(g.g0, g.g1);
                const px = lerp(g.p0, g.p1);
                const ix = lerp(g.i0, g.i1);
                const c = lerp(c0, c1);
                // The group's clip is [gx, gx + span]; the pair's is that moved by px.
                const left = Math.max(gx, gx + px);
                const right = Math.min(gx + g.span, gx + px + g.span);
                expect(right - left).toBeCloseTo(c, 6);
                // Centred on the box's centre, less the dock's own move.
                expect((left + right) / 2).toBeCloseTo(box / 2 + lerp(dx, 0), 6);
                // The plate's image, centred in the group, then moved by the three:
                // it stands still but for the dock's own move.
                expect(gx + px + g.span / 2 + ix).toBeCloseTo(box / 2 + lerp(dx, 0), 6);
            }
        }
    });
});
