# Changelog

<!-- CONVENTION: entries follow the 5.0.0 format — consumer-facing Breaking/Minor/Patch sections,
     no internal wave codes (Wn, Band X, Tranche Y). Keep planning language in docs/tranches/. -->

## Unreleased

### Patch Changes

- **A delegated hyphenated property moves.** `Element.animate()` reads a keyframe by attribute name, so `borderRadius` is a property and `border-radius` an unknown key. The keyframes were sent under their CSS names: a delegated `border-radius`, `stroke-dashoffset` (`DrawSVG` with a CSS easing) or `offset-distance` (`MotionPath`) stood still for the whole play and took its end value at the finish. They are now sent under the names the browser reads.
- **Colors run on the Web Animations API.** A color longhand (`color`, `background-color`, `fill`, `stroke`, …) in the default `oklab` space delegates like any other property: between two `oklab()` keyframes the browser mixes as the engine does, premultiplied, in Oklab. Other color spaces, colors inside a larger value or a custom property, and composited colors stay on the frame loop, as does an easing CSS cannot write. While such a play runs, the color is in the element's computed style and no longer in its inline style.
- **CSS text and easing curves are read once.** Animations made from the same text share what was read from it. A multi-segment animation places its extra keyframes from the easing alone, once per easing, and animations that move alike are handed one list. The keyframes sent are the same.

## 6.7.0

### Minor Changes (additive)

- **`SpringProgress.seat(value, velocity)`: take over a run without a stall.** A spring already follows a moving target: `play(onFrame)` owns the frame loop, and each `target` change re-seats the curve from the current position and velocity. `seat` re-seats it at a position and speed you give, toward the same target, for a run taken over from another driver or a run whose speed you change mid-flight. A playing spring keeps its loop, so its next frame steps on from the seat. `reset(value, velocity)` stops the loop and moves the target to `value`, and the frame that re-arms the loop paints the start, so a spring seated that way stood still for a frame at full speed. A spring at rest with a `play()` callback starts its loop from the seat; under an active reduced-motion query with `respectReducedMotion`, `seat` lands on the target, as a target change does.

- **`viewTransition` fades under reduced motion.** Under an active `prefers-reduced-motion: reduce` it changed the page in one frame. It now runs the native View Transition as a 160 ms cross-fade of the whole page, with nothing moving: for that transition no element keeps its `view-transition-name`, and the page's own `::view-transition-*` animations do not run. `backend` therefore reads `"view-transition"` there, where it read `"immediate"`. Without View Transitions, the `to` side of each `shared` pair fades in (`"flip"`); with no pairs the change is immediate, as it is without the preference. `respectReducedMotion: false` still runs the full transition.

### Patch Changes

- **An animation handed to the Web Animations API runs no frame loop.** The compositor drew it, but the engine still ran a callback on every frame to keep its events and state in step, so the main thread woke at display rate for as long as an endless animation played. The engine now reads the compositor's own clock: on a timer at each iteration boundary, and whenever `t`, `paused` or `playing()` is read. One frame callback runs per play, at the start: three endless fades on a blank page went from 360 frame callbacks a second to none, and from about 120 style recalculations a second to under one. `pause()` holds the compositor in the call rather than a frame later, a pause made in DevTools reads at once, and a change of the reduced-motion preference is taken when it happens.
- **A delegated play always closes whole.** The browser reports a finish before that frame's callbacks run, so the engine never saw its own last frame and `animationend` did not fire (Chromium, 8 plays of 8). The last boundaries are now crossed when the browser's animation finishes.
- **A delegated `reverse` or `alternate-reverse` play faces the right way the first time.** Its keyframes were sampled already reversed and then handed over with the direction as well, so the browser turned them round twice: the first play ran forwards, and a filled one came to rest at the wrong end. Later plays of the same animation were right. The keyframes are now always written first to last, for a play, a group and a native scroll timeline.
- **`setIterationCount` reaches a delegated play that is running.** Only the engine's count changed, so an endless play given a count never ended on the compositor and `play()` never resolved. The browser's animation now takes the count too; one the play has already passed ends it with the iteration that is running, as on the frame loop.
- **`stop()` from an `animationiteration` listener stops the play.** The next iteration still opened, so `animationstart` fired after the stop and `playing()` read `true`.
- **A disposed spring starts no loop.** A `target` write after `dispose()` on a `SpringProgress` that had a `play()` callback ran a frame loop that never ended.
- **CSS text is read by the grammar everywhere.** A few places read CSS by a prefix or a leading number. `iterationCount: "3abc"` is refused (it read as 3); `linear(` and `steps(` text that is not an easing gets no CSS twin, and an upper-case one gets its own; a `%` range offset is read whole (`4x%` read as 4 %); `if(style(--p: v))` compares the two values, so a colour matches however it is written; a live rule's quoted `animation` name links to its `@keyframes`; and a percentage against a keyword (`auto`) no longer reads as `NaN`.
- **Overdamped springs keep full precision near critical damping.** Above `dampingFraction` 1 the curve was summed from two large, nearly equal parts, so close to 1 it lost about half its digits: one rounding error above 1 (`1.0000000000000002`), `springKeyframes(...).at(t)`, `SpringProgress` and the keyframes read positions and speeds up to about 4e-9 of the motion's scale off the true curve, and `settleTime` sat up to about 1e-9 s off the critical spring's. The curve is now written so nothing cancels, with `Math.expm1` while the two parts are close. From one rounding error above 1 to `dampingFraction` 4, positions and speeds agree with an exact reference to a few rounding errors of the motion's scale, and `settleTime` one rounding error above 1 matches the critical spring's to within 1e-15 s. No curve moves by more than those few parts in a billion.
- **`RAFPlayback.drive`: one frame steps at most one 30 Hz frame.** Each frame stepped a driven stepper by the whole time since the frame before, so after a long task, or a hidden tab coming back, `SpringProgress.play()`, `SmoothProgress.play()` and a `Draggable` fling moved by the whole gap in one frame: a spring 500 ms from rest jumped to rest. The step is now held to 33.3 ms, with nothing carried from frame to frame. A page that paints at 30 Hz or faster keeps the wall clock; a lone long frame moves the motion 33.3 ms and delays the rest by what it overran. Timing changes only across a frame longer than 33.3 ms.

## 6.6.1

### Patch Changes

- **A spring a rounding error off critical damping samples and settles like a critical one.** The bound `springKeyframes` and `settleTime` read between samples grew without limit as `dampingFraction` neared 1 from either side, though the curve there is the critical curve. On 0 → 240 px at 900 px/s (`response` 0.4, `tolerance` 0.25), `dampingFraction` 1 took 22 keyframes, 1 − 1e-11 took 985, 1 − 1e-13 took 3 101, and one rounding error either side (`0.9999999999999999`, `1.0000000000000002`) threw after 10 000 keyframes; `settleTime` took about 10 s or more there. `durationToSpringOptions` hands out such springs (`bounce: 1e-16` is `dampingFraction` 0.9999999999999999). The bound now stays finite as `dampingFraction` nears 1 and tends to the critical bound, so each of those takes 22 keyframes and `settleTime` returns in well under a millisecond, with the same span and settle time as before. Elsewhere the bound is never looser than in 6.6.0: spans and settle times are unchanged, and keyframe counts move by a few only where the tighter bound lets a segment run longer (25 → 22 at 0.999 on the leg above).
- **The keyframe-cap error says what happened.** The `RangeError` past 10 000 keyframes read "tolerance … needs more than 10000 keyframes for this spring; loosen it.", which blamed the tolerance even where loosening it changed nothing. It now reads "this spring needs more than 10000 keyframes to stay within tolerance … over its … s span.", and the README and the JSDoc say when a spring needs that many: a tolerance very small beside the travel, or a spring that rings for many cycles.

## 6.6.0

### Minor Changes (additive)

- **`springKeyframes`: a spring as keyframes, to a tolerance you set.** `springKeyframes({ response, dampingFraction, initial, initialVelocity, target, tolerance })` returns keyframe `offsets` (in `[0, 1]`, strictly increasing) and `values` (from `initial` to exactly `target`), the `duration` they span in seconds, and `at(t)`, the spring's position and velocity at any time. Played linearly between frames (`element.animate()`'s default), the keyframes never stray from the true spring curve by more than `tolerance`, between frames as well as at them. They are placed adaptively, few where the curve is near-linear and many where it bends, so a looser tolerance gives fewer keyframes. The span is the spring's settle time for its rest envelope (`settleThreshold`, `velocitySettleThreshold`, absolute; the position band narrows to `tolerance / 2` when that is tighter). It takes the `SpringProgress` options and defaults, except `respectReducedMotion`, and reads the same closed form. To retarget a running spring, seed the next call from `at(t)`: position and velocity carry across the seam.
- **`Draggable` pass-through.** `passThrough: true` (on `drag`, `Draggable` and each axis of `drag2D`) writes the pointer's value straight through while the pointer is down: each move seats the spring at the pointer's value at rest and emits it, so there is no spring lag and no frame loop during the drag. The spring starts at release, from that value at the release speed, then snaps, bounds and flings as before. Past `bounds`, the held value is rubber-banded and the release leaves from it at its own (rubber-banded) speed. The release emission comes once the snap or bounds target is set, so `spring.target` read there is where the spring is headed. `velocityWindow` (already per `Draggable`) sets the release-speed window. Without the option, nothing changes.

### Patch Changes

- **Keyframe percents are written without float artifacts.** `serializeSelector`, and the emitters that write selectors with it, printed `0.07` as `7.000000000000001%` and `0.601` as `60.099999999999994%`. Percents and named-phase offsets (`entry 50%`) now round to ten decimal places before printing.
- **`RAFPlayback.drive`: a driven stepper's first painted frame is its start.** The first frame stepped a nominal 16.667 ms before any time had passed, so the stepper's first painted frame was already a sixtieth of a second into the motion, at any display rate. The first step is now 0 (the first frame paints the starting value), the clock runs from that frame, and each later step is the time between the frames that drew them. This changes the timing of `SpringProgress.play()` and `SmoothProgress.play()`: each frame lands 16.667 ms earlier on the curve than in 6.5.0, so the motion comes to rest about one 60 Hz frame later.
- **A pause at a fresh anchor is no longer read as an anchor stall.** An animation's first tick anchors its clock and waits for its first presented frame. A group paused at that tick and resumed later had the paused span counted twice, once as a long anchor frame and once by the resume, so the playhead ran negative by the span: the group stood still that long after resuming, then jumped back. A pause now ends the anchor's wait, and the paused span is removed once.
- **`AnimationGroup`: a reset after a reduced-motion play rewinds every channel.** Under `prefers-reduced-motion`, `play()` snaps each child to its final frame and settles, so no child reads as started, and `reset()` (and `stop()`, which calls it) rewound none of them: the final pose stayed on screen. The snap now marks the group, and `reset()` rewinds every child of a marked group. The type declarations gain the internal field `AnimationGroup._snappedToFinal`.

## 6.5.0

### Minor Changes (additive)

- **`settleTime`: the spring's own settle clock.** `settleTime({ response, dampingFraction })` returns the seconds until the spring comes to rest and stays there, so you can take a duration from the spring instead of a hand-tuned clock. It uses the same rest envelope as `SpringProgress` (`settleThreshold`, `velocitySettleThreshold`, both `1e-3` by default) and counts the last time the spring leaves it, so a ringing spring that passes through early is not cut short. Pass `velocitySettleThreshold: Infinity` for a position-only band, `initialVelocity` for a spring that is already moving. It reads the closed form and never steps, and finds an exit however brief. A spring that never settles (undamped, or damped past floating-point range) returns `Infinity`.
- **`maxDuration: "settle"`** on `springTimingFunction`, `springTimingLUT` and `springLinearStops` spans the curve over exactly `settleTime` of the same options (so `settleTime(options)` reads the span back), and the pinned end stop jumps by at most `settleThreshold`. A spring that never settles, or a zero span, throws a `RangeError`. The default span (`4 × response`) is unchanged.
- **Seeded spring curves.** `initialVelocity` on the same three functions starts the curve already moving (travel/s on the spring's clock), so a reversed glide picks up its running speed and bends round instead of turning a corner: the first `linear()` segment (and the first piece of `.fn`) leaves at the seed's speed to within 2 % at the default sample counts, from finer stops inside the first interval. Without it, or at 0, every curve is identical to 6.4.0.

## 6.4.0

### Minor Changes (additive)

- **Two more colour spaces to animate through.** keyframes.js now runs on `@mkbabb/value.js` 4.3.0, which treats `xyz-d50` and `display-p3-linear` as colour spaces of their own, so `colorSpace` (and `setColorSpace`) accepts both. Both are linear spaces, so a mix in `xyz-d50` lands on the same colour as one in `xyz`, and a mix in `display-p3-linear` on the same colour as one in `srgb-linear`; each is written back in the space you chose. A space value.js doesn't name is still refused with an `AnimationOptionError`.
- Consumers: `@mkbabb/value.js` moves from 4.2.0 to 4.3.0 (exact). Its parser now reads much more of the newer CSS drafts; its changelog lists the few results that change.

## 6.3.0

### Minor Changes (additive)

- **`serializeSelector` on the main entry.** A parsed keyframe selector → its CSS text (`50%`, `entry`, `entry 50%`), the same function the emitters use. It needs no value.js at runtime, so it is exported from `@mkbabb/keyframes.js` itself.
- **`bumpLayoutEpoch` on the engine.** `loadAnimationEngine()` (and `@mkbabb/keyframes.js/engine`) now return `bumpLayoutEpoch()`, which invalidates the resolver's cache of layout-dependent units (`cqw`, `%`, `vw`, …). The engine already does this on `window.resize`; call it when a container you own re-lays out without a viewport resize, so the next frame resolves fresh pixel values.

## 6.2.2

### Patch Changes

- **An ingest replaces the animation's frames.** A second `fromString`, `fromKeyframes` or `fromVars` on the same `CSSKeyframesAnimation` appended to the frames from the first call: re-ingesting the same text doubled them (3 → 6, with duplicated selectors and zero-length segments), and different text produced the union of both. Each ingest now starts from an empty frame set and yields only its own frames, with a custom `transform` kept on every frame. `addFrame` still appends.

## 6.2.1

### Patch Changes

- **A child's `delay` in an `AnimationGroup` is honoured.** `delay` was a wall-clock sleep inside the first frame, so a group waited on its longest child's delay before it painted or scheduled a frame (a staggered cohort sat still, then jumped), and a child that finished before its siblings was advanced again and replayed from 0 %. `delay` is now a phase on the driving clock: `advanceTo(t)` is synchronous, before the delay elapses the local time is negative and `fillMode` decides the before-phase (`backwards`/`both`: the 0% frame; otherwise nothing), and `animationstart` fires when the active phase begins. A finished group child holds its end until the group completes. `group.seek()` and `elapsedOf()` read the same phase. The stagger idiom the docs describe works as written: `stagger()` delays on the children of one group.
- **`garlandSway` rests at the neutral hang.** Its 0% and 100% frames are now the identity (it crosses the centre at 50% and rises 3 px at each ±2.5° extreme), so a stopped sway and the reduced-motion rest hang straight and centred. 6.2.0 rested at the arc's extreme, `rotateZ(-2.5deg)`.
- **Demo: the Daraksha skin paints her colours exactly.** The crayon die's per-face tonal step is a skin property (DESIGN.md §2); under Daraksha it is 0%, so every face paints her declared colour. Under reduced motion her die hangs straight. The unfurl is one `AnimationGroup` of staggered `unfurl` children.
- Consumers: `@mkbabb/value.js` does not depend on keyframes.js; no consumer change is needed.

## 6.2.0

### Minor Changes (additive)

- **`garlandSway` and `unfurl` presets.** `garlandSway` (loop) is a pendulum hung from above: a closed 4.2 s loop within ±2.5° that dips 3 px at each crossing; set the hinge with `transform-origin` above the subject (e.g. `50% -40%`). `unfurl` (enter) grows a subject from its base and turns it open, `scale(0.2) rotate(-24deg)` → identity with opacity 0 → 1, on CSS `spring(1 120 12 0)` (ζ ≈ 0.55: one gentle overshoot); set `transform-origin` at the base (e.g. `50% 100%`). Both are in `presets` and the `loop`/`enter` taxonomy.
- **`@mkbabb/value.js` 4.2.0.** The engine now depends on `@mkbabb/value.js@4.2.0` exact (was 4.1.0), so a consumer on value.js 4.2.0 bundles one copy of its grammar.

### Patch Changes

- **Demo: the cube's skins.** The cube's ppmycota toggle becomes a skin choice (Crayon, ppmycota, Daraksha) in the @mbabb menu; the Daraksha skin dresses the die in her register, unfurls its faces on choice and sways it like a garland.

## 6.1.0

### Minor Changes (additive)

- **`flip` / `flipShared` return a cancellable `FlipHandle`** (KF-4): the play promise plus `cancel()`; a re-target on an element in flight starts from its live interpolated rect, so an interrupt glides on with no snap and no queue. `FlipHandle` is exported.
- **`springTimingLUT` and `linearFromSamples`** (KF-3): the sampled LUT that `springTimingFunction` interpolates, for per-frame, many-mark and chart use, and the single `linear()` serializer for any sample table.

### Patch Changes

- **Spring snap on the release point finishes** (K-1): `SpringProgress`'s equal-target no-op now keys on the live velocity, so `reset(x, v≠0)` followed by `target = x` runs to rest and commits (a `Draggable` snap released on its snap point no longer stalls).
- **`splitText(el, { by: "word" })` keeps punctuation with its word** (KF-1): trailing marks join the word they touch and opening marks join the next word (`"Hello, world."` → `["Hello,", "world."]`; a hyphenated compound splits as `["re-", "split"]`).
- **`splitText` keeps existing semantic roles** (KF-2): headings and authored roles are never overwritten; a role is added only to a roleless `div` or `p`.
- **Demo and deploy residuals**: a store bucket seeded from a live animation keeps the authored `<time>` unit; the Pages deploy captures its rollback target; the demo gates pass each scene's at-rest surface, so scene navigation settles in well under a second.

## 6.0.0

### Major Changes (BREAKING)

- **Value 4 structural animation values.** Keyframes now consumes the exact,
  rootless `@mkbabb/value.js@4.0.0` subpath contract. Public keyframe and
  compilation declarations expose immutable CSS value and selector structures
  instead of the Value 3 `ValueUnit` boxes and parser diagnostics.
- **One timing-function authority.** The engine no longer exports
  `getTimingFunction`; timing syntax and named easing resolution are owned by
  Value 4, while Keyframes keeps only its animation-specific normalization.
- **One authored interpolation model.** The legacy flattened-value and
  plain-projection carriers are removed. Compilation, JavaScript sampling,
  composition, and WAAPI emission share Keyframes' structural interpolation
  slots, preserving authored object shape without aliases or compatibility
  paths.
- **`printWidth` removed from compile options.** `printWidth` is no longer
  accepted on `CompileOptions`, `ViewTransitionCompileOptions`, or
  `EntryCompileOptions`. Keyframes emits deterministic library CSS; presentation
  formatting belongs to the consuming application. See `docs/MIGRATION-6.0.0.md`.
- **`BlendMode` type and the `"weighted"` operation removed.** The public
  `BlendMode` type keyword, `AnimationLayerConfig.blendMode`, and the `"weighted"`
  composite operation are removed. The weight-scalar blend surface
  (`AnimationLayerConfig.weight`, `weightSpring`, and the `weight-blend` refusal)
  is unchanged and remains a live feature. See `docs/MIGRATION-6.0.0.md`.

### Dependency Changes

- `@mkbabb/value.js` is pinned exactly to `4.0.0` for the coordinated release
  boundary.
- The producer tag has no Glass dependency. The later demo-consumer commit
  restores its development-only edge from the immutable Glass 7 registry cut.

## 5.3.5

### Patch Changes

- **Glass UI 6 compatibility.** The optional `@mkbabb/glass-ui` edge now resolves exactly to 6.0.0. The Keyframes library surface is unchanged.
- **Tailwind demo scan.** Reworded an inline-style comment so Tailwind does not mistake its prose for an arbitrary-value utility.

## 5.2.0

### Minor Changes (additive)

- **Plain values at the custom-`transform` seam.** A custom `transform` function ("animate any object") now receives plain, authored-shaped values — numbers where you authored numbers, strings where units/colors demand them — fixing the regression under `@mkbabb/value.js` 2.x where internal `ValueUnit`-boxed leaves leaked through to consumers (a second writer concatenating onto a boxed value could produce `NaN` frames). Both the per-animation path and the `AnimationGroup` compositor path deliver the same plain shape; the hot path remains allocation-free.
- **`fromMorphSVG` renders at rest.** The `from` shape is now written to the target's SVG `d` attribute at construction, so a morph target paints correctly before any frame is written — the at-rest render no longer depends on a live engine write. The per-frame CSS `d:` channel still takes over while a frame is in flight.
- **Dependency floor: `@mkbabb/value.js` ^3.1.0.** The consumed parsing/geometry surface is unchanged; the bump clears the nested self-dependency install present in 2.x.

### Demo

- The demo was rebuilt end-to-end against a live design review: an honest per-scene control facility (Controls/Keyframes/Timeline derive from real, painting animations), an easing specimen gallery, a per-character hero, one violet accent authority, glass-ui dock/drawer/easing-picker consumption, and measured true-rest/idle performance. Demo-only — no library surface is affected.

## 5.1.0

### Minor Changes (additive)

- **New `@mkbabb/keyframes.js/engine` subpath.** A static import home for the heavy engine surface — `import { CSSKeyframesAnimation, AnimationGroup, MotionPath, DrawSVG, MorphSVG, presets, compileToCSS, validate, … } from "@mkbabb/keyframes.js/engine"` resolves the FULL set (39 keys) that `await loadAnimationEngine()` returns, without the dynamic-import round-trip. The `.` barrel's public surface is UNCHANGED (the LIGHT static exports + the `loadAnimationEngine()` boundary are intact) — this is purely additive. The library's internal layout was reorganized into zoned directories; all barrel import paths are preserved.

### Removals

- **`animate()` removed.** The single-call `animate()` front door is no longer exported. Use the idiomatic surface instead: `import { CSSKeyframesAnimation } from "@mkbabb/keyframes.js/engine"` (or `await loadAnimationEngine()`) and construct directly — `new CSSKeyframesAnimation(opts).fromString(css)`.
- **Granular load accessors collapsed.** The separate `loadEngine` / `loadCompiler` / `loadIngest` accessors are removed in favor of the single `loadAnimationEngine()` (with `warmEngine()` for prefetch). These are the supported dynamic-surface accessors.

## 5.0.0

### Major Changes (BREAKING)

- **Dropped the `@deprecated` PKG-3 aliases.** `Animation`, `ScrollTimeline`, and `ScrollTimelineOptions` no longer export — use the canonical names `KeyframesAnimation`, `KeyframesScrollTimeline`, `KeyframesScrollTimelineOptions`. See [`docs/MIGRATION-5.0.0.md`](./docs/MIGRATION-5.0.0.md) for the full old→new map. The platform globals (`globalThis.Animation` / `globalThis.ScrollTimeline`) are untouched.

### Minor Changes (additive — the Tranche Q payload, riding the major)

- **emerging-CSS Phase-2**: element-aware `if(style(--p))` / `sibling-index()` / `sibling-count()` resolution, plus **`@function` call-inlining** (`--ident(args)`), consuming `@mkbabb/value.js@^1.2.0`'s dashed-call parse + `coerceToSyntax`.
- **Engine perf**: the Structure-of-Arrays Float64 fold extended to single-animation `processFrame` (bit-identical); WAAPI **curvature-adaptive** sub-segment densify (chord-error ≤ the prior fixed sampler on every corpus curve).
- **Demo fleet**: a reusable **`DemoControlPoint`** direct-manipulation primitive over the LIGHT `drag2D` export; the easing curve-editor dogfoods it; a mobile scroll-snap N-Stage carousel with typed View-Transitions; the **MorphSVG** demo scene over the shipped `fromMorphSVG` (the on-DOM render contract + orient-along-path); amiga `decay()` telemetry.
- **Correctness**: the named-selector NaN-frame proper cure (attach-time deferred-resolution + a play-time `NAMED_SELECTOR_NO_TIMELINE` guard — never a parse-throw; the opaque-ingest round-trip holds); a grammar-fuzz fast-check harness + a kf-vs-browser differential oracle.
- **Internal / no-legacy**: `engine.ts` split (the standalone-play lifecycle lifted into `engine-playback.ts`); the `group.ts` SoA fold extracted into `group-soa.ts`; the WAAPI densify into `waapi-densify.ts`; the math leaves externalized onto `@mkbabb/value.js/math` (kf duplicates deleted); the function-name WeakMap ceremony retired onto value.js's `ValueUnit.fnName`.
- **Dependency**: pins `@mkbabb/value.js@^1.2.0`; the `@mkbabb/parse-that` production dependency stays removed (the acyclic spine — kf consumes value.js's `parseCSSSubValue`).

## 4.3.0

### Minor Changes

Tranche K — THE PRODUCT-TRUTH + ROUND-TRIP-FRONTIER tranche, two bands under one
discipline. An additive, non-breaking minor: no export removed, no signature broken.

**Band I — the repair** (closed on the user's TASTE verdict). The cold hero
rainbow-play now STARTS the engine on the first gesture (the P0 cured at the adapter
seam); the liveness oracle reads the engine's own write channel, never the idle bob.
glass-ui re-pinned `~3.11.2 → ~3.13.0 → ~4.0.0` (the dock cured at the source: the
collapsed pill is a perfect circle, the hover-flash gone — adopted, never patched).
value.js re-pinned `^0.11.2 → ^0.12.0 → ^0.13.0`. ONE display-voice authority (the
dock joined at the root, proven by a computed-font census). The dock anchoring became
a DERIVED grid that clusters on a cinema display and a phone alike. The panes re-cut:
the spring made a real keyframes editor, the stepping slider cured at root, the
motion-color unified to the red-dashed, the FourierField removed.

**Band II — the CSS-@keyframes round-trip made TOTAL** (the new public surface, HEAVY
via `loadAnimationEngine()` unless noted):
- **The fidelity floor** — the engine now HONORS the `animation-composition` operator
  (add / accumulate on rAF, composite on WAAPI) it had been silently dropping; a
  `ResolvedKeyframes.diagnostics` channel.
- **Ingest** — `fromStyleSheets` / `fromLiveAnimations` / `resolveLiveKeyframes` /
  `adoptRunning`: read the live web's own CSS (walk the CSSOM, adopt a running native
  animation mid-flight by `currentTime` handoff), replay-pixel-equal or refused with a
  named reason.
- **Scroll-as-CSS** — `parseScrollCSS` / `roundTripScrollCSS` / `createScrollScene` /
  `pinCSS` / `dispatchScrollBackend`: parse + round-trip the `animation-timeline`
  grammar (via value.js 0.13.0) and dispatch native ScrollTimeline or the kf JS driver.
- **Compile** — `compileToCSS`: the parser run BACKWARD — an `AnimationGroup` /
  `Sequence` → zero-runtime CSS (`@keyframes` + longhands + `linear()` springs +
  `animation-composition` layering), oklab-densified (ΔE-OK to floating-point
  precision), with a typed four-refusal ineligibility surface.
- **Physics** — `reseatToSpring` / `probeVelocity` / `reducedMotionScale` (LIGHT):
  spring-driven layer blend weight, velocity-continuous interruption of a parsed-CSS
  animation, WCAG-2.3.3 intensity-scaled reduced motion.
- **Externalize** — `llms.txt` (the agent surface), the sibling `@mkbabb/keyframes-vue`
  adapter, the public color-fidelity conformance harness.

The moat: the authoring object IS CSS, so the round-trip is the parser run both ways
over the same data model — proven faithful both ways by replay-equality or an honest
refusal. value.js 0.13.0 (the dispatched `sampleColorRamp` + scroll-timeline grammar)
ships in lockstep; the constellation acyclic spine holds.

## 4.2.0

### Minor Changes

Tranche J — THE PUBLISHED SURFACE: the honest minor. npm has been frozen at `4.1.0`
while the library's public API out-ran it by a **full orchestration tier** accreted
across four tranches (E → F → G → I) and never published. This release names that
surface export-by-export, ships the two bugfix patches the pending `tranche-h`/
`tranche-i` changesets carried (CONSUMED into this minor — deleted in the same motion,
not stacked `4.1.0 → 4.1.1 → 4.1.2 → 4.2.0`), and installs the publish-boundary gate
(`proof:published-surface`) that makes the tarball == exports == README agreement
machine-checkable.

**The new public surface (additive — the reason this is a `minor`).**

The LIGHT static tier (value.js-free named exports; importing only these pulls zero
`@mkbabb/value.js` into the consumer graph):

- **`SpringProgress`** — closed-form spring-physics progress tracker (the engine under
  `drag`/`decay`).
- **`springLinearStops`** — spring → CSS `linear()` stops string.
- **`springTimingFunction`** — spring → typed `Easing` (`{ fn, css }` — one curve, two
  forms).
- **`RAFPlayback`** — THE managed, bind-proof rAF driver (`play`/`drive`/`loop`); no
  other module owns a rAF handle.
- **`stagger`** — pure construction-time per-index delay generator.
- **`flip` / `flipShared`** — FLIP (First-Last-Invert-Play) composition over
  `ElementMorph`.
- **`drag` / `Draggable`** — pointer-capture drag/fling input layer over
  `SpringProgress`; release velocity re-seats the closed-form spring.
- **`decay` / `decayRest`** — closed-form frictional glide
  `x(t) = x0 + (v0/k)(1 − e^(−kt))` + its projected resting point.
- **`Sequence`** — the master-playhead TEMPORAL orchestrator (GSAP-Timeline-class
  sequencing beside `AnimationGroup`'s spatial blending).
- **`createNativeTimeline`**, **`resolveEasing`** / **`toEasing`** (the async easing
  factory + normalizer), **`AnimationOptionError`** / **`UnknownEasingError`** (the
  typed fail-explicit errors).

**The `loadAnimationEngine()` dynamic boundary** — the documented front door to the
HEAVY tier (`Animation`, `CSSKeyframesAnimation`, `AnimationGroup`, `getAnimationId`,
`getTimingFunction`, `resolveKeyframes`, `presets`, the option constants) and the new
HEAVY front doors:

- **`animate`** — single-call dispatch on input shape (CSS string / keyframe map /
  vars array / MotionPath spec) + auto-target + auto-play.
- **`MotionPath` / `fromMotionPath`** — CSS-native `offset-distance` sweep over an
  author `offset-path`.
- **`DrawSVG` / `fromDrawSVG`** — stroke-dashoffset line drawing over ONE
  `getTotalLength()` read.

**The bugfixes (consumed from the two pending patch changesets).**

- From `tranche-h`: `frame-compiler.ts` gains a fail-explicit belt at the compile seam —
  a blank/whitespace keyframe selector now throws the typed, already-public
  `AnimationOptionError` naming the malformed selector instead of value.js's cryptic
  `Parse error at offset 0`.
- From `tranche-i`: `format.ts` serializes from the declared template (`parsedVars[i]`),
  not the live DOM-resolving sample; `group.ts` defaults the compositor `transform` to a
  typed no-op (a childless group no longer composites an empty value set); and the
  **`@mkbabb/value.js` floor advances `^0.11.1` → `^0.11.2`** (the published empty-input
  contract: `parseCSSValueUnit("")` returns `ValueUnit(0)`, never throws). The floor
  advance is a contractual tightening protecting consumers who pin value.js themselves —
  advertising it as `minor` is the honest signal.

**Packaging honesty (the same boundary, same motion).** `dist/_redirects` (a CF-Pages
routing relic) no longer rides the tarball (`publicDir: false` at the library seam); the
spurious `vue ^3.5.0` peerDependency is DELETED — the shipped library is Vue-free
(`vue` remains a devDependency of the demo only); `proof:published-surface` +
`proof:readme-runs` gate the tarball contents, the taught/manifested export roster, the
README snippets EXECUTING against the built dist, the `AnimationEngine` interface ≡
runtime parity, and peer-dep honesty.

**Version owner: Mike Babb (`mike@babb.dev`).** The version cut (`changeset version`) →
tag → `release.yml` → `npm publish --provenance` leg is **user-domain, confirm-first at
J.WZ**; this changeset is the wave's deliverable, not the registry mutation.

## 4.1.0

### Minor Changes

- ae07e28: Tranche G — the published F sibling-wins CONSUMED on the re-pin spine; two narrow
  additive engine surfaces; the post-F idiom-drift swept; the gated decisions taken.

    **The spine — the dep RE-PIN (the headline, 8 audit lanes converged).** kf 4.0.0
    shipped consuming STALE siblings (`value.js ^0.10.0`, `parse-that ^0.8.2`, a
    `glass-ui file:../glass-ui` LINK) while the published `0.11.x` / `0.9.0` / `3.3.0`
    carried the F hand-off wins kf DROVE but never consumed — the −94% computed-endpoint
    memo, the color-channel plan, the dispatch LUT, the C5 length-unit correctness, the
    parse-that soundness. The whole F.W6 architecture was load-bearing on "kf consumes it
    on re-pin"; the re-pin never happened. G lands it through the single
    `lerpValue → iv._lerp` seam (`engine.ts:731`) with ZERO library source edit, gated by
    a new `proof:deps-current` (installed ≥ floor; no `file:`/`link:`/`git:` protocol;
    parse-that realm convergence surfaced fail-explicit) + a `proof:repin-witness` proving
    the computed endpoint resolves O(frames)→O(1) on kf's path. The re-pin consumed
    `value.js 0.11.1` — the fixed sibling that dropped a broken `development` export
    condition `0.11.0` shipped (it broke every Vite consumer in dev/test; the upstream fix
    keyframes drove).

    **New public API (additive — the minor).**
    - `fromDrawSVG(target, opts?)` + the `DrawSVG` factory — a CSS-native SVG
      line-drawing animation: one `getTotalLength()` read, `stroke-dasharray = L`,
      `stroke-dashoffset` swept `L → 0`, WAAPI-eligible, zero value.js dependency
      (mirrors `motion-path.ts`). `from`/`to` take a percent string or a 0..1 fraction
      (fail-explicit on a number outside `[0, 1]`).
    - `get finished()` on `Animation` / `CSSKeyframesAnimation` / `AnimationGroup` /
      `Sequence` — the genre's idiomatic "await this animation" front door over the play
      promise the engine already holds (resolves once at end; pre-resolved when settled).
    - `Animation.adoptCompiled(source)` — a first-class verb for adopting another
      animation's compiled state atomically (re-binds the live-options reference,
      recomputes the stable key-set); the `compiler` field tightens to read-only. The
      demo's three-field cross-boundary reach-in collapses to one call.

    **Correctness.** The dead `add`/`weighted` blend leaf is fixed (the guard tested a
    bare `ValueUnit` but the leaf is a `ValueUnit[]` — both modes silently collapsed to
    `replace`; now an element-wise in-place blend, zero-alloc intact). `serializeEasing`
    throws fail-explicit on a custom-closure easing with no CSS twin instead of silently
    emitting `"linear"` and losing the curve.

    **Demo + housekeeping (non-breaking).** D.W5 closed — the dock leverages the published
    glass-ui 3.3.0 (`TopDock → ChromeDock`, the pass-through barrel deleted, the
    `:always-expanded` occlusion mask removed, occlusion-free without the crutch); the
    post-F scene idiom-drift swept (`.status-badge`/`.code-token`/`.progress-ball` promoted
    to the one idiom layer); a HIGH rAF-leak fixed (scene preview loops wired to a dead
    `<KeepAlive>`-only hook now stop on swap); the orbital container collapsed to a native
    `rotate3d` output (two-way v-model preserved); the Discrete route, hero LCP word-spacing
    and a duplicate Play aria-label fixed; the lone outlier store brought into the singleton
    idiom; the library line-ceiling gated DECISION taken (not a reflexive split). The test
    suite gained the interpolate-anything / color-fidelity / computed-resolution / round-trip
    corpora; the CI a workflow-hygiene gate + 12 new `proof:*` gates.

    Version owner: Mike Babb.

## 4.0.0

### Major Changes

- d51d03a: Tranche C — the close made honest, the design system made true, the engine dogfooded.

    This release ships alongside the Tranche B engine transposition (the
    `tranche-b-3-1-0` changeset, cut but never published — folded here so one
    provenance-signed publish ships both). C's published-library surface is the
    engine residuals; the design-system + dogfood + integrity work (W1–W3) lands in
    the demo + CI gates and does not change the published API.

    **The engine unification, completed to its edges (W4).**
    - **One generation-guarded loop core.** `play`/`drive`/`loop` fold into a single
      `_run` frame-scheduler; `drive` inherits the `_gen` restart guard `loop` had,
      so a `stop()`+restart mid-frame can no longer spawn a second rAF chain (the
      unguarded double-schedule class is now structurally impossible).
    - **One canonical step: `tickDt(dt: ms): number` on every stepper.** The
      frame-dependent no-arg `SmoothProgress.tick()` is removed and the
      seconds-taking `SpringProgress.tick(seconds)` is demoted to a private
      internal — no public stepper method takes seconds or means four different
      things. `Tickable.tickDt` is typed `: number` (was `: void`). **Breaking:** if
      you stepped `SmoothProgress`/`SpringProgress` manually, call `tickDt(ms)`.
    - **Fail-explicit option contract is now total.** `setColorSpace` /
      `setHueMethod` join the `parseOption` seam — a malformed PRESENT value throws
      `AnimationOptionError` (genuine omission still defaults), closing the last two
      setters that silently accepted invalid input. **Breaking** for callers that
      relied on an invalid value being silently accepted (e.g. `colorSpace: "srgb"`
      — value.js's sRGB-family space is `"rgb"`).
    - **The default easing's compositor path: verified, then withheld.** A single
      `cubic-bezier()` cannot faithfully reproduce the piecewise Penner
      `easeInOutCubic` (proven: the best symmetric fit floors at ~0.0208 drift,
      above the 1e-2 no-visible-drift tolerance), so the default carries no `.css`
      twin and stays rAF-only — faithful by omission. A standing test reds if a
      faithful twin is ever found or an unfaithful one shipped.
    - **`Timeline._advance` deduplicated** to one `setTarget` + one branch.

    **The boundary + release gates hardened.** `proof:boundary` closes its residual
    false-negative classes (a live bare side-effect import, a `@mkbabb/value.js/...`
    subpath specifier, a direct `export const` light export now each redden the
    gate); `rolldown` is declared as the gate's load-bearing dependency; the CI demo
    gate pins the glass-ui sibling to a tag (no moving-HEAD reproducibility hole).

    SemVer note: the tier is **major** because the combined B+C release changes
    behavior visible to a 3.0.0 consumer (fail-explicit setters throw where 3.0.0
    silently accepted; the canonical `tickDt` step). If the team treats the
    unpublished B 3.1.0 light-engine surface as the baseline (those steppers were
    never published), the change is additive — the publish owner finalizes the tier
    at `changeset version`.

- 8ff893f: Tranche D — the demo refined, the engine transposed to its gestalt, the deferrals terminated.

    This release ships alongside the stacked **Tranche B (`tranche-b-3-1-0`) + Tranche C
    (`tranche-c`)** changesets — both cut, never published — folded here so one
    provenance-signed publish ships the whole B+C+D engine transposition. D's
    published-library surface is the **engine transposition (W4)**; the demo refinement
    (W1 decomposition · W2 design-language localization · W3 brittleness hardening) lands
    in the demo + CI gates and does not change the published API.

    **The version owner** for the combined B+C+D publish is **Mike Babb** (`mike@babb.dev`),
    who finalizes the SemVer tier and drives `changeset version` → tag → `release.yml`.
    The publish leg is **user-domain, confirm-first** — identical to A/B/C.

    **The engine transposed to its gestalt (W4).** A `major` because the renames are
    intentional and unaliased — a removed name is removed, not shimmed (no-legacy).
    - **`tick(t)` → `advanceTo(t)` at the driver layer.** `Animation.tick(absoluteClock)`
      and `AnimationGroup.tick(absoluteClock)` — the absolute-rAF-clock advance — are
      renamed to `advanceTo(t)`, so `tick` now means exactly one thing across the engine
      (the `tickDt(dt)` stepper surface C canonicalized). `advanceTo(t)` reads as what it
      does. No compat alias.
    - **`AnimationGroup.pause` is honest.** The method that secretly toggled (pause when
      playing, resume when paused) splits into idempotent `pause()` / `resume()` + an
      explicit `toggle()`; `Animation` gains the same `toggle()` and its `pause(draw)`
      toggle-branch + `draw` parameter are retired. A method named `pause` pauses.
    - **The `Animation` god-object split at the `FrameCompiler` seam.** The ~1019-line
      class is decomposed: a standalone, run-state-free `FrameCompiler` owns the
      template→sampled-frames pipeline (`addFrame`/`parse`/reconcile/compile), unit-testable
      without a clock; `Animation` retains the playback state-machine and composes one.
      The public barrel is **byte-stable** — `Animation`/`CSSKeyframesAnimation`/
      `AnimationGroup`/`getAnimationId` and every property the group reads
      (`frames`/`templateFrames`/`interpFrames`/`options`/`t`/`done`) are unchanged
      (delegated where the data now lives).
    - **The `AnimationGroup` compositor allocates zero bytes/frame.** The per-frame
      `groupedValues` object literal and the per-layer `filteredValues`
      `Object.fromEntries` are gone — a hoisted instance buffer (cleared in place) + an
      inlined property-whitelist key-skip. The headline group path now honors the
      zero-alloc discipline the class's `_entries`/`interpFrames` buffers were built for.
    - **Retirements (no-legacy).** The deprecated value.js path-compat re-exports
      (`lerpColorValue`/`lerpComputedValue`/`lerpNumericValue`/`lerpValue` from
      `animation/utils`, `formatCSS` from `animation/format`) are **deleted** — import
      from `@mkbabb/value.js` directly. `internal/leaves.ts`'s `| any` widening is
      tightened to the precise opaque-handle union. The reduced-motion `_snapSettled`
      snap is symmetric across both steppers (smooth now stops its loop, as spring did).

    A computed-unit "changed-keys write" optimization (D-3) was **measured and withheld**
    — the keyframes-local benefit is ~0 on the interpolation hot path (every animating
    key changes every frame; only held constants are cache-skippable) and the real
    re-serialization cost lives in value.js, outside this package. The measurement is
    recorded (`test/d3-changed-keys.measure.test.ts`) rather than a speculative
    optimization shipped.

    New standing CI gates: `proof:engine` (tick-canon · FrameCompiler seam · pause-honest
    · snap-symmetry · no-legacy) and `proof:zero-alloc` (the compositor allocation probe).

### Minor Changes

- be02978: Tranche B — the engine's debt transposed, the demo made true.

    **Engine (gestalt transposition, net-deletion).** A typed `Easing`
    (`{ fn, css? }`) replaces the former Symbol-on-a-closure side channels;
    `resolveEasing(name)` (async, fail-explicit) + `toEasing` replace the
    `EasingResolvable` resolver — the light engines accept a callable
    `TimingFunction` or a typed `Easing` only (a string name throws
    `AnimationOptionError`; resolve it up front). One `RAFPlayback` driver
    (`play`/`drive`/`loop`) owns every rAF loop; one `withReducedMotion` gate
    drives every reduced-motion snap; one explicit rest-position/fill contract
    (`settle()` pure teardown, `reset()` explicit rewind, `restPosition` from
    `fillMode`). Option setters are fail-explicit: a malformed PRESENT value
    throws a typed `AnimationOptionError` (genuine omission still defaults).
    WAAPI delegation is restored (the prior renderer check was bind-broken) and
    made faithful: it delegates only when the easing has a CSS twin, and
    `stop()`/`reset()` cancel the compositor animation. New exports: `Easing`,
    `resolveEasing`, `toEasing`, `AnimationOptionError`, `UnknownEasingError`,
    `RAFPlaybackOptions`, `Tickable`. `getTimingFunction` now resolves CSS
    `steps()`/`step-start`/`step-end` (Easing Level 1 complete).

    **Boundary gate widened.** `proof:boundary` now proves every light barrel
    export (not just `SpringProgress`), the heavy engine's dynamic boundary,
    and the absence of dormant static value.js specifiers.

    **Demo + CI** (not part of the published library): the production demo
    build is repaired (it was shipping blank), the four blank scenes render,
    the cube is no longer clipped, and CI gains demo-paint (inv γ) + occlusion
    (inv δ) gates.

- fe9b120: Tranche E — the demo elevated to the modern-web standard the engine already held, the
  engine's correctness gaps closed, and the orchestration tier shipped.

    This release ships atop the stacked **Tranche B (`tranche-b-3-1-0`) + Tranche C
    (`tranche-c`) + Tranche D (`tranche-d`)** changesets — all cut, never published —
    folded so one provenance-signed publish ships the whole B+C+D+E provenance (the
    combined SemVer tier is **major**, driven by C/D; E's own contribution is a
    non-breaking **minor**).

    **E's published-library surface:**
    - **New public API (additive, the orchestration tier — E.W10):** `stagger`,
      `flip`/`flipShared`, `drag`/`Draggable` + `decay`/`decayRest`, the `Sequence`
      temporal orchestrator (named to not shadow the published `Timeline`),
      `SpringProgress.fromDuration({ duration | visualDuration, bounce })`, and the
      single-call `animate(target, input, opts?)` front door. The light helpers carry
      zero static value.js edge (`proof:boundary` holds); `animate` rides
      `loadAnimationEngine`.
    - **Modern-platform adoption (E.W9, feature-detected):** `@property` registration via
      `CSS.registerProperty`, live `prefers-reduced-motion` observation
      (`onReducedMotionChange`), dense WAAPI sub-segment sampling, and an ADDITIVE native
      `ScrollTimeline`/`ViewTimeline` bridge (`createNativeTimeline` /
      `attachNativeScrollTimeline`) — the JS sampler stays as the proven fallback (the
      native-replace ARCH-kill holds).
    - **Engine correctness (E.W7, test-locked):** `setColorSpace`/`setHueMethod` re-derive
      compiled color carriers; `createFrame` seeks the correct (template) index space;
      the WAAPI guard rejects the layout-dependent unit set; a finite delegated WAAPI play
      commits-then-cancels (zero residual filling animations); `getTimingFunction` reads
      back `linear()` to its true curve. Plus standalone zero-alloc playback (E.W7) and a
      deterministic content-derived `frameId` (E.W8).

    The **demo** (E.W1 encapsulation r2 · E.W2 the vueuse listener gestalt · E.W3 styling
    r2 · E.W4 perf + modern-web · E.W11 View-Transitions/a11y/first-paint) lands in the
    demo + CI gates and does not change the published API. E.W5 is BOOK-only (a doc note).

    **The version owner** for the combined B+C+D+E publish is **Mike Babb**
    (`mike@babb.dev`), who finalizes the SemVer tier and drives `changeset version` → tag →
    `release.yml`. The publish leg stays user-domain, confirm-first.

- c901cfb: Tranche F — the single largest measured per-frame win landed, the parsing
  consumption-seam made whole, the orchestration tier finished + dogfooded, and the
  verification seam closed. F is net-new and NARROW: ~90% of the post-E stack is
  ALREADY-SOTA and left untouched.

    This release ships atop the stacked **Tranche B (`tranche-b-3-1-0`) + Tranche C
    (`tranche-c`) + Tranche D (`tranche-d`) + Tranche E (`tranche-e`)** changesets —
    all cut, never published — so one provenance-signed publish ships the whole
    B+C+D+E+F provenance (the combined SemVer tier is **major**, driven by C/D; F's own
    contribution is a non-breaking **minor**).

    **F's published-library surface:**
    - **New public API (additive):** `MotionPath` / `fromMotionPath` (F.W12 — CSS-native
      motion along an author `offset-path`, animating `offset-distance` on the
      compositor thread, zero value.js dependency; rides `loadAnimationEngine`); the
      completed `Sequence` transport (F.W9 — `pause`/`resume`/`reverse`/`timeScale`/
      `progress`/`repeat`/`yoyo` via scalar-field arithmetic over the existing `seek`,
      C⁰-continuous and seek↔play pixel-identical); the preset library reachable on the
      heavy surface (F.W11 — `(await loadAnimationEngine()).presets.fadeIn(…)`);
      `animate({ path })` front-door dispatch (F.W12 S2).
    - **Engine perf (F.W4, isomorphic / pixel-identical):** the per-frame interpolation
      buffers are cleared with a stable-key null-fill instead of a `delete`-loop, so the
      reused `out`/`_grouped`/`entry.values` buffers stay in V8 fast-properties mode
      (`%HasFastProperties === true`) — threaded-buffer playback ~3.0× (K=2) / 2.8× (K=12)
      faster; a single-active-frame alias returns `flatVars` directly on the no-buffer
      path. The `drive` loop-core reschedules synchronously (F.W5 — no per-frame
      microtask hop for `SmoothProgress`/`SpringProgress`/`Draggable`).
    - **Parsing correctness (F.W7/F.W8, strictly-more-correct, byte-stable for the common
      case):** per-keyframe `animation-timing-function` now round-trips on
      re-serialize (it was read but silently dropped — a CSS-Animations-L1 violation),
      including the engine's own spring `linear()`; `animation-composition` is captured;
      a sibling style rule's `animation` shorthand is applied as the option base
      (constructor-explicit overriding); the bare-keyframes detection decides on the
      parsed AST (a leading `/* @keyframes */` comment no longer defeats it).
    - **Cohesion (F.W11, byte-identical):** the 4× open-coded clamp converged onto
      `internal/leaves.clamp`; `group.ts`'s `lerp` retargeted to value.js (the light leaf's
      consumer set is purely light again).

    The **demo** (F.W10 dogfood · F.W13 `text-wrap: pretty` · F.W14 undo/redo · F.W15
    a11y + shortcut discovery · F.W16 the rail/ball idiom + hero a11y) and the
    **verification seam** (F.W1 the benches fixed + the missing ones authored, F.W2 every
    `proof:*` gate wired into CI, F.W3 `proof:orchestration` + the public-API tests) land
    in the demo + CI gates and do not change the published API.

    The computed-unit endpoint cache (F.W6) and the parser hardenings ship in the
    companion **value.js** and **parse-that** hand-offs (kf consumes them unchanged
    through the `lerpValue → iv._lerp` seam on re-pin).

    **The version owner** for the combined B+C+D+E+F publish is **Mike Babb**
    (`mike@babb.dev`), who finalizes the SemVer tier and drives `changeset version` → tag
    → `release.yml`. The publish leg stays user-domain, confirm-first.

## 3.0.0

### Major Changes

- d84faf5: Tranche A — the value.js boundary hardened, the release CI runnable, and the engine on its own modern-web baseline.

    **Boundary, gated (not asserted).** A `proof:boundary` CI gate builds a spring-only entry and fails the build if any light module reintroduces a static `@mkbabb/value.js` edge — the KF-B1 light/heavy split is now proven by construction, not a CHANGELOG sentence. `"sideEffects": false` and the `loadAnimationEngine()` dynamic boundary are unchanged.

    **Boundary ergonomics.** String easing _names_ now resolve through one shared `EasingResolvable` contract: resolution is kicked off eagerly at construction, so a named curve lands by the first frame instead of silently interpolating linearly until `await .ready()`. A residual same-tick synchronous `.at()`/`tick()` before resolution emits a one-time dev-only warning (stripped from the published bundle). `RAFPlayback` is exported and owns the shared reduced-motion snap gate.

    **Reduced motion, everywhere.** `prefers-reduced-motion: reduce` is honored on the heavy path now, not just the light interpolators. Opt in with `respectReducedMotion: true` on `Animation`/`CSSKeyframesAnimation` (snaps `play()` to the final frame in a single paint) and on `NumericAnimation`/`ElementMorph` (via the exported `RAFPlayback` gate); set `group.respectReducedMotion = true` on an `AnimationGroup`. SSR-safe no-op off-DOM.

    **INP.** `AnimationGroup.tick()` yields to the main thread (`scheduler.yield()` with a `MessageChannel` fallback) between child batches for large groups, so a big per-frame composite no longer runs as one long task.

    **WAAPI springs.** A spring `Animation` delegated to the Web Animations API now runs its true overshoot/settle curve on the compositor — `springTimingFunction` carries its CSS `linear()` equivalent, which the WAAPI path emits instead of a flattened `linear` ramp.

    **Release.** The library build is glass-ui-free: `@mkbabb/glass-ui` is an optional demo-only dependency a clean runner skips, and the CI gate is library-scoped (`check:lib` → `build:lib` → `test` → `proof:boundary`). The package publishes with npm provenance.

## v2.2.0 — value.js static/dynamic boundary (KF-B1)

Carves the package barrel along the value.js seam so the light physics/
interpolation engines no longer drag the heavy CSS-parsing surface — or
`@mkbabb/value.js` — into a consumer's static graph.

### The boundary

- **LIGHT engines stay static and value.js-free.** `SpringProgress`,
  `SmoothProgress`, `NumericAnimation`, `ElementMorph`, the `Timeline`
  family, and the spring-stop helpers now reach their handful of leaf
  helpers — `requestAnimationFrame` / `cancelAnimationFrame` /
  `clamp` / `lerp` / `scale` — from a new local `src/animation/internal/
leaves.ts` instead of `@mkbabb/value.js`. A consumer that imports only
  these has **zero** static import edge to value.js. Verified against the
  built dist: the `dist/keyframes.js` barrel statically imports only the
  leaf chunk; a spring-only bundle contains no value.js code.

- **HEAVY engine moves behind a dynamic boundary.** `Animation`,
  `CSSKeyframesAnimation`, `AnimationGroup`, `getTimingFunction`,
  `resolveKeyframes`, and the animation-options constants (`DIRECTIONS`,
  `FILL_MODES`, `defaultOptions`, `defaultLayerConfig`) live in
  `src/animation/engine.ts` and are reached through a new async accessor:

    ```ts
    import { loadAnimationEngine } from "@mkbabb/keyframes.js";
    const { CSSKeyframesAnimation } = await loadAnimationEngine();
    const anim = new CSSKeyframesAnimation(opts).fromString(css);
    ```

    `loadAnimationEngine()` does `await import("./engine")`, so the
    value.js-bearing graph (the `ValueUnit`/`Color`/CSS-parser/easing-
    registry surface) loads only on first await and never enters a
    light-only consumer's static graph. The dist now ships a split
    `engine-*.js` chunk that the barrel reaches via dynamic import.

### Breaking changes

- **The heavy classes are no longer static named exports of the barrel.**
  `import { Animation } from "@mkbabb/keyframes.js"` as a _value_ is
  retired in favour of `await loadAnimationEngine()`. The class **types**
  remain on the static barrel (`import type { Animation } from
"@mkbabb/keyframes.js"` still resolves), so type annotations are
  unaffected — only the runtime constructors moved.

- **The light engines resolve string easing names lazily — callable
  easing stays static and value.js-free.** `NumericAnimation`,
  `ElementMorph`, and the `Timeline` family still accept
  `timingFunction` / `easing` as a callable `TimingFunction` OR a string
  easing _name_ (`"ease-out-cubic"`, `"easeOutCubic"`, `"linear"`, …), as
  before. A **callable** is used directly — no dynamic import, nothing
  value.js pulled into the static graph (this is the gate path). A
  **string name** is resolved LAZILY through the dynamic engine boundary:
  `NumericAnimation` / `ElementMorph` resolve before the first `.play()`
  frame (or an explicit `await .ready()`); `Timeline` kicks off resolution
  from its constructor and applies the eased value once it lands (also
  awaitable via `.ready()`). The value.js-bearing easing registry loads
  only when a named easing is actually used, so a callable-only consumer's
  static graph stays value.js-free. The full `Animation` /
  `CSSKeyframesAnimation` engine accepts string names eagerly as before.

### Build

- `package.json` gains `"sideEffects": false` so a bundler may tree-shake
  the unused static re-exports out of the single dist barrel.

## v2.1.1 — 2026-05-28 (G.W5 — value.js seam canon)

Published as part of the muster tranche G release-engineering wave (G.W5 sub-wave A).
The `@mkbabb/value.js` dependency migrates from the `file:../value.js` seam to the
`^0.10.0` npm-registry semver pin — the published artifact resolves value.js through
the registry. No public API change versus v2.1.0; this is the seam-canon publish that
lands keyframes.js on the registry-resolved consumer-default path. (Note: this release
re-exported value.js _statically_; the dynamic re-export boundary it gestured at did
not yet exist in the source — it lands in v2.2.0 above.)

## v2.1.0 — 2026-05-13 (AB.W6 settle)

Settles the long-standing `w.w2.1-keyframes-prebuild` operator WIP branch
into master and ships the new scrubbing + zero-allocation API.

### New public API

- `AnimationGroup.render()` — re-composes the current frame using every
  child's current `t`. Single-target groups go through the composed
  transform; multi-target groups apply each child's interpolated vars
  directly to its own targets. Replaces the previously private
  `renderPauseFrame()` and is the entry point for scenarios that mutate
  child state outside the rAF loop (scrubbing, state restore, pause
  snapshots).
- `AnimationGroup.setChildTime(nameOrAnim, t)` — sets a single child's
  `t` + `pausedTime` without touching its siblings. Chainable; call
  `render()` afterwards to reflect the change visually.
- `Animation.interpFrames(t, transformFrames, out?)` — optional `out`
  buffer enables zero-allocation steady-state playback. When passed,
  the buffer's stale keys are cleared deterministically before new
  values are written, so callers can reuse a single long-lived object
  per child.

### Internal refactors

- `AnimationGroup.transformFramesGrouped()` now writes each child's
  interpolated vars directly into the entry's `values` buffer via the
  new `interpFrames(out)` path. Drops the per-entry `Object.assign` and
  the per-frame allocation. The previous `done || paused` early-return
  path is gone — `interpFrames` clears stale keys, so scrubbed children
  always reflect fresh state.
- `AnimationGroup.tick()` simplified — the comment around the
  `pausedTime === 0` snapshot tick is now self-evident from the code.
- `AnimationGroup` pause path calls public `render()` instead of the
  private `renderPauseFrame()`.

### Bug fixes (demo)

- `useAnimationGroupPlayback.sliderUpdate` no longer drags sibling
  animations along normalized progress when one child is scrubbed.
  The previous bespoke loop has been replaced with
  `getAnimationGroup().setChildTime(animation, t).render()`.
- `useAnimationGroupPlayback.notifyPlayStateChange` now derives
  `isStarted` from intent (`playing || group.started`) so callers that
  just asked the group to start get the correct state before the first
  rAF tick flips `group.started`.
- `useTransformState` matrix-editor watcher early-returns when the
  group has started, eliminating mid-play `matrix3dEnd` rebuilds that
  caused visible jitter on the orbiting cube.

### Tests

- `test/useAnimationGroupPlayback.test.ts` rewritten to assert the new
  contract: scrubbing one animation moves only its own `t`; siblings
  remain at their pre-scrub `t` and render at that position.
- Full suite: 218 tests passing.

### Operator-WIP settlement (AB.W6)

This release also clears the 16 dirty entries on the
`w.w2.1-keyframes-prebuild` WIP branch (9 untracked operator UI
captures deleted; 5 modified source files finished + committed; 2
modified dist files dropped + rebuilt from source). The WIP branch is
fast-forward-merged into master.

The underlying `b788205` commit ("adopt glass-ui v1.0 subpath surface")
is now locked into master, so downstream consumers see the demo's
subpath import canon.

## v2.0.0 — 2025-09-09

Drops `value.js` re-exports — consumers must now import primitives from
`@mkbabb/value.js` directly.
