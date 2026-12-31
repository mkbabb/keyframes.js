/**
 * `engine/playback-state.ts` — the `PlaybackState` run-state STORE, carved off
 * `engine/play-lifecycle.ts` at S.B2 on the STATE↔BEHAVIOR cohesion seam (the
 * play machine's free functions live in `./play-lifecycle`; the state they mutate lives
 * HERE). A value.js-free leaf struct: it owns the standalone-play machine's OWN
 * run-state so the state has a SINGLE owner instead of being scattered as
 * privates the class re-published through a cast (R.W2 dissolved the
 * `PlaybackHost` privacy-inversion).
 *
 *   - `resolvePromise`   — the standalone-loop deferred resolver (`playRAF`
 *                          arms it, `resolvePlay` fires it).
 *   - `_playingPromise`  — the held in-flight play promise (`get finished`
 *                          exposes it; `play` arms it; the `finally` clears it).
 *   - `_waAnimations`    — the live WAAPI compositor animations during a WAAPI
 *                          delegation (one per target); cancelled on teardown.
 *   - `delegate`         — the compositor's clock and pause while a WAAPI
 *                          delegation runs (`playWAAPI` installs it).
 *   - `_boundFrame`      — the frame callback bound ONCE at construction, never
 *                          re-bound per loop (the per-loop-closure-free idiom).
 *   - `_interpOut`       — the ONE hoisted interp buffer the play loop reuses
 *                          every frame (zero-alloc steady state).
 *
 * ── S.B2 (C-15) — PlaybackState is the SOLE STORAGE for the run-state FSM.
 * The eight transition fields (`started`/`done`/`paused`/`reversed`/`iteration`/
 * `t`/`startTime`/`pausedTime`) fold OFF the `KeyframesAnimation` class body and
 * live HERE as the single backing store; the class exposes them as accessor
 * delegates over `this._playback.*` (so the FSM stays a public, externally-written
 * surface — `group/`, `sequence/`, `ingest/`, `waapi/`, the tests, and the demo's
 * `contractAnim.t =` writes all keep working through the accessors). The
 * engine-INTERNAL hot path reads/writes `anim._playback.*` DIRECTLY (one extra
 * monomorphic load — a shape cost, not an allocation; proof:standalone-zero-alloc
 * / proof:interp-fastprops stay green). `managed` is deliberately NOT here — it is
 * loop-OWNERSHIP, not run-state, and never resets in `settle`. The literal
 * single-WRITER hard fold (a public `seek(ms)` verb + MIGRATION) is a future
 * BREAKING wave (§8-3), out of S scope.
 */
/**
 * What a delegated play reads its state from: the compositor's own animations.
 * `playWAAPI` installs one for the life of a play; the transport verbs and the
 * run-state accessors go through it, so nothing has to run each frame to keep
 * the engine in step.
 */
export interface PlaybackDelegate {
    /** Milliseconds on the compositor's clock since the play began (delay included). */
    now(): number;
    /** Take the handles' own pause state (DevTools, `getAnimations()`) as the engine's. */
    sync(): void;
    /** Pause or play every handle. */
    hold(paused: boolean): void;
    /** Give the handles the engine's iteration count: it changed mid-play. */
    recount(): void;
    /** Read the state again and re-arm the next boundary: an option changed mid-play. */
    observe(): void;
}

export class PlaybackState {
    resolvePromise: ((value: void | PromiseLike<void>) => void) | null = null;
    _playingPromise: Promise<void> | null = null;
    _waAnimations: globalThis.Animation[] = [];
    delegate: PlaybackDelegate | null = null;
    readonly _boundFrame: (t: number) => boolean | Promise<boolean>;
    readonly _interpOut: Record<string, unknown> = {};

    // ── the run-state FSM (C-15 single-STORAGE; accessor-delegated on the class) ──
    startTime: number | undefined = undefined;
    /** KFA-181 — the NEXT iteration's start on the absolute clock, carried
     *  across a non-final wrap (`previous start + duration`) so the overshoot
     *  past the boundary is kept, never re-based at the next frame's clock.
     *  Any external `startTime` write (the class setter) clears it. */
    carriedStartTime: number | undefined = undefined;
    /** KFA-70 — the rAF clock of the tick that took a FRESH anchor, until the
     *  next rAF tick re-anchors the play to the first presented frame
     *  (`presentAnchor`). Any external `startTime` write clears it. */
    anchorTick: number | undefined = undefined;
    /** True from a delayed play's anchor until its clock reaches it: the CSS
     *  before-phase, whose end opens the active phase (`animationstart`). */
    startOwed: boolean = false;
    pausedTime: number = 0;
    t: number = 0;
    iteration: number = 0;
    started: boolean = false;
    done: boolean = false;
    reversed: boolean = false;
    paused: boolean = false;

    constructor(frameCb: (t: number) => boolean | Promise<boolean>) {
        this._boundFrame = frameCb;
    }
}
