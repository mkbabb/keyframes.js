<template>
    <!-- THE PHYSICS FACET — the spring facility's additive facet surface
         (`surfacesFor`, T.B2), mounted by SpringScene's `tabsContent` into the
         channel controls. It is: the two param rows (term + glass Slider) + the
         parameter-space heatmap + the four canonical presets as clickable
         points — consumed glass components end to end — and one action that
         re-seeds the Sweep channel's keyframes from the physics (those
         keyframes are edited in the shared Keyframes pane, X.KF.W13V.s). The
         Sweep/Entry view fork is CHANNEL
         DATA on the transport Select, not this facet's. (The merged
         axis-labeled canvas instrument of T-SPR-6 stays design-PENDING; the
         heatmap is the live parameter-space surface until that design lands.)
         SPF-27 (KF.W6): this header was a tranche changelog naming files that
         no longer exist at any path; it now describes what mounts. -->
    <!-- X-DS pass 1, C1 (KF-C1-07) — no card of its own: the pane host draws the one frame (ControlsPaneWrapper), so this surface is flat inside it. -->
    <div class="w-full flex flex-col min-h-0">
        <div class="panel-content p-0 flex flex-col min-h-0">
            <!-- X.KF.W13X.spring (A2-KE-L3-9; KF-W13 addendum (c), glass 10.1.0
                 O-68) — the facet is ONE glass section, and its one action rides
                 the section's `#actions` header slot, on the label's row: the
                 "Write physics to keyframes" caption button no longer sits alone
                 at the card's foot, away from the heading of what it acts on. -->
            <!-- X-DS pass 2 · KF-C2-08 — the pane is named for the facet it
                 controls ("Physics", the name the stage copy already uses); the
                 stage keeps the subject's name, so "Spring" is said once. -->
            <!-- X-DS r5 pass 4 (KF-C4-02) — ONE row rhythm, 12 px. The body
                 carried a flex `gap-3` on top of the layer's own `space-y-2`
                 margins, so every row sat 20 px from the next (two rhythms
                 added, neither chosen) and the facet stood 438 px in a 400 px
                 rail at 1440x900, the heatmap disclosure wholly under the fold.
                 `space-y-3` is the layer's own spacing family one step up
                 (it follows `space-y-2` in the sheet, so it is the one that
                 applies), and equals the param rows' own gap. -->
            <!-- X-DS r8 pass 7 (KF-C7-01) — THE PANE KEEPS ITS NAME. With
                 'Peak overshoot' open the facet is taller than the rail, and
                 the rail's one port scrolled the title row away with the rest
                 (at 1440x1080 it cut 'Physics · To keyframes' through its
                 letters; at 1440x900 no heading said what the card controls).
                 The facet is now BOUNDED (the cube Matrix editor's idiom,
                 `.pane-bounded`, ControlsPaneWrapper.css): the layer's header
                 stays above, and the body is the one port (a glass
                 `FadingScroll` the rail lands like its own, `data-fold-key`),
                 so the rows scroll under a title that never leaves. No fill,
                 no blur: the header is simply outside the port. On the
                 desktop rail only: the phone sheet's port scrolls the pane
                 whole, and its peek is the facet's title. -->
            <ConfiguratorLayer
                label="Physics"
                default-open
                :class="{ 'pane-bounded': rail }"
                body-class="flex flex-col max-h-full min-h-0"
            >
                <template #actions>
                    <!-- X.KF.W13V.s (OA-37/46/51) — NO inline keyframes editor. The
                         Sweep channel's keyframes are edited in the SHARED Keyframes
                         pane (the dock's Keyframes item), as on every scene. The
                         facet keeps one ACTION: write the current physics into those
                         keyframes (an explicit re-seed, never a reactive overwrite). -->
                    <!-- owner-1112 [46] "what does this even do" — the action says
                         what it does (a keyframe glyph and "Bake to keyframes"), the
                         hover says what it replaces, and a press SHOWS that it ran:
                         the glyph crossfades to a check for a moment and a toast
                         names what changed, with Undo (the bake overwrites the
                         Sweep keyframes, a typed edit included). -->
                    <Tooltip>
                        <TooltipTrigger as-child>
                            <Button
                                emphasis="quiet"
                                size="sm"
                                class="bake-action"
                                aria-label="Bake to keyframes"
                                @click.stop="bakeToKeyframes"
                            >
                                <span class="bake-glyph" :data-done="baked || undefined" aria-hidden="true">
                                    <Diamond class="icon-sm bake-glyph__rest" />
                                    <Check class="icon-sm bake-glyph__done" />
                                </span>
                                Bake to keyframes
                            </Button>
                        </TooltipTrigger>
                        <TooltipContent class="max-w-64">
                            Replaces the Sweep animation's keyframes with {{ SEED_STOP_COUNT }} stops sampled from this spring. You can undo it.
                        </TooltipContent>
                    </Tooltip>
                    <!-- X-DS pass 16 (KF-C16-07) — a hairline between the action and the
                         layer's collapse chevron, so the pair no longer reads as one
                         disclosure ('To keyframes ^'). -->
                    <Separator orientation="vertical" class="h-4 self-center" />
                </template>
                <!-- X.KF.W13V.y (OA-51; DESIGN-NOTE N-2) — the PARAM ROW idiom: the
                     label and the live value share ONE line, the slider spans the
                     row beneath (the term-over-slider stack, [45] below; the value is an
                     `<output>` seated on the label's line by the `.param-row` grid,
                     design-idioms.css). The value is the readout — the slider
                     carries no second one; the humane string reaches AT through
                     the producer's `valueText`. -->
                <FadingScroll
                    axis="y"
                    data-fold-key="spring-physics"
                    :fade-end="!rail?.footed.has('spring-physics')"
                    :fade-start="!rail?.headed.has('spring-physics')"
                    class="flex min-h-0 scroll-pb-2 flex-col gap-3"
                >
                <!-- owner-1112 [45] — each parameter's NAME explains it. The word is
                     a button and glass's adaptive Popover (`trigger="hover"`): a
                     hover or keyboard-focus preview on a fine pointer, a tap that
                     opens and a tap away that closes on touch. Only the word is the
                     trigger (never the slider track, which is for dragging), and the
                     explanation stands where it covers no control: on the desktop
                     rail beside the pane, past its outer edge; in the phone sheet
                     (full width, no outer side) above the word. The row is glass's
                     own Slider, named by the word (`aria-labelledby`); the readout
                     carries the number and unit only. -->
                <div class="flex flex-col gap-3">
                    <div v-for="p in PARAMS" :key="p.key" class="param-row">
                        <div class="param-field">
                            <!-- The 250 ms wait is for a passing hover only: a
                                 mouse press on the word opens it at once. -->
                            <Popover trigger="hover"
                                :open-delay="250"
                                :open="openTerm === p.key"
                                @update:open="(v: boolean) => onTermOpen(p.key, v)"
                            >
                                <PopoverTrigger as-child>
                                    <button
                                        :id="`${uid}-${p.key}`"
                                        :ref="(el) => { termEls[p.key] = el as HTMLElement | null; }"
                                        type="button"
                                        class="param-term focus-ring"
                                        @pointerdown="(e: PointerEvent) => { if (e.pointerType === 'mouse') onTermOpen(p.key, true); }"
                                    >
                                        {{ p.label }}
                                    </button>
                                </PopoverTrigger>
                                <PopoverContent
                                    :side="rail ? 'right' : 'top'"
                                    align="start"
                                    :side-offset="rail ? termOffset[p.key] : 6"
                                    class="max-w-64 text-small"
                                >
                                    {{ p.explanation }}
                                </PopoverContent>
                            </Popover>
                            <Slider
                                :model-value="[p.model.value]"
                                :aria-labelledby="`${uid}-${p.key}`"
                                :min="p.axis.min"
                                :max="p.axis.max"
                                :step="PARAM_STEP"
                                :value-text="p.valueText"
                                @update:model-value="(v?: number[] | null) => { if (v?.[0] !== undefined) p.model.value = v[0]; }"
                            />
                        </div>
                        <output class="param-value" aria-hidden="true">{{ p.readout(p.model.value) }}</output>
                    </div>
                </div>
                <Separator />
                <!-- X-DS pass 13 (KF-C13-02) — THE SEED BEFORE THE FIGURE: the
                     presets ride above the field, so the rail's fold cuts the
                     figure's lower part and never the controls (it ran along the
                     tiles' top edge at 1440x900 and left two orphan rims in the
                     end fade, the pane's quickest action wholly under the fold). -->
                <!-- X.KF.W13V.y (OA-51; DESIGN-NOTE N-2 · N-4) — the presets are ONE
                     glass ToggleGroup of TILES on `--radius-field` (16 px — a tile
                     holds two lines, so it is never a stadium): the preset's name and
                     ONE mono line of its parameters. No rail, ball or mini-slider
                     lives inside a tile (the four presets' live race is the stage's
                     derby, SpringTarget). SPF-4 stands: four mutually-exclusive
                     presets are ONE `type="single"` group — a labelled group, an
                     exclusive model derived from the live params (a deselect is
                     refused), roving focus; `aria-pressed` is the producer's. -->
                <!-- X-DS r6 pass 7 (KF-C7-07) — the `shadow-none
                     backdrop-filter-none` reset is DELETED: glass's toggle-group
                     track rule outranks it, so it never landed (served: a 5-layer
                     track edge under it). The track's lighting is glass's, cited
                     to O-87; no stronger local override. -->
                <MountTurn>
                <ToggleGroup
                    type="single"
                    class="preset-grid grid w-auto max-w-none grid-cols-2 items-stretch gap-2 rounded-none bg-transparent p-0"
                    aria-label="Spring presets"
                    :model-value="activePresetName ?? NO_PRESET"
                    @update:model-value="onPresetSelect"
                >
                    <!-- owner-1112 [45] — a tile is its NAME: the values it sets are
                         already on the sliders above (the repeated '0.5 s · ζ 0.86'
                         line was the clutter he named), and what the preset feels
                         like is a glass tooltip on hover and focus, not a native
                         `title`. -->
                    <Tooltip v-for="t in demo.tracks" :key="t.preset.name">
                    <TooltipTrigger as-child>
                    <ToggleGroupItem
                        :value="t.preset.name"
                        class="preset-cell w-full min-w-0 items-center justify-start px-3 py-2 text-start font-normal leading-normal"
                    >
                        <!-- X-DS pass 11 (KF-C11-02) — the weight is the NAME's: the
                             tile sets 400 (the producer item's own weight is 600,
                             which the value line inherited and outranked its label
                             with); the name alone wears font-medium. -->
                        <span class="text-small text-foreground capitalize">{{ t.preset.name }}</span>
                    </ToggleGroupItem>
                    </TooltipTrigger>
                    <TooltipContent>{{ t.preset.blurb }}</TooltipContent>
                    </Tooltip>
                </ToggleGroup>
                </MountTurn>
                <Separator />
                <!-- ── FIFTY-FOURTH — THE PEAK OVERSHOOT CHART ───────────────────
                     The EXACT analytic peak overshoot `exp(-ζπ/√(1-ζ²))` drawn
                     over damping, the live spring a ball on the curve; a press,
                     a drag or the arrow keys write the damping through the SAME
                     ref the damping row above writes (it replaced P.W6's banded
                     response × damping field). -->
                <MountTurn>
                    <SpringHeatmap
                        v-model:response="demo.response.value"
                        v-model:damping-fraction="demo.dampingFraction.value"
                    />
                </MountTurn>
                </FadingScroll>
            </ConfiguratorLayer>
        </div>
    </div>
</template>

<script setup lang="ts">
import { formatNumber, formatSeconds } from "@utils/formatNumber";
import { MountTurn } from "@components/instrument/pane/composables/useMountTurns";
import { computed, h, inject, onBeforeUnmount, reactive, ref, useId, type Ref } from "vue";
import { Check, Diamond } from "@lucide/vue";
import { Separator } from "@mkbabb/glass-ui";
import { Button } from "@mkbabb/glass-ui/button";
import { ConfiguratorLayer } from "@mkbabb/glass-ui/configurator";
import { FadingScroll } from "@mkbabb/glass-ui/fading-scroll";
import { toast, ToastAction } from "@mkbabb/glass-ui/toast";
import { Tooltip, TooltipContent, TooltipTrigger } from "@mkbabb/glass-ui/tooltip";
import { Popover, PopoverContent, PopoverTrigger } from "@mkbabb/glass-ui/popover";
import { Slider } from "@mkbabb/glass-ui/slider";
import { ToggleGroup, ToggleGroupItem } from "@mkbabb/glass-ui/toggle-group";

import SpringHeatmap, { DAMPING_AXIS, PARAM_STEP, RESPONSE_AXIS } from "./SpringHeatmap.vue";
import { SEED_STOPS } from "./useSpringSweepAnimation";

import { FOLD_EDGES_KEY } from "@components/instrument/pane/composables/useFoldLanding";
import type { SpringDemoContext } from "./springKeys";
import type { SpringPreset, SpringTrack } from "./useSpringDemo";

const props = defineProps<{ demo: SpringDemoContext }>();
const demo = props.demo;

// ── owner-1112 [45] — the two parameters, each with the explanation its row's
// hover and keyboard focus show (what it is, and its range on this control).
type ParamKey = "response" | "damping";
interface ParamRow {
    key: ParamKey;
    label: string;
    model: Ref<number>;
    axis: { min: number; max: number };
    readout: (v: number) => string;
    valueText: (v: number) => string;
    explanation: string;
}
const PARAMS: readonly ParamRow[] = [
    {
        key: "response",
        label: "response",
        model: demo.response,
        axis: RESPONSE_AXIS,
        readout: (v: number) => formatSeconds(v),
        valueText: (v: number) => `${v.toFixed(2)} seconds`,
        explanation: `Response: the time of one swing, ${formatSeconds(RESPONSE_AXIS.min)} to ${formatSeconds(RESPONSE_AXIS.max)}. Longer is slower and softer.`,
    },
    {
        key: "damping",
        label: "damping",
        model: demo.dampingFraction,
        axis: DAMPING_AXIS,
        readout: (v: number) => formatNumber(v),
        valueText: (v: number) => `damping ${v.toFixed(2)}`,
        explanation: `ζ (zeta), the damping ratio, ${formatNumber(DAMPING_AXIS.min)} to ${formatNumber(DAMPING_AXIS.max)}. At 1 it settles without overshoot; below 1 it rings.`,
    },
];

/** The terms' buttons, for the desktop placement: the explanation opens to the
 *  right of the word by the distance to the pane's outer edge plus a gap, so it
 *  stands in the gutter beside the rail and covers none of the pane's controls. */
const uid = useId();
const termEls: Record<ParamKey, HTMLElement | null> = { response: null, damping: null };
/** The one term whose explanation is open (a press opens it at once; glass's
 *  hover arm opens and closes it on its own clocks). */
const openTerm = ref<ParamKey | null>(null);
const onTermOpen = (key: ParamKey, open: boolean): void => {
    if (open) {
        termOffset[key] = outsideOffset(key);
        openTerm.value = key;
    } else if (openTerm.value === key) openTerm.value = null;
};
const OUTSIDE_GAP = 12;
/** Each explanation's distance, measured as it opens: read in the render, it
 *  forced a layout for every value a dragged slider wrote. */
const termOffset = reactive<Record<ParamKey, number>>({ response: OUTSIDE_GAP, damping: OUTSIDE_GAP });
const outsideOffset = (key: ParamKey): number => {
    const term = termEls[key];
    const pane = term?.closest<HTMLElement>(".pane-frame");
    if (!term || !pane) return OUTSIDE_GAP;
    return Math.max(OUTSIDE_GAP, pane.getBoundingClientRect().right - term.getBoundingClientRect().right + OUTSIDE_GAP);
};

// ── owner-1112 [46] — Bake to keyframes: the seed, its visible confirmation,
// and its undo.
const SEED_STOP_COUNT = SEED_STOPS.length;
const BAKED_HOLD_MS = 1600;
const baked = ref(false);
let bakedTimer: ReturnType<typeof setTimeout> | undefined;

const bakeToKeyframes = async () => {
    const { stops, undo } = await demo.seedKeyframes();
    baked.value = true;
    clearTimeout(bakedTimer);
    bakedTimer = setTimeout(() => (baked.value = false), BAKED_HOLD_MS);
    const handle = toast({
        title: "Sweep keyframes replaced",
        description: `${stops} stops sampled from this spring (response ${formatSeconds(demo.response.value)}, damping ${formatNumber(demo.dampingFraction.value)}). Edit them in the Keyframes pane.`,
        tone: "success",
        action: h(
            ToastAction,
            {
                altText: "Undo: restore the Sweep keyframes",
                onClick: () => {
                    undo();
                    handle.dismiss();
                    toast({ title: "Sweep keyframes restored" });
                },
            },
            () => "Undo",
        ),
    });
};
onBeforeUnmount(() => clearTimeout(bakedTimer));

/** The desktop rail's landed port edges: on the rail the facet bounds its body
 *  under its title (KF-C7-01) and its port's fades follow the landing (KF-C25-01,
 *  KF-C8-01); null on the phone sheet, whose one port scrolls the pane whole. */
const rail = inject(FOLD_EDGES_KEY, null);

const isActivePreset = (t: SpringTrack) =>
    Math.abs(demo.response.value - t.preset.response) < 1e-6 &&
    Math.abs(demo.dampingFraction.value - t.preset.dampingFraction) < 1e-6;

/** The group's model, DERIVED from the live params: the preset whose (response,
 *  ζ) the spring currently has, or none. Never stored — the params are the truth. */
const activePresetName = computed(
    () => demo.tracks.find((t) => isActivePreset(t))?.preset.name,
);

/** The group's "no preset" selection — a value no item carries, so nothing is
 *  pressed. Passed as a string, not `undefined`: the producer's
 *  `ToggleGroupProps.modelValue` is typed without `undefined` under this tree's
 *  `exactOptionalPropertyTypes` while its runtime accepts one (the single-mode
 *  validator reads `e !== void 0`); a controlled group needs the explicit
 *  empty selection so a slider write off every preset EMPTIES it rather than
 *  leaving the last click pressed. The type ask rides SS-6. */
const NO_PRESET = "";

const applyPreset = (preset: SpringPreset) => {
    demo.response.value = preset.response;
    demo.dampingFraction.value = preset.dampingFraction;
};

/** A selection applies the named preset; a deselect (the active cell pressed
 *  again emits `undefined`) is refused — the set is exclusive and never empty. */
// The producer ToggleGroup emits its selection value (string | number), or an
// array of them in multiple mode (glass 8.0.0+); this group is `type="single"`,
// so an array never matches a preset name.
const onPresetSelect = (
    name: string | number | (string | number)[] | undefined,
) => {
    const track = demo.tracks.find((t) => t.preset.name === name);
    if (track) applyPreset(track.preset);
};
</script>

<style scoped>
/* ── The param rows ride the shared `.param-row` idiom (design-idioms.css —
   the DRY home; DESIGN-NOTE N-2). Nothing is re-authored here. */

/* ── The preset grid is a ToggleGroup for its selection model and roving
   focus, never for the producer's single-mode TRACK plate (padding, pill
   radius, quiet glass, backdrop, rim shadows — a segmented control's). That
   plate is reset ON THE ELEMENT with utilities (the `@layer utilities` rules
   outrank the producer's `@layer components` ones by layer order), NOT here:
   the ToggleGroup's root reaches the DOM through reka's `as-child`, which
   drops this component's scope attribute, so a scoped `.preset-grid` rule
   never matches it (measured live at this port — the `EasingTarget.css`
   `.specimen-grid` reset has the same reach and is inert for the same
   reason; that finding is relayed, not cured here). The producer ask — a
   track opt-out on `ToggleGroup` — already rides the mail from that port and
   is cited, not re-minted. The ITEMS do carry the scope attribute; the cell
   rules below reach them. */

/* ── S3 → T.D7 — the DASHED active/settled ring (the token treatment) ──
   The active cell wears the canonical motion-color (--color-progress — the
   OD-6 violet authority since T.D7; red is destructive-only) as a DASHED
   outline — mirroring AnimationVisualizer's settled twin (`border-dashed
   border-accent-kf/40 bg-accent-kf/15`), the dashed IDIOM the owner kept
   (U-K17) riding the new hue. NOT a per-cell color class: the token is the
   authority; this is the dashed TREATMENT over it. The hover is the same
   accent family, a faint tinted wash that reads as the motion language, not
   the neutral grey accent.

   SPF-5 — the washes are sized by the muted readout's contrast over them
   (WCAG AA, this wave's token battery): active 8 % reads 4.70:1 light /
   7.01:1 dark, hover 6 % reads 4.83 / 7.20; the shipped 12 % active wash read
   4.46:1 and FAILED. Hover and active stay distinct by wash AND outline.
   SPF-7 — no importance flag: these scoped rules are unlayered and outrank the
   producer's `@layer components` item paint by layer order alone. */
/* X.KF.W13X.spring (UIA-KF-110) — the tile paints NO ground of its own: it
   wore `bg-background` and its washes mixed into `--background`, so in dark
   each tile was a black hole of page ground inside the card's warm plate. The
   tile is transparent on the card; the washes are the accent over it. The
   dashed ring stays until the glass tile shape lands (O-59, ToggleGroupItem
   has no tile axis; the producer's on-state is a grey plate, which OA-58
   rules out for a tile).
   X.KF.W13V.y (DESIGN-NOTE N-4; glass DESIGN.md:385-391) — a tile holds two
   lines, so it sits on the multi-line field rung, never the producer item's
   stadium.
   X-DS pass 9 (KF-C9-02) — the reset covered only the on and hover states, so
   an OFF tile kept the producer item's plate (its control-surface fill and
   edge insets) and out-weighed the selected one. Every tile now carries no
   plate of its own: transparent on the card, a hairline `--border`. The
   selected tile's weight is the violet authority (wash plus outline). This resets the item's paint on this element; it touches no glass
   lighting token (the tile axis is O-59, the plate's lighting O-87).
   X-DS r7 pass 15 (KF-C15-01) — the outline is SOLID. In this app the dashed
   stroke means one thing, the final-state or target ghost (U-K17: the
   playback rows' end-state disc, Spring's target ring, Sequence's lane tails,
   SpringMini's ring; KF-C13-01 took it off the empty dock seat for the same
   reason). Selection is a different meaning: the selected preset now speaks
   the selected specimen's grammar (EasingCatalogue §5, a solid ring), in the
   violet authority over the 8 % wash; hover is the 6 % wash and a faint solid
   ring. */
.preset-cell {
    border-radius: var(--radius-field);
    outline: 1px solid transparent;
    outline-offset: -1px;
    border: 1px solid var(--border);
    background: transparent;
    box-shadow: none;
    transition:
        outline-color var(--duration-fast) ease,
        background-color var(--duration-fast) ease;
}
.preset-cell:hover {
    background: color-mix(in srgb, var(--color-progress) 6%, transparent);
    outline-color: color-mix(in srgb, var(--color-progress) 35%, transparent);
}
/* owner-1112 [45] — keyed on the radio's own `aria-checked`: the tile is also a
   glass TooltipTrigger, whose `data-state` (closed / delayed-open) overwrites
   the toggle item's `data-state="on"` on the same element. */
.preset-cell[aria-checked="true"] {
    background: color-mix(in srgb, var(--color-progress) 8%, transparent);
    outline-color: color-mix(in srgb, var(--color-progress) 65%, transparent);
    border-color: transparent;
    box-shadow: none;
}

/* owner-1112 [45] — the param row's field: the term over the full-width
   slider, at the stacked gap the producer's LabeledField used. The term wears
   the label register and a dotted underline (the "this word is explained" mark);
   on hover and while open the underline firms, tweened. */
.param-field {
    display: flex;
    flex-direction: column;
    align-items: stretch;
    gap: var(--space-atom);
}
.param-field [data-slot="slider"] {
    width: 100%;
}
.param-term {
    align-self: flex-start;
    padding: 0;
    border: 0;
    border-radius: var(--radius-xs, 4px);
    background: none;
    color: var(--foreground);
    font: inherit;
    font-size: var(--control-label);
    font-weight: var(--font-weight-medium, 500);
    line-height: var(--type-small--line-height, 1.5);
    text-decoration: underline dotted;
    text-decoration-color: color-mix(in oklab, var(--foreground) 35%, transparent);
    text-underline-offset: 0.25em;
    cursor: help;
    transition: text-decoration-color var(--duration-fast, 150ms) ease;
}
.param-term:hover,
.param-term[data-state="open"],
.param-term[aria-expanded="true"] {
    text-decoration-color: currentColor;
}
/* LAST-TEN KF-30 — on a touch screen the term is a whole finger's target
   (glass's `--touch-target`, 44 px), not its 21 px line: the box grows by
   padding and gives the growth back as negative margin, so the row's layout
   and the word's place do not move. */
@media (pointer: coarse) {
    .param-term {
        --term-reach: max(0px, (var(--touch-target, 2.75rem) - 1lh) / 2);
        padding-block: var(--term-reach);
        margin-block: calc(-1 * var(--term-reach));
        padding-inline: 0.5rem;
        margin-inline: -0.5rem;
    }
}

/* owner-1112 [46] — the bake's confirmation: the keyframe glyph crossfades to a
   check and back (both tweened, in and out; under reduced motion the fade is
   all there is, it never cuts). The two glyphs share one cell, so the label
   never moves. */
.bake-glyph {
    display: inline-grid;
}
.bake-glyph > * {
    grid-area: 1 / 1;
    transition: opacity var(--duration-normal, 240ms) ease;
}
.bake-glyph__done {
    opacity: 0;
    color: var(--color-progress);
}
.bake-glyph[data-done] .bake-glyph__rest {
    opacity: 0;
}
.bake-glyph[data-done] .bake-glyph__done {
    opacity: 1;
}
/* With motion allowed the two glyphs also swap size, so the check lands with
   weight; reduced motion keeps the fade alone. */
@media (prefers-reduced-motion: no-preference) {
    .bake-glyph > * {
        transition:
            opacity var(--duration-normal, 240ms) ease,
            scale var(--spring-panel-duration) var(--spring-panel);
    }
    .bake-glyph__done,
    .bake-glyph[data-done] .bake-glyph__rest {
        scale: 0.6;
    }
    .bake-glyph[data-done] .bake-glyph__done {
        scale: 1;
    }
}
</style>
