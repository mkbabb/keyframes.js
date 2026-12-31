<template>
    <!-- ── X.KF.W13R.m (DRAWER-DETENT-REACH, COHESION §0cd) — glass 8.0.0 folded
         `Drawer` WHOLE into `Sheet` (glass `336dacf9`, "the detent is a size"):
         the mobile sheet is `<Dialog :modal="false">` + `<SheetContent
         side="bottom" :detents>`. The 7.0.0 Drawer was a full-height sheet
         TRANSLATED to its snap, so ~384px of controls never entered an 844px
         viewport; the Sheet takes its BLOCK-SIZE from the rung
         (`--detent-t · 100dvh`) and its region scrolls (`scroll`), so every
         control row is reachable at every rung. The history below is kept as
         written; where it names `Drawer`, `--glass-drawer-t` or
         `--drawer-inset-block-end`, read the Sheet, `--detent-t` and the
         `bottom` lift set on `<SheetContent>`. ──
         ── T.H3-ADOPT (OWNER-OVERRIDDEN 2026-07-06) — the mobile sheet is the
         glass-ui `<Drawer mode="live-behind">`; the desktop rail stays the naked
         column ──
         The bespoke peek/half/full sheet (SheetGrabHandle + useSheetGesture/
         useSheetSpring/useSheetState + the sheet CSS) is DELETED. The mobile
         sheet is now glass-ui 4.0.1's `<Drawer>` — the exact peek/half/full
         bottom sheet, whose `--glass-drawer-t` is spring-driven by kf's OWN
         `SpringProgress` transitively (drawer.js:6 `import { SpringProgress }
         from "@mkbabb/keyframes.js"`; :134 `new A({ … })` — the dogfood is
         PRESERVED through the facade). The `.controls-pane` body is SHARED
         between the two layouts via `createReusableTemplate` (the mobile Drawer
         portals it to <body>; the desktop rail keeps it a grid column).

         THE OCCLUSION CONTRACT under the Drawer's geometry (D-B1 / N-2 / C-2,
         BG-11 DISCHARGED): the detented sheet's visible fraction is the active
         snap fraction (`--glass-drawer-t`), so the stage-reserve is
         APPROXIMATED by capping the open detent — every stage mode at
         `OPEN_SNAP` (0.36; the derivation sits beside the constant; the 0.62
         editor rung is retired, X.KF.W13X.mobile, with a FULL rung above). The bottom-menubar overlap the
         ladder could not cure is cured at the producer's own lever: installed
         glass-ui 7.0.0 publishes `--drawer-inset-block-end` (`:root { … 0px }`
         + `.glass-drawer[data-glass-drawer-snap-points="true"]
         [data-glass-drawer-direction="bottom"] { bottom: var(…); height:
         calc(100% − var(…)) }`, `dist/components/drawer/styles.css`), and this
         consumer sets it on `<DrawerContent>` below to the demo's stable dock
         band, so the sheet's bottom edge sits ABOVE the menubar at every detent.
         The BG-11 born-RED row's dischargedBy condition (the publish) is MET and
         consumed here; the four cross-file comments that still call the gap
         structural (layout.css:99 · TransportDock.vue · AnimationControlsGroup
         .css · CubeScene.vue) are stale prose in files this unit does not own. -->

    <!-- The SHARED control-pane body — defined once, reused in both layouts. -->
    <DefinePaneBody>
        <!-- X.KF.W13X.r4pane · A2-KE-L1-4 (+ L3-3) — BOTH scroll ports are glass
             `FadingScroll`, the producer's edge fade (a scroll-timeline mask with
             its own JS fallback): the phone sheet's body here, and the desktop
             rail's surface scroller below. The local copy (`useScrollFade`, its
             `.scroll-fade-*` classes, and the CSS timeline rules that stood in
             for it) is deleted. It scrolls on its block axis only: a lone
             `overflow-y-auto` computes x to auto too, so a hair of overflow
             would pan the pane sideways under a thumb's diagonal. -->
        <component
            :is="isMobileLayout ? FadingScroll : 'div'"
            ref="paneEl"
            v-bind="isMobileLayout ? { axis: 'y' } : {}"
            @mouseenter="paneMouseEnter"
            @mouseleave="paneMouseLeave"
            :class="[
                'controls-pane group/controls min-w-0',
                paneScrollable ? 'overflow-x-hidden overflow-y-auto' : 'overflow-clip',
                { 'controls-pane--awaiting': awaiting && !isShortLayout },
            ]"
        >
            <div class="controls-content h-full flex flex-col">
                <!-- X-DS pass 1, C1 (KF-C1-07 · KF-C1-06 · KF-C1-08) — ONE frame
                     for the one control group. The pane and the transport
                     ribbon were two separately stamped cards with a gap
                     between them (two frames, two shadow stacks); ORIGIN had
                     ONE card with the transport rows inside it. The frame is
                     now the host's: on the desktop rail it is the one glass
                     Card at rest (X.KF.W13X.r4pane · UIA-KF-105 — no
                     `cartoon-surface` stamp: the 2px rim and hard 0-blur
                     offset cast read as a second slab under the card, and
                     the owner's O-87 ruling puts stacked chrome shadows out;
                     the resting Card's own single edge and cast are the
                     frame), the surface
                     scroller sits INSIDE it (so a surface taller than the rail
                     scrolls and fades within a closed card, never cut at the
                     card's own edge), and the ribbon is its last section under
                     a hairline. In the mobile sheet the sheet IS the plate, so
                     the body renders flat on it (a plain box): no plate in a
                     plate. The surfaces themselves draw no card. -->
                <!-- X-DS r6 pass 6 (KF-C6-01) — the frame is always drawn: an
                     unfolded timeline no longer floats out of it (at 390 it
                     left the sheet titleless and empty), so the v-show that
                     hid the emptied frame is deleted. -->
                <component
                    :is="isMobileLayout ? 'div' : Card"
                    v-bind="isMobileLayout ? {} : { tier: 'quiet' }"
                    class="pane-frame"
                >
                    <!-- J.W2 S2 — the v-for is KEYED by the animation name so an
                         ChannelControls instance is BORN with its animation (and
                         dies with it). T.B1-β STAGE 1 — the hosts derive from the
                         CHANNEL axis when the scene exposes a facility.
                         owner-1112 (item 6) — `shownControlHosts`: inside a
                         scene swap the host arrives once the swap has
                         finished, fading in (see the script). -->
                    <template
                        v-for="host in shownControlHosts"
                        :key="host.animation.id"
                    >
                        <!-- X.KF.W13V.c (C1-1) — `.controls-surface` is the
                             desktop rail's ONE scroller: the rail is bounded above
                             the menubar band (ControlsPaneWrapper.css), so a
                             surface taller than the rail scrolls HERE while the
                             persistent ribbon below stays in view. -->
                        <MountTurn>
                        <component
                            :is="isMobileLayout ? 'div' : FadingScroll"
                            v-bind="
                                isMobileLayout
                                    ? {}
                                    : {
                                          axis: 'y',
                                          fadeEnd: !edges.footed.has(String(host.animation.id)),
                                          fadeStart: !edges.headed.has(String(host.animation.id)),
                                      }
                            "
                            :data-fold-key="host.animation.id"
                            class="controls-surface"
                        >
                            <!-- LP-1 — THE WRITE→RENDER EDGE. `host.layer` and
                                 `host.blendAvailable` are re-read from the engine
                                 at this edge on every layer write (see
                                 `controlHosts` + `onLayerConfigUpdate`), so the
                                 panel below renders the engine's post-write truth
                                 rather than a snapshot taken at mount. -->
                            <ChannelControls
                                @slider-update="(v) => emit('sliderUpdate', v)"
                                @keyframes-update="(v) => emit('keyframesUpdate', v)"
                                @layer-config-update="
                                    (v) => onLayerConfigUpdate(host.name, v)
                                "
                                @scrub-start="emit('scrubStart')"
                                @scrub-end="emit('scrubEnd')"
                                :animation="host.animation"
                                :is-playing="isPlaying"
                                :layer-config="host.layer"
                                :blend-available="host.blendAvailable"
                                :active="storedControls.selectedAnimation == host.name"
                            >
                                <!-- X.KF.W13X.mobile (UIA-KF-008) — the scene
                                     facet body renders ONLY on its own surface,
                                     gated here in the one pane host so no scene
                                     can forget (easing Curve and spring Physics
                                     were ungated and stacked under Controls,
                                     Keyframes and Timeline). -->
                                <template v-if="selectedIsFacet" #tabs-content>
                                    <slot
                                        name="tabs-content"
                                        :selected-animation="
                                            storedControls.selectedAnimation
                                        "
                                        :is-playing="isPlaying"
                                    ></slot>
                                </template>
                            </ChannelControls>
                        </component>
                        </MountTurn>
                    </template>

                    <!-- X.KF.W13V.s2 (§0cw ESC-s-1 (b)) — a master-clock channel
                         (Sequence) paints no one Animation, so no ChannelControls
                         host is born for it; its one surface is the Timeline pane
                         in Sequence mode — the items as lanes, re-timed on the lane,
                         the master scrub as the playhead. -->
                    <MountTurn v-for="host in sequenceHosts" :key="host.name">
                    <component
                        :is="isMobileLayout ? 'div' : FadingScroll"
                        v-show="storedControls.selectedAnimation == host.name"
                        v-bind="
                            isMobileLayout
                                ? {}
                                : { axis: 'y', fadeEnd: !edges.footed.has(host.name), fadeStart: !edges.headed.has(host.name) }
                        "
                        :data-fold-key="host.name"
                        class="controls-surface"
                    >
                        <SequenceTimeline :source="host.sequence" />
                    </component>
                    </MountTurn>

                    <!-- Persistent controls ribbon (its actions address one
                         Animation's keyframes, so a Sequence host carries none). -->
                    <MountTurn v-if="storedControls.selectedAnimation && !selectedIsSequence">
                        <RibbonBar :stored-controls="storedControls" />
                    </MountTurn>
                </component>
            </div>
        </component>
    </DefinePaneBody>

    <!-- ── MOBILE (< 1024px): the adopted glass-ui Sheet (detented) ──────────
         Held permanently OPEN (peek is the resting state — the sheet's grip is
         the re-open affordance and carries the ladder for the keyboard); the
         store `isControlsPanelOpen` fact rides `v-model:detent` (peek ↔
         expanded). glass's `useSheetDetents` owns the detent math, the drag and
         the fling. `:modal="false"` is the former `mode="live-behind"`: reka's
         non-modal arm drops the focus trap, page aria-hidden and the scrim, so
         the page-behind stage stays visible + interactive. The sheet's own
         dismissals (the ✕, Esc, an outside press, a flick onto 0) request a
         close; the sheet stays mounted and PARKS at peek — the store fact goes
         false, never the dialog's open. -->
    <Dialog
        v-if="isMobileLayout && showSheet"
        :modal="false"
        :open="sheetMounted"
        @update:open="(open: boolean) => { if (!open) emit('setControlsPanelOpen', false); }"
    >
        <!-- An upright phone's sheet truly closes: it is there only while the
             controls are open (the transport dock's Controls seat opens it),
             so the stage holds the screen at rest. It arrives and leaves by a
             fade on the site's own clock (`fadeSheet`, `sheetLeaving`; under
             reduced motion it arrives by glass's own fade): on
             its way out the plate and glass's frost under it fade where they
             stand, and glass closes the dialog only once they are at opacity
             0, so glass's drop to its chrome floor and its removal are never
             seen. A short landscape phone
             keeps the side rail, always shown. -->
        <!-- KF-SKEL-9 — the `controls-drawer--stage-*` emission is DELETED (the
             decision is the emitter's, taken whole in `AnimationControlsGroup`;
             the rationale, including why ADOPT is barred, lives at that site so
             the nine names have one home and not three). -->
        <!-- D-B1 — the sheet's bottom edge sits ABOVE the menubar: the sheet
             pins `bottom: 0` at zero specificity (`:where()`, sheet/styles.css:
             "a consumer's own sizing utility WINS"), so the lift is a `:style`
             on the content element (merged onto the portalled
             `[data-slot=sheet-content]`), NEVER a scoped selector: a Teleport
             child is not this component's subTree, so the consumer's `data-v-*`
             cannot reach it (MISS-1). The STABLE band (the monotonic peak of the
             measured menubar, layout.css) over the live one: the sheet's bottom
             edge must never drop mid-session when the menubar momentarily
             measures shorter; over-reservation only ever keeps the subject MORE
             clear; and no cycle forms — the lift does not feed the menubar's
             measure. SS-13 measures the tether at both detents.
             X.KF.W13V.s (OA-40) — the lift is the WHOLE transport band
             (`--stage-bottom-inset` = the bottom anchor + the stable band,
             layout.css), not the band depth alone: `--dock-band-reserve-stable`
             omitted the anchor the transport floats at, so the sheet's bottom
             edge sat ≈49 px INSIDE the transport and the collapsed pill
             covered its last control row (the owner's "fill mode"). The
             sheet now rests on top of the transport, never under it. -->
        <!-- X-DS r8 pass 11 (KF-C11-01) — focus never lands in a parked
             peek's clipped body: a control focused outside the peek's port
             opens the sheet (where the body scrolls), and a parked port always
             rests at its top, so the peek re-shows its title row. -->
        <!-- X-DS pass 13 (KF-C17-02) — the peek is a
             RESTING state, not a dialog the user opened: reka's open auto-focus
             would move focus into the ✕ on page load (script focus matches
             :focus-visible, so a lone ring on the ✕). Prevented, focus stays
             on the page until the user tabs in. Glass rider on O-87/O-88. -->
        <SheetContent
            :side="sheetSide"
            :detents="snapPoints"
            v-model:detent="activeSnap"
            scroll
            class="controls-drawer-content"
            :data-rung="rung"
            :data-leaving="sheetLeaving ? '' : undefined"
            :data-awaiting="awaiting && isShortLayout ? '' : undefined"
            :style="sheetStyle"
            @click.capture="onParkedHeaderPress"
            @open-auto-focus.prevent
            @close-auto-focus="onSheetCloseAutoFocus"
            @interact-outside="onSheetOutside"
            @focusin="onSheetFocusIn"
            @focusout="onSheetFocusOut"
        >
            <!-- reka DialogContent wants a labelling title; keep it off-screen
                 (the visible facet panels carry their own headings). -->
            <DialogTitle class="sr-only">Animation controls</DialogTitle>
            <!-- An upright phone: the opened sheet's first row holds what the
                 dock leaves out at rest, so its scrub keeps its length: Reset
                 (to the start) and, where the scene has two or more channels,
                 the channel the controls edit. A landscape phone's transport
                 keeps both. With one channel the section the sheet holds
                 carries Reset on a labelled row at its foot (useSheetReset.ts),
                 and this row gives way. -->
            <div v-if="!isShortLayout && !resetCarried()" class="sheet-head-row">
                <SheetResetButton @reset="emit('reset')" />
                <Select
                    v-if="channelNames.length > 1"
                    :model-value="storedControls.selectedAnimation ?? ''"
                    @update:model-value="(key) => emit('selectAnimation', String(key))"
                >
                    <SelectTrigger aria-label="Channel to edit" class="min-w-0 flex-1">
                        <SelectValue class="min-w-0 flex-1 text-start" />
                    </SelectTrigger>
                    <SelectContent>
                        <SelectGroup>
                            <SelectItem v-for="name in channelNames" :key="name" :value="name">
                                {{ name }}
                            </SelectItem>
                        </SelectGroup>
                    </SelectContent>
                </Select>
            </div>
            <!-- An upright phone's pane is not born with the sheet: it is
                 mounted a part at a time while the page is idle, parked unseen,
                 and carried into this slot once the opening sheet's plate
                 shows, and back to its park when it has closed (the Teleport
                 below), so the press waits for none of it. `display: contents`: the pane is the
                 sheet region's body row, as if it stood here itself. -->
            <div v-if="!isShortLayout" ref="paneSlot" class="sheet-pane-slot"></div>
            <ReusePaneBody v-else />
        </SheetContent>
    </Dialog>
    <div v-if="uprightPhone && paneWarm" ref="panePark" class="sheet-pane-park" hidden></div>
    <Teleport v-if="paneHome" :to="paneHome">
        <ReusePaneBody />
    </Teleport>

    <!-- ── DESKTOP (≥ 1024px): the naked rail column ──────────────────────────
         T.B4 (OD-5, VERDICT #7): the surrounding pane is GONE — the rail is a
         NAKED grid column; the [rail] track collapse IS the open/close axis. -->
    <!-- X-DS r4 pass 5 (KF-C24-01) — the rail's surface scrollers land their
         fold on content (useFoldLanding): never in a gap between rows. -->
    <div
        v-else-if="!isMobileLayout"
        ref="railEl"
        v-show="showSheet"
        @transitionend="onPanelTransitionEnd"
        :class="[
            'controls-pane-wrapper col-start-1 row-start-1 min-w-0 relative z-controls',
            storedControls.isControlsPanelOpen
                ? 'controls-pane--open'
                : 'controls-pane--closed',
            isPaneHovered ? 'controls-pane--hovered' : '',
            isPaneIdle ? 'controls-pane--idle' : '',
        ]"
    >
        <ReusePaneBody />
    </div>
</template>

<script setup lang="ts">
import type { AnimationGroup } from "@mkbabb/keyframes.js";
import type { AnimationLayerConfig } from "@mkbabb/keyframes.js";
import type { KeyframesAnimation } from "@mkbabb/keyframes.js";
import {
    BUILT_IN_SURFACES,
    type ControlSurface,
    type StoredAnimationGroupControlOptions,
} from "@state";
import { Card } from "@mkbabb/glass-ui/card";
import { Dialog, DialogTitle } from "@mkbabb/glass-ui/dialog";
import { FadingScroll } from "@mkbabb/glass-ui/fading-scroll";
import { SheetContent } from "@mkbabb/glass-ui/sheet";
import {
    Select,
    SelectContent,
    SelectGroup,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@mkbabb/glass-ui/select";
import { createReusableTemplate, useEventListener, useMediaQuery } from "@vueuse/core";
import {
    type ComponentPublicInstance,
    computed,
    nextTick,
    onBeforeUnmount,
    onMounted,
    provide,
    ref,
    shallowRef,
    useTemplateRef,
    watch,
} from "vue";
import type { StageReserve, TransportChannel } from "../transport/transportSource";
import { afterViewTransition, viewTransitionRunning } from "@utils/viewTransition";
import { whenIdle } from "@utils/whenIdle";
import ChannelControls from "./channel-controls/ChannelControls.vue";
import RibbonBar from "./RibbonBar.vue";
import SheetResetButton from "./SheetResetButton.vue";
import { SHEET_RESET_KEY, provideSheetReset } from "./composables/useSheetReset";
import { PANE_SHOWN_KEY } from "./composables/usePaneShown";
import SequenceTimeline from "../timeline/SequenceTimeline.vue";
import { useControlsLayout } from "./composables/useControlsLayout";
import { PHONE_QUERY, SHEET_DETENTS, SHORT_PHONE_QUERY, UPRIGHT_PHONE_QUERY } from "./sheetDetents";
import { MountTurn, onNextFrame, provideMountTurns } from "./composables/useMountTurns";
import { useStageReserve } from "./composables/useStageReserve";
import type { SheetRung } from "./composables/useStageReserve";
import { FOLD_EDGES_KEY, useFoldLanding } from "./composables/useFoldLanding";
// The sheet's bottom lift above the menubar is the `bottom` style set on
// `<SheetContent>` in the template (D-B1; glass 10's sheet pins `bottom: 0` at
// zero specificity, and its 7.0.0 `--drawer-inset-block-end` lever is gone).

// The shared control-pane body: defined once (DefinePaneBody), reused in the
// mobile Sheet AND the desktop rail (ReusePaneBody) — the ONE body, two homes.
const [DefinePaneBody, ReusePaneBody] = createReusableTemplate();

// X-DS r4 pass 5 (KF-C24-01) — the desktop rail (null on the phone sheet).
// r4 pass 6 (KF-C25-01) — a scroller whose fold sits on a row's foot (and rests
// at the top) drops its end fade, so the whole row is not faded.
// r8 pass 8 (KF-C8-01) — and one resting at its end with its top edge between
// rows drops its start fade.
const edges = useFoldLanding(useTemplateRef<HTMLElement>("railEl"));

const props = defineProps<{
    animationGroup: AnimationGroup<any>;
    blendAvailable: boolean;
    // T.B1-β STAGE 1 — the facility channel axis (host mounts derive from the
    // painting channels when present; the group axis is the fallback).
    // `| undefined` explicit — bound, never omitted, by the group above.
    channels?: TransportChannel[] | undefined;
    storedControls: StoredAnimationGroupControlOptions;
    hideControls?: boolean;
    // The mobile STAGE mode-class (H.W7.S1c). X.KF.W13X.mobile (UIA-KF-217) —
    // the pane no longer reads it: the detent ladder is one ladder for every
    // mode (the editor rung was lowered onto the stage floor). The binding in
    // AnimationControlsGroup (`.transport`'s file) retires with this
    // declaration; until then it is declared so it does not fall through.
    stageMode?: "subject" | "editor" | "storyboard" | undefined;
    isPlaying: boolean;
    /** The page's first pane: the store it finds is what the address asked for
     *  (or a press that came before the pane), so its sheet is born as the
     *  store says. A pane that arrives with a change of scene is born shut. */
    first?: boolean;
    /** The stage already keeps the room of the open sheet. */
    stageHeld?: boolean;
}>();

const emit = defineEmits<{
    (e: "sliderUpdate", val: { t: number; animation: KeyframesAnimation<any> }): void;
    (e: "keyframesUpdate", val: { animation: KeyframesAnimation<any> }): void;
    (
        e: "layerConfigUpdate",
        name: string,
        val: Partial<AnimationLayerConfig>,
    ): void;
    (e: "scrubStart"): void;
    (e: "scrubEnd"): void;
    // X.KF.W13T.k3 · ESC-k2-1 (§0ar) — the panel-open write goes to its owner,
    // `AnimationControlsGroup`, which resolves the group's stored options
    // (`getStoredAnimationGroupControlOptions`). The pane still READS
    // `storedControls` — the same reactive store object — so a read right after
    // the owner's synchronous write is already current. (X.KF.W13X.r4pane ·
    // A2-KE-L1-23: the channel-controls registry emit is gone; the selected
    // host publishes its typed commands into the owner's seat itself.)
    (e: "setControlsPanelOpen", open: boolean): void;
    // KF-M1 — the sheet's settled reserve on the stage (useStageReserve).
    (e: "stageReserve", reserve: StageReserve): void;
    // The upright phone sheet's first row: Reset and the channel select (the
    // dock leaves them out at rest).
    (e: "reset"): void;
    (e: "selectAnimation", name: string): void;
}>();

/** The channels the sheet's select offers: the scene's, else the group's. */
const channelNames = computed(
    () => props.channels?.map((c) => c.name) ?? Object.keys(props.animationGroup.animations),
);

// ── T.B1-β STAGE 1 — the host axis ───────────────────────────────────────────
interface ControlHost {
    name: string;
    animation: KeyframesAnimation<any>;
    layer: AnimationLayerConfig | undefined;
    blendAvailable: boolean;
}

// ── LP-1 (X.KF.W12.b) — THE WRITE→RENDER EDGE ────────────────────────────────
// The group is `shallowRef(markRaw(…))`-held and every layer object hangs off
// that never-proxied graph, so no engine write is observable to Vue: the
// engine's `setLayerConfig` is `Object.assign(entry.layer, config)` +
// `invalidateEntries()`, which flips a private dirty flag and publishes no
// event, and `singleTarget` is a plain getter re-derived on the engine's own
// schedule. Every controlled widget in the layer panel was therefore frozen at
// the value it read at mount — including for the user's OWN write.
//
// The edge is this component's `controlHosts` projection: it depends on
// `layerRevision`, which the one demo write path bumps AFTER the engine has
// written (`onLayerConfigUpdate` — the parent's handler runs synchronously
// inside `emit`, and it is the engine's `setLayerConfig`), and it re-reads the
// whole prop surface from the engine at that moment — a fresh `layer` snapshot
// (a new object identity, so the panel's props change and every widget renders
// the engine's post-write truth, engine normalisation included) AND
// `blendAvailable` from the group's live `singleTarget` (the LP-1 rider: both
// operands of the weight gate were untracked reads). The parent's
// `blendAvailable` prop stays a re-derivation trigger (a parent re-render with
// a changed reading re-runs this projection); the VALUE is always the group's.
//
// What this edge does NOT cover, stated so nobody reads it as more: a layer
// write that never crosses this component (a scene calling the group directly,
// or a `transitionLayer` spring advancing `weight` per frame) is invisible until
// the next write through here. A live subscription needs an engine-side seam
// (`invalidateEntries` is dirty-flag-only) — that ask is KF.W5's, declared at
// the wave record, never a demo-side poke into the engine's objects.
const layerRevision = shallowRef(0);

const onLayerConfigUpdate = (
    name: string,
    config: Partial<AnimationLayerConfig>,
) => {
    // The parent's handler is the engine write (AnimationControlsGroup →
    // useAnimationGroupActions.updateLayerConfig → group.setLayerConfig); it
    // has completed when `emit` returns.
    emit("layerConfigUpdate", name, config);
    layerRevision.value += 1;
};

const controlHosts = computed<ControlHost[]>(() => {
    // Tracked inputs: the revision (every write through this edge) and the
    // parent's reading (a re-derivation trigger); the values are the group's.
    void layerRevision.value;
    void props.blendAvailable;
    const blendAvailable = props.animationGroup.singleTarget;
    const snapshot = (
        layer: AnimationLayerConfig | undefined,
    ): AnimationLayerConfig | undefined => (layer ? { ...layer } : undefined);

    if (props.channels && props.channels.length > 0) {
        return props.channels.flatMap((c) =>
            c.animation
                ? [
                      {
                          name: c.name,
                          animation: c.animation,
                          layer: snapshot(
                              props.animationGroup.animations[c.name]?.layer,
                          ),
                          blendAvailable,
                      },
                  ]
                : [],
        );
    }
    return Object.entries(props.animationGroup.animations).map(
        ([name, groupObject]) => ({
            name,
            animation: groupObject.animation,
            layer: snapshot(groupObject.layer),
            blendAvailable,
        }),
    );
});

// X.KF.W13X.esc1 (ESC-mobile-1 · A2-KE-L1-10 · KFA-156 · UIA-KF-104) — ONE
// host, the selected channel's. The per-channel UI state the hidden copies kept
// alive lives in the store (`getChannelControlsState`), so a channel swap
// mounts the new channel's host and it reads its state back.
const selectedControlHosts = computed(() =>
    controlHosts.value.filter((h) => h.name === props.storedControls.selectedAnimation),
);

// owner-1112 (item 6, "page transitions are slow, jittery, and laggy") — THE
// HOST ARRIVES AFTER THE SWAP. The pane is the scene's own (keyed on its store
// key), so a swap mounts it inside the View Transition's update callback,
// while the platform holds the page's rendering. The selected channel's host
// (its sliders, fields, selects and facet) was most of that callback (served,
// 1440 x 900, GPU: the swap's one long frame fell from 43 ms to 32 ms with
// the host left out; the pane's frame cost almost nothing).
// FORTY-SIXTH A (K-1) — and it waits for the transition's end, not for two
// frames: mounted two frames in, it was one task of 55 to 154 ms inside the
// docks' 210 ms glide (1440 and 844 x 390, every page change into the cube),
// which the main thread animates, so the plate stood at its old width while
// the compositor carried its seats past its ends, and the width then landed
// 79 to 96 % in one frame. A pane mounted inside a running transition mounts
// its host in the first frame after it, fading in (`arrive`). Outside a swap
// (a panel opening) the host mounts with the pane, as before. On a desk or a
// landscape phone the page's first pane arrives in the same way, a frame after
// the frame that holds it: mounted together they were one task.
const hostArrives = viewTransitionRunning() || (!!props.first && !matchMedia(UPRIGHT_PHONE_QUERY).matches);
const hostShown = ref(!hostArrives);
let stopArrival: (() => void) | null = null;
onMounted(() => {
    if (hostShown.value) return;
    stopArrival = afterViewTransition(() => {
        stopArrival = null;
        hostShown.value = true;
    });
});
onBeforeUnmount(() => stopArrival?.());
const shownControlHosts = computed(() => (hostShown.value ? selectedControlHosts.value : []));
// FIFTY-FOURTH I (FULLY in) — the pane arrives whole. Its frame alone came in
// with the page and stood empty (a blank slab at 1440, the ribbon at its foot)
// until its host mounted after the swap and filled it. While the host waits
// the pane stands unseen (laid out, so nothing moves): the desk's pane body
// (`controls-pane--awaiting`), or a landscape phone's whole side sheet
// (`data-awaiting`: its frosted plate is the pane's frame there). In the frame the host mounts it fades in whole,
// frame and controls together, over glass's entrance clock (200 ms,
// ease-out). A Web Animation on whichever element is the pane's frame in that
// frame (the pane body, or the portalled side sheet); it runs the same under
// reduced motion, a fade, never a cut.
const awaiting = computed(() => !hostShown.value);
watch(
    hostShown,
    (shown) => {
        if (!shown) return;
        const pane = paneEl.value;
        const el = isShortLayout.value ? sheetEl() : pane instanceof Element ? pane : (pane?.$el as Element | undefined);
        if (typeof el?.animate !== "function") return;
        const ease = getComputedStyle(el).getPropertyValue("--ease-out").trim() || "ease-out";
        el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200, easing: ease, fill: "backwards" });
    },
    { flush: "post" },
);

// X.KF.W13V.s2 — the master-clock channels (Sequence): the Timeline pane's
// Sequence mode mounts on these instead of a ChannelControls host.
const sequenceHosts = computed(() =>
    (props.channels ?? []).flatMap((c) =>
        c.sequence ? [{ name: c.name, sequence: c.sequence }] : [],
    ),
);
const selectedIsSequence = computed(() =>
    sequenceHosts.value.some((h) => h.name === props.storedControls.selectedAnimation),
);

// X.KF.W13X.mobile (UIA-KF-008) — a scene facet (easing Curve, spring Physics,
// cube Matrix Controls) is any surface outside the BUILT_IN triad.
const selectedIsFacet = computed(
    () =>
        !BUILT_IN_SURFACES.includes(
            props.storedControls.selectedControl as ControlSurface,
        ),
);

// Whether the pane/sheet has anything to show (the former `v-show` predicate).
const showSheet = computed(
    () => !!props.storedControls.selectedAnimation && !props.hideControls,
);


const {
    isPanelTransitionDone,
    onPanelTransitionEnd,
    isPaneHovered,
    isPaneIdle,
    onPaneMouseEnter: paneMouseEnter,
    onPaneMouseLeave: paneMouseLeave,
} = useControlsLayout(props.storedControls);

// X-DS r8 pass 7 (KF-C7-01) — the desktop rail's landed port edges, for a facet
// that bounds its own port under its title (null on the phone sheet, where the
// sheet's one port scrolls the pane whole and no facet bounds itself).
provide(
    FOLD_EDGES_KEY,
    computed(() => (isMobileLayout.value ? null : edges.value)),
);

// ── T.H3-ADOPT — the mobile Sheet open/detent state (was useSheetState) ──────
// The 1023px mobile boundary (the SAME the sheet CSS + the mount-reset use).
const isMobileLayout = useMediaQuery(PHONE_QUERY);

// MOBILE MOUNT-RESET (peek by default) — the S.G1 S1a three-writer peek cure
// head, preserved: on the mobile layout the sheet is born at PEEK per scene
// entry (the wrapper remounts per scene via the group superKey boundary), so
// this setup-time reset overrides the store's persisted/default open fact.
if (isMobileLayout.value && !props.first) {
    emit("setControlsPanelOpen", false);
}

// The detent ladder. A detent `t` is a SIZE of the viewport (`t · 100dvh`, or
// `t · 100dvw` for a side sheet; glass 10's Sheet), and the sheet is lifted
// above the transport band (D-B1, `--stage-bottom-inset`), so a bottom rung `t`
// leaves `1 − b − t` of stage above it. PEEK is the grab-handle rest (the glass
// chrome floor wins below it); OPEN keeps the 0.45 unoccluded stage floor, net
// of the ~0.11 top-dock band: `1 − b − t − 0.11 ≥ 0.45`, so 0.36 holds it up to
// b = 0.08 (a 64px band on 800px).
// X.KF.W13X.mobile (UIA-KF-217 · A2-KE-L2-10) — ONE open rung for every stage
// mode, plus a FULL rung for editing. The 0.62 editor rung was floor-exempt and
// covered the spring track at every phone (the sheet top at 169-260 against the
// track's bottom at 319-429), and the 0.36 rung left the pane a 171-257px scroll
// window for 700+px of controls. The editor rung is lowered onto the floor, and
// the editing room moves to a third rung the user asks for: FULL is the whole
// band between the two docks, the sheet's size capped at the band by
// `fullBand` below (so the rung reads 1 and the cap is the band, whatever the
// dock heights measure).
// X.KF.W13X.mobile (A2-KE-L2-3) — on a short viewport (a phone in landscape,
// ≤ 500px tall) the bottom ladder is degenerate: the glass chrome floor (204px)
// exceeds both 0.12 and 0.36 of 390px, so PEEK and OPEN were the same box and
// covered the whole stage band. There the sheet is the desktop rail's analogue,
// a RIGHT side sheet between the two dock bands, whose rungs are widths. Its
// rest is the rail itself, not a grip strip: a 0.12 strip (112px at 932) crushed
// the pane to a sliver whose controls overflowed into the notch band. PEEK 0.36
// rests the rail (304px at 844, the stage's centred subject clear of it at 540),
// OPEN 0.46 keeps the subject's centre clear (the sheet's edge at 456 > 422),
// FULL 0.6 is the editing room.
const isShortLayout = useMediaQuery(SHORT_PHONE_QUERY);
const detents = computed(() => (isShortLayout.value ? SHEET_DETENTS.short : SHEET_DETENTS.upright));
const sheetSide = computed(() => (isShortLayout.value ? "right" : "bottom"));
// An upright phone has no resting peek: the sheet is closed (absent) or at
// OPEN or FULL. PEEK is the landscape rail's rest only; 0 says "none".
const PEEK_SNAP = computed(() => detents.value.peek);
const OPEN_SNAP = computed(() => detents.value.open);
const FULL_SNAP = computed(() => detents.value.full);
const snapPoints = computed(() =>
    isShortLayout.value
        ? [PEEK_SNAP.value, OPEN_SNAP.value, FULL_SNAP.value]
        : [OPEN_SNAP.value, FULL_SNAP.value],
);
/** The sheet's dialog is open: always as the landscape rail, and on an
 *  upright phone while the controls are open and while the plate fades out. */
const sheetMounted = computed(
    () => isShortLayout.value || props.storedControls.isControlsPanelOpen || sheetFading.value,
);
/** An upright phone's plate holds opacity 0: on its way out (fading, then
 *  closed by glass at opacity 0) and until its arrival's fade begins. */
const sheetLeaving = computed(
    () => !isShortLayout.value && (!props.storedControls.isControlsPanelOpen || sheetArriving.value),
);

// The band the sheet lives in: above the transport, below the top dock. The
// bottom sheet's FULL rung is capped at it; the side sheet spans it.
const fullBand = "calc(100dvh - var(--stage-top-inset) - var(--stage-bottom-inset))";
// `--sheet-room`: the sheet's block size where it opens (an upright phone's
// OPEN rung; the landscape side sheet's band between the docks), for a
// surface that sizes its subject to stand whole in it (EasingSidebar's plot).
const sheetStyle = computed(() =>
    isShortLayout.value
        ? {
              top: "var(--stage-top-inset)",
              bottom: "var(--stage-bottom-inset)",
              height: "auto",
              "--sheet-room": "calc(100dvh - var(--stage-top-inset) - var(--stage-bottom-inset))",
          }
        : { bottom: "var(--stage-bottom-inset)", maxBlockSize: fullBand, "--sheet-room": `calc(${OPEN_SNAP.value} * 100dvh)` },
);

// The store open-fact ↔ the Sheet's active rung. Closed ⇒ PEEK; open ⇒ OPEN,
// or FULL once the user has taken the sheet there (`atFull`, local: the store
// knows open/closed only). A drag, fling or grip key lands on the NEAREST rung;
// a null or a flick onto 0 reads as peek.
const atFull = shallowRef(false);
// An upright phone's sheet arrives and leaves by a fade on the site's own
// clock (arriving, it fades in as glass's detent sheet rises into place). On
// its way out, the dialog stays open at the rung it stood on while the plate
// fades where it stands; once the fade has run, glass closes it, unseen
// (glass's own exit slides a sheet with detents off on its spring). The fade
// is a Web Animation: it turns round from the opacity it has, and the close
// waits on it. It runs on glass's `--sheet-fade` on the sheet's root, which
// the plate and glass's frost under it both paint at, so the
// two never part. Reduced motion leaves by the same fade, shorter, and arrives
// by glass's own: there glass fades a sheet with detents in where it stands,
// the plate and its frost on one clock.
const reducedMotion = useMediaQuery("(prefers-reduced-motion: reduce)");
const SHEET_IN_MS = 200;
const SHEET_OUT_MS = 180;
const SHEET_REDUCED_MS = 140;
const sheetFading = shallowRef(false);
// A plate that mounts arrives once its first frame is painted (that frame
// mounts the pane and can run long), so its whole fade is seen.
const sheetArriving = shallowRef(false);
let sheetFade: Animation | null = null;
const cancelFade = (): void => {
    sheetFade?.cancel();
    sheetFade = null;
};
/** The plate's opacity as it reads now (null when there is no plate). */
const sheetOpacity = (): number | null => {
    const el = sheetEl();
    return el ? Number(getComputedStyle(el).opacity) : null;
};
/** Fade the plate and its frost from `from` to `to` (glass's `--sheet-fade`
 *  on the sheet's root, the plate's parent); null when there is no plate. */
const fadeSheet = (from: number, to: 0 | 1): Animation | null => {
    const el = sheetEl();
    const root = el?.parentElement?.closest<HTMLElement>('[data-slot="sheet"]');
    if (!el || !root || typeof root.animate !== "function") return null;
    cancelFade();
    const fallback = to === 1 ? "ease-out" : "ease-in";
    const token = getComputedStyle(el).getPropertyValue(`--${fallback}`).trim();
    // Filled both ways: a fade started as the sheet arrives can take a start
    // time a little after the next frame's (Chromium, on a loaded machine),
    // and with no backward fill that frame painted the plate whole.
    const timing = (easing: string): KeyframeAnimationOptions => ({
        duration: reducedMotion.value ? SHEET_REDUCED_MS : to === 1 ? SHEET_IN_MS : SHEET_OUT_MS,
        easing,
        fill: "both",
    });
    const frames = [{ "--sheet-fade": from }, { "--sheet-fade": to }];
    try {
        sheetFade = root.animate(frames, timing(token || fallback));
    } catch {
        // An easing this engine cannot read (a `linear()` token on an older one).
        sheetFade = root.animate(frames, timing(fallback));
    }
    return sheetFade;
};
const endFade = (): void => {
    // glass returns focus to the opener when the dialog closes on a focus
    // inside it; after a touch it is let go instead (`onSheetCloseAutoFocus`).
    const held = document.activeElement;
    if (touchInput && held instanceof HTMLElement && sheetEl()?.contains(held)) held.blur();
    sheetFading.value = false;
    atFull.value = false;
    restPort();
};
const arrive = (from: number): void => {
    sheetArriving.value = false;
    bornHeld.value = false;
    const fade = fadeSheet(from, 1);
    fade?.finished.then(() => {
        if (sheetFade === fade) cancelFade();
    }, () => {});
};
/** A plate that is not on the page yet. Under reduced motion glass's own fade
 *  brings it in (a fade of the site's over it ended first, and the plate dipped
 *  back to glass's in its next frame). */
function arriveNew(): void {
    if (reducedMotion.value) return;
    sheetArriving.value = true;
    void nextTick(() =>
        requestAnimationFrame(() =>
            requestAnimationFrame(() => {
                if (sheetArriving.value) arrive(0);
            }),
        ),
    );
}
watch(
    () => props.storedControls.isControlsPanelOpen,
    (open, was) => {
        const upright = isMobileLayout.value && !isShortLayout.value;
        // Read before the plate's state is written (a running fade's value).
        const shown = upright ? sheetOpacity() : null;
        sheetArriving.value = false;
        if (!open && was && upright) {
            sheetFading.value = true;
            void nextTick(() => {
                const fade = fadeSheet(shown ?? 1, 0);
                if (!fade) return endFade();
                // One frame at 0 is painted before glass closes the dialog.
                fade.finished.then(() => {
                    if (sheetFade === fade) requestAnimationFrame(() => sheetFade === fade && endFade());
                }, () => {});
            });
            return;
        }
        sheetFading.value = false;
        if (!open) atFull.value = false;
        if (!open || !upright) return;
        // A plate still shown (on its way out) turns back from where it is.
        if (shown !== null) {
            void nextTick(() => arrive(shown));
            return;
        }
        arriveNew();
    },
);
// The page's first pane, born with its sheet open, arrives as a press's does;
// where the stage already keeps the sheet's room, it keeps it.
const bornHeld = shallowRef(props.first === true && props.stageHeld === true);
if (props.first && props.storedControls.isControlsPanelOpen && isMobileLayout.value && !isShortLayout.value) arriveNew();
onBeforeUnmount(cancelFade);
const activeSnap = computed<number | null>({
    get: () =>
        !props.storedControls.isControlsPanelOpen && !sheetFading.value
            ? PEEK_SNAP.value
            : atFull.value
              ? FULL_SNAP.value
              : OPEN_SNAP.value,
    set: (v: number | null) => {
        const t = v ?? 0;
        const nearest = snapPoints.value.reduce((a, c) =>
            Math.abs(c - t) < Math.abs(a - t) ? c : a,
        );
        // A flick onto 0 (or a null) closes an upright sheet; the landscape
        // rail parks at its PEEK as before. A close keeps the rung the plate
        // stood on while it fades (the close resets it).
        const closes = isShortLayout.value ? nearest === PEEK_SNAP.value : v === null || t <= 0;
        if (!closes) atFull.value = nearest === FULL_SNAP.value;
        emit("setControlsPanelOpen", !closes);
    },
});

// A press on either dock (or a list one opened) never closes the sheet: the
// Controls seat is one of them, and a press that closed the sheet on its way
// down would reopen it on its click. A press on the stage still lowers it.
const KEEPS_SHEET = "[data-dock-tether], [data-reka-popper-content-wrapper], [role=listbox], [role=menu]";
// A touch's outside press is judged at its click, after the pointerup: by then
// a press on Play has swapped its glyph, so the pressed node is out of the
// document and can no longer say where it was. Each press is read where it
// lands, while its target is still in place.
const keptPresses = new WeakSet<Event>();
// Whether the last input was a touch: a sheet put away by touch returns no
// focus to the seat that opened it (on a touch screen that focus only raises
// the seat's tooltip, which then stood for a second); a key still does.
let touchInput = false;
useEventListener(
    () => (isMobileLayout.value ? document : null),
    "pointerdown",
    (e: PointerEvent) => {
        touchInput = e.pointerType === "touch" || e.pointerType === "pen";
        if (e.target instanceof Element && e.target.closest(KEEPS_SHEET)) keptPresses.add(e);
    },
    { capture: true, passive: true },
);
useEventListener(
    () => (isMobileLayout.value ? document : null),
    "keydown",
    () => {
        touchInput = false;
    },
    { capture: true, passive: true },
);
const onSheetCloseAutoFocus = (e: Event): void => {
    if (touchInput) e.preventDefault();
};
const onSheetOutside = (e: Event): void => {
    const original = (e as CustomEvent<{ originalEvent?: Event }>).detail?.originalEvent;
    const target = original?.target ?? e.target;
    if ((original && keptPresses.has(original)) || (target instanceof Element && target.closest(KEEPS_SHEET))) {
        e.preventDefault();
        return;
    }
    // reka takes whatever held focus as the dialog mounted for its trigger, and
    // a press on the trigger closes nothing. A change of scene leaves focus on
    // the scene's host, so the whole stage was the trigger of a sheet that
    // opened with the scene: a press there closes it here.
    if (original?.type === "pointerdown") emit("setControlsPanelOpen", false);
};

// ── With one channel, Reset is a labelled row at the section's foot ──
const { api: sheetResetSeat, carried: resetCarried } = provideSheetReset(
    computed(() => isMobileLayout.value && !isShortLayout.value && channelNames.value.length < 2),
    () => emit("reset"),
);
provide(SHEET_RESET_KEY, sheetResetSeat);

// ── P2f — the upright phone's pane, mounted ahead and parked ────────────
// The first Controls press used to mount the whole pane: a 200 ms task on a
// 4x phone before the sheet's first frame. Reaching for the seat could not
// help there: on a touch screen the hand "enters" the seat at the press. The
// pane is now mounted while the page is idle, after the scene has landed, one
// part to an idle period (`useMountTurns`: whole, the mount held a playing
// scene still for that same 200 ms), parked unseen. A press that comes first
// takes the parts left by the frame.
// The press opens the sheet alone. The pane is carried into its slot (not
// remounted) in the frame after the plate starts to show, and fades in there;
// it goes back to the park when the sheet has gone. Parked, it reads nothing
// per frame (`paneShown`, usePaneShown.ts). The landscape rail and the desktop
// column keep the pane where they always had it.
const uprightPhone = computed(() => isMobileLayout.value && !isShortLayout.value && showSheet.value);
const paneWarm = shallowRef(false);
const paneSeated = shallowRef(false);
const paneSlot = useTemplateRef<HTMLElement>("paneSlot");
const panePark = useTemplateRef<HTMLElement>("panePark");
/** Where the pane stands: the open sheet's slot, else its park; none until warm. */
const paneHome = computed<HTMLElement | null>(() =>
    uprightPhone.value && paneWarm.value
        ? ((paneSeated.value ? paneSlot.value : null) ?? panePark.value ?? null)
        : null,
);
const { whole: paneWhole, hurry: hurryPane } = provideMountTurns(
    () => uprightPhone.value,
    () => props.storedControls.isControlsPanelOpen === true,
);
onMounted(() => {
    watch(
        uprightPhone,
        (upright, _was, onCleanup) => {
            if (!upright || paneWarm.value) return;
            let cancel = afterViewTransition(() => {
                cancel = whenIdle(() => {
                    paneWarm.value = true;
                });
            });
            onCleanup(() => cancel());
        },
        { immediate: true },
    );
});
watch(
    () => props.storedControls.isControlsPanelOpen,
    (open) => {
        if (!open || !uprightPhone.value) return;
        paneWarm.value = true;
        hurryPane();
    },
    { immediate: true },
);
// The plate shows and the pane is whole: carry it in, a frame later.
watch(
    () => uprightPhone.value && props.storedControls.isControlsPanelOpen && !sheetArriving.value && paneWhole.value && paneHome.value !== null,
    (ready, _was, onCleanup) => {
        if (!ready || paneSeated.value) return;
        onCleanup(
            onNextFrame(() => {
                paneSeated.value = true;
                void nextTick(() => {
                    const pane = panePort();
                    if (typeof pane?.animate !== "function") return;
                    const ease = getComputedStyle(pane).getPropertyValue("--ease-out").trim() || "ease-out";
                    pane.animate([{ opacity: 0 }, { opacity: 1 }], { duration: SHEET_REDUCED_MS, easing: ease, fill: "backwards" });
                });
            }),
        );
    },
    { immediate: true, flush: "post" },
);
watch(sheetMounted, (mounted) => {
    if (!mounted) paneSeated.value = false;
});
/** The pane can be seen: in the sheet's slot on an upright phone; elsewhere always. */
const paneShown = computed(() => !uprightPhone.value || (paneHome.value !== null && paneHome.value === paneSlot.value));
provide(PANE_SHOWN_KEY, paneShown);

// ── KF-M1 — the visible-stage reserve (D-2 · D-3 · D-28) ──────────────
// The sheet is portalled to <body>, so it is found by its own class.
const sheetEl = () => document.querySelector<HTMLElement>(".controls-drawer-content");
const rung = computed<SheetRung>(() =>
    !props.storedControls.isControlsPanelOpen ? "peek" : atFull.value ? "full" : "open",
);
useStageReserve({
    active: computed(() => isMobileLayout.value && showSheet.value),
    side: sheetSide,
    // The stage makes room as the plate starts to show, not at the press:
    // while the plate waits for its first painted frame, the stage keeps its
    // rest layout.
    rung: computed(() => (sheetArriving.value && !bornHeld.value ? "peek" : rung.value)),
    peek: PEEK_SNAP,
    open: OPEN_SNAP,
    sheetEl,
    publish: (r) => emit("stageReserve", r),
});

// X-DS r9 pass 7 (KF-C7-01) — A PARKED PEEK'S TITLE ROW RAISES THE SHEET.
// The peek shows one row of the pane: the surface's ConfiguratorLayer header
// (its title and the up-chevron). Live in a parked sheet, that header folded
// the layer's body hidden under the peek's clip (403 -> 57 px at 390x844)
// while the sheet stayed at PEEK, so the one obvious control in the peek did
// nothing the user could see, and a second tap unfolded it again. While the
// bottom sheet is parked, a press on a layer header (pointer or key: both
// arrive as `click`) is taken here, in the capture phase before the layer's
// own toggle, and raises the sheet to OPEN: the same open fact the drag and
// the grip key write. The up-chevron then says what the press does. Once the
// sheet is OPEN or FULL the header is the layer's own collapse again. The
// side sheet (a short landscape phone) rests as the rail, its body in view,
// so its headers keep their own toggle. (The sheet's position is glass's:
// since 10.1.1 (G-1) `SheetContent` carries the `fixed` utility, curing the
// SHEET-POSITION row held on O-87/O-88; nothing here overrides it.)
const onParkedHeaderPress = (e: MouseEvent) => {
    if (props.storedControls.isControlsPanelOpen || sheetSide.value !== "bottom") return;
    const sheet = e.currentTarget;
    const target = e.target;
    if (!(sheet instanceof Element) || !(target instanceof Element)) return;
    const header = target.closest("[data-slot=configurator-layer-trigger]");
    if (!header || !sheet.contains(header)) return;
    e.preventDefault();
    e.stopPropagation();
    emit("setControlsPanelOpen", true);
};

// The mobile sheet body scrolls when EXPANDED (glass-ui's Sheet owns the sheet
// motion + rest; the body just needs `overflow-y-auto` at the open detent). The
// desktop path keeps the `isPanelTransitionDone` latch (the max-height
// transitionend gate) — the two dispatch on the layout mode.
// An upright sheet put away while scrolled fades with its body where it stood:
// the port stays a scroller through the fade (an `overflow: clip` box is none,
// so its offset went to the top in the fade's first frame) and rests at its
// top once the plate is out of sight (`endFade`).
const paneScrollable = computed(() =>
    isMobileLayout.value
        ? props.storedControls.isControlsPanelOpen || sheetFading.value
        : isPanelTransitionDone.value && props.storedControls.isControlsPanelOpen,
);

// X-DS r8 pass 11 (KF-C11-01) — a parked peek clips its body (`overflow-hidden`),
// but clipping does not stop a focus or scroll-into-view scroll: Tab (or a tap on
// a row under the fold) scrolled the clipped port to a mid-form fragment that
// could not scroll back, with the title row gone. Two rules, both on the one
// port, both mobile-only:
// (a) focus entering the parked body on a control the peek does not wholly
//     show opens the sheet, so the control is shown where the body scrolls.
//     The browser's focus scroll has already run at `focusin`, so "not wholly
//     shown" reads as: the port (or the page root, which this app never
//     scrolls) has moved, or the control lies outside the port's box. A
//     control the peek shows (its title row) focuses without moving the sheet;
// (b) whenever the sheet parks (the open fact goes false, or focus leaves the
//     sheet while parked), the port and the page root return to their tops.
const paneEl = useTemplateRef<HTMLElement | ComponentPublicInstance>("paneEl");
const panePort = (): HTMLElement | null => {
    const el = paneEl.value;
    if (!el) return null;
    return el instanceof HTMLElement ? el : (el.$el as HTMLElement);
};
const rootScroller = () => document.scrollingElement;
const restPort = () => {
    const port = panePort();
    if (port && port.scrollTop !== 0) port.scrollTop = 0;
    const root = rootScroller();
    if (root && root.scrollTop !== 0) root.scrollTop = 0;
};
const onSheetFocusIn = (e: FocusEvent) => {
    if (props.storedControls.isControlsPanelOpen) return;
    const port = panePort();
    const target = e.target;
    if (!port || !(target instanceof Element) || !port.contains(target)) return;
    const box = port.getBoundingClientRect();
    const rect = target.getBoundingClientRect();
    const moved = port.scrollTop !== 0 || (rootScroller()?.scrollTop ?? 0) !== 0;
    if (moved || rect.top < box.top || rect.bottom > box.bottom) {
        emit("setControlsPanelOpen", true);
    }
};
const onSheetFocusOut = (e: FocusEvent) => {
    const next = e.relatedTarget;
    const sheet = e.currentTarget;
    if (next instanceof Node && sheet instanceof Element && sheet.contains(next)) return;
    if (!props.storedControls.isControlsPanelOpen) restPort();
};
watch(
    () => props.storedControls.isControlsPanelOpen,
    (open) => {
        // A fading sheet rests its port once it is out of sight (`endFade`).
        if (!open && isMobileLayout.value && !sheetFading.value) void nextTick(restPort);
    },
);

</script>

<style scoped src="./ControlsPaneWrapper.css"></style>

<style>
/* P2d — on an upright phone a pane's section titles ("Stagger", "Physics")
   stand one rung down the type scale, glass's subheading (about 20 px) in
   place of its heading (about 26 px): the sheet is a short band under the
   stage, and its title is a label for the rows under it, not a page heading.
   Glass's own token, set on the sheet (theming, not a reshape). */
.controls-drawer-content[data-side="bottom"] {
    --configurator-section-size: var(--type-subheading);
}
/* The upright phone's pane slot (portalled with the sheet, so unscoped): no box
   of its own; the pane carried into it is the sheet region's body row. */
.sheet-pane-slot {
    display: contents;
}
/* A landscape phone's side sheet mounted inside a page change stands unseen
   until its controls arrive after the swap, then fades in whole
   (`awaiting`; the pane's rule, ControlsPaneWrapper.css). Portalled, so
   unscoped. */
.controls-drawer-content[data-awaiting] {
    visibility: hidden;
}
/* The upright phone sheet (portalled, so unscoped): on its way out it holds
   at 0 until glass removes it, and takes no press (the fade itself is the
   wrapper's Web Animation). The hold is glass's `--sheet-fade` on the sheet's
   root, so glass's frost under the plate holds with it. */
.controls-drawer-content[data-side="bottom"][data-leaving] {
    pointer-events: none;
}
/* The sheet floats clear of the screen's edges on all four sides and keeps its
   larger corner, its frost with it. */
[data-slot="sheet"]:has(> .controls-drawer-content) {
    --radius-surface: var(--radius-3xl);
}
[data-slot="sheet"]:has(> .controls-drawer-content[data-side="bottom"][data-leaving]) {
    --sheet-fade: 0;
}
</style>
