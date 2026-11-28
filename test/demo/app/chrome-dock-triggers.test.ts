// SERVED MODEL: claude-opus-5-5
/**
 * X.KF.W13X.dock — the top dock's triggers and its scene select.
 *
 *   UIA-KF-237 the @mbabb trigger takes the dock's label rung (the scene
 *              trigger's), not the caption/small type overrides that shrank it
 *   UIA-KF-242 opening the scene list warms every scene, whatever the input
 *              (touch has no hover before its tap; the keyboard may not arrow)
 *   UIA-KF-108 a scene row is marked once (the select's dot), not dot + bold
 *
 * The real ChromeDock under a TooltipProvider (as chrome-dock-containment.test.ts);
 * stubs: jsdom's absent ResizeObserver and matchMedia only (matchMedia answers
 * as a desk's mouse: the seats' tooltips are a hovering pointer's).
 */
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { defineComponent, h, nextTick } from "vue";
import { mount } from "@vue/test-utils";
import { TooltipProvider } from "@mkbabb/glass-ui/tooltip";
import { GlassDock } from "@mkbabb/glass-ui/dock";
import ChromeDock from "@app/dock/ChromeDock.vue";
import MbabbMenu from "@app/dock/menu/MbabbMenu.vue";

// X.KF.W13X.esc2 · ESC-dock-3 — every scene descriptor carries its miniature
// (`icon` is required, home included); a fixture glyph stands in for it here.
const Glyph = defineComponent(() => () => h("span"));

const savedResizeObserver = (globalThis as { ResizeObserver?: unknown }).ResizeObserver;

beforeAll(() => {
    class NoopResizeObserver {
        observe() {}
        unobserve() {}
        disconnect() {}
    }
    (globalThis as { ResizeObserver?: unknown }).ResizeObserver = NoopResizeObserver;
    (window as unknown as { ResizeObserver?: unknown }).ResizeObserver = NoopResizeObserver;
    if (!window.matchMedia) {
        (window as unknown as { matchMedia: unknown }).matchMedia = (query: string) => ({
            // A desk: a hovering, fine pointer (the seats' tooltips open for
            // one only, K-4); every other query reads false.
            matches: query === "(hover: hover) and (pointer: fine)",
            media: query,
            onchange: null,
            addListener() {},
            removeListener() {},
            addEventListener() {},
            removeEventListener() {},
            dispatchEvent: () => false,
        });
    }
});

afterAll(() => {
    (globalThis as { ResizeObserver?: unknown }).ResizeObserver = savedResizeObserver;
    (window as unknown as { ResizeObserver?: unknown }).ResizeObserver = savedResizeObserver;
});

const SCENES = [
    { id: "cube", label: "Cube", icon: Glyph },
    { id: "easing", label: "Easing", icon: Glyph },
    { id: "spring", label: "Spring", icon: Glyph },
];

function mountDock(onWarm: (id: string) => void = () => {}) {
    return mount(
        defineComponent(() => () =>
            h(TooltipProvider, null, () =>
                h(
                    ChromeDock,
                    {
                        currentSceneId: "cube",
                        scenes: SCENES,
                        homeScene: { id: "home", label: "Home", icon: Glyph },
                        isControlsPanelOpen: false,
                        onWarmScene: onWarm,
                    },
                    { items: () => h(MbabbMenu, { onSceneRestore: () => {} }) },
                ),
            ),
        ),
        { attachTo: document.body },
    );
}

describe("UIA-KF-237 — the two dock triggers share the dock's label rung", () => {
    it("(1) @mbabb wears dock-label (the scene trigger's rung) and the mono face only", () => {
        const w = mountDock();
        const scene = w.find('[aria-label="Scene"]');
        const mbabb = w.find('[aria-label="@mbabb menu"]');
        expect(scene.classes()).toContain("dock-label");
        expect(mbabb.classes()).toContain("dock-label");
        expect(mbabb.attributes("class")).not.toMatch(/text-mono-(caption|small)/);
        w.unmount();
    });
});

describe("UIA-KF-242 — opening the scene list warms every scene", () => {
    // C3-KF-02 (OD19 repair 3) — Home's row is in the list, and its backdrop
    // chunk is warmed with the scenes' (scenes.ts `HomeBackdrop`).
    it("(2) a keyboard open with NO row hovered or arrowed warms each row, Home's backdrop with the scenes", async () => {
        const warm = vi.fn();
        const w = mountDock(warm);
        const trig = w.find('[aria-label="Scene"]').element as HTMLElement;
        trig.focus();
        trig.dispatchEvent(new window.KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }));
        await vi.waitFor(() => expect(document.querySelector("[role=listbox]")).toBeTruthy());
        await nextTick();
        expect(new Set(warm.mock.calls.map((c) => c[0]))).toEqual(new Set(["home", ...SCENES.map((s) => s.id)]));
        w.unmount();
    });
});

describe("UIA-KF-108 — a scene row is marked once", () => {
    it("(3) no scene row's label carries a consumer font-bold", async () => {
        const w = mountDock();
        const trig = w.find('[aria-label="Scene"]').element as HTMLElement;
        trig.focus();
        trig.dispatchEvent(new window.KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }));
        await vi.waitFor(() => expect(document.querySelectorAll("[role=listbox] [role=option]").length).toBe(SCENES.length + 1));
        expect(document.querySelectorAll("[role=listbox] .font-bold")).toHaveLength(0);
        w.unmount();
    });
});

describe("UIA-KF-131 — a dock popup starts below the dock, not inside it", () => {
    it("(4) the scene list and the @mbabb menu are offset from the dock's bottom edge, not the trigger's", async () => {
        const w = mountDock();
        // the plate is the GlassDock's own root element (its wrapper div runs past it)
        const plate = w.findComponent(GlassDock).element as HTMLElement;
        const rect = (bottom: number) => () => ({ x: 0, y: 0, top: bottom - 30, left: 0, right: 0, width: 0, height: 30, bottom, toJSON: () => ({}) }) as DOMRect;
        plate.getBoundingClientRect = rect(98);
        (document.querySelector("[data-dock-tether=top] > div") as HTMLElement).getBoundingClientRect = rect(105);
        const scene = w.find('[aria-label="Scene"]').element as HTMLElement;
        const mbabb = w.find('[aria-label="@mbabb menu"]').element as HTMLElement;
        scene.getBoundingClientRect = rect(90);
        mbabb.getBoundingClientRect = rect(90);

        scene.focus();
        scene.dispatchEvent(new window.KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }));
        await vi.waitFor(() => expect(document.querySelector("[role=listbox]")).toBeTruthy());
        const offsets = () => w.findAllComponents({ name: "PopperContent" }).map((c) => c.props("sideOffset"));
        // dock bottom 98 − trigger bottom 90 + the 8 px gap
        expect(offsets()).toEqual([16]);
        document.dispatchEvent(new window.KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
        document.querySelector<HTMLElement>("[role=listbox]")?.dispatchEvent(new window.KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
        await vi.waitFor(() => expect(document.querySelector("[role=listbox]")).toBeNull());

        const init = { bubbles: true, cancelable: true, button: 0 };
        mbabb.dispatchEvent(new window.PointerEvent("pointerdown", init));
        mbabb.dispatchEvent(new window.PointerEvent("pointerup", init));
        mbabb.dispatchEvent(new window.MouseEvent("click", { ...init, detail: 1 }));
        await vi.waitFor(() => expect(document.querySelector("[role=menu]")).toBeTruthy());
        expect(offsets()).toEqual([16]);
        w.unmount();
    });
});

describe("the @mbabb menu is placed on its trigger", () => {
    it("(8) the menu leaves reka's unplaced parking (the tooltip around the trigger takes no anchor from it)", async () => {
        // jsdom has no IntersectionObserver; floating-ui's move watch needs one.
        vi.stubGlobal("IntersectionObserver", class { observe() {} unobserve() {} disconnect() {} takeRecords() { return []; } });
        const w = mountDock();
        try {
            const mbabb = w.find('[aria-label="@mbabb menu"]').element as HTMLElement;
            mbabb.getBoundingClientRect = () =>
                ({ x: 900, y: 40, top: 40, left: 900, right: 970, bottom: 80, width: 70, height: 40, toJSON: () => ({}) }) as DOMRect;
            const init = { bubbles: true, cancelable: true, button: 0 };
            mbabb.dispatchEvent(new window.PointerEvent("pointerdown", init));
            mbabb.dispatchEvent(new window.PointerEvent("pointerup", init));
            mbabb.dispatchEvent(new window.MouseEvent("click", { ...init, detail: 1 }));
            await vi.waitFor(() => expect(document.querySelector("[role=menu]")).toBeTruthy());
            const placed = () =>
                document.querySelector("[role=menu]")?.closest<HTMLElement>("[data-reka-popper-content-wrapper]")?.style.transform ?? "";
            await vi.waitFor(() => expect(placed()).not.toMatch(/-200%/));
            expect(placed()).toMatch(/translate\(\s*\d/);
        } finally {
            w.unmount();
            vi.unstubAllGlobals();
        }
    });
});

describe("UIA-KF-237 — the glyph-only scene trigger keeps the label's line box", () => {
    // FIFTY-FOURTH — the word leaves below 480 px (was 400): with it the
    // expanded run is 416 px, so 400 to 439 px phones stood the theme seat
    // off the screen, and /sequence's run overran its plate up to 469 px
    // (no-sideways.spec.mjs holds it at 402, 414, 430 and 440).
    it("(5) below 480 px (word hidden, OA-40) the Scene trigger's min block-size is one line box inside the producer's trigger padding", () => {
        const w = mountDock();
        const scene = w.find('[aria-label="Scene"]');
        expect(scene.find(".max-\\[480px\\]\\:sr-only").exists()).toBe(true);
        expect(scene.attributes("class")).toContain("max-[480px]:min-h-[calc(1lh_+_2_*_var(--dock-trigger-padding-block))]");
        w.unmount();
    });
});

describe("the folded dock's face is a dock seat", () => {
    const foldedFace = () =>
        [...document.querySelectorAll<HTMLElement>('.glass-dock [aria-label="Scene"]')].find(
            (el) => el.getAttribute("role") !== "combobox",
        )!;

    it("(6) the folded face is the dock's own control cell (as the transport's is), so the fold is a circle", () => {
        const w = mountDock();
        const face = foldedFace();
        expect(face).toBeTruthy();
        expect(face.classList).toContain("dock-icon-button");
        expect(face.getAttribute("data-slot")).not.toBe("button");
        w.unmount();
    });
});

describe("every icon-only seat of the dock says its name in a tooltip", () => {
    /** Focus a seat and read the tooltip it opens (reka opens on focus). */
    async function tooltipOf(el: HTMLElement): Promise<string | undefined> {
        el.focus();
        el.dispatchEvent(new window.FocusEvent("focus"));
        try {
            await vi.waitFor(() => expect(document.querySelector("[role=tooltip]")).toBeTruthy(), { timeout: 600 });
        } catch {
            return undefined;
        }
        const text = document.querySelector("[role=tooltip]")?.textContent?.trim();
        el.blur();
        el.dispatchEvent(new window.FocusEvent("blur"));
        document.dispatchEvent(new window.KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
        await vi.waitFor(() => expect(document.querySelector("[role=tooltip]")).toBeNull());
        return text;
    }

    it("(7) the folded face, Editor surfaces and the @mbabb seat each show their accessible name", async () => {
        const w = mountDock();
        const folded = [...document.querySelectorAll<HTMLElement>('.glass-dock [aria-label="Scene"]')].find(
            (el) => el.getAttribute("role") !== "combobox",
        )!;
        const surfaces = document.querySelector<HTMLElement>('[aria-label="Editor surfaces"]')!;
        const mbabb = document.querySelector<HTMLElement>('[aria-label="@mbabb menu"]')!;
        // The Home seat already does (the helper's own check).
        expect(await tooltipOf(document.querySelector<HTMLElement>("[data-dock-home]")!)).toBe("Home");
        expect(await tooltipOf(folded)).toBe("Scene");
        expect(await tooltipOf(surfaces)).toBe("Editor surfaces");
        expect(await tooltipOf(mbabb)).toBe("@mbabb menu");
        w.unmount();
    });
});
