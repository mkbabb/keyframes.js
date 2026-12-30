import { nextTick, shallowRef, watch, type Ref, type ShallowRef } from "vue";
import { useEventListener } from "@vueuse/core";

/** Between two model writes while the slider is in use (ms): the third frame at 60 Hz. */
const IN_USE_GAP_MS = 45;
/** ...and while nobody touches it: the accessible value keeps up by the second. */
const UNUSED_GAP_MS = 1000;

/**
 * A playing clock on a glass Slider. Every value written to the Slider's model
 * costs it a transition and three or four forced style passes, so a clock that
 * writes each frame halves a slowed phone's frame rate. While the clock plays
 * and nobody uses the slider, each frame writes only `--playhead` (0 to 1) on
 * `host`, which the fill and the handle read (playback-idiom.css); the model
 * follows once a second. Under a mouse, a Tab or a press, where glass draws its
 * readout and holds the hand's value, the model carries the clock and glass
 * glides between its values. At rest the model is the clock, at once.
 *
 * Returns the value to bind as the Slider's model.
 */
export function usePlayhead(
    host: Readonly<Ref<HTMLElement | null>>,
    clock: { value: () => number; max: () => number; playing: () => boolean; held: () => boolean },
): Readonly<ShallowRef<number>> {
    const model = shallowRef(clock.value());
    const hovered = shallowRef(false);
    const focused = shallowRef(false);
    useEventListener(host, "pointerenter", (e: PointerEvent) => {
        hovered.value = e.pointerType === "mouse";
    });
    useEventListener(host, "pointerleave", () => {
        hovered.value = false;
    });
    useEventListener(host, "focusin", (e: FocusEvent) => {
        focused.value = (e.target as HTMLElement).matches(":focus-visible");
    });
    useEventListener(host, "focusout", () => {
        focused.value = false;
    });

    let written = Number.NEGATIVE_INFINITY;
    let painting = false;
    let turn = 0;
    const write = (next: number): void => {
        written = performance.now();
        model.value = next;
    };
    const paint = (el: HTMLElement, next: number): void => {
        el.style.setProperty("--playhead", String(Math.min(1, Math.max(0, next / (clock.max() || 1)))));
    };

    watch(
        [clock.value, clock.playing, () => hovered.value || focused.value || clock.held()] as const,
        ([next, playing, used]) => {
            const el = host.value;
            if (playing && !used && el) {
                paint(el, next);
                if (!painting) {
                    painting = true;
                    turn++;
                    el.dataset.playhead = "";
                }
                if (performance.now() - written >= UNUSED_GAP_MS) write(next);
                return;
            }
            if (!painting) {
                if (!playing || performance.now() - written >= IN_USE_GAP_MS) write(next);
                return;
            }
            // The model takes over where the paint stands, and only once the
            // slider has drawn it does the paint let go: nothing moves.
            painting = false;
            const mine = ++turn;
            write(next);
            if (!el) return;
            paint(el, next);
            void nextTick(() => {
                if (mine === turn) delete el.dataset.playhead;
            });
        },
    );
    return model;
}
