<template>
    <div
        class="channel-controls flex flex-col shrink-0 min-h-full w-full overflow-hidden z-content relative isolate"
    >
        <!-- X-DS r7 pass 5 (KF-C5-02) — THE PANE HAS ONE SCROLLER, the rail's
             `.controls-surface` (glass FadingScroll: the end fade, the fold
             landing, the spring figure's fit). This host was `h-full` with an
             `overflow-y-auto` column inside it, a second scroller left from before
             the rail had one. While the pane was content-sized the `h-full` never
             resolved, so the column grew and the rail's scroller scrolled; since
             KF-C10-10 the pane stands on the stage's foot, the `h-full` resolved,
             and the facets overflowed inside this column instead, where the fade,
             the fold landing and the spring figure's overflow test could not see
             it (at 1440x900 the Physics pane ended on the open figure row with its
             field under the fold). The host now takes AT LEAST the port
             (`min-h-full`), so a short surface still fills it (KF-C5-01), and
             never shrinks below its content (`shrink-0`: its overflow clip
             would otherwise cut the facet at the port), so a tall one grows
             the rail's scroller. -->
        <div
            class="w-full flex-1 flex flex-col justify-start"
        >
            <div class="flex-1 flex flex-col">
                <!-- THE CONTROL SURFACES. Each is a plain div gated on the active
                     surface (`selectedControlSurface`) under the SAME DFA gate (a
                     scene whose valid set omits a surface mounts NO pane — the
                     easing scene never spins up the Monaco keyframes pane).

                     THE PANELS' NAMING, DECIDED WITH THE STRIP'S FATE (CC-D-2/C-3
                     + N-4). There is no in-panel strip any more: the header that
                     rendered one sat behind a constant-false gate, and it is deleted
                     (the gate itself folded at X.KF.W13X.r4pane, A2-KE-L1-12). The dock's
                     controls `<Select>` is the sole surface switcher, so these are
                     NOT a tablist's panels and no `role="tab"` owns them. `role`
                     and `data-state` are RETAINED DELIBERATELY, not by inertia:
                     the pane probes key on that pair, and the panel-enter rule
                     keys on `data-surface-panel` + `data-state` (design-idioms.css
                     §surface-panel; X.KF.W13X.lib, A2-KE-L1-21). X.KF.W13X.controls · UIA-KF-275 (the tabpanel limb) —
                     each panel here is NAMED by its surface's registry label
                     (`SURFACE_META`, the same words the dock's surface items
                     read); the fourth site, `CubeScene.vue`'s `h()`-rendered
                     matrix panel, is the scene's (UIA-KF-161's hosting). -->
                <div
                    v-if="hasSurface('controls') && selectedControlSurface === 'controls'"
                    role="tabpanel"
                    data-surface-panel
                    :aria-label="SURFACE_META.controls.label"
                    data-state="active"
                    tabindex="0"
                >
                    <ChannelOptions
                        :animation="animation"
                        :layer-config="layerConfig"
                        :blend-available="blendAvailable"
                        @layer-config-update="(v) => emit('layerConfigUpdate', v)"
                        @duration-committed="(ms) => (railDuration = ms)"
                    ></ChannelOptions>
                </div>

                <!-- B-2 (CWV/INP): FORCE-MOUNT the Monaco-heavy keyframes pane and
                     cache it via content-visibility:hidden when inactive, instead
                     of unmounting it (which re-spins Monaco's worker / model /
                     themes on every switch-back). With reka gone the force-mount is
                     literal: the pane is ALWAYS rendered while the surface is valid
                     (`v-if` on `hasSurface`, NOT on the active value) and toggles
                     visibility via the `.inactive` class + `inert`. `inert` (not
                     bare aria-hidden, which leaves focusable Monaco descendants in
                     the tab order — the aria-hidden-focus a11y defect) takes the
                     cached pane out of BOTH the tab order and the AT tree while
                     inactive; the focus-move on reveal restores it. `data-state`
                     mirrors the active flag for the panel-slide seam.
                     X-DS r7 pass 5 (KF-C5-01) — the ACTIVE pane takes the
                     rail's free block (`.rail-fill`) so the code well fills
                     down to the ribbon; a cached pane takes none. -->
                <div
                    v-if="hasSurface('keyframes') && keyframesWarmed"
                    role="tabpanel"
                    data-surface-panel
                    :aria-label="SURFACE_META.keyframes.label"
                    :data-state="keyframesActive ? 'active' : 'inactive'"
                    :tabindex="keyframesActive ? 0 : -1"
                    ref="keyframesPaneEl"
                    :class="['monaco-pane', keyframesActive ? 'rail-fill' : 'inactive']"
                    :inert="!keyframesActive"
                >
                    <KeyframesStringControls
                        ref="keyframesControlsRef"
                        @keyframes-update="
                            (v) => {
                                emit('keyframesUpdate', v);
                            }
                        "
                        :animation="animation"
                    ></KeyframesStringControls>
                </div>

                <div
                    v-if="hasSurface('timeline') && selectedControlSurface === 'timeline'"
                    role="tabpanel"
                    data-surface-panel
                    :aria-label="SURFACE_META.timeline.label"
                    data-state="active"
                    tabindex="0"
                >
                    <!-- X.KF.W13X.controls · UIA-KF-061 · 282 — the rail's
                         "Timeline expanded below" placeholder is deleted: a
                         dead card with a forever-bouncing chevron (untokenized,
                         never reduced-motion gated) and a FOURTH collapse
                         control, which at 390 pointed down at a timeline that
                         sits above the sheet. The expanded surface's own
                         collapse is the verb (demo/DESIGN.md §3, one control
                         per verb). -->
                </div>

                <!-- X.KF.W13X.r4pane · UIA-KF-161 (hosting) — a scene FACET
                     (cube's Matrix, easing's Curve, spring's Physics) is a surface
                     THIS host hosts, exactly as it hosts the built-in three: one
                     plain gated panel, named by the surface's registry label
                     (`SURFACE_META`, the dock's own words). The scene hands only
                     its BODY through the `tabs-content` slot (the pane gates the
                     slot to the facet surface, ControlsPaneWrapper); the matrix
                     body no longer renders its own `role=tabpanel` from a
                     scene-side `h()`. -->
                <div
                    v-if="$slots['tabs-content'] && facetSurfaceLabel"
                    role="tabpanel"
                    data-surface-panel
                    :aria-label="facetSurfaceLabel"
                    data-state="active"
                    tabindex="0"
                >
                    <slot name="tabs-content"></slot>
                </div>

                <!-- The timeline: outside the gated panels, inside the
                     scrollable area, on the Timeline surface only. X-DS r6
                     pass 6 (KF-C6-01) — it has ONE place at every width: the
                     pane (the desktop rail's frame, the 390 sheet). Unfolded
                     it is a taller track in that place; the expanded cell
                     that floated it over the stage at 390 is deleted.
                     KFA-56 / UIA-KF-019 (X.KF.W13X.timeline) — only the ACTIVE
                     channel mounts its timeline. The session survives the
                     unmount (KFA-58, useTimeline's per-channel owner). -->
                <component :is="renderTimeline" v-if="timelineShown" />
            </div>
        </div>
    </div>
</template>

<script setup lang="ts">
// This host renders NO tab strip. The `.tab-trigger-*` skin and the second
// authored copy of it that the pill strip carried are deleted with the strip
// they painted; what survives is design-idioms.css's non-scoped
// `[data-surface-panel][data-state=active]` panel-slide, which lands on this
// host's plain gated panel divs (see the template note above).

import type { KeyframesAnimation } from "@mkbabb/keyframes.js";
import type { AnimationLayerConfig } from "@mkbabb/keyframes.js";


import {
    computed,
    defineAsyncComponent,
    h,
    inject,
    markRaw,
    ref,
    shallowRef,
    toRef,
    useTemplateRef,
    watch,
    type VNode,
} from "vue";
import type KeyframeTimelineComponent from "../../timeline/KeyframeTimeline.vue";
import {
    CHANNEL_COMMANDS_KEY,
    RIBBON_SEAT_KEY,
    type ChannelCommands,
    type PlaybackRibbonBinding,
} from "../../transport/injectionKeys";
import { useAnimationSync } from "./composables/useAnimationSync";
import { usePlaybackToggle } from "./composables/usePlaybackToggle";
import { useKeyframesPaneReveal } from "./composables/useKeyframesPaneReveal";
import { usePaneShown } from "../composables/usePaneShown";
import { useSelectedControlSurface } from "./composables/useSelectedControlSurface";
import {
    useSceneMachine,
    BUILT_IN_SURFACES,
    SURFACE_META,
    type ControlSurface,
} from "@state";

const KeyframesStringControls = defineAsyncComponent(() => import("../../keyframes/KeyframesStringControls.vue"));
// X.KF.W13X.controls · KFA-119 — the timeline module is fetched at the idle
// warm (the same post-LCP moment the keyframes pane warms) or when the timeline
// is first asked for, and once fetched it renders SYNCHRONOUSLY. Behind
// `defineAsyncComponent`, the first Timeline switch waited on the chunk and
// even a cached module resolved a frame late: the slot rendered 0 px tall for
// 2-3 frames and the ribbon card below jumped up and back.
const KeyframeTimeline = shallowRef<typeof KeyframeTimelineComponent | null>(null);
let timelineLoad: Promise<void> | undefined;
const loadKeyframeTimeline = (): void => {
    timelineLoad ??= import("../../timeline/KeyframeTimeline.vue").then((m) => {
        KeyframeTimeline.value = markRaw(m.default);
    });
};
import { loadAnimationEngine } from "@mkbabb/keyframes.js";
import ChannelOptions from "./ChannelOptions.vue";
import { getChannelControlsState, getStoredAnimationGroupControlOptions, getStoredAnimationOptions } from "@state";

const { animation, isPlaying: isPlayingProp, layerConfig, active } = defineProps<{
    animation: KeyframesAnimation<any>;
    // `| undefined` explicit: both are BOUND by every host
    // (`ControlsPaneWrapper.vue:50-58`), and `layerConfig` is an index read off
    // the layer map, so a present `undefined` is its ordinary value.
    isPlaying?: boolean | undefined;
    layerConfig?: AnimationLayerConfig | undefined;
    blendAvailable: boolean;
    active?: boolean;
}>();

const storedControls = getStoredAnimationGroupControlOptions(animation);

// ── THE CONTROL-SURFACE DFA (H.W11.S4 / I2) ─────────────────────────────────
// The active scene's valid control-surface set, projected from the W1 machine
// (the third orthogonal axis). Each built-in {controls,keyframes,timeline} pane
// is gated by `hasSurface` (the DFA-valid subset), so an INVALID surface CANNOT render per scene (the easing scene
// shows ONLY its slotted easing tab — no keyframes/timeline node). Reading the
// SAME projection the dock reads keeps the two tab hosts in lockstep — one
// authority, no drift.
//
// X.KF.W13X.r4pane (A2-KE-L1-12) — the host is ALWAYS the scene-machine-driven
// shell: the former `tabsExternallyManaged` axis had one provider (`App.vue`)
// passing the constant `true`, the App is the only mount path to this host, so
// its "standalone" arms were dead and are folded away with the key.
const machine = useSceneMachine();
// T.B2 — the tab {label,icon} metadata resolves from the ONE `SURFACE_META`
// registry (controlSurfaces.ts); the former local `BUILT_IN_TAB_META` copy
// (one of the three hand-synced sites) is DELETED.
//
// CAPABILITY RECORD for the deleted strip (CC-L-17/C-11). The strip consumed
// `SURFACE_META` and rendered LABELS ONLY: the registry's `icon` (and any
// tooltip) was silently dropped on the way in. Nothing is retired by the
// delete — the surviving switcher, the dock's controls `<Select>`, renders the
// registry icon at both its trigger and every item, so the capability moves
// from dropped-in-one-host to carried-in-the-only-host.
const hasSurface = (surface: ControlSurface): boolean =>
    machine.controlSurfaces.value.includes(surface);

// ── THE SELECTED-SURFACE SINGLE AUTHORITY (colocated composable) ────────────
// The machine-projected, synchronously-correct active surface + the
// derivation-sync writer (CC-L-18: ONE watch PER HOST over the shared store —
// N writers, each `!==`-guarded to the same projection, so the effect is
// single-writer while the old singular name was not; the composable's own
// docblock still carries the old name and is outside this unit's set)
// + the suspend-on-leave gate + the user-pick DFA
// projection all live in useSelectedControlSurface (the K.WZ proof:demo-no-
// oversize seam; zero behavior change). The
// cube matrix-controls conditional is now folded into the derived surface set
// (T.B2 — the Matrix channel's facet), so no `activeConditionals` inject remains.
const { selectedControlSurface, projectPick } = useSelectedControlSurface({
    animation,
    storedControls,
});

// UIA-KF-161 — the facet panel's name: the active surface's registry label,
// when the active surface is a scene facet (not one of the built-in three).
const facetSurfaceLabel = computed(() => {
    const surface = selectedControlSurface.value as ControlSurface;
    return BUILT_IN_SURFACES.includes(surface) ? null : SURFACE_META[surface]?.label ?? null;
});

const emit = defineEmits<{
    (
        e: "sliderUpdate",
        val: {
            t: number;
            animation: KeyframesAnimation<any>;
        },
    ): void;
    (
        e: "keyframesUpdate",
        val: {
            animation: KeyframesAnimation<any>;
        },
    ): void;
    (e: "layerConfigUpdate", val: Partial<AnimationLayerConfig>): void;
    (e: "scrubStart"): void;
    (e: "scrubEnd"): void;
}>();

const keyframesControlsRef = useTemplateRef<InstanceType<typeof KeyframesStringControls>>("keyframesControlsRef");
// The mounted timeline, docked or unfolded (one render, one place at a time).
const timelineRef = shallowRef<InstanceType<typeof KeyframeTimelineComponent> | null>(null);

// The channel's own @keyframes, handed to the Timeline so it opens holding
// them (K8, value.js §0hz.canon). The Keyframes surface's buffer is the source
// when it has been projected; before that (a fresh visit straight to the
// Timeline) the animation is emitted here, so the Timeline never claims "no
// keyframes" over a scene running its keyframes. Null on a draft the engine
// does not hold.
const channelState = getChannelControlsState(animation);
const emittedCss = shallowRef("");
const sceneKeyframes = computed(() => {
    if (channelState.parseState !== "parsed") return null;
    const css = channelState.keyframesText || emittedCss.value;
    if (!css) return null;
    return {
        css,
        count: animation.templateFrames.length,
        // X-DS r6 pass 9 (KF-C9-09) — where those stops sit (percent
        // selectors only), so the empty track can draw them as ghosts.
        stops: animation.templateFrames.flatMap((frame) =>
            frame.start.kind === "percent" ? [frame.start.value * 100] : [],
        ),
    };
});

// X-DS r6 pass 5 (KF-C5-01) → r6 pass 6 (KF-C6-01) — ONE SURFACE PER RAIL
// POSITION, at every width. The timeline is the Timeline surface's body,
// docked or unfolded (unfolded is a taller track in place), in the pane's one
// frame on the desktop rail and in the controls sheet at 390. At 390 it used to
// unfold OUT of the sheet into a fixed cell over the stage, drawn on every
// surface: a second card stacked on the sheet, covering the cube, with the
// sheet under it titleless and empty on the Timeline surface.
const timelineShown = computed(
    () => Boolean(active) && storedControls.selectedControl === "timeline",
);
watch(
    timelineShown,
    async (shown) => {
        if (!shown || channelState.keyframesText || emittedCss.value) return;
        if (animation.templateFrames.length === 0) return;
        const { CSSKeyframesToString, cssIdent, getAnimationId } = await loadAnimationEngine();
        emittedCss.value = await CSSKeyframesToString(animation, cssIdent(getAnimationId(animation)));
    },
    { immediate: true },
);
const renderTimeline = (): VNode | null => {
    const Timeline = KeyframeTimeline.value;
    if (!Timeline) return null;
    return h(
        "div",
        {
            key: storedControls.selectedControl,
            // X-DS r9 pass 11 (KF-C11-04) — the Timeline sizes to its content
            // and takes no free block: since KF-C7-02 its notice follows the
            // track in flow, so `.rail-fill` (KF-C5-01) only grew a blank
            // band between the lane and the ribbon's rule (~330 px empty,
            // ~220 px imported, at 1440). The ribbon now follows the last row,
            // as on the Controls surface; the pane still ends on the stage's
            // foot (KF-C10-10), with the left-over block under the transport.
            // `.channel-timeline` names it for its reduced-motion rule below.
            class: "channel-timeline animate-in fade-in slide-in-from-right-2 duration-fast",
        },
        h(Timeline, {
            ref: timelineRef,
            targets: animation.targets,
            animationOptions: animation.options,
            clock: animation,
            scene: sceneKeyframes.value,
            expanded: storedControls.isTimelineExpanded,
            onToggleExpand: () => {
                storedControls.isTimelineExpanded = !storedControls.isTimelineExpanded;
            },
        }),
    );
};

// ── X.KF.W13X.r4ribbon · A2-KE-L1-24 — THE CHANNEL'S TRANSPORT, PUBLISHED ────
// The ribbon's state lived in ChannelOptions, which teleported its own ribbon
// by DOM id. It lives here, in the channel's one host, and is PUBLISHED as a
// binding into the ribbon seat while this channel's Controls surface is on
// show; RibbonBar holds the single mount. The state: the engine read-back
// (`animation` is markRaw, so its playhead and play state are polled; the
// `isPlaying` guard is the group's), the user's reverse intent, the wake a
// scrub owes the idled read-back, the rail's scale and the ball preview's eye.
const ribbonSeat = inject(RIBBON_SEAT_KEY, null);
// P2f — whether the pane holding this host can be seen (an upright phone's
// pane waits unseen in a park while the sheet is shut).
const paneShown = usePaneShown();
const ribbonShown = computed(
    () => Boolean(active) && hasSurface("controls") && selectedControlSurface.value === "controls",
);
// KF-CO-15 — the rail's scale is a REACTIVE read of the engine's duration: the
// options form is its one writer and publishes each accepted value.
const railDuration = ref(animation.options.duration);
watch(
    () => animation,
    (a) => {
        railDuration.value = a.options.duration;
    },
);
// FORTY-SIXTH E2 — a duration the address sets (`o.<Channel>`, applied by the
// engine's setter and then stored) rescales the rail as the form's commit does.
watch(
    () => getStoredAnimationOptions(animation).animationOptions.duration,
    () => {
        railDuration.value = animation.options.duration;
    },
);
const {
    currentT,
    isPlaying: isAnimPlaying,
    wake,
} = useAnimationSync(
    () => animation,
    toRef(() => isPlayingProp ?? false),
    // KF-URL (a) — the read-back has a reader only while the rail is on show
    // AND in view (the seat's `inView`): a rail scrolled out of sight is not
    // re-rendered every frame of a play. P2f — nor in a parked pane.
    computed(() => ribbonShown.value && paneShown.value && (ribbonSeat?.inView.value ?? true)),
);
const { userReversed, toggleReverse } = usePlaybackToggle(() => animation);
const ribbonBinding = (): PlaybackRibbonBinding => ({
    animation,
    duration: railDuration.value,
    currentT: currentT.value,
    isAnimPlaying: isAnimPlaying.value,
    userReversed: userReversed.value,
    // OA-61 — the eye is the scene's view state (the channel's scene bucket).
    preview: storedControls.ballPreview ?? "shown",
    "onUpdate:preview": (next) => {
        storedControls.ballPreview = next;
    },
    onScrubStart: () => {
        wake();
        emit("scrubStart");
    },
    onScrubEnd: () => emit("scrubEnd"),
    onScrubbed: wake,
    onSliderUpdate: (value) => {
        wake();
        emit("sliderUpdate", value);
    },
    onToggleReverse: toggleReverse,
});
watch(
    ribbonShown,
    (shown, _was, onCleanup) => {
        if (shown && ribbonSeat) onCleanup(ribbonSeat.publishChannel(ribbonBinding));
    },
    { immediate: true },
);

// B-2: the keyframes pane is force-mounted + content-visibility-cached when
// inactive; its reveal-focus + the T.G9 idle/interaction warm live in
// useKeyframesPaneReveal (the K.WZ proof:demo-no-oversize seam). The template ref
// stays declared here (template refs resolve in setup scope) and is passed in.
// `keyframesWarmed` gates the FIRST mount off the scene's LCP critical path (the
// Monaco-eager regression); the idle warm and the select warm both live in the
// composable. The INTERACTION warm used to hang off the deleted strip's
// pointerenter/focusin on a node that never rendered; it now lives on the dock's
// controls `<Select>` (`app/dock/ChromeDock.vue`), which prefetches this pane's
// chunk so the select-time mount lands on a warm module cache. Once warmed the
// force-mount + content-visibility cache is unchanged.
const keyframesPaneEl = useTemplateRef<any>("keyframesPaneEl");
const { keyframesActive, keyframesWarmed } = useKeyframesPaneReveal({
    storedControls,
    keyframesPaneEl,
    // X.KF.W13X.esc1 (ESC-mobile-1) — the channel's warm flag lives in the store.
    keyframesWarmed: toRef(channelState, "keyframesWarmed"),
    shown: paneShown,
});
// KFA-119 — the idle warm, or the first ask, fetches the timeline module.
watch(
    [keyframesWarmed, () => storedControls.selectedControl === "timeline"],
    ([warmed, visible]) => {
        if (visible || (warmed && hasSurface("timeline"))) loadKeyframeTimeline();
    },
    { immediate: true },
);

// ── X.KF.W13X.r4pane · A2-KE-L1-23 — THE CHANNEL'S COMMANDS, TYPED, ONE SEAT ──
// The ribbon's Keyframes verbs and the keyboard shortcuts used to reach this
// host's panes through `any` component refs it exposed, which the pane emitted
// up to AnimationControlsGroup's registry and which came back down as a prop.
// The host now publishes ONE typed command object into the seat its owner
// provides (`CHANNEL_COMMANDS_KEY`, AnimationControlsGroup) while it is the
// selected channel's; RibbonBar injects the seat, the shortcuts read it.
const commands: ChannelCommands = {
    // The user-pick path writes the DFA projection of the pick (not the raw
    // key) — see useSelectedControlSurface.projectPick (the single authority).
    selectSurface: (surface) => {
        storedControls.selectedControl = projectPick(surface);
    },
    keyframes: {
        get cssApplied() {
            return Boolean(keyframesControlsRef.value?.cssApplied);
        },
        applyCSS: () => keyframesControlsRef.value?.applyCSSStyles(),
        clearAppliedCSS: () => keyframesControlsRef.value?.clearAppliedCSS(),
        // `formatCSS` is the pane's one format boundary: it catches and toasts
        // its own rejection (M-3/C-8), so the promise is left un-awaited.
        format: () => void keyframesControlsRef.value?.formatCSS(),
        copyKeyframes: () => void keyframesControlsRef.value?.copyCSS(),
        copyCompiledCSS: () => void keyframesControlsRef.value?.exportCompiledCSS(),
    },
    timeline: {
        removeSelectedKeyframe: () => timelineRef.value?.removeSelectedKeyframe(),
        undo: () => timelineRef.value?.undo(),
        redo: () => timelineRef.value?.redo(),
    },
};
const commandSeat = inject(CHANNEL_COMMANDS_KEY, null);
watch(
    () => active,
    (isActive, _was, onCleanup) => {
        if (isActive && commandSeat) onCleanup(commandSeat.publish(commands));
    },
    { immediate: true },
);
</script>

<style scoped>
/* X.KF.W13X.r3res2d (§0fj 4 · the §0fh item 6 idiom) — A BOUNDED FACET. A
   facet that marks its layer `.pane-bounded` (the cube Matrix editor) keeps
   its title in view by owning the one scroll port under it. For that, every
   box from the pane's port down to the layer must SHRINK to the port instead
   of growing it: this host gives up its `shrink-0 min-h-full` floor (it still
   never grows past its content), its two columns and the facet panel take
   `min-block-size: 0`, and the panel is a column. Every other surface keeps
   the floor and grows the rail's scroller as before. */
.channel-controls:has(.pane-bounded) {
    flex-shrink: 1;
    min-block-size: 0;
}
.channel-controls:has(.pane-bounded) > div,
.channel-controls:has(.pane-bounded) > div > div {
    min-block-size: 0;
}
[data-surface-panel]:has(.pane-bounded) {
    display: flex;
    flex-direction: column;
    min-block-size: 0;
}

/* B-2: cache the inactive force-mounted Monaco pane. content-visibility:hidden
   keeps the rendered Monaco subtree in memory but skips its layout/paint while
   inactive — a switch-back restores the cached pane instead of re-instantiating
   Monaco's worker/model/themes (the INP win). Baseline 2025-09-15. */
.monaco-pane.inactive {
    content-visibility: hidden;
}

/* Reduced motion: the timeline fades in where it rests. Its entrance is made of
   utility classes, which glass's `reduced-motion` layer stills to a cut (that
   layer outranks `utilities`); this unlayered rule gives the fade its clock
   back and takes out the slide. */
@media (prefers-reduced-motion: reduce) {
    .channel-controls :deep(.channel-timeline) {
        --tw-enter-translate-x: 0;
        animation-duration: var(--duration-fast);
    }
}

/* Where content-visibility is unsupported, fall back to display:none so the
   force-mounted pane does not render alongside the active one. The cache benefit
   is lost there, but correctness (one visible pane) holds. */
@supports not (content-visibility: hidden) {
    .monaco-pane.inactive {
        display: none;
    }
}
</style>
