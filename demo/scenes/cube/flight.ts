/**
 * flight: a motion that no hand steers any more, solved once and played by the
 * browser's own animation engine (Web Animations), so it keeps moving while
 * the page's thread is busy. The solver stays the one truth: whoever catches
 * the subject asks the solver where it is at that instant, writes that pose
 * and lands the flight. Pure but for `takeOff`.
 */

/**
 * The samples a piecewise motion needs: from each kept sample the next is the
 * furthest one that `holds` every sample between them, so the count follows
 * the error allowed and a kink (a bounce) keeps its own sample. Returns the
 * kept indices of 0..n, both ends included.
 */
export function knots(n: number, holds: (a: number, b: number) => boolean): number[] {
    const kept = [0];
    let a = 0;
    while (a < n) {
        let b = a + 1;
        while (b < n && holds(a, b + 1)) b++;
        kept.push(b);
        a = b;
    }
    return kept;
}

export interface Part {
    el: HTMLElement;
    keyframes: Keyframe[];
}

export interface Flight {
    /** Page time (ms, `performance.now()`'s clock) of the first keyframe. */
    start: number;
    duration: number;
    /** End it: the element's own inline style shows again. */
    land: () => void;
}

/** Can the browser play a flight on this element (a test page may not)? */
export const canFly = (el: HTMLElement | null | undefined): el is HTMLElement => typeof el?.animate === "function";

/**
 * Play the parts together from `start`. The last keyframe holds until `land`,
 * so a page too busy to hear the end shows the resting pose, not the first.
 */
export function takeOff(parts: Part[], start: number, duration: number, onEnd: () => void): Flight {
    const runs = parts.map(({ el, keyframes }) => {
        const run = el.animate(keyframes, { duration, fill: "both" });
        // The motion's own clock: left alone, it would wait at the first
        // keyframe until the engine is ready, a held frame at the release.
        run.startTime = start;
        return run;
    });
    if (runs[0]) runs[0].onfinish = onEnd;
    return {
        start,
        duration,
        land: () => {
            for (const run of runs) {
                run.onfinish = null;
                run.cancel();
            }
        },
    };
}
