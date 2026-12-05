<template>
    <!-- X.KF.W13X.controls · A2-KE-L1-7 — the Controls card is a COMPOSITION
         now, not the owner of five jobs: the options form
         (`ChannelOptionsForm`, with its one guarded commit), the easing row
         (`EasingField`), the ONE drill-in owner (`usePaneStack`: which pane is
         up, what stays mounted through an exit, where focus goes), the ONE
         sub-pane header both sub-panes wear (`SubPaneHeader`), and the ribbon
         mount below. -->
    <div>
        <!-- X-DS pass 1, C1 (KF-C1-07) — no card of its own: the pane host draws the one frame (ControlsPaneWrapper). -->
        <div class="w-full">
            <!-- X-DS pass 9 (KF-C9-07) — ONE pane inset: the column reads glass's
                 `--configurator-pad-inline`, the inset the scene facets'
                 ConfiguratorLayers set (it was `px-4`, a 4 px seam beside them). -->
            <!-- X-DS r6 pass 9 (KF-C9-05) — the main row is glass's
                 ConfiguratorLayer (below), which owns the inline inset and the
                 header's block start, as every facet pane's does; the two
                 sub-pane rows keep the column inset themselves
                 (`.panel-row--sub`). -->
            <!-- X-DS r7 pass 7 (KF-C7-02) — no `pb-3` foot: the open row ends
                 on its own block-end inset (glass ConfiguratorLayer's body, or
                 the sub-pane's below), the column's 0.5rem rhythm, and the
                 ribbon's rule follows it (ControlsPaneWrapper.css). The 12 px
                 foot stacked on that inset. -->
            <div class="flex flex-col">
                <!-- Each pane in its own collapsible row. KF-CO-5 ≡ KF-TFP-7 +
                     KF-CO-46 — a COLLAPSED row is `inert` (out of the Tab order,
                     the pointer and the accessibility tree in one stroke). -->
                <div>
                    <div
                        :class="['panel-row', stack.isOpen('main') ? 'panel-row--active' : 'panel-row--inactive']"
                        :inert="!stack.isOpen('main')"
                    >
                        <div class="panel-content">
                            <!-- X-DS r6 pass 4 (KF-R6C4-02) — the Controls surface
                                 names its channel, as every other pane names what
                                 it edits (the Keyframes well's `Rotations`, the
                                 facets' section labels): the same title rung
                                 (glass's configurator section label), on the
                                 column's own gutter, the main row's first row. So
                                 the card no longer opens onto `duration`, and the
                                 phone sheet's peek shows a title in every scene.
                                 It leaves with its row on a drill-in, where the
                                 sub-pane header titles the pane. -->
                            <!-- X-DS r6 pass 9 (KF-C9-05) — and in the facets'
                                 header (glass ConfiguratorLayer: the title, its
                                 baseline and the trailing chevron), not a bare h3
                                 a few px off their title line. -->
                            <!-- An upright phone's sheet is one layer: its first
                                 row is Reset and the channel select (where the
                                 scene has two channels; one is the scene's own),
                                 so the section's title row says nothing there and
                                 the fields stand on the pane's inset without it. -->
                            <component
                                :is="uprightPhone ? 'div' : ConfiguratorLayer"
                                v-bind="
                                    uprightPhone
                                        ? { class: 'flex flex-col gap-2 px-(--configurator-pad-inline) pb-2' }
                                        : { label: channelName, defaultOpen: true }
                                "
                            >
                            <ChannelOptionsForm
                                v-model:open-select="openSelect"
                                :animation="animation"
                                @duration-committed="(ms) => emit('durationCommitted', ms)"
                            >
                                <EasingField
                                    ref="easingFieldEl"
                                    :selected-curve-key="selectedCurveKey"
                                    :curve-glyphs="curveGlyphs"
                                    :curve-fn-for="curveFnFor"
                                    :open="openSelect === 'easing'"
                                    @update:open="(v) => (openSelect = v ? 'easing' : null)"
                                    @pick="(name) => onEasingPick(name)"
                                    @edit="openDetail"
                                />
                            </ChannelOptionsForm>

                            <!-- X-DS pass 4 (KF-C4-18) — the disclosure keeps the
                                 field rows' rhythm: the column's 0.5rem gap either
                                 side of its one separator, no extra margin, so the
                                 row is one control height, not a padded band. -->
                            <!-- The layer row is offered only where a layer can be
                                 changed: on a multi-target group the engine never
                                 composites layers, so blend, z-index and the
                                 enabled switch are all inert, and a row that
                                 opened a wholly disabled pane said nothing. -->
                            <Separator v-if="blendAvailable" />

                            <!-- X.KF.W13X.controls · UIA-KF-269 · 273 — the drill
                                 row is the producer's quiet Button (its own focus
                                 ring and hit area; the raw `<button>` with the
                                 demo's `.kf-focus-ring` is gone), and it names the
                                 CONTENT — `layer` compositing — not a bucket
                                 ("advanced").
                                 X-DS pass 1, C1 (KF-C1-15) — the label sits in
                                 the grid's label column at the label ink: no
                                 inline padding of its own, and the quiet
                                 Button's ink token is the label's foreground.
                                 X-DS pass 2 (KF-C2-06) — and at the label's SIZE:
                                 the row's text is the `.label` register
                                 (`--control-label`, 500), not the Button's
                                 `--control-text`, so the column has one size.
                                 X-DS pass 7 (KF-C7-06) — the row states what it
                                 leads to, in its field column at the muted ink:
                                 the current blend when compositing applies, or
                                 "single-target only" when it does not, so the drill never
                                 reads as live into a pane of disabled rows.
                                 X-DS r3 pass 2 (KF-C21-04) — the state lives in
                                 the value column ALONE: the muted label ink was
                                 the resting ink of every live quiet verb below
                                 (Reverse, Preview), so it carried no signal. The
                                 label keeps the label ink like every other row;
                                 the value column says "single-target only".
                                 X-DS r3 pass 3 (KF-C22-05) — the trailing
                                 chevron sits on the field triggers' glyph
                                 column: glass's SelectTrigger insets its
                                 chevron by its own `px-3`, and the easing
                                 field's pencil sits there too, so the row ends
                                 `pe-3` and every trailing glyph shares one
                                 column inside the pane's one edge.
                                 owner-1112 [41] "padding … is not correct, not
                                 rounded" — the `ps-0` above put the word flush on
                                 the hover plate's left edge (the chevron kept its
                                 inset). The plate now has the same inset both
                                 sides and OUTSETS by it, so the word and
                                 the chevron stay on their columns while the plate
                                 around them is padded; its corner is the fields'
                                 own (the stadium the triggers above wear); `.layer-entry` below. -->
                            <Button
                                v-if="blendAvailable"
                                ref="layerEntryEl"
                                emphasis="quiet"
                                class="layer-entry justify-between gap-2 ps-3 pe-6 text-[length:var(--control-label)] [--button-quiet-ink:var(--foreground)]"
                                :aria-expanded="stack.isOpen('layer')"
                                :aria-controls="layerPaneId"
                                @click="openLayer"
                            >
                                <span>layer</span>
                                <!-- X-DS pass 9 (KF-C9-08) — the row always states
                                     where it leads: an unset op is the default
                                     composite, "replace" (it fell to "", a bare
                                     chevron over an empty value column). -->
                                <span class="ms-auto min-w-0 truncate font-normal text-muted-foreground">{{
                                    layerConfig?.op ?? "replace"
                                }}</span>
                                <ChevronRight class="icon-sm" />
                            </Button>
                            </component>
                        </div>
                    </div>

                    <!-- The timing-function editor (cubic-bezier / steps). -->
                    <div
                        ref="detailRowEl"
                        :class="['panel-row panel-row--sub panel-row--detail', stack.isOpen('detail') ? 'panel-row--active' : 'panel-row--inactive']"
                        :inert="!stack.isOpen('detail')"
                        @transitionend="(e) => stack.onRowTransitionEnd('detail', e)"
                    >
                        <div class="panel-content">
                            <SubPaneHeader
                                ref="detailHeaderEl"
                                :title="detailTitle"
                                @back="closePane"
                            >
                                <template #caption>{{ caption }}</template>
                            </SubPaneHeader>
                            <!-- UIA-KF-036 · A2-KE-X-6 — only the BODY scrolls;
                                 the header above is its sibling. KFA-36 — the
                                 editor stays mounted through its row's collapse
                                 (`isMounted`), and unmounts when it ends. -->
                            <div data-subpane-body class="subpane-body">
                                <TimingFunctionPanel
                                    v-if="stack.isMounted('detail')"
                                    :stored-animation-options="storedAnimationOptions"
                                    :peek-quad="peekQuad"
                                    @authored="onEasingAuthored"
                                />
                            </div>
                        </div>
                    </div>

                    <!-- The layer compositing pane. -->
                    <div
                        :id="layerPaneId"
                        ref="layerRowEl"
                        @transitionend="(e) => stack.onRowTransitionEnd('layer', e)"
                        :class="['panel-row panel-row--sub', stack.isOpen('layer') ? 'panel-row--active' : 'panel-row--inactive']"
                        :inert="!stack.isOpen('layer')"
                    >
                        <div class="panel-content flex flex-col gap-2">
                            <!-- UIA-KF-082 · 270 — the reason is stated ONCE, as
                                 the pane's caption: on a multi-target group the
                                 engine never composites layers
                                 (`renderMultiTarget` reads no `entry.layer`), so
                                 every row below is disabled and this line says
                                 why. -->
                            <!-- X-DS pass 20 (KF-C20-02) — the sub-pane is named in
                                 the pane-title register (Title Case, as Rotations,
                                 Timeline, Stagger); "layer" is not a CSS term, so it
                                 does not keep the row label's lower-case echo the
                                 way "cubic-bézier" does. -->
                            <SubPaneHeader ref="layerHeaderEl" title="Layer" @back="closePane" />
                            <!-- H.W11.I1 — LayerConfigPanel's rows join the SAME
                                 label-column subgrid idiom (one DRY source,
                                 design-idioms.css §LABEL-subgrid). KF-CO-1 /
                                 LP-2 / LP-16 — the blend select's open state
                                 rides the producer's declared `open` pair,
                                 through the card's one-open mutex. -->
                            <div v-if="layerConfig" class="labeled-field-grid">
                                <LayerConfigPanel
                                    :layer-config="layerConfig"
                                    :blend-available="blendAvailable"
                                    :open="openSelect === 'blend'"
                                    @update:open="(v) => (openSelect = v ? 'blend' : null)"
                                    @update="(v) => emit('layerConfigUpdate', v)"
                                />
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    </div>
</template>

<script setup lang="ts">
import type { KeyframesAnimation } from "@mkbabb/keyframes.js";
import type { AnimationLayerConfig } from "@mkbabb/keyframes.js";
import type { EasingPickerValue } from "@mkbabb/glass-ui/easing";

import { Button, Separator } from "@mkbabb/glass-ui";
import { ConfiguratorLayer } from "@mkbabb/glass-ui/configurator";
import { ChevronRight } from "@lucide/vue";
import { EASING_GROUPS } from "@utils/reference-data/easingGroups";
import { timingFunctionKind } from "@utils/reference-data/animationDescriptions";
import { kfEngine } from "@kf-engine";
import {
    getChannelControlsState,
    getStoredAnimationGroupControlOptions,
    getStoredAnimationOptions,
} from "@state";

import { computed, ref, toRef, useId, useTemplateRef } from "vue";
import { useMediaQuery } from "@vueuse/core";

import ChannelOptionsForm from "./ChannelOptionsForm.vue";

/** An upright phone: the opened sheet names the channel in its first row. */
const uprightPhone = useMediaQuery("(max-width: 1023px) and (min-height: 501px)");
import EasingField from "./EasingField.vue";
import LayerConfigPanel from "./LayerConfigPanel.vue";
import SubPaneHeader from "./SubPaneHeader.vue";
import TimingFunctionPanel from "./TimingFunctionPanel.vue";
import { usePaneStack } from "./composables/usePaneStack";
import { useTimingFunctionEditor } from "./composables/useTimingFunctionEditor";

const props = defineProps<{
    animation: KeyframesAnimation<any>;
    // `| undefined` explicit — bound, never omitted, by `ChannelControls.vue`.
    layerConfig?: AnimationLayerConfig | undefined;
    blendAvailable: boolean;
}>();

// X.KF.W13X.r4ribbon · A2-KE-L1-24 — this card no longer mounts the ribbon or
// holds its state (the read-back, the reverse intent, the wake, the eye): the
// channel host publishes the transport into the ribbon seat and RibbonBar
// mounts it once. What the card still owes the rail is KF-CO-15's edge: the
// form is the one writer of the duration, and each ACCEPTED value goes up as
// `durationCommitted` so the rail's scale and its inversion share one read.
const emit = defineEmits<{
    (e: "layerConfigUpdate", val: Partial<AnimationLayerConfig>): void;
    (e: "durationCommitted", ms: number): void;
}>();

// The channel's name as authored (`Rotations`), the Keyframes pane's own read.
const channelName = kfEngine().getAnimationId(props.animation);

const storedAnimationOptions = getStoredAnimationOptions(props.animation);
// The channel's scene bucket (the animation's superKey): the controls panel's
// one open fact, raised by a drill-in (A2-KE-X-6).
const sceneControls = getStoredAnimationGroupControlOptions(props.animation);

const {
    caption,
    peekQuad,
    selectedCurveKey,
    onCurvePicked,
    beginEdit,
    markAuthored,
    endEdit,
    updateTimingFunctionFromName,
    curveGlyphPath,
    curveFnFor,
} = useTimingFunctionEditor(() => props.animation, storedAnimationOptions);

// X.KF.W13T.k3 · ESC-k2-1 (§0ar) — this card HOLDS the stored-options key, so
// the editor's authored curve is written HERE: the step or quad options first,
// then the kind is installed through the one persist seam. UIA-KF-165 — this
// is the FIRST write of an editing session; opening the editor wrote nothing.
const onEasingAuthored = (v: EasingPickerValue): void => {
    markAuthored();
    if (v.mode === "steps") {
        storedAnimationOptions.stepOptions.steps = v.steps;
        storedAnimationOptions.stepOptions.jumpTerm = v.term;
        updateTimingFunctionFromName("steps");
        return;
    }
    storedAnimationOptions.cubicBezierOptions.controlPoints = [...v.points];
    updateTimingFunctionFromName("cubic-bezier");
};

// OA-7 (§0ao.1) — every picker row's curve glyph, keyed by row name: sampled
// from the easing the row installs, so the draft-kind rows track the store's
// live quad / step options reactively.
const curveGlyphs = computed(
    () =>
        new Map<string, string>(
            EASING_GROUPS.flatMap((g) =>
                g.items.map((i) => [i.name, curveGlyphPath(i.name)] as const),
            ),
        ),
);

// The editor's title names the curve's KIND (literal-aware; a peeked name is
// shown as the cubic-bézier it is edited as).
const detailTitle = computed(() =>
    timingFunctionKind(storedAnimationOptions.animationOptions.timingFunction) === "steps"
        ? "steps"
        : "cubic-bézier",
);

// ── The drill-in (A2-KE-L1-7) — ONE owner for both sub-panes ────────────────
const detailRowEl = useTemplateRef<HTMLElement>("detailRowEl");
const layerRowEl = useTemplateRef<HTMLElement>("layerRowEl");
// X.KF.W13X.controls · UIA-KF-036 · A2-KE-X-6 — a sub-pane that has ARRIVED
// (its row at full height, so no collapsing box is scrolled) brings its header
// into its scroller's view: at 390 the editor opened with its header scrolled
// above the sheet's visible region and the plot below the fold.
// X.KF.W13X.esc1 (ESC-mobile-1) — the open drill-in is the CHANNEL's (the
// store), not this instance's: the pane mounts one host for the selected
// channel, and a swap back shows the pane the channel had open.
const stack = usePaneStack(
    (p) => (p === "detail" ? detailRowEl.value : p === "layer" ? layerRowEl.value : null),
    (p) => (p === "detail" ? detailHeaderEl.value : layerHeaderEl.value)?.reveal(),
    toRef(getChannelControlsState(props.animation), "pane"),
);
const layerPaneId = useId();
// A channel whose record left the layer pane open, on a group where the row is
// not offered, shows its form.
if (!props.blendAvailable && stack.isOpen("layer")) stack.pane.value = "main";
const detailHeaderEl =
    useTemplateRef<InstanceType<typeof SubPaneHeader>>("detailHeaderEl");
const layerHeaderEl =
    useTemplateRef<InstanceType<typeof SubPaneHeader>>("layerHeaderEl");
const easingFieldEl =
    useTemplateRef<InstanceType<typeof EasingField>>("easingFieldEl");
const layerEntryEl = useTemplateRef<InstanceType<typeof Button>>("layerEntryEl");

/** The one-open-at-a-time mutex across the card's dropdowns (the form's two
 *  selects, the easing popover, the blend select). */
const openSelect = ref<string | null>(null);

// A2-KE-X-6 — drilling in is asking to SEE the pane: the controls panel's one
// open fact (the store field the mobile sheet's detent rides — peek ↔
// expanded; on the desktop rail, already true) is raised, so the editor never
// opens inside the sheet's peek.
const drillIn = (to: "detail" | "layer", opener: HTMLElement | null): void => {
    sceneControls.isControlsPanelOpen = true;
    const header = () => (to === "detail" ? detailHeaderEl : layerHeaderEl).value;
    void stack.push(to, opener, () => header()?.backControl());
};
const openDetail = (opener: HTMLElement | null): void => {
    const stored = storedAnimationOptions.animationOptions.timingFunction;
    if (typeof stored !== "string" || !beginEdit(stored)) return;
    drillIn("detail", opener);
};
const openLayer = (): void => {
    drillIn("layer", (layerEntryEl.value?.$el as HTMLElement | undefined) ?? null);
};
const closePane = (): void => {
    if (stack.isOpen("detail")) endEdit();
    void stack.back();
};

// X.KF.W13W.p — a tile pick is a commit (the popover closes, as a Select
// item's does); KF-CO-23 — a DRAFT-kind tile opens the editor it names.
const onEasingPick = (name: string): void => {
    const opensEditor = onCurvePicked(name);
    openSelect.value = null;
    if (!opensEditor) return;
    drillIn("detail", easingFieldEl.value?.triggerControl() ?? null);
};

// KFA-18 (X.KF.W13V.k) — NO mount-time re-apply of the stored easing: the
// running animation is the truth at mount; the stored easing reaches the
// animation only on a user edit.
</script>

<style scoped>
/* owner-1112 [41] — the layer row's plate is inset 0.75rem both sides and
   outsets by that inset, so the word and the chevron stay on the label and
   glyph columns while the plate around them is padded. Stated here, not as
   utilities: the row must span its column plus both insets at every width, a
   block-level box whatever display the producer's Button sets. */
.layer-entry {
    display: flex;
    inline-size: calc(100% + 1.5rem);
    margin-inline: -0.75rem;
    /* A stadium: glass 11's `--radius-pill` is 1rem, which on this ~40 px row
       drew the soft rectangle he called "not rounded". */
    border-radius: 9999px;
}
/* The drill-in rows: each pane in its own row, collapsing through
   `grid-template-rows` 0fr ↔ 1fr (ALREADY-SOTA — KEEP display:grid). */
.panel-row {
    display: grid;
    /* LAST-TEN KF-17 / KF-26 — a disclosure, on glass's disclosure spring
       (`--spring-present`), not 300 ms on the standard bezier. */
    --drill-clock: var(--spring-present-duration);
    /* The content's fades keep the drill's old length (0.2 s): from glass
       11.1.2 the present spring's clock runs to the spring's end (0.33 s), and
       fades read off it would grow from 80 and 120 ms to 132 and 198 ms. The
       rows' height and padding ride the spring on its own clock. */
    --drill-fade-clock: calc(var(--duration-fast) * var(--motion-tempo));
    transition: grid-template-rows var(--drill-clock) var(--spring-present);
}
.panel-row--active {
    grid-template-rows: 1fr;
}
.panel-row--inactive {
    grid-template-rows: 0fr;
}
.panel-content {
    /* LAST-TEN KF-04 — a clip, not a scroll container: a focus or a
       scroll-into-view inside a row that is still opening cannot scroll it. */
    overflow: clip;
    min-height: 0;
    /* X-DS pass 15 (KF-C19-02) — the inset is the focus ring's FULL reach, read
       from glass's ring token: glass draws a ring `--focus-ring-width` wide at
       an offset of `--focus-ring-width`, so it reaches twice the width past the
       control. The old literal 2px was half of that, and the overflow:hidden the
       row collapse needs cut the ring flat on its inline-end (and on the first
       field's block-start). One token, so the inset and the ring cannot drift.
       X-DS r3 pass 3 (KF-C22-05) — and the column width is unchanged by it:
       the element is NOT `w-full` (a 100% width pinned the box, so the
       negative end margin never widened it and the fields ended one reach
       short of the ribbon). Stretched by its grid row, padding and margin
       cancel and the field column ends on the pane's one inline-end edge,
       the edge the ribbon below reads. */
    --panel-ring-reach: calc(2 * var(--focus-ring-width, 2px));
    padding: var(--panel-ring-reach);
    margin: calc(-1 * var(--panel-ring-reach));
}
/* X-DS r6 pass 9 (KF-C9-05) — the sub-panes keep the column's inset (the
   inline pad and the 0.75rem block start the column used to give every row);
   the main row's inset is its ConfiguratorLayer's.
   X-DS r7 pass 7 (KF-C7-02) — ONLY WHILE OPEN, and it ends on the column's
   rhythm. A collapsed row's grid track is 0fr, but its content box cannot go
   below its own padding, so each closed sub-pane still stood 12 px tall (the
   0.75rem start less the ring reach the margins give back): 24 px of nothing
   under the layer row, which pushed the Controls column past its scroller
   and put the fold cap and the ribbon's free margin under the row (8 px
   above it, 22 px below at 1440x900). The block inset now collapses with
   the row, and an open sub-pane ends 0.5rem above the ribbon's rule, the
   inset glass's body gives the main row. */
.panel-row--sub > .panel-content {
    padding-inline: calc(var(--configurator-pad-inline) + var(--panel-ring-reach));
}
.panel-row--sub.panel-row--active > .panel-content {
    padding-block: calc(0.75rem + var(--panel-ring-reach)) calc(0.5rem + var(--panel-ring-reach));
}
/* LAST-TEN KF-17 — the block inset opens and closes WITH its row, on the
   row's clock (the sub-rows' transitions below): it was set in one frame, the
   drill's first frame stepping 20 px (0.75rem + 0.5rem) before the row had
   moved. */
/* X.KF.W13X.controls · KFA-209 — a cross-fade, not a double exposure: the
   leaving pane's fade finishes in the first 40 % of the row window, and the
   arriving pane's fade starts there (the two used to share one 300 ms window,
   both panes' text at mid-opacity together for ~6 frames). */
.panel-row--inactive > .panel-content {
    opacity: 0;
    pointer-events: none;
    transition: opacity calc(var(--drill-fade-clock) * 0.4) var(--ease-out);
}
.panel-row--active > .panel-content {
    opacity: 1;
    pointer-events: auto;
    transition: opacity calc(var(--drill-fade-clock) * 0.6) var(--ease-out)
        calc(var(--drill-fade-clock) * 0.4);
}
.panel-row--sub.panel-row--inactive > .panel-content {
    transition:
        opacity calc(var(--drill-fade-clock) * 0.4) var(--ease-out),
        padding-block var(--drill-clock) var(--spring-present);
}
.panel-row--sub.panel-row--active > .panel-content {
    transition:
        opacity calc(var(--drill-fade-clock) * 0.6) var(--ease-out) calc(var(--drill-fade-clock) * 0.4),
        padding-block var(--drill-clock) var(--spring-present);
}
/* UIA-KF-036 · A2-KE-X-6 — the editor's BODY is the scroller, capped so the
   curve never shifts the page (J.W7b STY-2: `dvh`, the real visible height on
   mobile); the sub-pane header above it is its sibling and never scrolls out.
   It scrolls on its block axis only: a lone `overflow-y: auto` computes x to
   auto too, so anything a hair wider than the body would pan it sideways
   under a thumb's diagonal (the sideways-scroll census). */
.subpane-body {
    max-height: min(50dvh, 480px);
    overflow-x: hidden;
    overflow-y: auto;
}
/* X-DS pass 6 (KF-C6-03) — THE EDITOR FITS THE RAIL. The picker's plot is a
   square as wide as its host, so at 1440×900 the 371 px plot plus its mode
   rows overran the rail and the scroller's bottom fade sat on the live
   Bezier/Steps toggle and the curve select at rest. The host's inline size (and
   so the plot) is capped by the rail's own budget (`--rail-block`,
   ControlsPaneWrapper.css) less the chrome under and around it: the transport
   ribbon and frame insets (≈13.3rem), the sub-pane header (≈4.4rem) and the
   picker's mode rows at their wrapped, three-line height (≈9.4rem), plus the
   frame's bottom inset: 28rem in all, measured at 1440×900 (plot 256 px, the
   surface's scroll range 0). The 16rem floor keeps a usable plot on a short
   rail (below ~800 px of viewport the sub-pane still scrolls, as before).
   Desktop only: on the phone sheet the rail budget does not apply.
   X-DS pass 15 (KF-C19-01) — RE-MEASURED. The chrome had since grown by the
   header's caption line ("from <preset>") and the picker's readout row (the
   curve's text and its copy control) under the select: the surface overran by
   26 px and the scroller's end fade sat on that readout. The caption now rides
   the title's row (SubPaneHeader: the header is 40 px, was 59), and the budget
   is re-measured on that: 28.5rem gives a scroll range of 0 at 1440×900 (rail
   704 px, plot 248 px), so no fade sits on the readout at rest. The floor
   steps to 15rem with it, because at 16rem the floor itself was the binding
   term at 1440×900 (704 px − 28rem = 256 px = the floor), so no budget could
   reach the plot. The host's single track is `minmax(0, 1fr)`
   (TimingFunctionPanel), so the plot honours the cap below its own
   intrinsic width.
   X-DS pass 16 (KF-C20-02) — the cap lands on the PLOT's frame (the one
   shared rule, layout.css), not the whole picker: the mode strip, the curve
   select and the readout take the pane's full measure (363 px at 1440×900), so
   the strip holds ONE line and the readout prints its literal whole. The
   chrome under the plot fell by that wrap (the controls 139 → 91 px), so the
   budget is re-measured on the one-line strip: 25.5rem (rail 704 px, plot
   296 px), scroll range still 0. */
@media (min-width: 1024px) {
    .subpane-body {
        --picker-cap: max(15rem, calc(var(--rail-block, 100dvh) - 25.5rem));
    }
}
/* Reduced motion: nothing moves (the row and its inset take their size at
   once), and the panes still cross-fade (LAST-TEN, the motion law: a fade,
   never a cut). */
@media (prefers-reduced-motion: reduce) {
    .panel-row {
        transition-duration: 0s;
    }
    .panel-row--sub.panel-row--active > .panel-content,
    .panel-row--sub.panel-row--inactive > .panel-content {
        transition-property: opacity;
    }
}
</style>
