import { onScopeDispose } from "vue";

/**
 * Reduced motion's way to a new pose (owner's motion law: under reduced motion
 * a fade, never a cut). A walk to a stop, or a blend after an edit, turns the
 * element through up to a full turn; under reduced motion it travels nowhere.
 * The element fades out where it stands, takes the new pose while unseen, and
 * fades back in: the cube's Home does the same (120 + 160 ms).
 *
 * The fade runs on the channel's own elements, from the opacity each shows and
 * back to the opacity its new pose gives, so a channel that animates opacity
 * never flashes. A channel with no element (a scene's renderer reads it) has
 * nothing to fade: `fadeThrough` reports false, and the caller walks instead.
 *
 * Opacity groups the box it sits on, and a box that holds its children in 3D
 * (or sits in its parent's 3D space) is then drawn flat: the die's six faces
 * would fold into one plane for the fade's length. So the fade sits on the
 * element, or on its nearest ancestor outside any 3D space (the die's camera).
 */

/** Out, then in (ms). */
export const FADE_OUT_MS = 120;
export const FADE_IN_MS = 160;

const in3d = (el: Element | null): boolean => !!el && getComputedStyle(el).transformStyle === "preserve-3d";
/** Where a fade may sit for `el` without flattening a 3D space. */
export const fadeHost = (el: HTMLElement): HTMLElement => {
    let at = el;
    while (at.parentElement && (in3d(at) || in3d(at.parentElement))) at = at.parentElement;
    return at;
};

export function useFadeThrough(getTargets: () => readonly HTMLElement[]) {
    /** The swaps the fade-out owes, landed together when the element is
     *  unseen. A clock's swap (a seat on a stop) is the hand's; an edit's (a
     *  new pose) is the channel's. */
    let owed: Array<{ swap: () => void; clock: boolean }> = [];
    let running: Animation[] = [];
    /** An out fade is under way. */
    let out = false;

    const land = () => {
        const due = owed;
        owed = [];
        for (const { swap } of due) swap();
    };

    /** Fade the elements out, `swap` while unseen, then in. A fade asked for
     *  while one goes out joins it: its swap lands with the one owed, unseen.
     *  `clock` marks a seat on a stop, which another hand on the clock drops.
     *  False when there is nothing to fade (no element, no Web Animations). */
    const fadeThrough = (swap: () => void, clock = false): boolean => {
        const els = [...new Set(getTargets().map(fadeHost))].filter((el) => typeof el.animate === "function");
        if (els.length === 0) return false;
        owed.push({ swap, clock });
        // landing it here, under a fade still going out, showed the new pose
        // at half the element's opacity (a second tap 94 ms into the first's
        // fade turned the die 89° while 54 % of it showed)
        if (out) return true;
        const from = els.map((el) => getComputedStyle(el).opacity || "1");
        running.forEach((a) => a.cancel());
        out = true;
        const outs = els.map((el, i) =>
            el.animate([{ opacity: from[i] }, { opacity: 0 }], {
                duration: FADE_OUT_MS,
                easing: "ease-in",
                fill: "forwards",
            }),
        );
        running = outs;
        const unseen = (fadeIn: boolean) => {
            if (running !== outs) return;
            out = false;
            land();
            if (!fadeIn) {
                running = [];
                return;
            }
            // the out fade lets go and the in fade takes over in one task:
            // no frame shows the element whole between them
            running = els.map((el, i) => {
                outs[i]!.cancel();
                const to = getComputedStyle(el).opacity || "1";
                return el.animate([{ opacity: 0 }, { opacity: to }], { duration: FADE_IN_MS, easing: "ease-out" });
            });
        };
        // a fade cancelled from outside still lands what it owes
        void outs[0]!.finished.then(
            () => unseen(true),
            () => unseen(false),
        );
        return true;
    };

    /** Another hand took the clock: the fade comes back in wherever that hand
     *  put the element. The seat it owed is dropped; an edit's pose still
     *  lands unseen. */
    const drop = () => {
        owed = owed.filter((o) => !o.clock);
    };

    onScopeDispose(() => {
        running.forEach((a) => a.cancel());
        running = [];
        out = false;
        land();
    });

    return { fadeThrough, drop };
}

/** The viewer asked for reduced motion. */
export const prefersReducedMotion = (): boolean =>
    typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches === true;
