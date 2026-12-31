import {
    cancelAnimationFrame,
    clamp,
    requestAnimationFrame,
} from "../internal/leaves";
import { withReducedMotion } from "../internal/reduced-motion";

/** Per-playback options for {@link RAFPlayback.play}. */
export interface RAFPlaybackOptions {
    /**
     * Honor `prefers-reduced-motion: reduce` by snapping to the final frame
     * (`onTick(1)`) in a single paint instead of running the rAF loop. The
     * returned promise resolves on the next microtask. Default false.
     *
     * This is THE shared reduced-motion gate for the light managed-playback
     * surface: `NumericAnimation` (and `ElementMorph`, which composes it)
     * route their `respectReducedMotion` option straight through here, so the
     * snap lives in one place rather than re-implemented per interpolator.
     * SSR-safe — off-DOM `prefersReducedMotion()` is false, so playback runs
     * normally.
     */
    respectReducedMotion?: boolean | undefined;
}

/**
 * The most one frame of {@link RAFPlayback.drive} may step: one 30 Hz frame.
 * A page that paints at 30 Hz or faster keeps the wall clock; a longer frame
 * (a long task, a tab coming back) moves the motion this far and delays the
 * rest, so it never lands as one large step.
 */
const MAX_DRIVE_STEP_MS = 1000 / 30;

/**
 * A dt-driven stepper the {@link RAFPlayback.drive} loop can own:
 * `SmoothProgress` and `SpringProgress` implement it directly. The driver
 * steps `tickDt(dt)` once per frame until `settled` flips true.
 */
export interface Tickable {
    /** Advance the stepper by `dt` milliseconds; returns the new value. */
    tickDt(dt: number): number;
    /** True when the stepper has converged — the driver stops the loop. */
    readonly settled: boolean;
}

/**
 * THE managed rAF driver. Owns the rAF handle, start timestamp, dt clock,
 * and resolve callback for every loop in the engine. ONE generation-guarded
 * frame-scheduler core ({@link _run}) backs three thin entry shapes:
 *
 * - {@link play} — duration-based progress loop (`NumericAnimation`,
 *   `ElementMorph`), with the light reduced-motion snap gate built in.
 * - {@link drive} — settle-based dt loop over a {@link Tickable}
 *   (`SmoothProgress`, `SpringProgress`): steps until the stepper settles,
 *   auto-stopping; idempotent so target re-seats can re-arm it.
 * - {@link loop} — self-rescheduling frame loop over a maybe-async callback
 *   (`Animation`, `AnimationGroup`, the WAAPI shadow tick): the callback
 *   returns `true` to continue; a thenable result defers rescheduling until
 *   it resolves, so a slow async frame never double-schedules, while a
 *   sync frame (the steady `Animation`/group `_frame`, J.W6 S1) reschedules
 *   inline on the sync fast-path.
 *
 * Because all three ride one core, none can diverge — the generation guard
 * that makes `loop` safe against a `stop()` + restart mid-frame protects
 * `drive` and `play` identically.
 *
 * The formerly hand-rolled copies of this lifecycle — `SmoothProgress` /
 * `SpringProgress` `_startLoop`/`_stopLoop` byte-siblings, the
 * `AnimationGroup` draw loop, `Animation._playRAF`, and the WAAPI shadow
 * loop — all delegate here. No other module owns a rAF handle.
 *
 * BIND-PROOF BY CONSTRUCTION (I.W1 S1). The public control surface —
 * `play`/`drive`/`loop`/`stop` — is declared as ARROW CLASS-FIELDS, not
 * prototype methods, so each captures `this` at construction. A consumer can
 * `const { stop } = playback`, pass `playback.stop` straight as a callback, or
 * call `playback.stop()` as a member — ALL THREE are safe, forever, because the
 * receiver can never be dropped. This closes the entire unbound-method crash
 * class at the engine seam (the `this._gen++` throw a free-standing `stop()`
 * used to raise inside a Vue reactive flush — `rootcause-rc-dfa-gen.md`):
 * binding correctness lives ONCE here, never re-asserted per call site. The
 * arrow fields move these four methods onto the INSTANCE rather than the
 * prototype — a per-instance allocation accepted because `RAFPlayback`
 * instances are FEW and long-lived (one per scene/animation). The private
 * `_run`/`_cleanup` stay prototype methods: they are only ever reached as
 * `this._run(…)` internally, never extracted as values, so they need no bind.
 */
export class RAFPlayback {
    // `requestAnimationFrame` returns `number` in browsers but the
    // shared `requestAnimationFrame` shim falls back to `setTimeout`
    // in non-DOM environments (jsdom/Node) which returns
    // `NodeJS.Timeout`. Either suffices as an opaque cancel handle.
    private _rafId: ReturnType<typeof requestAnimationFrame> | null = null;
    private _startTime: number | undefined = undefined;
    private _lastFrameT: number = 0;
    private _resolve: (() => void) | null = null;
    /**
     * Monotonic generation counter, bumped on every `play`/`drive`/`loop`/
     * `stop`. A loop's async frame captures its generation and reschedules
     * ONLY when it still matches — so a `stop()` + restart while an async
     * frame is mid-flight cannot let the stale callback re-arm a second rAF
     * chain (the generation-unaware `_rafId !== null` guard could, because
     * the restart repopulated `_rafId`).
     */
    private _gen: number = 0;

    /** True while this driver owns a scheduled rAF callback. */
    get running(): boolean {
        return this._rafId !== null;
    }

    /**
     * THE generation-guarded frame-scheduler core. `step(now)` does one
     * frame's work and returns `true` to continue, `false` to finish; it
     * may be async (the next frame waits for it). Every frame captures the
     * generation taken at start, and reschedules ONLY when it still matches
     * — so a `stop()` + restart mid-frame (even while an async `step` is in
     * flight) cannot let a stale chain re-arm a second rAF on top of the
     * restart's freshly-repopulated `_rafId`. On `false` (or a stale
     * generation that finishes) the loop cleans up. `play`/`drive`/`loop`
     * are the three thin entry shapes over this one core.
     *
     * A FRAME MAY FAIL, AND FAILING IS NOT WEDGING (X.KF.W5 C-2 / G-RAF).
     * `step` had no failure path at all: a synchronous throw skipped
     * `reschedule` outright and a rejected async result met a `.then` with no
     * rejection arm, so in both shapes `_cleanup` never ran, `_rafId` stayed
     * populated, `running` stayed TRUE for the lifetime of the driver, and a
     * pending `play()` promise never settled — every consumer guarding on
     * `!playback.running` was then a permanent no-op. A failed frame now winds
     * the loop down through the SAME generation-guarded path a finished one
     * takes, and then RE-RAISES the failure unchanged: loud (the host's
     * uncaught-error channel sees the original error, nothing is absorbed) and
     * recoverable (the next `play`/`drive`/`loop` re-arms).
     */
    private _run(step: (now: number) => boolean | Promise<boolean>): void {
        const gen = ++this._gen;

        const reschedule = (cont: boolean): void => {
            if (gen !== this._gen) return;
            if (cont) {
                this._rafId = requestAnimationFrame(frame);
            } else {
                this._cleanup();
            }
        };

        /**
         * This frame's work FAILED. Wind the loop down through `reschedule` —
         * so the generation guard still decides whether this frame owns the
         * driver, and a stale failure cannot strand the loop that replaced it —
         * then re-raise the failure unchanged. Never swallowed, never
         * translated: the caller sees the error its own `step` produced.
         */
        const failFrame = (error: unknown): never => {
            reschedule(false);
            throw error;
        };

        const frame = (now: number): void => {
            // F.W5 S1 — the sync fast-path. A synchronous `step` (every `drive`
            // stepper: `SmoothProgress`/`SpringProgress`/`Draggable` return a
            // boolean from `tickDt`; and, since J.W6 S1, the steady
            // `Animation`/`AnimationGroup` `_frame`, whose `advanceTo` is sync
            // — ordering locked by proof:event-ordering)
            // reschedules INLINE — no `Promise.resolve`, no microtask hop. The
            // async branch is byte-unchanged for the genuinely-async frame (the
            // over-batch group yield): the `.then` callback body IS `reschedule`, so
            // behaviour is identical across both shapes. `typeof (result).then
            // === function` is the feature-detect (a thenable → async; a
            // boolean → sync), not a special-case — the async path remains the
            // true path for async work.
            let result: boolean | Promise<boolean>;
            try {
                result = step(now);
            } catch (error) {
                failFrame(error);
                return;
            }
            if (
                result &&
                typeof (result as Promise<boolean>).then === "function"
            ) {
                void (result as Promise<boolean>).then(reschedule, failFrame);
            } else {
                reschedule(result as boolean);
            }
        };

        this._rafId = requestAnimationFrame(frame);
    }

    /**
     * Drive `onTick(progress)` once per frame for `duration` ms.
     * `progress` is clamped to [0, 1]; the loop terminates after the
     * frame at `progress === 1`. The returned promise resolves when
     * the animation completes naturally or is interrupted by `stop()`.
     *
     * Under `options.respectReducedMotion` + an active
     * `prefers-reduced-motion: reduce` query, snaps to the final frame —
     * `onTick(1)` fires once, no rAF loop is spawned, and the promise
     * resolves on the next microtask.
     */
    play = (
        duration: number,
        onTick: (progress: number) => void,
        options?: RAFPlaybackOptions,
    ): Promise<void> => {
        if (duration <= 0) {
            throw new Error("RAFPlayback.play() requires a duration > 0.");
        }

        this.stop();

        return withReducedMotion(
            options?.respectReducedMotion,
            // Reduced-motion: snap to the final frame in a single paint.
            () => {
                onTick(1);
                return Promise.resolve();
            },
            () =>
                new Promise<void>((resolve) => {
                    this._resolve = resolve;
                    this._startTime = undefined;

                    this._run((now) => {
                        if (this._startTime === undefined)
                            this._startTime = now;
                        const progress = clamp(
                            (now - this._startTime) / duration,
                            0,
                            1,
                        );
                        onTick(progress);
                        return progress < 1;
                    });
                }),
        );
    };

    /**
     * Drive a {@link Tickable}'s dt-stepper once per frame until it
     * settles, invoking `onFrame` after each step. Idempotent — a call
     * while the loop is already running is a no-op, so consumers re-arm
     * freely on every target re-seat. The loop auto-stops on settle.
     *
     * Each step is the time since the frame before, held to one 30 Hz frame
     * ({@link MAX_DRIVE_STEP_MS}); nothing is carried from frame to frame.
     */
    drive = (tickable: Tickable, onFrame?: () => void): void => {
        if (this._rafId !== null) return;
        let first = true;

        // The first painted frame is the stepper's start (dt 0), and the clock
        // runs from that frame's time. A nominal 16.667 ms first step moved the
        // stepper a sixtieth of a second ahead in the frame it was asked to
        // move (8 ms ahead at 120 Hz, with no ease-in), and a long first frame
        // then landed its whole length in the next step. A long frame later on
        // (a long task, a hidden tab coming back) moved the stepper by its
        // whole length in one step: a spring 500 ms behind jumped to rest.
        this._run((now) => {
            const dt = first
                ? 0
                : Math.min(Math.max(0, now - this._lastFrameT), MAX_DRIVE_STEP_MS);
            first = false;
            this._lastFrameT = now;
            tickable.tickDt(dt);
            onFrame?.();
            return !tickable.settled;
        });
    };

    /**
     * Self-rescheduling frame loop over an async callback. `cb(now)`
     * returns `true` to continue; the next frame is scheduled only after
     * the callback (and any awaited work inside it) completes. `stop()`
     * between frames halts the loop — the in-flight callback finishes,
     * no further frame is scheduled.
     */
    loop = (cb: (now: number) => boolean | Promise<boolean>): void => {
        this.stop();
        this._run(cb);
    };

    /** Cancel a running playback. A pending play promise resolves immediately. */
    stop = (): void => {
        this._gen++;
        if (this._rafId !== null) {
            cancelAnimationFrame(this._rafId);
        }
        this._cleanup();
    };

    private _cleanup(): void {
        this._rafId = null;
        this._startTime = undefined;
        this._lastFrameT = 0;
        const resolve = this._resolve;
        this._resolve = null;
        resolve?.();
    }
}
