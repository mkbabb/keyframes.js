import { nextTick, shallowRef, watch, type Ref, type ShallowRef } from "vue";
import { useEventListener } from "@vueuse/core";

/** Between two model writes while the slider is in use (ms): the third frame at 60 Hz. */
const IN_USE_GAP_MS = 45;
/** ...and while nobody touches it: the accessible value keeps up by the second. */
const UNUSED_GAP_MS = 1000;
/** Letting go of a playing slider: how long the fill takes to close on the clock (ms). */
const CATCH_UP_MS = 300;

/** Where the slider's handle is drawn along its travel (0 to 1), or null with no box to read. */
function drawnFraction(host: HTMLElement): number | null {
    const track = host.querySelector(".slider-track")?.getBoundingClientRect();
    const thumb = host.querySelector(".slider-thumb")?.getBoundingClientRect();
    if (!track || !thumb || track.width <= thumb.width) return null;
    return Math.min(1, Math.max(0, (thumb.left - track.left) / (track.width - thumb.width)));
}

/**
 * A playing clock on a glass Slider. Every value written to the Slider's model
 * costs it a transition and three or four forced style passes, so a clock that
 * writes each frame halves a slowed phone's frame rate. While the clock plays
 * and nobody uses the slider, each frame writes only `--playhead` (0 to 1) on
 * the fill and on the handle, which read it (playback-idiom.css); the model
 * follows once a second. Written on `host`, everything inside inherited it and
 * was restyled each frame. Under a mouse, a Tab or a press, where glass draws its
 * readout and holds the hand's value, the model carries the clock and glass
 * glides between its values, a little behind it. When the hand leaves, the fill
 * sets out from where glass drew it and closes on the clock over CATCH_UP_MS.
 * At rest the model is the clock, at once.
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
    /** What glass's glide left the fill short of the clock by, and when the hand left. */
    let behind = 0;
    let leftAt = 0;
    const write = (next: number): void => {
        written = performance.now();
        model.value = next;
    };
    const fraction = (next: number): number => next / (clock.max() || 1);
    let drawn: HTMLElement[] = [];
    const paint = (el: HTMLElement, at: number): void => {
        if (!drawn.length || drawn.some((part) => !el.contains(part))) {
            drawn = [...el.querySelectorAll<HTMLElement>(".slider-range, .slider-thumb")];
        }
        const playhead = String(Math.min(1, Math.max(0, at)));
        for (const part of drawn) part.style.setProperty("--playhead", playhead);
    };
    /** The clock's fraction less what is left of `behind`: an even start and an even end. */
    const closing = (next: number): number => {
        const k = Math.min(1, (performance.now() - leftAt) / CATCH_UP_MS);
        if (k === 1) behind = 0;
        return fraction(next) - behind * (1 - k * k * (3 - 2 * k));
    };

    watch(
        [clock.value, clock.playing, () => hovered.value || focused.value || clock.held()] as const,
        ([next, playing, used]) => {
            const el = host.value;
            if (playing && !used && el) {
                if (!painting) {
                    const from = drawnFraction(el);
                    behind = from === null ? 0 : fraction(next) - from;
                    leftAt = performance.now();
                }
                paint(el, closing(next));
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
            // slider has drawn it does the paint let go: nothing jumps.
            painting = false;
            const mine = ++turn;
            write(next);
            if (!el) return;
            paint(el, closing(next));
            void nextTick(() => {
                if (mine === turn) delete el.dataset.playhead;
            });
        },
    );
    return model;
}
