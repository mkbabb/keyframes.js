import { createNativeTimeline } from "../orchestration/timeline/native";
import type { NativeTimelineSpec } from "../orchestration/timeline/native";
import type { KeyframesAnimation } from "../engine";
import type { Vars } from "../constants";
import type { PlaybackDelegate } from "../engine/playback-state";
import { onReducedMotionChange, withReducedMotion } from "../internal/reduced-motion";
import { isWAAPIEligible } from "./eligibility";
import type { WAAPIEligibility } from "./eligibility";
import { sharedWAAPIKeyframes } from "./emission";
import { toWAAPIOptions } from "./options";

/**
 * What the DELEGATED lane needs from its caller: the mid-flight reduced-motion
 * snap.
 *
 * It arrives INJECTED rather than imported. `snapToReducedMotion` lives in
 * `engine/play-lifecycle/strategies.ts`, which already imports this module, so
 * importing it back would close a `waapi ↔ engine` ring the `no-cycle` rule
 * forbids — and the caller is the organ that owns the snap anyway. The
 * parameter is REQUIRED: an optional hook would let a future caller re-acquire
 * the blindness X.KF.W5 B-6 was filed against, silently.
 */
export interface WAAPIDelegationHooks {
    /**
     * Converge this animation to the reduced-motion rest state and release the
     * awaited `play()` — the SAME terminal path the rAF lane takes, cancelling
     * the compositor handles on the way out (which rejects `finished`, read
     * below as a deliberate halt).
     */
    snapToReducedMotion: () => void;
}

/** `setTimeout`'s own ceiling (a 32-bit count); a longer wait is re-armed. */
const MAX_TIMEOUT_MS = 2 ** 31 - 1;

/**
 * Keep the engine's play state on the compositor's clock.
 *
 * The compositor draws a delegated play, so between two iteration boundaries
 * there is nothing for the main thread to do. The engine is advanced
 * (`advanceTo`, the same state machine the rAF lane drives) only where its
 * state changes: once in the play's first frame, then at the end of the delay
 * and of each iteration, on a timer armed for that boundary. Everything between
 * is read when asked for: the local time from the handles' `currentTime`, the
 * pause from their `playState`. The last boundary needs no timer, since the
 * handles' own `finished` closes the play.
 *
 * The clock is the handles' own, so a held play holds it, and a changed
 * `playbackRate` or a seek from DevTools moves the engine with the picture.
 */
function followCompositor<V extends Vars>(
    animation: KeyframesAnimation<V>,
    handles: readonly globalThis.Animation[],
    hooks: WAAPIDelegationHooks,
): { delegate: PlaybackDelegate; finish: () => void; release: () => void } {
    const state = animation._playback;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let advancing = false;

    // `stop()`, `reset()` and the snap replace the handle list; a listener may
    // call any of them from inside an advance.
    const live = (): boolean => state._waAnimations === handles;
    const now = (): number => Number(handles[0]?.currentTime ?? 0);

    const advance = (clock: number): void => {
        // The play began at the compositor's zero, whatever frame first reads
        // it: the first iteration is anchored there, after the delay.
        if (!state.started) state.carriedStartTime = animation.options.delay;
        advancing = true;
        try {
            animation.advanceTo(clock);
        } finally {
            advancing = false;
        }
    };

    const arm = (): void => {
        clearTimeout(timer);
        if (!live() || state.paused || state.done || state.startTime === undefined) return;
        const { duration, iterationCount } = animation.options;
        if (!state.startOwed && state.iteration >= iterationCount - 1) return;
        const boundary = state.startTime + (state.startOwed ? 0 : duration);
        const wait = (boundary - now()) / Math.abs(handles[0]?.playbackRate || 1);
        timer = setTimeout(observe, Math.min(Math.max(1, Math.ceil(wait)), MAX_TIMEOUT_MS));
    };

    const hold = (paused: boolean): void => {
        for (const handle of handles) {
            // A handle that has run out has nothing to hold, and `play()`
            // would start it over.
            if (handle.playState === "finished") continue;
            if (paused) handle.pause();
            else handle.play();
        }
        state.paused = paused;
        arm();
    };

    // KFA-135 — the handles are public: a pause (or a play) made on them by
    // DevTools or `el.getAnimations()` is this animation's own. There is one
    // handle per target, so a handle that left the engine's state takes the
    // others with it.
    const sync = (): void => {
        if (!live() || !state.started) return;
        const moved = handles.some(
            ({ playState }) =>
                playState !== "finished" && (playState === "paused") !== state.paused,
        );
        if (moved) hold(!state.paused);
    };

    const reduced = (): boolean =>
        withReducedMotion(
            animation.options.respectReducedMotion,
            () => true,
            () => false,
        );

    const observe = (): void => {
        if (!live()) return;
        // LIVE reduced-motion on the DELEGATED lane (X.KF.W5 B-6 / G-PRM-FLIP).
        if (reduced()) {
            hooks.snapToReducedMotion();
            return;
        }
        if (state.started) sync();
        if (!state.paused) advance(now());
        sync();
        arm();
    };

    // The caller changed something mid-play. From inside an advance (a listener
    // on a boundary's event) the machine is between two iterations, so it is
    // read once that advance is done.
    const changed = (): void => {
        if (advancing) queueMicrotask(changed);
        else if (state.started) observe();
    };

    // The iteration that is running always ends, as on the rAF lane, so a count
    // it has already passed closes the play at its end.
    const recount = (): void => {
        const iterations = Math.max(animation.options.iterationCount, state.iteration + 1);
        for (const handle of handles) handle.effect?.updateTiming({ iterations });
        changed();
    };

    // The compositor finished: cross every boundary still owed, one iteration
    // at a time, so each `animationiteration` and the `animationend` fire and
    // the rest frame is painted.
    const finish = (): void => {
        if (!Number.isFinite(animation.options.iterationCount)) return;
        state.paused = false;
        while (live() && !state.done) {
            advance(
                state.startTime === undefined
                    ? animation.options.delay
                    : state.startTime + animation.options.duration,
            );
        }
    };

    const unsubscribe = onReducedMotionChange(changed);
    // The play opens in its first frame, as on the rAF lane: a listener added
    // right after `play()` hears `animationstart`.
    animation.playback.loop(() => {
        observe();
        return false;
    });

    return {
        delegate: {
            now,
            sync,
            hold,
            recount,
            observe: changed,
        },
        finish,
        release: () => {
            clearTimeout(timer);
            unsubscribe();
        },
    };
}

/**
 * Play an animation via WAAPI: the compositor draws it, and
 * {@link followCompositor} keeps the engine's events, `iteration`, `paused` and
 * `t` in step with it.
 *
 * Resolves when the WAAPI animations finish. Errors propagate — there is no
 * silent fallback path; eligibility was decided once before this was called.
 */
export async function playWAAPI<V extends Vars>(
    animation: KeyframesAnimation<V>,
    hooks: WAAPIDelegationHooks,
): Promise<void> {
    const keyframes = sharedWAAPIKeyframes(animation);
    const options = toWAAPIOptions(animation);

    const waAnimations: globalThis.Animation[] = animation.targets.map(
        (target) => target.animate(keyframes, options),
    );
    // Expose the handles on the instance so the engine's lifecycle methods
    // (`stop`/`reset`) can cancel the compositor animations — cancelling
    // rejects `wa.finished`, which the catch below treats as a halt.
    animation._playback._waAnimations = waAnimations;
    const follower = followCompositor(animation, waAnimations, hooks);
    animation._playback.delegate = follower.delegate;

    try {
        await Promise.all(waAnimations.map((wa) => wa.finished));
        follower.finish();
        // Commit-on-finish (WAAPI W1). A finished `fill: forwards` animation
        // otherwise "takes precedence over all static styles" indefinitely
        // (MDN `commitStyles`), overriding the inline rest write and leaking
        // one live compositor animation per completed play. Converge to the
        // rAF path's terminal state — rest frame as inline style, ZERO
        // residual animations — by baking the final value inline (only when
        // it IS the rest, i.e. a forwards/both fill) then cancelling. The
        // shared `onEnd → paintRest` writes the LOGICAL rest for every fill
        // mode; `commitStyles` only guards the forwards case against the
        // finish-before-paint race. Reaching here means a genuine finish (a
        // `stop()`/`reset()` cancel rejects `finished` → the catch below).
        for (const wa of waAnimations) {
            try {
                if (
                    animation.restPosition === "final" &&
                    typeof wa.commitStyles === "function"
                ) {
                    wa.commitStyles();
                }
                wa.cancel();
            } catch {
                /* KEEP: already detached/cancelled — nothing to commit or cancel */
            }
        }
    } catch {
        // KEEP: `Animation.stop()`/`reset()` cancelled the compositor animations,
        // rejecting `finished` with an AbortError — a deliberate halt, not
        // an error (`_cancelWAAPI` already cleared the handles). Swallow it so
        // the awaited `play()` resolves cleanly.
    } finally {
        follower.release();
        animation.playback.stop();
        animation._playback.delegate = null;
        animation._playback._waAnimations = [];
    }
}

export type NativeScrollAttachment =
    | { attached: true; animations: globalThis.Animation[] }
    | { attached: false; reason: string };

/** Precomputed native-dispatch inputs; avoids repeating the hot eligibility scan. */
interface NativeScrollDispatchContext {
    eligibility: Extract<WAAPIEligibility, { eligible: true }>;
    timeline: AnimationTimeline;
}

/**
 * The ADDITIVE native `ScrollTimeline`/`ViewTimeline` WAAPI bridge
 * (D-LIB-2 / F-5 / S-1) — attach an eligible DOM animation to a native
 * scroll-driven timeline so the compositor samples it from scroll position
 * with ZERO main-thread sampling.
 *
 * Returns `{ attached: false, reason }` (the caller keeps the JS
 * {@link import("./timeline").Timeline} sampler) when:
 *  - the curve is not WAAPI-eligible (reuses the one eligibility gate), or
 *  - the platform lacks the native timeline (`createNativeTimeline` → `null`:
 *    Firefox today, SSR, jsdom — feature-detect, no polyfill).
 *
 * CRITICAL — the ARCH-kill HOLDS. This NEVER replaces the JS sampler: native
 * scroll-driven is Chromium-only / not-Baseline, and the JS `ScrollTimeline`
 * is the general (non-DOM-capable) fallback driver. Pure additive fast lane.
 *
 * Progress-reconciliation caveat (S5 / W3). The JS `ScrollTimeline` applies
 * `SmoothProgress` smoothing + a boundary snap (`timeline.ts` pipeline); the
 * native `animation-range` lane has NEITHER. This bridge attaches the RAW
 * scroll progress — so for behaviour-equivalence the JS lane must run with
 * smoothing disabled (`new ScrollTimeline({ smoothing: false })`), or the
 * divergence is documented. We do NOT smuggle the JS smoother onto the native
 * lane (there is no seam to). The lifecycle is W7-W1-shaped: an infinite scroll
 * timeline never resolves `finished` (correctly long-lived) — the handles are
 * exposed on `animation._playback._waAnimations` so `stop()`/`reset()` cancel them.
 */
export function attachNativeScrollTimeline<V extends Vars>(
    animation: KeyframesAnimation<V>,
    spec: NativeTimelineSpec,
    context?: NativeScrollDispatchContext,
): NativeScrollAttachment {
    const elig = context?.eligibility ?? isWAAPIEligible(animation);
    if (!elig.eligible) {
        return { attached: false, reason: elig.reason };
    }

    const timeline = context?.timeline ?? createNativeTimeline(spec);
    if (timeline == null) {
        return {
            attached: false,
            reason: "native scroll/view timeline unavailable (feature absent)",
        };
    }

    const keyframes = sharedWAAPIKeyframes(animation);
    // A native scroll-driven animation maps its 0→1 progress over the timeline
    // range, NOT wall-clock time — but the easing/direction/fill from the one
    // options builder still shape that progress mapping; `timeline:` swaps the
    // clock for the scroller. No time-based `duration` smoothing is involved:
    // the native lane has no SmoothProgress, by construction (see caveat).
    const options: KeyframeAnimationOptions = {
        ...toWAAPIOptions(animation),
        timeline,
    };

    const animations = animation.targets.map((target) =>
        target.animate(keyframes, options),
    );
    animation._playback._waAnimations = animations;
    return { attached: true, animations };
}
