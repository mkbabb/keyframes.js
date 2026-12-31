<template>
    <!-- KF-SKEL-9 (W6-N, re-homed from KF.W5) — THE STAGE-CLASS EMISSIONS ARE
         DELETED AT THE EMITTER, which is where the row rules the decision is
         taken. Three template literals emitted NINE class names onto the live
         DOM — `controls-layout--stage-{subject|editor|storyboard}` here and the
         `controls-drawer--stage-*` / `controls-pane--stage-*` families in
         `ControlsPaneWrapper` — against ZERO matching selectors in demo source
         and zero in the shipped bundle, while `usePaneRegister.ts` described
         them as "the class driver".
         ADOPT-OR-DELETE is decided DELETE, and the arm is forced rather than
         preferred: adopting the hooks (authoring selectors so the nine names
         key something) would make them live, and their FALSITY is the
         measurement that killed `kf-App.skeleton`'s C·D-4 — a MAJOR built on
         the premise that these hooks drive the stage silhouette. A cure that
         resurrects that premise is barred, so the emissions go and `stageMode`
         keeps its ONE real job: the resolved rung `ControlsPaneWrapper` reads
         for its expanded-width choice. Class-space kin to the phantom-utility
         census (G-W6-4); dispositioned in the same table, never by a blanket
         rename. `usePaneRegister.ts:14`'s "class driver" comment is OUTSIDE
         this wave's §Bounds and is DECLARED, never silently cured. -->
    <div
        :class="[
            'controls-layout justify-items-stretch items-start relative',
            storedControls.isControlsPanelOpen ? 'controls-layout--open' : 'controls-layout--closed',
            hasControlSurfaces || scenePending ? '' : 'controls-layout--railless',
        ]"
        :style="stageReserveVars"
        v-bind="$attrs"
    >
        <!-- SQ-T3 (T.B4 / lane 04 rec 3) — no chrome without content: the pane
             wrapper mounts IFF the scene's control-surface DFA set is non-empty
             (`hasControlSurfaces` = surfacesFor(scene).length > 0). home + any
             empty-set scene render ZERO `.controls-pane-wrapper` nodes — the
             mobile-sheet occlusion recurrence (an empty sheet with a grab handle
             over a void) cannot mount. proof:panel-naked-rail asserts this. -->
        <!-- owner-1112 (item 6) — the PANE is the scene's own subtree: it
             is keyed on the scene's store key, so a swap mounts the incoming
             scene's pane fresh (no channel host, open select or scroll
             position carries from one scene into the next). The group around
             it is NOT keyed: the stage cell (and the scene host inside it)
             and the transport dock stay mounted across every swap. -->
        <component
            :is="controlsPane"
            v-if="hasControlSurfaces && controlsPane"
            ref="paneWrapper"
            :key="superKey ?? ''"
            :animation-group="animationGroup"
            :blend-available="animationGroup.singleTarget"
            :channels="channels"
            :stored-controls="storedControls"
            :hide-controls="hideControls"
            :stage-mode="stageMode"
            :is-playing="isPlaying"
            @slider-update="sliderUpdate"
            @keyframes-update="keyframesUpdate"
            @layer-config-update="(name, v) => updateLayerConfig(name, v)"
            @scrub-start="onScrubStart"
            @scrub-end="onScrubEnd"
            @set-controls-panel-open="(open) => { storedControls.isControlsPanelOpen = open; }"
            @reset="reset()"
            @select-animation="onSelectAnimation"
            @stage-reserve="onStageReserve"
            :first="!paneSeen"
            :stage-held="stageReserve.block > 0 || stageReserve.inline > 0"
            @vue:mounted="onPaneMounted"
            @vue:unmounted="onStageReserve(NO_STAGE_RESERVE)"
        >
            <template #tabs-content="slotProps">
                <slot name="tabs-content" v-bind="slotProps"></slot>
            </template>
        </component>

        <!-- Animation stage.
             MOBILE (H.W7.S1): the stage LEAVES the grid — `position: fixed;
             inset: 0`, z BELOW z-controls, honoring --work-area-top-offset /
             --dock-band-reserve so the subject parks in the dock-free band and
             is the full-bleed BACKGROUND the controls sheet overlays (no longer
             a 1fr row the open pane starves to ~30px). The former mobile
             `row-start-2` grid placement is DELETED — the stage is no longer a
             grid item on mobile (WV-W7-MED-2: the SHEET rides the --rail-width
             token; the stage takes the fixed full-bleed layer).
             DESKTOP (H.W3.S4): the stage gets its OWN named [stage] track
             (column 2, the 1fr remainder beside the [rail] track). The rail and
             stage are DISJOINT columns: the controls pane occupies [rail] and the
             subject centers in [stage]; closing the pane collapses [rail] to 0 and
             the stage reflows to fill the freed width. The proof:stage-not-clipped
             gate's "cube half-clipped" invariant is the subject. -->
        <div
            ref="stageCellEl"
            class="stage-cell justify-self-stretch self-center min-h-0 h-full overflow-visible overscroll-contain"
        >
            <!-- KF-M1 — the stage GLIDE: at the OPEN rung the subject rises with
                 the sheet and fits the region above it, on the compositor
                 (translate + scale, AnimationControlsGroup.css), so the cell's
                 layout rect never moves (J.WZ). Inert on desktop. -->
            <div ref="stageGlideEl" class="stage-glide h-full w-full">
                <slot name="animation-content"></slot>
            </div>
        </div>

        <!-- X-DS r6 pass 6 (KF-C6-01) — the expanded timeline cell is
             DELETED. At 390 it floated the unfolded timeline over the stage
             as a second card stacked on the controls sheet, on whatever
             surface the sheet showed (it covered three quarters of the cube
             and left the Timeline surface's sheet empty). The timeline now
             unfolds in its one place, the pane (ChannelControls), at every
             width; so its seat (`EXPANDED_TIMELINE_KEY`) goes with it. -->

        <!-- Bottom transport dock — T.C2: the transport MOUNTS iff the scene
             exposes ≥1 painting channel (`transportNames.length > 0`). Home derives
             `transportNames = []` (no facility, empty group), so the transport does
             NOT render — home is COMPASS ONLY (VERDICT #6, shot 06: the orphaned
             home transport cluster is deleted at the root; the start-screen CTA
             lives in the start screen). Coordinates with T.B2 (home → [] channels).
             (J.W2 S4 / CD-1: the menubar-era name is renamed to TransportDock.) -->
        <!-- X.KF.W13X.esc1 (ESC-scene-1 · KFA-80 · UIA-KF-067) — while the scene
             is pending (hard load: its channel axis has not bound) the transport
             already holds its band, inert, so the stage cell's dock-safe inset
             (`--dock-band-reserve` folds the measured pill) is the resolved one
             and the fallback sits in the stage slot the scene will fill. -->
        <TransportDock
            v-if="transportNames.length > 0 || channels === undefined"
            ref="transportDockRef"
            :inert="channels === undefined"
            :stored-controls="storedControls"
            :is-playing="isPlaying"
            :animation-names="transportNames"
            :start-screen="hideControls"
            @toggle-play="toggleAnimationGroup"
            @reset="(all: boolean) => all ? clear() : reset()"
            @select-animation="onSelectAnimation"
            :controls-seat="(hasControlSurfaces || scenePending) && !hideControls"
            :get-scrub-t="getActiveT"
            :scrub-to="scrubActive"
            @toggle-controls="onToggleControls"
            @warm-controls="paneWrapper?.warmPane()"
            @scrub-start="onScrubStart"
            @scrub-end="onScrubEnd"
        />
    </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, provide, shallowRef, useTemplateRef, watchEffect } from "vue";
import { NO_STAGE_RESERVE } from "./transportSource";
import type { StageReserve } from "./transportSource";
import { CHANNEL_COMMANDS_KEY, createChannelCommandSeat } from "./injectionKeys";

import { clamp } from "@mkbabb/value.js/math";

import { controlsPane, loadControlsPane } from "../pane/controlsPane";
import { PHONE_QUERY, SHEET_DETENTS, SHORT_PHONE_QUERY, reserveAt } from "../pane/sheetDetents";
import TransportDock from "./TransportDock.vue";

import { getStoredAnimationGroupControlOptions, markSheetPress } from "@state";
import type { AnimationGroup, KeyframesAnimation } from "@mkbabb/keyframes.js";
import { followGroupPaints, GROUP_PAINTS_KEY, type TransportChannel } from "./transportSource";
import { useAnimationGroupActions } from "./composables/useAnimationGroupActions";
import { useControlsKeyboardShortcuts } from "./composables/useControlsKeyboardShortcuts";
import { useAnimationGroupPlayback } from "./composables/useAnimationGroupPlayback";
import { useStageSlide } from "./composables/useStageSlide";

const { superKey, animationGroup, channels, autoPlay, hideControls, stageMode, hasControlSurfaces = true } = defineProps<{
    animationGroup: AnimationGroup<any>;
    // T.B1-β STAGE 1 — the active scene's `SceneFacility.channels`. When
    // present, they ARE the transport axis (select labels, host mounts, the
    // selection/validation set, the scrub round-trip — the honest channel set);
    // `undefined` falls back to the group's animation keys (a non-migrated scene /
    // a standalone host).
    // `| undefined` is explicit: the shell BINDS these (`EditorShell.vue:75-78`)
    // rather than omitting the attributes, and `exactOptionalPropertyTypes`
    // distinguishes a present `undefined` from an absent key — which is exactly
    // the fallback this prop's own comment describes.
    channels?: TransportChannel[] | undefined;
    superKey?: string | undefined;
    autoPlay?: boolean;
    // T.B8 — the `machinePlaying` prop is RETIRED. `useAnimationGroupPlayback`
    // now projects `isPlaying` directly off `machine.status` (the single
    // authority), so there is no private shadow ref to sync to the machine — the
    // S.A0 stale-`false` cold-race the prop cured is impossible by construction.
    hideControls?: boolean;
    // The mobile STAGE mode-class (H.W7.S1c) — drives the per-mode overlay
    // register: `subject` full-bleeds the fixed stage (cube/amiga/square),
    // `editor`/`storyboard` keep a content card. Forwarded down to the sheet
    // wrapper so the visible-fraction floor applies to `subject` alone.
    stageMode?: "subject" | "editor" | "storyboard";
    // J.W7a S5 / XH-1 (D20) — does the active scene's control-surface DFA set
    // contain ANY surface? `false` (the empty-DFA scenes: sequence/motion-path)
    // COLLAPSES the desktop [rail] track to 0 regardless of the stored open
    // flag, so the hollow 400px ghost rail (the vacant grab-pill card over a
    // void) cannot render — the stage reflows to fill. The MOBILE sheet axis is
    // untouched (the H.W7 single-page model keeps its peek shell). Threaded
    // from the App's machine projection (`controlSurfacesFor(activeScene)`);
    // defaults TRUE so a non-App host (the playground) keeps its rail.
    hasControlSurfaces?: boolean;
}>();

// owner-1112 (item 6) — the store follows the scene's key. The group used to be
// remounted on every swap (EditorShell keyed it on the store key), which tore
// down the stage cell with the scene host inside it: every swap mounted the
// incoming scene TWICE (once in the leaving group, once in the new one) and
// remounted the transport dock, all inside the swap's one long frame. The
// group now lives for the shell's life and reads the current scene's store.
const storedControls = computed(() => getStoredAnimationGroupControlOptions(superKey));

// X.KF.W13X.esc1 (ESC-scene-1 · KFA-80 · UIA-KF-067 · UIA-KF-125 hard-load
// limb) — THE SCENE IS PENDING: a scene route (not the home start screen) whose
// channel axis has not bound yet, which is a hard load with the scene's chunk
// in flight (a warm swap keeps the source scene bound until the destination
// resolves, App.vue `resolvedScene`). Every scene exposes a facility with a
// non-empty surface set, so the layout it will resolve to has the rail and the
// transport: while pending, both are reserved (the rail track keeps its width,
// the transport mounts inert), and the fallback fills exactly the stage slot
// the scene then fills — no reflow, no panel appearing from nothing.
const scenePending = computed(() => !hideControls && channels === undefined);
// The dock is there on Home too while the scene is on its way, for the same
// reason: Home's Play is the die's.

// T.B1-β STAGE 1 — the transport axis: the facility's channels when the scene
// exposes them (the honest set), else the group's animation keys (the legacy
// path, for a non-migrated scene / a standalone host).
const transportNames = computed(
    () => channels?.map((c) => c.name) ?? Object.keys(animationGroup.animations),
);

/** The selected channel (facility scenes only; undefined on the group path). */
const selectedChannel = computed(() =>
    channels?.find((c) => c.name === storedControls.value.selectedAnimation),
);

// X.KF.W13X.r4pane · A2-KE-L1-23 — THE SELECTED CHANNEL'S COMMANDS, ONE SEAT.
// This component owns the seat: the selected channel's host (ChannelControls)
// publishes its typed commands into it, RibbonBar injects it, and the keyboard
// shortcuts below read it. It replaces the registry of `any` component refs
// the pane emitted up here (`channelControlsRef`) and this component handed back
// down as `activeKeyframesRef` (ESC-k2-1 / ESC-mobile-1 history: the one live
// host's handle).
const commandSeat = createChannelCommandSeat();
provide(CHANNEL_COMMANDS_KEY, commandSeat);

// X.KF.W13X.r4transport · UIA-KF-026 (the scrubber limb) — the group's paints,
// observable by the channel ribbon's read-back (`GROUP_PAINTS_KEY`'s docblock):
// Reset's rewind re-derives the rail even when the group was already paused.
// The group prop changes as each scene binds; a read-back follows it.
provide(GROUP_PAINTS_KEY, followGroupPaints(() => animationGroup));

// Validate stored selection — clear stale values via watchEffect (reacts to
// group/channel changes). T.B1-β STAGE 1: the valid-name set is the CHANNEL
// axis when the scene exposes one, else the group keys. Skip validation when
// the axis is empty (e.g. empty placeholder during init) to avoid clearing a
// valid localStorage selection before the real axis arrives.
watchEffect(() => {
    const validNames =
        channels?.map((c) => c.name) ?? Object.keys(animationGroup.animations);
    if (
        validNames.length > 0 &&
        storedControls.value.selectedAnimation &&
        !validNames.includes(storedControls.value.selectedAnimation)
    ) {
        storedControls.value.selectedAnimation = null;
    }
});

const emit = defineEmits<{
    (e: "playStateChange", playing: boolean): void;
    (e: "startStateChange", started: boolean): void;
}>();

const {
    isPlaying,
    syncPlayState,
    findAnimationGroupObject,
    onSelectAnimation,
    toggleAnimationGroup,
    onScrubStart,
    onScrubEnd,
    sliderUpdate: groupSliderUpdate,
    getActiveT: groupGetActiveT,
    scrubActive: groupScrubActive,
    cycleAnimation,
} = useAnimationGroupPlayback(() => animationGroup, () => storedControls.value, emit);

// T.B1-β STAGE 1 — the CHANNEL-capable scrub seam. A scrub whose animation is a
// facility channel's routes through THAT channel's `setProgress` (the uniform
// raf round-trip — the group cannot `setChildTime` an animation it does not
// hold); the group path is the fallback for group scenes / standalone hosts.
const sliderUpdate = (val: { t: number; animation: KeyframesAnimation<any> }) => {
    const ch = channels?.find(
        (c) => c.animation && c.animation.id === val.animation.id,
    );
    if (ch) {
        const dur = val.animation.options.duration ?? 1000;
        ch.setProgress(dur > 0 ? val.t / dur : 0);
        return;
    }
    groupSliderUpdate(val);
};

/** The selected axis-member's normalized t (channel first, group fallback). */
const getActiveT = (): number => {
    const ch = selectedChannel.value;
    if (ch) return clamp(ch.progress(), 0, 1);
    return groupGetActiveT();
};

/** Scrub the selected axis-member to a normalized fraction (channel first). */
const scrubActive = (fraction: number) => {
    const ch = selectedChannel.value;
    if (ch) {
        ch.setProgress(clamp(fraction, 0, 1));
        return;
    }
    groupScrubActive(fraction);
};


// T.B8 — the two former resync watches (the `animationGroup`-change resync and
// the `machinePlaying` intent edge) are BOTH deleted: `isPlaying` is a
// machine-derived computed now, so a group swap or a machine-initiated
// start settles it automatically — there is no shadow ref to re-seat.

// Auto-play on mount if requested (e.g. when navigating from home to a scene).
// Route through the machine (syncPlayState → PLAY) and gate on !isPlaying so a
// scene the machine already restored to playing is never toggled OFF.
onMounted(() => {
    if (
        autoPlay &&
        !isPlaying.value &&
        Object.keys(animationGroup.animations).length > 0
    ) {
        syncPlayState(true);
    }
});

const transportDockRef = useTemplateRef<InstanceType<typeof TransportDock>>("transportDockRef");

/** The phone's Controls seat: a press opens the sheet (an entry in history,
 *  so Back closes it) or closes it. */
// P2f — the Controls seat's intent (a hand or the focus reaching for it)
// mounts the scene's pane, unseen, ahead of the press (ControlsPaneWrapper
// `warmPane`; an upright phone only).
const paneWrapper = useTemplateRef<{ warmPane: () => void }>("paneWrapper");
/** The page's first pane has been mounted (what it finds in the store is the
 *  address's, `first`). */
let paneSeen = false;
const onPaneMounted = (): void => {
    paneSeen = true;
};
const onToggleControls = (): void => {
    const open = storedControls.value.isControlsPanelOpen !== true;
    if (open) {
        markSheetPress();
        // A press before the pane is here: it opens with the pane.
        void loadControlsPane();
    }
    storedControls.value.isControlsPanelOpen = open;
};

// ── KF-M1 — the visible-stage box V (D-2 · D-3) ─────────────────────────────
// The phone sheet publishes its settled PEEK reserve and its OPEN lift
// (useStageReserve); the cell's padding reserves the PEEK (layout, written once
// per rung commit, the same at every rung), and the glide answers the lift with
// a translate and a fit scale (compositor). The fit is the share of V's block
// (or, beside a side sheet, inline) extent left above the opened sheet, read
// off the cell's own content box after the reserve lands. An upright phone's
// sheet has no peek: its reserve is the opened sheet itself, in layout, with
// no lift, so the stage is laid out for the band above it and its text keeps
// its size. Desktop and home publish nothing: every token resolves to 0 and
// the fit to 1.
const stageCellEl = useTemplateRef<HTMLElement>("stageCellEl");
const stageGlideEl = useTemplateRef<HTMLElement>("stageGlideEl");
/**
 * The room the sheet takes at the page's first paint, before there is a sheet
 * to measure: the address may open it (`?sheet=1`), and a landscape phone's
 * stands at its peek on every scene. Kept from the start, so the scene is laid
 * out once, where it stays; it used to be kept a few frames after the paint,
 * and the stage jumped. The pane then measures its own sheet
 * (`useStageReserve`), whose size is this fraction of the screen.
 */
const firstReserve = (): StageReserve => {
    if (hideControls || !matchMedia(PHONE_QUERY).matches) return NO_STAGE_RESERVE;
    const short = matchMedia(SHORT_PHONE_QUERY).matches;
    const { peek, open } = short ? SHEET_DETENTS.short : SHEET_DETENTS.upright;
    const rung = storedControls.value.isControlsPanelOpen ? "open" : "peek";
    return short
        ? reserveAt("right", rung, peek, open, (t) => t * innerWidth)
        : reserveAt("bottom", rung, peek, open, (t) => t * innerHeight);
};
const stageReserve = shallowRef<StageReserve>(firstReserve());
// LAST-TEN KF-18 — on the desktop the cell slides to its new place on a
// transform when the pane opens or closes; on an upright phone the glide
// carries the die when the stage is laid out for the opened sheet, and a
// card's band walks there with the sheet (useStageSlide).
useStageSlide(
    () => stageCellEl.value,
    () => storedControls.value.isControlsPanelOpen,
    () => stageGlideEl.value,
    () => `${stageReserve.value.block}|${stageReserve.value.inline}`,
);
const stageFit = shallowRef(1);
const onStageReserve = (r: StageReserve) => {
    stageReserve.value = r;
    void nextTick(() => {
        const cell = stageCellEl.value;
        if (!cell || (r.liftBlock === 0 && r.liftInline === 0)) {
            stageFit.value = 1;
            return;
        }
        const cs = getComputedStyle(cell);
        const vb = cell.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
        const vi = cell.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
        const fb = vb > 0 ? (vb - r.liftBlock) / vb : 1;
        const fi = vi > 0 ? (vi - r.liftInline) / vi : 1;
        stageFit.value = Math.max(0.2, Math.min(1, fb, fi));
    });
};
onMounted(() => onStageReserve(stageReserve.value));
const stageReserveVars = computed(() => {
    const r = stageReserve.value;
    return {
        "--stage-sheet-reserve-block": `${r.block}px`,
        "--stage-sheet-reserve-inline": `${r.inline}px`,
        "--stage-sheet-lift-block": `${r.liftBlock}px`,
        "--stage-sheet-lift-inline": `${r.liftInline}px`,
        "--stage-sheet-fit": String(stageFit.value),
    };
});

// The group-mutation action helpers (layer-config / keyframes-edit invalidate /
// reset / clear) live in the colocated useAnimationGroupActions composable (the
// K.WZ proof:demo-no-oversize seam; zero behavior change).
const { updateLayerConfig, keyframesUpdate, reset, clear } = useAnimationGroupActions({
    getGroup: () => animationGroup,
    getStoredControls: () => storedControls.value,
    findAnimationGroupObject,
    syncPlayState,
});

// --- Keyboard shortcuts (colocated composable — the K.WZ proof:demo-no-oversize
// seam; zero behavior change). The action closures pass IN; the component still
// owns the playback state they mutate. switchTab stays here: it drives the
// selected channel's commands (the seat this component owns). The scrub/cycle actions live with
// the playback state they mutate — useAnimationGroupPlayback (getActiveT /
// scrubActive / cycleAnimation).
function switchTab(tab: string) {
    commandSeat.current.value?.selectSurface(tab);
}

useControlsKeyboardShortcuts({
    toggleAnimationGroup,
    reset,
    resetIconSpin: () => transportDockRef.value?.resetIconSpin(),
    getActiveT,
    scrubActive,
    cycleAnimation,
    switchTab,
    commands: commandSeat.current,
});

</script>

<style scoped src="./AnimationControlsGroup.css"></style>
