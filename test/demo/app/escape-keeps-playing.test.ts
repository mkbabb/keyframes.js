/**
 * Closing something with Escape closes that thing and leaves the scene playing.
 *
 * Escape is also the page's "Stop animation" (`useControlsKeyboardShortcuts`).
 * glass's shortcut registry skips a key that was already taken, and from glass
 * 11.2.1 its lists and menus take the Escape that closes them; its Dialog and
 * Sheet let the key run on, so the page's shortcut stands aside while one is
 * open.
 *
 * The dock, its Scene list, its surfaces menu, the menu's dialogs, the page's
 * shortcuts and glass's registry are all real; what Escape does is a spy.
 */
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { defineComponent, effectScope, h, nextTick, ref, shallowRef } from "vue";
import { flushPromises, mount, type VueWrapper } from "@vue/test-utils";
import { GlassDock } from "@mkbabb/glass-ui/dock";
import { TooltipProvider } from "@mkbabb/glass-ui/tooltip";
import ChromeDock from "@app/dock/ChromeDock.vue";
import KeyboardShortcutsModal from "@app/dock/menu/KeyboardShortcutsModal.vue";
import MbabbMenu from "@app/dock/menu/MbabbMenu.vue";
import { useControlsKeyboardShortcuts } from "@components/instrument/transport/composables/useControlsKeyboardShortcuts";

const Glyph = defineComponent(() => () => h("span"));
const stopAnimation = vi.fn();
const page = effectScope();
let wrapper: VueWrapper<unknown> | undefined;

const noop = () => {};
// The page's shortcuts are registered at its boot, before any dialog mounts.
beforeAll(() =>
    page.run(() =>
        useControlsKeyboardShortcuts({
            toggleAnimationGroup: noop,
            reset: stopAnimation,
            resetIconSpin: noop,
            getActiveT: () => 0,
            scrubActive: noop,
            cycleAnimation: noop,
            switchTab: noop,
            commands: shallowRef(null),
        }),
    ),
);
afterAll(() => page.stop());
beforeEach(() => stopAnimation.mockClear());
afterEach(() => {
    wrapper?.unmount();
    wrapper = undefined;
});

const settle = async () => {
    for (let i = 0; i < 3; i++) {
        await flushPromises();
        await nextTick();
    }
};
const escape = async () => {
    (document.activeElement ?? document.body).dispatchEvent(
        new KeyboardEvent("keydown", { key: "Escape", code: "Escape", bubbles: true, cancelable: true }),
    );
    await settle();
};
const open = (role: string) => document.querySelector(`[role=${role}][data-state=open]`);

const mountDock = () =>
    (wrapper = mount(
        defineComponent(() => () =>
            h(TooltipProvider, null, () =>
                h(ChromeDock, {
                    currentSceneId: "cube",
                    scenes: [{ id: "cube", label: "Cube", icon: Glyph }],
                    homeScene: { id: "home", label: "Home", icon: Glyph },
                    isControlsPanelOpen: false,
                }),
            ),
        ),
        { attachTo: document.body },
    ));

describe("Escape belongs to what it closes", () => {
    it("with nothing open, Escape stops the animation", async () => {
        mountDock();
        await escape();
        expect(stopAnimation).toHaveBeenCalledTimes(1);
    });

    it("the Scene list closes and the scene plays on", async () => {
        const dock = mountDock();
        await dock.find('[aria-label="Scene"][role=combobox]').trigger("keydown", { key: "Enter" });
        await settle();
        expect(open("listbox")).not.toBeNull();
        await escape();
        expect(open("listbox")).toBeNull();
        expect(stopAnimation).not.toHaveBeenCalled();
    });

    it("the surfaces menu closes and the scene plays on", async () => {
        const dock = mountDock();
        await dock.find("[data-dock-surface-trigger]").trigger("keydown", { key: "Enter" });
        await settle();
        expect(open("menu")).not.toBeNull();
        await escape();
        expect(open("menu")).toBeNull();
        expect(stopAnimation).not.toHaveBeenCalled();
    });

    it("the keyboard shortcuts dialog closes and the scene plays on", async () => {
        const shown = ref(true);
        wrapper = mount(
            defineComponent(() => () =>
                h(KeyboardShortcutsModal, { open: shown.value, "onUpdate:open": (v: boolean) => (shown.value = v) }),
            ),
            { attachTo: document.body },
        );
        await settle();
        expect(open("dialog")).not.toBeNull();
        await escape();
        expect(shown.value).toBe(false);
        expect(stopAnimation).not.toHaveBeenCalled();
    });

    it("the Clear all confirmation closes and the scene plays on", async () => {
        const menu = (wrapper = mount(
            defineComponent({
                components: { GlassDock, MbabbMenu, TooltipProvider },
                template: `<TooltipProvider><GlassDock collapse="open"><MbabbMenu :on-scene-restore="() => {}" /></GlassDock></TooltipProvider>`,
            }),
            { attachTo: document.body },
        ));
        await menu.find('[aria-label="@mbabb menu"]').trigger("keydown", { key: "Enter" });
        await settle();
        const row = [...document.querySelectorAll<HTMLElement>("[role^=menuitem]")].find((r) => r.textContent?.includes("Clear all"))!;
        row.focus();
        row.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }));
        await settle();
        const dialog = () => [...document.querySelectorAll("[role=dialog],[role=alertdialog]")].find((d) => d.textContent?.includes("Clear all saved") && d.getAttribute("data-state") === "open");
        expect(dialog()).toBeTruthy();
        await escape();
        expect(dialog()).toBeFalsy();
        expect(stopAnimation).not.toHaveBeenCalled();
    });

    it("the phone's open sheet takes it; a landscape rail at its rest leaves it to the page", async () => {
        const sheet = document.createElement("div");
        sheet.setAttribute("role", "dialog");
        sheet.dataset.state = "open";
        document.body.append(sheet);
        try {
            sheet.dataset.rung = "open";
            await escape();
            expect(stopAnimation).not.toHaveBeenCalled();
            sheet.dataset.rung = "peek";
            await escape();
            expect(stopAnimation).toHaveBeenCalledTimes(1);
        } finally {
            sheet.remove();
        }
    });
});
