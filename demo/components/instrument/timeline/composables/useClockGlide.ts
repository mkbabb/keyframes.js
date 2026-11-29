import { onScopeDispose, shallowRef } from "vue";

/**
 * A press on a keyframe is a "go there": the clock walks to the stop, it does
 * not jump (owner's motion law: nothing changes instantly). The playhead and
 * the scene's element travel together on one curve that leaves at the speed
 * the clock had (none at rest; the loop's own while playing, so the tap that
 * pauses carries the motion into the stop instead of cutting Pause's eased
 * stop) and arrives at rest, exactly on the stop.
 *
 * The curve is the cubic Hermite from `from` (speed v0) to `to` (speed 0). Its
 * length grows with the distance, as a box that travels further takes longer:
 * 200 ms for a short hop up to 450 ms for the whole loop. Any other hand on
 * the clock (a scrub, the transport, Play) ends the walk where it stands, and
 * a new walk replaces it.
 *
 * A press on the track itself still lands under the finger: that is the
 * scrub's contract, and stays.
 */

/** The shortest walk, and what the whole loop adds to it (ms). */
export const GLIDE_MIN_MS = 200;
export const GLIDE_SPAN_MS = 250;
const ONE_FRAME_MS = 1000 / 60;
/** The most of a walk one drawn frame covers, however late it comes (ms). */
export const MAX_STEP_MS = 2 * ONE_FRAME_MS;

/** Where the walk stands at `u` (0–1) of `ms`: from `from` at speed `v0`
 *  (progress per ms) to `to`, at rest. */
export const glideAt = (from: number, to: number, v0: number, ms: number, u: number): number => {
    const u2 = u * u;
    const u3 = u2 * u;
    return (2 * u3 - 3 * u2 + 1) * from + (u3 - 2 * u2 + u) * v0 * ms + (3 * u2 - 2 * u3) * to;
};

export function useClockGlide(clock: {
    /** The clock as it stands (0–1), read exactly, not a throttled mirror. */
    read: () => number;
    /** Seat the clock at a point (0–1). */
    seek: (p: number) => void;
}) {
    /** Where the walk is going, while it runs. */
    const target = shallowRef<number | null>(null);
    let frame = 0;
    let seated: number | null = null;

    const cancel = () => {
        if (frame) cancelAnimationFrame(frame);
        frame = 0;
        seated = null;
        target.value = null;
    };

    /** Walk the clock to `to`, leaving at `v0` (progress per ms). The walk
     *  starts from where the clock stands on its first frame (a Pause asked in
     *  the same press may already have moved it a frame). */
    const glideTo = (to: number, v0 = 0, arrived?: () => void) => {
        cancel();
        target.value = to;
        let from = 0;
        let ms = GLIDE_MIN_MS;
        let walked = 0;
        let last: number | null = null;
        const step = (now: number) => {
            frame = 0;
            if (last === null) {
                from = clock.read();
                ms = GLIDE_MIN_MS + GLIDE_SPAN_MS * Math.min(1, Math.abs(to - from));
                // the first frame drawn already moves: it covers one frame
                walked = ONE_FRAME_MS;
            } else if (seated !== null && Math.abs(clock.read() - seated) > 1e-6) {
                // another hand moved the clock: the walk yields where it stands
                cancel();
                return;
            } else {
                // a stalled frame does not eat the walk: at most two frames' worth
                walked += Math.min(MAX_STEP_MS, now - last);
            }
            last = now;
            const u = Math.min(1, walked / ms);
            clock.seek(u < 1 ? glideAt(from, to, v0, ms, u) : to);
            seated = clock.read();
            if (u < 1) {
                frame = requestAnimationFrame(step);
                return;
            }
            seated = null;
            target.value = null;
            arrived?.();
        };
        frame = requestAnimationFrame(step);
    };

    onScopeDispose(cancel);
    return { glideTo, cancel, target };
}
