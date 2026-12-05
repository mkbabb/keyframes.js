<template>
    <!-- X.KF.W13W.p (OA-58, KF-W13.md §0cq) — THE ONE EASING PICKER. Every site
         that picks a named curve renders this component: the Easing scene's
         specimen gallery (its stage) and the Controls pane's easing dropdown
         (ChannelOptions, a popover over this same body). One hierarchy:
           1. the family filter — ONE glass segmented control (`SegmentedTabs`,
              glass's exported seam), never a row of loose stadium pills;
           2. a divider between the filter and the grid;
           3. per-family sections, each under a type-scale header, when the
              filter is "All";
           4. one tile idiom on `--radius-field`: the curve with its ball ON the
              curve (`curvePlot`, X.KF.W13W.b — the stroke and the ball read ONE
              plot), the name beneath, never truncated;
           5. the selected tile marked by ink + ring, never a grey plate.
         The tiles are ONE `ToggleGroup type="single"` (one tab stop, arrows
         roving across every section) — the grid's selection model, not its
         paint. -->
    <div ref="rootEl" class="easing-catalogue" data-easing-catalogue :data-density="density">
        <!-- X-DS r3 pass 3 (KF-C22-01) — a TEN-way categorical filter takes
             glass's own axes, not the equal-width eyeglass: the pill strip
             forced every option to the widest label's width (960 px of strip in
             a 772 px stage at 1440, Bounce and Steps behind an edge a mouse
             could not reach), so overflow was the designed state at every
             width. `variant="underline"` is the paper ink hairline (no capsule
             track), its options sized to their labels and the row wrapping in
             the stage; `:responsive` collapses it to glass's Select wherever
             the host is narrow: below lg for the stage, and always in the
             Controls pane's popover (`density="menu"`, a narrow host at every
             viewport). The FadingScroll and the max-content row are deleted
             with the overflow they existed to scroll.
             X-DS r5 pass 4 (KF-C4-01) — the strip is ONE row or it is the
             Select. Wrapping was the designed state: ten labels at the
             section-heading rung needed ~850 px of a 772 px stage at 1440, so
             "Steps" sat alone on a second row and the ink underline and the
             strip's hairline were on different lines. The labels step one rung
             down (`--type-small`, under the family headings they filter), the
             row no longer wraps, and the collapse to the Select is driven by a
             measured "does not fit one row" as well as the lg floor. -->
        <!-- K6 (value.js §0hz.canon, C-42) — glass's default tabs (the loupe
             pill); where the ten families do not fit one row, glass's own
             responsive Select stands in. -->
        <!-- FIFTY-FIFTH (owner, 23 Nov: "this should be wider and searchable,
             too. On desktop and mobile.") — the dropdown picker finds a curve
             by typing: a part of its name or its family ("bounce", "in-out",
             "Back"). glass's search field, named by its placeholder and its
             accessible name; Enter picks the first curve shown. The stage
             gallery keeps its filter alone: its curves are the page. -->
        <div class="catalogue-head" :data-searchable="searchable ? '' : undefined">
            <div v-if="searchable" class="catalogue-search">
                <Search class="catalogue-search-glyph" aria-hidden="true" />
                <Input
                    v-model="queryPick"
                    type="search"
                    size="sm"
                    class="catalogue-search-field"
                    placeholder="Search curves"
                    aria-label="Search curves"
                    autocomplete="off"
                    enterkeyhint="done"
                    data-catalogue-search
                    @keydown.enter.prevent="pickFirstMatch"
                />
            </div>
            <SegmentedTabs
                semantics="toggle"
                class="catalogue-filter"
                :options="familyOptions"
                :model-value="familyPick"
                :responsive="filterResponsive"
                aria-label="Filter curves by family"
                @update:model-value="onFamilyChange"
            />
        </div>

        <!-- The divider between the filter and the grid: the underline
             strip's own paper hairline when the strip shows (a second rule
             under it read as a double line), this Separator when the filter
             is glass's collapsed Select. -->
        <Separator class="catalogue-divider" />

        <!-- X-DS r5 pass 5 (KF-C5-09) — the stage's drawer lands its fold on
             a row (`landDrawer`, the script), as the rail's scrollers do. -->
        <FadingScroll ref="drawerEl" axis="y" class="specimen-drawer min-h-0 w-full flex-1">
            <ToggleGroup
                type="single"
                size="sm"
                class="specimen-grid-group"
                :aria-label="label"
                :model-value="modelValue ?? ''"
                @update:model-value="onTileSelect"
            >
                <p
                    v-if="visibleGroups.length === 0"
                    class="catalogue-empty text-small text-muted-foreground"
                    role="status"
                >
                    No curve matches “{{ query.trim() }}”
                </p>
                <section
                    v-for="group in visibleGroups"
                    :key="group.family"
                    class="catalogue-section"
                >
                    <h3
                        v-if="family === ALL || query.trim()"
                        class="catalogue-family text-subheading"
                    >
                        {{ group.family }}
                    </h3>
                    <div class="specimen-grid">
                        <ToggleGroupItem
                            v-for="item in group.items"
                            :key="item.name"
                            :value="item.name"
                            :aria-describedby="descriptionId(item.name)"
                            data-surface="opaque"
                            class="specimen-tile flex-col gap-1.5 px-2 py-2.5"
                            @pointerenter="onTileEnter(item.name, $event)"
                            @pointerleave="onTileLeave(item.name, $event)"
                        >
                            <span class="tile-stage" aria-hidden="true">
                                <span class="tile-plot">
                                    <svg
                                        class="tile-sparkline"
                                        :viewBox="plotFor(item.name).viewBox"
                                        preserveAspectRatio="none"
                                    >
                                        <path
                                            :d="plotFor(item.name).d"
                                            vector-effect="non-scaling-stroke"
                                        />
                                    </svg>
                                    <!-- owner-1112 (item 1a) — THE HOVER TRACE: the
                                         same stroke in the foreground ink, revealed
                                         left to right as a hover draws the curve
                                         (`--trace-draw`, the time fraction the ball
                                         is at) and faded out on leave (`--trace-ink`).
                                         The resting stroke under it never changes. -->
                                    <svg
                                        class="tile-sparkline tile-trace"
                                        :viewBox="plotFor(item.name).viewBox"
                                        preserveAspectRatio="none"
                                    >
                                        <path
                                            :d="plotFor(item.name).d"
                                            vector-effect="non-scaling-stroke"
                                        />
                                    </svg>
                                    <span
                                        ref="tileCarriageEls"
                                        class="curve-carriage tile-carriage"
                                        :data-curve="item.name"
                                        :style="{
                                            '--curve-rest': plotFor(item.name).place(0),
                                        }"
                                    >
                                        <span
                                            class="curve-ball tile-ball"
                                            :data-curve="item.name"
                                        ></span>
                                    </span>
                                </span>
                            </span>
                            <span
                                class="tile-name text-mono-caption kf-read"
                                data-register="code"
                                >{{ item.name }}</span
                            >
                            <!-- The row's DESCRIPTION is its accessible
                                 description, never part of its name (OA-31):
                                 visually hidden, wired by aria-describedby.
                                 X-DS r6 pass 9 (KF-C9-07) — shown as a muted
                                 second line where the engine name misdescribes
                                 the drawn shape (`noteShown`); still the
                                 description, never the name. -->
                            <span
                                :id="descriptionId(item.name)"
                                :class="item.noteShown ? 'tile-note text-caption' : 'sr-only'"
                                aria-hidden="true"
                                >{{ item.description }}</span
                            >
                        </ToggleGroupItem>
                    </div>
                </section>
            </ToggleGroup>
        </FadingScroll>
    </div>
</template>

<script lang="ts">
/** LAST-TEN KF-07 — where each stage catalogue was left (its filter and its
 *  drawer's scroll), keyed by its accessible name, so a scene that unmounts
 *  and comes back (browser Back, a return through the dock) opens where the
 *  visitor left it, not at the top. Memory only: a reload starts fresh. */
const remembered = new Map<string, { family: string; top: number }>();
</script>

<script setup lang="ts">
import {
    computed,
    nextTick,
    onBeforeUnmount,
    onMounted,
    onScopeDispose,
    ref,
    useId,
    useTemplateRef,
    watch,
} from "vue";
import { useMediaQuery, useResizeObserver } from "@vueuse/core";
import { Separator } from "@mkbabb/glass-ui/separator";
import { FadingScroll } from "@mkbabb/glass-ui/fading-scroll";
import { SegmentedTabs, type SegmentedTabOption } from "@mkbabb/glass-ui/tabs";
import { ToggleGroup, ToggleGroupItem } from "@mkbabb/glass-ui/toggle-group";
import { Input } from "@mkbabb/glass-ui/input";
import { Search } from "@lucide/vue";
import { NumericAnimation, type TimingFunction } from "@mkbabb/keyframes.js";
import { easeOutCubic } from "@mkbabb/value.js/easing";

import { unitEasingPlot, type CurvePlot } from "@utils/curvePlot";

/** One family of the catalogue: its name and its curves, in display order. */
export interface CatalogueGroup {
    readonly family: string;
    readonly items: readonly {
        readonly name: string;
        readonly description: string;
        /** KF-C9-07 — the description shows as a second line (a misdescribing engine name). */
        readonly noteShown?: boolean;
    }[];
}

/** A shared sweep clock: the painter is called with the live phase each frame. */
export interface CatalogueClock {
    register: (paint: (phase: number) => void) => () => void;
    repaint: () => void;
}

const props = withDefaults(
    defineProps<{
        /** The selected curve's name (`null`: nothing in the catalogue matches). */
        modelValue: string | null;
        /** The families shown, in order. */
        groups: readonly CatalogueGroup[];
        /** The function each tile plots — the easing its name installs. */
        curveFor: (name: string) => TimingFunction;
        /** The accessible name of the tile group. */
        label: string;
        /** A sweep clock the balls race on; without one each ball rests on its curve. */
        clock?: CatalogueClock;
        /** `stage` = the scene's gallery; `menu` = the dropdown's compact grid. */
        density?: "stage" | "menu";
    }>(),
    { density: "stage" },
);

const emit = defineEmits<{
    (e: "update:modelValue", name: string): void;
}>();

// ── The family filter: All · <family> … (one segmented control) ──────
const ALL = "All";
const familyOptions = computed<SegmentedTabOption[]>(() =>
    [ALL, ...props.groups.map((g) => g.family)].map((f) => ({
        label: f,
        value: f,
    })),
);
// KF-07 — the stage catalogue reopens on the family it was left on.
const restore = props.density === "stage" ? remembered.get(props.label) : undefined;
const family = ref(restore?.family ?? ALL);
/** KF-19 — the filter's own state answers the press at once; `family` (the
 *  rows shown) follows once the grid has faded out. */
const familyPick = ref(family.value);
/** KF-C22-01 — where the strip is a strip. The stage keeps it from lg up (the
 *  stage header's own breakpoint); the popover never does: glass's collapse
 *  reads the viewport, and the menu is narrow at every viewport, so its
 *  breakpoint is one no viewport reaches. */
const STRIP_MIN_WIDTH = "1024px";
const NEVER = "100000px";
const wideViewport = useMediaQuery(`(min-width: ${STRIP_MIN_WIDTH})`);
/** KF-C4-01 — and only where its options fit ONE row of the host. The strip's
 *  one-row width is read while it shows (its `scrollWidth`: the row does not
 *  wrap, so an overflowing row reports what it needs) and kept while the
 *  Select stands in for it, so the strip returns when the host is that wide
 *  again. */
const rootEl = useTemplateRef<HTMLElement>("rootEl");
const hostWidth = ref(Number.POSITIVE_INFINITY);
const stripWidth = ref(0);
const measureStrip = () => {
    const root = rootEl.value;
    if (!root) return;
    hostWidth.value = root.clientWidth;
    const strip = root.querySelector<HTMLElement>(".segmented-tabs.catalogue-filter");
    if (strip) stripWidth.value = strip.scrollWidth;
};
useResizeObserver(rootEl, measureStrip);
const filterIsStrip = computed(
    () => props.density === "stage" && wideViewport.value && stripWidth.value <= hostWidth.value,
);
const filterResponsive = computed(() => ({
    breakpoint: filterIsStrip.value ? STRIP_MIN_WIDTH : NEVER,
    ariaLabel: "Filter curves by family",
}));
// The strip's own width changes with its labels (a font landing, the groups).
watch([filterIsStrip, familyOptions], measureStrip, { flush: "post" });

/** X-DS r5 pass 5 (KF-C5-09) — THE STAGE DRAWER'S FOLD LANDS ON A ROW, the
 *  rail's rule (useFoldLanding) for the stage's one scroller. Its height was
 *  whatever the plate left, so at 1440x900 the fold ran through the Sine row's
 *  curves and balls (93 px of a 133 px tile). At rest a tile the fold would cut
 *  shows its top edge only (the drawer's `scroll-padding-block-end`, under
 *  glass's end fade: the "more below" cue), and a family heading it would cut
 *  goes under the fold whole. One `max-block-size` on the drawer, written when
 *  the host resizes or the filter changes, never per frame.
 *  X-DS r6 pass 6 (KF-C6-05) — the popover's compact grid (`density="menu"`)
 *  lands the same way: its fold ran through the Sine heading's glyphs. The
 *  popover is content-sized under its max-height, so a capped drawer shortens
 *  the menu rather than leaving a band under the fold. */
const drawerEl = useTemplateRef<{ $el: HTMLElement }>("drawerEl");
/** FIFTY-FIFTH — the menu's box hold through a swap (`hold`): the height it
 *  had, and the fold and end room the last landing wrote. */
let held: { height: number; max: string; room: string } | null = null;
/** The ease from a held height to the landed one (`release`). */
let sizeEase: Animation | null = null;
/** The drawer's rows in its own CONTENT box (scroll- and transform-free): a
 *  popover measured mid-reveal is scaled, and its client rects with it
 *  (r6 pass 6, KF-C6-05: the menu's fold was landed 15 px short that way). */
const rowsOf = (drawer: HTMLElement, selector: string) => {
    const box = drawer.getBoundingClientRect();
    // X-DS r9 pass 7 (KF-C7-02) — a rect within a px of the layout height is
    // unscaled: `offsetHeight` is rounded, so a 435.5 px drawer read as a
    // 0.1 % scale (435.5 / 436) and every row 0.5 px lower (at 390x844 the
    // Sine row's 12 px peek read as 11.25 px, and the heading was sent under).
    const scale =
        drawer.offsetHeight > 0 && Math.abs(box.height - drawer.offsetHeight) > 1
            ? box.height / drawer.offsetHeight
            : 1;
    const origin = box.top + drawer.clientTop * scale;
    return [...drawer.querySelectorAll<HTMLElement>(selector)].map((el) => {
        const rect = el.getBoundingClientRect();
        return {
            el,
            top: (rect.top - origin) / scale + drawer.scrollTop,
            bottom: (rect.bottom - origin) / scale + drawer.scrollTop,
        };
    });
};
/*  X-DS r6 pass 7 (KF-C7-02 · KF-C7-03) — the fold is landed by HEIGHT only in
 *  the menu, which is content-sized under its max-height. The stage drawer
 *  keeps the stage's free block: shrinking it shortened the plate below its
 *  siblings' (1440) and left the stage's free block under a cut last tile
 *  (390). It lands its rows by scroll (`landTop`).
 *  X-DS r8 pass 5 (KF-C5p-06) — AND ITS FOLD LANDS AT REST, within one row.
 *  The plate now stands at the stage cap whatever the drawer's height
 *  (KF-C7-03), so a landed fold no longer shortens it. Unlanded, the stage
 *  fold fell anywhere: at 1440x900 it showed 28 px of the Sine tiles' tops,
 *  12 px of them solid above glass's 16 px end fade (a row of sliced
 *  borders); at 1280x800 it ran through the Sine heading; at 390x844 a 4 px
 *  sliver of tile tops read as a hairline under 'Sine'. One rule for both
 *  densities: a heading the fold would cut goes under it whole; a tile it
 *  would cut shows its designed peek (`scroll-padding-block-end`, inside the
 *  fade) or, where less than that peek shows, nothing. The stage leaves a
 *  tile showing half of itself or more as it stands, so the bare plate a
 *  landing leaves under the fold stays under half a row. Never on the
 *  user's own scroll: the rest is landed on mount, resize, filter and
 *  `landTop`. */
const landDrawer = () => {
    const drawer = drawerEl.value?.$el;
    if (!(drawer instanceof HTMLElement)) return;
    // FIFTY-FIFTH — a held or easing menu box is landed when its swap ends
    // (`release`), never under the hold or mid-ease, where its height is not
    // the rows' own.
    if (held || sizeEase) return;
    drawer.style.maxBlockSize = "";
    const fold = drawer.clientHeight;
    if (fold === 0 || drawer.scrollHeight - fold <= 1) return;
    const at = drawer.scrollTop;
    const cut = rowsOf(drawer, ".catalogue-family, .specimen-tile")
        .filter((row) => row.top - at < fold && row.bottom - at > fold)
        .reduce<ReturnType<typeof rowsOf>[number] | null>(
            (first, row) => (first && first.top <= row.top ? first : row),
            null,
        );
    if (!cut) return;
    const tile = cut.el.classList.contains("specimen-tile");
    const shown = fold - (cut.top - at);
    if (props.density === "stage" && tile && shown >= (cut.bottom - cut.top) / 2) return;
    const designed = tile
        ? Number.parseFloat(getComputedStyle(drawer).scrollPaddingBlockEnd) || 0
        : 0;
    // The peek rounds up to whole px (never under the designed peek); no
    // peek rounds down (never a sub-px sliver of the tile's edge).
    // X-DS r9 pass 7 (KF-C7-02) — a block that holds the designed peek to
    // the half px HOLDS it: at 390x844 the drawer, given its whole block,
    // showed the Sine row's top 12 px against a 12 px peek, and the strict
    // test sent the heading under the fold with 44 px of bare plate.
    const holds = shown >= designed - 0.5;
    let end =
        holds
            ? Math.ceil(cut.top - at + designed)
            : Math.floor(cut.top - at);
    // X-DS r8 pass 7 (KF-C7-03) — A HEADING AND ITS FIRST ROW ARE ONE UNIT.
    // A tile cut in its family's first row left the heading resting on the
    // fold with nothing under it (390x844: a lone 'Sine'). Where no tile of
    // the heading's family stands whole above the fold, the heading goes
    // under it with its row.
    // X-DS r8 pass 10 (KF-C10x-02) — BUT ON THE STAGE, A HEADING WITH ITS
    // ROW'S PEEK STAYS: the peek is the cue. Sending 'Sine' under the fold
    // with its row whenever no Sine tile stood whole left ~115 px of bare
    // plate under Standard at 1440 (the dead plate KF-C9-03 ranked the
    // defect), with nothing saying six families follow. Where the block
    // holds the heading and its first row's designed peek, both stay (the
    // KF-C24-01 rule: a row crossing the fold is the cue); only where it
    // cannot (390x844: 4 px of tile under 'Sine', the lone heading KF-C7-03
    // was cured for) does the heading go under with its row. The menu keeps
    // the C7-03 rule: it is content-sized, so a landing there leaves no plate.
    const peeked = props.density === "stage" && holds;
    if (tile && !peeked) {
        const heading = rowsOf(drawer, ".catalogue-family")
            .filter((h) => h.bottom <= cut.top)
            .reduce<ReturnType<typeof rowsOf>[number] | null>(
                (last, h) => (last && last.top >= h.top ? last : h),
                null,
            );
        const whole = (row: { top: number; bottom: number }) =>
            heading !== null && row.top >= heading.bottom && row.bottom - at <= end;
        if (heading && heading.top - at > 0 && !rowsOf(drawer, ".specimen-tile").some(whole))
            end = Math.floor(heading.top - at);
    }
    // A port too short to hold a row whole is left as it stands.
    if (end < fold / 2) return;
    drawer.style.maxBlockSize = `${end + drawer.offsetHeight - fold}px`;
};
useResizeObserver(rootEl, landDrawer);

/** X-DS r6 pass 6 (KF-C6-04) — AND THE TOP EDGE LANDS, as the bottom does. A
 *  restored or selection-driven scroll (the browser's focus scroll, a pick
 *  made off-view) left the drawer's top fold mid-row: at 1440 the 'Bounce'
 *  heading half under the start fade, at 390 the ease-in-bounce tile cut under
 *  the divider with its heading scrolled away. On a restore, a pick or a filter
 *  change the drawer comes to rest with a FAMILY HEADING as its first row
 *  (a tile row on a one-family filter, which shows no headings), at the
 *  drawer's `scroll-padding-block-start` (the start fade's depth): the resting
 *  place nearest where it stands that keeps the selected tile wholly in view.
 *  Never on the user's own scroll. */
const landTop = () => {
    const drawer = drawerEl.value?.$el;
    if (!(drawer instanceof HTMLElement)) return;
    const port = drawer.clientHeight;
    // X-DS r6 pass 8 (KF-C8-05) — the end room this rest added last time
    // (below) is not content: the catalogue's own scroll range excludes it.
    const room = Number.parseFloat(drawer.style.getPropertyValue("--drawer-end-room")) || 0;
    const max = drawer.scrollHeight - port - room;
    if (port === 0 || max <= 1) return;
    const style = getComputedStyle(drawer);
    const padStart = Number.parseFloat(style.scrollPaddingBlockStart) || 0;
    const padEnd = Number.parseFloat(style.scrollPaddingBlockEnd) || 0;
    const headings = rowsOf(drawer, ".catalogue-family");
    const marks = headings.length > 0 ? headings : rowsOf(drawer, ".specimen-tile");
    const tile = rowsOf(drawer, '.specimen-tile[data-state="on"]')[0];
    const all = [...new Set(marks.map((row) => Math.max(0, Math.round(row.top - padStart))))];
    // The selected tile clear of the end padding where a rest allows it, else
    // merely whole (the drawer's end, which the last family's tiles reach).
    const within = (gap: number, high: number) =>
        all.filter((at) => at >= (tile ? tile.bottom + gap - port : 0) && at <= high);
    const restsUnder = (high: number) =>
        within(padEnd, high).length > 0 ? within(padEnd, high) : within(0, high);
    const now = drawer.scrollTop;
    const nearest = (rests: number[]) =>
        rests.reduce((a, b) => (Math.abs(b - now) < Math.abs(a - now) ? b : a));
    const high = Math.min(max, tile ? tile.top - padStart : max);
    let rests = restsUnder(high);
    // X-DS r6 pass 8 (KF-C8-05) — THE TOP EDGE IS A FAMILY BOUNDARY, at the
    // catalogue's end too. Where no heading the drawer can scroll to keeps the
    // selected tile whole (a short port: after 'steps' at 1440 the port could
    // not reach the Back heading, so the pick rested at the end with the Circ
    // row cut through its curves under the family tabs), the drawer gains the
    // missing scroll as end room under its last row (in glass's end fade), and
    // rests on that heading. The room goes when a rest no longer needs it.
    // X-DS r6 pass 9 (KF-C9-03) — THE ROOM IS AT MOST ONE GAP. End room is
    // painted plate: after 'steps' at 1440 it was 71 px, and with the end
    // padding it left ~115 px of empty card under the last row exactly when
    // the last family is picked. A heading rest that needs more than the
    // catalogue's own section gap is not taken; the drawer rests at its end
    // (the last row whole, the plate ending one gap under it) and the top
    // fold runs under glass's start fade.
    const group = drawer.querySelector<HTMLElement>(".specimen-grid-group");
    const gap = group ? Number.parseFloat(getComputedStyle(group).rowGap) || 0 : 0;
    let need = 0;
    if (rests.length === 0 && headings.length > 0 && tile) {
        const beyond = restsUnder(tile.top - padStart);
        if (beyond.length > 0) {
            const rest = nearest(beyond);
            const extra = Math.max(0, Math.ceil(rest - max));
            if (extra <= gap) {
                rests = [rest];
                need = extra;
            } else {
                rests = [max];
            }
        }
    }
    if (need !== room) drawer.style.setProperty("--drawer-end-room", `${need}px`);
    if (rests.length === 0) return;
    let at = nearest(rests);
    // X-DS r6 pass 7 (KF-C7-02) — AND THE BOTTOM EDGE LANDS: a rest that
    // leaves less than one row of scroll cuts the drawer's last row at the
    // fold (steps-end 69 of 107 px, 54 px of scroll left, at 390). The drawer
    // then rests at its end, where the last row is whole, provided the
    // selected tile stays whole too (`high`).
    // X-DS r6 pass 8 (KF-C8-05) — but never at the price of the TOP edge: the
    // end rest is taken only where the port's top line crosses no row.
    // Otherwise the heading rest stands, and the last row's fold runs under
    // glass's end fade (the "more below" cue).
    const row = Math.min(...marks.map((m) => m.bottom - m.top).filter((h) => h > 0));
    const clearAt = (top: number) =>
        !rowsOf(drawer, ".catalogue-family, .specimen-tile").some(
            (r) => r.top < top - 1 && r.bottom > top + 1,
        );
    if (need === 0 && max - at < row && max <= high + padStart && clearAt(max)) at = max;
    if (Math.abs(at - now) <= 1) return;
    drawer.scrollTop = at;
    // KF-C5p-06 — the rest moved the fold: land it again.
    landDrawer();
};
// The tiles are `content-visibility: auto` (a 132 px placeholder until first
// rendered): a tile a pick or a focus scroll brings on screen renders at its
// real size a few frames later, and the rows move with it. The top lands once
// the drawer's content height has held for two frames (at most half a second).
// The rows' own height is read with it: a drawer held taller than its rows
// (a short family under the menu's hold) reports the hold as its scrollHeight.
const whenDrawerSettled = (then: (drawer: HTMLElement) => void) => {
    let last = "";
    let still = 0;
    let frames = 0;
    const tick = () => {
        const drawer = drawerEl.value?.$el;
        if (!(drawer instanceof HTMLElement)) return;
        const rows = drawer.querySelector<HTMLElement>(".specimen-grid-group")?.offsetHeight ?? 0;
        const now = `${drawer.scrollHeight} ${rows}`;
        still = now === last ? still + 1 : 0;
        last = now;
        if (still >= 2 || ++frames > 30) then(drawer);
        else requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
};
const landTopSettled = () => whenDrawerSettled(() => landTop());
// KF-C8-05 — end room is sized against the port it was measured in; the
// port changes height after a pick (the header's name swaps out-in, and its
// literal line with it), so a rest that holds end room is re-landed when the
// drawer resizes. A rest without end room is never moved by a resize.
useResizeObserver(
    () => drawerEl.value?.$el as HTMLElement | undefined,
    () => {
        const drawer = drawerEl.value?.$el;
        // A held or easing menu box is not the port the rest was measured
        // for; its release landed the rest on the height it eases to.
        if (!(drawer instanceof HTMLElement) || held || sizeEase) return;
        if ((Number.parseFloat(drawer.style.getPropertyValue("--drawer-end-room")) || 0) > 0) landTop();
    },
);
const landDrawerEdges = () => {
    landDrawer();
    landTopSettled();
};

// KF-07 — a remembered drawer is put back where it was left (once its rows
// have their rendered heights), and the mount's own landing stands down: the
// visitor's scroll is the rest. The fold is still landed on it.
let restoring = restore !== undefined;
/** The visitor has changed the rows or the pick since the restore. */
let visitorMoved = false;
const restoreDrawer = () =>
    whenDrawerSettled((drawer) => {
        drawer.scrollTop = restore!.top;
        restoring = false;
        landDrawer();
    });
onBeforeUnmount(() => {
    const drawer = drawerEl.value?.$el;
    if (props.density !== "stage" || !(drawer instanceof HTMLElement)) return;
    remembered.set(props.label, { family: family.value, top: drawer.scrollTop });
});

onMounted(() => {
    measureStrip();
    if (restoring) restoreDrawer();
    else landDrawerEdges();
    void document.fonts?.ready.then(() => {
        measureStrip();
        if (restoring) return;
        if (restore === undefined) landDrawerEdges();
        else landDrawer();
    });
    // X-DS r9 pass 7 (KF-C7-02) — and once the scene's entrance has run. The
    // stage arrives in motion (a transform the engine writes per frame), which
    // moves no box the observers see, so a fold landed on mount stood on rows
    // still travelling: at 390x844 the Sine row's 12 px peek read as 11 px
    // mid-entrance and the heading was sent under the fold with 44 px of bare
    // plate. Once the drawer's rendered box has held for three frames (at
    // most two seconds), a drawer still resting at its top is landed again.
    let last = "";
    let held = 0;
    let frames = 0;
    const settle = () => {
        const drawer = drawerEl.value?.$el;
        if (!(drawer instanceof HTMLElement) || !drawer.isConnected) return;
        const box = drawer.getBoundingClientRect();
        const now = `${box.top} ${box.height}`;
        held = now === last ? held + 1 : 0;
        last = now;
        if (held < 3 && ++frames < 120) requestAnimationFrame(settle);
        else if (drawer.scrollTop === 0) landDrawer();
    };
    requestAnimationFrame(settle);
});
// LAST-TEN KF-19 — a filter pick is a cross-fade, never a one-frame re-flow:
// the grid fades out on glass's control clock, the rows swap while it is
// clear, and the new rows fade in on the menu clock (both on `--ease-out`).
// A pick mid-fade supersedes the one before it. Under reduced motion it is the
// same fade (the motion law: a fade, never a cut); nothing moves either way.
// FIFTY-FIFTH — a search is the same swap: each keystroke's rows land through
// the fade, and keystrokes inside one fade coalesce into the last.
// FIFTY-FIFTH (the re-judge on 280f40bb) — IN THE DROPDOWN THE ROWS LAND
// BEFORE THEY SHOW. The popover is content-sized, so its rows set its height:
// a family pick dropped the plate 132 to 155 px in one frame at the desk (Sine
// to Steps) and the way back to All grew it 78 px in one, and the cleared
// search's rest ran after its fade-in, throwing a hand-scrolled list to its
// top in one frame at 64 to 96 % opacity. Now the menu's drawer holds its
// height through a swap (`hold`), the new rows are landed on their rendered
// sizes while the grid is still clear (`swapRows`' `land`), and the drawer
// eases to the height they want (`release`) as they fade in.
let filterSwap = 0;
let swapping = false;
const tokenMs = (name: string, fallback: number): number => {
    const raw = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
    const n = Number.parseFloat(raw);
    return Number.isFinite(n) ? (raw.endsWith("ms") ? n : n * 1000) : fallback;
};
const token = (name: string, fallback: string): string =>
    getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback;
/** One swap: the grid fades out, `apply` swaps its rows, `land` (the menu)
 *  places them on their first layout, and the grid fades in. The stage's rows
 *  are landed by their watcher.
 *  FIFTY-FIFTH (the judge on aca0d3a2) — THE MENU'S ROWS LAND ON THE FRAME THEY
 *  ARRIVE. A tile not yet rendered is laid out at its 132 px placeholder
 *  (`content-visibility: auto`), so the new rows were landed once on that
 *  layout and again once the drawer's height had held for two frames, all
 *  while the grid stood clear: the blank plate between the old rows and the
 *  new ran 83 to 192 ms at the desk under load against production's 41 to
 *  92. While a swap lands, every tile is laid out at its rendered size from
 *  the first layout (`data-landing`), so one landing is the settled one, and
 *  the rows fade in as soon as the old ones are gone. The tiles go back to
 *  `auto` once that layout has been drawn and their sizes remembered. */
const swapRows = async (apply: () => void, land?: (drawer: HTMLElement) => void) => {
    const drawer = drawerEl.value?.$el as HTMLElement | undefined;
    const group = drawer?.querySelector<HTMLElement>(".specimen-grid-group");
    const swap = ++filterSwap;
    const live = () => swap === filterSwap;
    const fades = !!group?.animate;
    const easing = token("--ease-out", "ease-out");
    swapping = true;
    if (group && fades) {
        const from = Number.parseFloat(getComputedStyle(group).opacity) || 0;
        for (const a of group.getAnimations()) a.cancel();
        const out = group.animate([{ opacity: from }, { opacity: 0 }], {
            duration: tokenMs("--duration-control", 120) * from,
            easing,
            fill: "forwards",
        });
        await out.finished.catch(() => undefined);
        if (!live()) return;
        // The grid stays clear by its own style while its rows swap and land,
        // never by a filling animation held across that wait: held so through
        // a settle of several frames, the grid at times came back at opacity
        // 0 once its fade-in ended (on a loaded machine), its rows gone from
        // the picker.
        group.style.opacity = "0";
        out.cancel();
    }
    const landing = !!(land && drawer && group);
    if (landing) group!.dataset.landing = "";
    apply();
    await nextTick();
    if (!live()) return;
    if (landing) land!(drawer!);
    swapping = false;
    if (landing) {
        // Once this layout has been drawn the tiles have remembered their
        // sizes, and an off-screen one may skip its contents again at that
        // size. A later swap that has begun owns the mark.
        requestAnimationFrame(() =>
            requestAnimationFrame(() => {
                if (live()) delete group!.dataset.landing;
            }),
        );
    }
    if (!group || !fades) return;
    for (const a of group.getAnimations()) a.cancel();
    group.style.opacity = "";
    group.animate([{ opacity: 0 }, { opacity: 1 }], {
        duration: tokenMs("--duration-fast", 200),
        easing,
    });
};

/** The menu's drawer keeps the height it has now (a running ease's
 *  included), through the swaps until `release`. */
const hold = (drawer: HTMLElement) => {
    if (props.density !== "menu" || held) return;
    const height = drawer.offsetHeight;
    if (!height) return;
    sizeEase?.cancel();
    sizeEase = null;
    held = {
        height,
        max: drawer.style.maxBlockSize,
        room: drawer.style.getPropertyValue("--drawer-end-room"),
    };
    drawer.style.minBlockSize = drawer.style.maxBlockSize = `${height}px`;
};
/** The hold goes. `land` lands the rows' top and fold on the drawer's own
 *  height; without it the fold the hold kept stands. Where the landed height
 *  differs from the held one the drawer eases between them, never a step.
 *  The plate is a whole panel resizing (motion canon, P0a: 0.25 to 0.45 s):
 *  0.35 s up to 40 px and up to 0.45 s for 320 px, longer as the root of the
 *  distance (a larger thing moves later and longer), on a symmetric ease that
 *  leaves rest at no speed and reaches its end at none, with no overshoot on
 *  a control. Its peak speed is under two thirds of glass's standard curve's:
 *  on that curve, over 0.2 to 0.25 s, one long frame (45 ms on a loaded
 *  machine) carried a 17 px change on a phone two fifths of the way. The
 *  rows' fade (0.2 s) lands before the stretch ends. */
const release = (drawer: HTMLElement, land?: () => void) => {
    const was = held;
    if (!was) {
        land?.();
        return;
    }
    held = null;
    drawer.style.minBlockSize = "";
    drawer.style.maxBlockSize = was.max;
    land?.();
    const to = drawer.offsetHeight;
    const travel = Math.abs(to - was.height);
    if (travel <= 1 || !drawer.animate) return;
    const ease = drawer.animate(
        [
            { minBlockSize: `${was.height}px`, maxBlockSize: `${was.height}px` },
            { minBlockSize: `${to}px`, maxBlockSize: `${to}px` },
        ],
        {
            duration: 350 + 100 * Math.sqrt(Math.min(1, Math.max(0, (travel - 40) / 280))),
            easing: "ease-in-out",
        },
    );
    sizeEase = ease;
    void ease.finished.then(
        () => {
            if (sizeEase === ease) sizeEase = null;
        },
        () => undefined,
    );
};
const landEdges = () => {
    landDrawer();
    landTop();
};

const onFamilyChange = async (v: string) => {
    familyPick.value = v;
    if (v === family.value && !swapping) return;
    const drawer = drawerEl.value?.$el;
    const menu = props.density === "menu" && drawer instanceof HTMLElement;
    if (menu) hold(drawer);
    await swapRows(
        applyPicks,
        menu
            ? (d) => {
                  // Under a search the hold stays until the field is emptied.
                  if (search) landTop();
                  else release(d, landEdges);
              }
            : undefined,
    );
};

// ── FIFTY-FIFTH — the search (the dropdown picker) ──────────────────────
/** The dropdown is the picker that searches; the stage gallery does not. */
const searchable = computed(() => props.density === "menu");
/** What the field holds (answers each key at once) and what the rows show
 *  (follows it through the fade). */
const queryPick = ref("");
const query = ref("");
/** A swap shows the latest of both picks: a key typed while a family pick
 *  fades out does not drop the pick. */
function applyPicks() {
    family.value = familyPick.value;
    query.value = queryPick.value;
}
const normal = (v: string) => v.trim().toLowerCase();
/** A curve matches when every word of the query is a part of its name or of
 *  its family's ("in out" finds ease-in-out; "back" finds the Back family). */
const matches = (q: string, familyName: string, name: string): boolean => {
    const words = normal(q).split(/[\s,]+/).filter(Boolean);
    const hay = `${name} ${familyName}`.toLowerCase();
    return words.every((w) => hay.includes(w));
};

/** Where the reader is in the list: the first row in view (a family heading
 *  or a curve), how far below the drawer's top it stands, and the family
 *  shown. */
type Place = { key: string; offset: number; family: string };
const ROWS = ".catalogue-family, .specimen-tile";
const rowKey = (el: HTMLElement): string =>
    el.classList.contains("catalogue-family")
        ? `family ${el.textContent?.trim()}`
        : `curve ${el.querySelector(".tile-name")?.textContent?.trim()}`;
const placeOf = (drawer: HTMLElement): Place | null => {
    const at = drawer.scrollTop;
    const first = rowsOf(drawer, ROWS)
        .filter((row) => row.bottom - at > 0.5)
        .reduce<ReturnType<typeof rowsOf>[number] | null>(
            (a, row) => (a && a.top <= row.top ? a : row),
            null,
        );
    return first ? { key: rowKey(first.el), offset: first.top - at, family: family.value } : null;
};
/** The list scrolls so that row stands where it stood; false where the rows
 *  shown no longer hold it. Rows are found by name, not by scroll offset: the
 *  tiles a search took away come back at their placeholder size. */
const returnTo = (drawer: HTMLElement, place: Place): boolean => {
    if (place.family !== family.value) return false;
    const row = rowsOf(drawer, ROWS).find((r) => rowKey(r.el) === place.key);
    if (!row) return false;
    const top = row.top - place.offset;
    if (Math.abs(drawer.scrollTop - top) > 0.5) drawer.scrollTop = top;
    return true;
};
/** The search under way: where the reader was when it began. */
let search: { place: Place | null } | null = null;
// The drawer keeps the height it had when the search began, from its first
// key until the field is emptied, so the popover neither shrinks nor grows
// under the reader's typing; released on the keystroke that emptied the
// field, the popover fell to the old rows' height for the fade-out's length
// (384 → 156 → 384 px at the desk; on a landscape phone it dropped 119 px).
// The emptied field brings the list back as it stood: the row the reader was
// at, where it stood, under the fold the hold kept, so the box keeps its
// height on every frame and nothing moves once the rows show. Where that row
// is not in the list (a family was picked during the search) the list lands
// as a family pick does.
watch(queryPick, (v) => {
    if (normal(v) === normal(query.value) && !swapping) return;
    const drawer = drawerEl.value?.$el;
    if (drawer instanceof HTMLElement && normal(v) && !search) {
        search = { place: placeOf(drawer) };
        hold(drawer);
    }
    void swapRows(applyPicks, (d) => {
        if (normal(query.value)) {
            // A search's rows rest as a filter's do, under the hold.
            landTop();
            return;
        }
        const place = search?.place ?? null;
        if (held) d.style.setProperty("--drawer-end-room", held.room);
        const back = place !== null && returnTo(d, place);
        search = null;
        release(d, back ? undefined : landEdges);
    });
});
/** Enter in the field picks the first curve shown. */
const pickFirstMatch = () => {
    const first = visibleGroups.value[0]?.items[0];
    if (first) emit("update:modelValue", first.name);
};
const visibleGroups = computed(() => {
    const byFamily =
        family.value === ALL
            ? props.groups
            : props.groups.filter((g) => g.family === family.value);
    const q = normal(query.value);
    if (!q) return byFamily;
    return byFamily
        .map((g) => ({ ...g, items: g.items.filter((i) => matches(q, g.family, i.name)) }))
        .filter((g) => g.items.length > 0);
});
// The drawer's rows change with the filter (and its own top with the strip).
// KF-07 — on a restored drawer the strip settling (fonts, measure) is no
// reason to move the visitor's rest: only the fold is landed again until the
// rows themselves change (a family pick) or a curve is picked.
watch(
    [visibleGroups, filterIsStrip],
    ([groups], [prevGroups]) => {
        // The menu's rows change only by a swap, which lands them itself.
        if (props.density === "menu") return;
        if (restore !== undefined && groups === prevGroups && !visitorMoved) {
            if (!restoring) landDrawer();
            return;
        }
        visitorMoved = true;
        landDrawerEdges();
    },
    { flush: "post" },
);
watch(
    () => props.modelValue,
    () => {
        visitorMoved = true;
        landTopSettled();
    },
    { flush: "post" },
);

// ── Selection: the tile press IS the curve pick ─────────────────────
// Single-select, never empty: the deselect toggle (pressing the pressed tile)
// is ignored, so a curve is always selected.
type ToggleValue =
    | string
    | number
    | bigint
    | boolean
    | Record<string, unknown>
    | null
    | undefined;
const onTileSelect = (v: ToggleValue | ToggleValue[]) => {
    if (typeof v === "string" && v.length) emit("update:modelValue", v);
};

const idBase = useId();
const descriptionId = (name: string): string => `${idBase}-desc-${name}`;

// ── The tile plots: ONE plot per name, from the function it installs ──
// Re-derived when `curveFor`'s reactive inputs move (the dropdown's draft
// kinds track the store's live quad / step options). A function object is
// plotted once (`unitEasingPlot`), so a caller that hands stable functions
// (the Easing scene's specimens) mounts with no curve call (OD19 residue).
const plots = computed(() => {
    const map = new Map<string, CurvePlot>();
    for (const g of props.groups)
        for (const i of g.items) map.set(i.name, unitEasingPlot(props.curveFor(i.name)));
    return map;
});
const plotFor = (name: string): CurvePlot => plots.value.get(name)!;

// ── The painter: ONE shared clock, direct transform writes ──────────
// With a clock, the sweep loop calls the painter each frame with the live phase;
// it walks a DOM snapshot and writes `style.transform` ONLY (no Vue render, no
// layout read). Every ball reads the SAME phase, so the departure is
// simultaneous by construction, and each is placed at `plot.place(phase)` — the
// point of the plot that drew its stroke (X.KF.W13W.b). Without a clock, or
// under reduced motion, the balls rest on their curves.
const tileCarriageEls = useTemplateRef<HTMLElement[]>("tileCarriageEls");
const reducedMotion = useMediaQuery("(prefers-reduced-motion: reduce)");

type TileEntry = { el: HTMLElement; stage: HTMLElement | null; plot: CurvePlot };
let tileSnapshot: TileEntry[] = [];

// IntersectionObserver gates the paint walk: off-screen tiles (the drawer
// scrolls) take no transform writes; a tile scrolling back in snaps to the live
// phase on the next observer tick.
const visibleStages = new Set<Element>();
let io: IntersectionObserver | null = null;

/** FIFTY-FOURTH, the easing cards — the clock's last painted phase: where a ball the clock
 *  owns stands now (paused or playing). Unclocked, every ball rests at 0. */
let clockPhase = 0;

const paintTileDots = (phase: number) => {
    clockPhase = phase;
    for (const { el, stage, plot } of tileSnapshot) {
        if (stage && !visibleStages.has(stage)) continue;
        el.style.transform = plot.place(ballAt(el.dataset.curve ?? "", phase));
    }
};

// Reduced motion: no sweep — every ball RESTS on its curve at the end state.
const paintRestState = () => {
    for (const { el, plot } of tileSnapshot) el.style.transform = plot.place(1);
};

let unregisterPainter: (() => void) | null = null;
const wirePainter = async () => {
    await nextTick(); // the new filter's tiles must be in the DOM first
    unregisterPainter?.();
    unregisterPainter = null;
    io?.disconnect();
    io = null;
    visibleStages.clear();
    const clock = props.clock;
    if (!clock) return; // unclocked: every carriage holds `--curve-rest`
    // Snapshot keyed by data-curve (ref arrays carry no order guarantee).
    tileSnapshot = (tileCarriageEls.value ?? []).map((el) => ({
        el,
        stage: el.closest<HTMLElement>(".tile-stage"),
        plot: plotFor(el.dataset.curve ?? ""),
    }));
    if (reducedMotion.value) {
        paintRestState();
        return;
    }
    io = new IntersectionObserver(
        (entries) => {
            for (const e of entries) {
                if (e.isIntersecting) visibleStages.add(e.target);
                else visibleStages.delete(e.target);
            }
            clock.repaint(); // newly-visible tiles snap to the live phase
        },
        { rootMargin: "25% 0px" },
    );
    for (const { stage } of tileSnapshot) if (stage) io.observe(stage);
    // registerPainter paints once on register — a paused clock shows the
    // correct rest position immediately.
    unregisterPainter = clock.register(paintTileDots);
};

// ── owner-1112 (item 1a) — THE HOVER DRAW ──────────────────────────────
// A hover draws the tile's curve once: the trace (the foreground stroke over
// the resting one) is revealed left to right while the ball rides the curve
// at the same time fraction, so the ball moves by the tile's own easing (x is
// time, y is the curve's value). Leaving fades the trace out and walks the
// ball calmly home. Nothing appears or vanishes in a frame: the trace starts
// at zero length and leaves by its ink. Reduced motion: the hover keeps its
// ink change (CSS) and draws nothing. The tween is the library's own
// `NumericAnimation` (one rAF loop per moving tile, stopped on leave and on
// unmount).
//
// FIFTY-FOURTH, the easing cards (owner, 23 Nov: "hovering, even when not playing, should
// move the ball, and account for partial, paused, progress, and account for
// playing when mid hover") — THE HOVER TAKES THE BALL, on the clocked stage
// too. The stage's balls belonged to the sweep clock, so a hover there drew
// the trace alone and the ball never moved. Now the hover holds the ball
// (`w`, its hold: 1 while the pointer is on the tile) from wherever it stands,
// the clock's paused or partial progress or a ball mid-sweep, and rides it
// from there to the curve's end; a ball already at the end walks back to the
// start and draws the whole curve. Leaving hands it back: the hold eases to
// 0, so the ball glides from the hover's place to where the clock now is,
// still or moving, and the clock owns it again. Unclocked (the dropdown) the
// clock's place is the curve's start, so the menu behaves as before.
type TraceState = { p: number; draw: number; ink: number; w: number };
const DRAW_MS = 900;
const REWIND_MS = 300;
const RETURN_MS = 520;
/** A ball this close to the curve's end has nothing left to draw: it replays. */
const AT_END = 0.97;
const traces = new Map<string, { state: TraceState; tween: NumericAnimation<TraceState> | null }>();

/** Where the ball on `name`'s tile stands: the hover's place, the clock's,
 *  or between the two while one hands it to the other. */
function ballAt(name: string, phase: number): number {
    const s = traces.get(name)?.state;
    return s ? s.w * s.p + (1 - s.w) * phase : phase;
}

const paintTrace = (tile: HTMLElement, name: string, s: TraceState) => {
    tile.style.setProperty("--trace-draw", s.draw.toFixed(4));
    tile.style.setProperty("--trace-ink", s.ink.toFixed(4));
    const carriage = tile.querySelector<HTMLElement>(".tile-carriage");
    if (carriage) carriage.style.transform = plotFor(name).place(ballAt(name, clockPhase));
};

const runTrace = (
    tile: HTMLElement,
    name: string,
    frames: TraceState[],
    duration: number,
    options: { positions?: number[]; ease?: TimingFunction; release?: boolean } = {},
) => {
    const entry = traces.get(name) ?? { state: frames[0]!, tween: null };
    traces.set(name, entry);
    entry.tween?.stop();
    const tween = new NumericAnimation<TraceState>(frames, {
        duration,
        positions: options.positions,
        timingFunction: options.ease,
    });
    entry.tween = tween;
    void tween
        .play((s) => {
            entry.state = { ...s };
            paintTrace(tile, name, entry.state);
        })
        .then(() => {
            // Handed back whole: the clock owns the ball again.
            if (options.release && entry.tween === tween && traces.get(name) === entry)
                traces.delete(name);
        });
};

const onTileEnter = (name: string, e: PointerEvent) => {
    if (reducedMotion.value) return;
    const tile = e.currentTarget as HTMLElement;
    const at = traces.get(name)?.state;
    // The hover takes the ball where it is painted now: the clock's place (a
    // pause, a partial sweep, a ball in flight) or a hand-back under way.
    const p = ballAt(name, clockPhase);
    // A re-entry mid-return keeps its trace; a fresh hover starts the trace at
    // the ball (it is invisible there, so nothing cuts).
    const fresh = !at || at.ink <= 0.01;
    if (p >= AT_END) {
        // Nothing left to draw: the ball walks back to the start, then draws.
        const start = { p, draw: 0, ink: fresh ? 0 : at!.ink, w: 1 };
        const total = REWIND_MS + DRAW_MS;
        runTrace(
            tile,
            name,
            [start, { p: 0, draw: 0, ink: 1, w: 1 }, { p: 1, draw: 1, ink: 1, w: 1 }],
            total,
            { positions: [0, (REWIND_MS / total) * 100, 100] },
        );
        return;
    }
    const start = fresh ? { p, draw: p, ink: 0, w: 1 } : { ...at!, p, w: 1 };
    const remaining = Math.max(0.15, 1 - p);
    runTrace(
        tile,
        name,
        [
            start,
            { p: p + (1 - p) * 0.12, draw: start.draw + (1 - start.draw) * 0.12, ink: 1, w: 1 },
            { p: 1, draw: 1, ink: 1, w: 1 },
        ],
        DRAW_MS * remaining,
        { positions: [0, 12, 100] },
    );
};

const onTileLeave = (name: string, e: PointerEvent) => {
    const entry = traces.get(name);
    if (!entry || reducedMotion.value) return;
    const tile = e.currentTarget as HTMLElement;
    const from = { ...entry.state };
    runTrace(tile, name, [from, { p: from.p, draw: from.draw, ink: 0, w: 0 }], RETURN_MS, {
        ease: easeOutCubic,
        release: true,
    });
};

onMounted(() => wirePainter());
onScopeDispose(() => {
    unregisterPainter?.();
    io?.disconnect();
    for (const { tween } of traces.values()) tween?.stop();
    traces.clear();
});

watch([visibleGroups, plots, reducedMotion], () => wirePainter());
// A selection change needs no re-wire — but the pressed-state render must not
// strand a paused ball: repaint at the live phase so the grid stays coherent.
watch(
    () => props.modelValue,
    () => {
        if (props.clock && !reducedMotion.value) props.clock.repaint();
    },
);
</script>

<style scoped>
.easing-catalogue {
    /* The one violet authority (--color-progress = --accent-kf) through the
       shared --ball-tone seam every ball reads. */
    --ball-tone: var(--color-progress);
    display: flex;
    flex-direction: column;
    gap: 0.75rem;
    min-height: 0;
    min-width: 0;
}

/* ── 1 · the family filter: glass's default strip, one row ── */
/* The options keep their own widths (glass's underline is a flex row) and the
   row never wraps: where ten do not fit, the filter is glass's Select
   (`filterIsStrip`, measured). KF-C4-01 — the labels read glass's own type
   token one rung down: the strip sets its options at `--type-subheading`, the
   family headings' rung, and a filter sits under the headings it filters. */
.catalogue-filter {
    flex: none;
    max-width: 100%;
    --type-subheading: var(--type-small);
}

/* X-DS r5 pass 5 (KF-C5-09) — how much of a tile shows under the fold at rest:
   its top edge and corners, inside glass's 1rem end fade (`landDrawer`). It is
   also the room a focused tile scrolled into view keeps from the fold. */
.specimen-drawer {
    scroll-padding-block-end: 0.75rem;
    /* X-DS r6 pass 6 (KF-C6-04) — where the first row rests after a restore
       or a pick (`landTop`): under the start fade (glass's 1rem), not in it. */
    scroll-padding-block-start: 1rem;
    /* X-DS r6 pass 8 (KF-C8-05) — and the user's own scroll comes to rest the
       same way: a family heading is a snap position (proximity, so a long
       family still scrolls freely), at the same 1rem `landTop` lands on. */
    scroll-snap-type: y proximity;
}
/* X-DS r6 pass 10 (KF-C10-08) — BELOW lg A RESTING DRAWER SHOWS WHAT IS
   ABOVE IT. At 390 a heading rest put 1rem of blank plate under the filter
   rule (glass's start fade paints the clipped rows to nothing there), so the
   list seemed to begin at the rested family. The rest keeps the previous
   family's last row in view by the same peek the fold keeps at the end
   (0.75rem, `scroll-padding-block-end`): the fade's 1rem, then that peek,
   then the section gap (1.25rem) above the heading. The 1440 rest already
   shows a clipped row under the tabs (KF-C9-03). */
@media (max-width: 1023px) {
    .specimen-drawer {
        scroll-padding-block-start: calc(1rem + 0.75rem + 1.25rem);
    }
}

/* FIFTY-FIFTH — the dropdown's head row: the search field takes the row and
   the family Select keeps its own width beside it (one row, not two, so the
   curves keep the height). On the stage the head is no box of its own. */
.catalogue-head {
    display: contents;
}
.catalogue-head[data-searchable] {
    display: flex;
    flex: none;
    align-items: center;
    gap: 0.5rem;
    min-width: 0;
}
.catalogue-search {
    position: relative;
    flex: 1 1 10rem;
    min-width: 0;
}
.catalogue-search-glyph {
    position: absolute;
    inset-inline-start: 0.75rem;
    top: 50%;
    translate: 0 -50%;
    width: 1rem;
    height: 1rem;
    color: var(--muted-foreground);
    pointer-events: none;
    z-index: 1;
}
.catalogue-search-field {
    width: 100%;
    padding-inline-start: 2.25rem;
}
/* A field on a phone is set at 16 px (the type floor; iOS zooms a smaller one). */
@media (pointer: coarse) {
    .catalogue-search-field {
        font-size: max(1rem, 16px);
    }
}
.catalogue-empty {
    padding: 0.75rem 0.25rem;
}

/* ── 2 · the divider (glass Separator owns its hairline) ── */
.catalogue-divider {
    flex: none;
}

/* ── 3 · the sections: one type-scale header per family on "All" ── */
.specimen-grid-group {
    display: flex;
    flex-direction: column;
    flex-wrap: nowrap;
    align-items: stretch;
    gap: 1.25rem;
    inline-size: 100%;
    padding: 2px 2px 1rem;
    /* KF-C8-05 — the end room `landTop` writes when a family heading could
       not otherwise reach the top (0 at every other rest). */
    padding-block-end: calc(1rem + var(--drawer-end-room, 0px));
}
.catalogue-section {
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
}
.catalogue-family {
    /* KF-C8-05 — the drawer's snap position (see `.specimen-drawer`). */
    scroll-snap-align: start;
    /* owner-1112 (item 9, "better design hierarchy") — the family name is a
       section LABEL under the curves it groups: muted ink at the medium
       weight (restraint: a title is not bold), so the curves lead, the
       selected tile next, the labels last. */
    color: var(--muted-foreground);
    font-weight: var(--font-weight-medium, 500);
    text-transform: none;
}
/* X-DS pass 16 (KF-C16-03) — below lg the display rung is fluid and shrinks
   (~26 px at 390) while the subheading rung does not, so 'Standard' out-ranked
   the specimen's name. The family names step down to the body rung (the
   utility's semibold kept): section labels under the specimen. */
@media (max-width: 1023px) {
    .catalogue-family {
        font-size: var(--type-body);
    }
}

/* ── 4 · the tile idiom ── */
/* X-DS pass 4 (KF-C4-06) — never fewer than two tiles a row: the track floor is
   the smaller of --tile-min and half the row (less half the gap). At 390 the
   ~295px box fell to ONE column of full-width tiles (two 152px tracks and the
   gap did not fit), and with the 2:1 stage (KF-C3-03) each tile doubled in
   height, so two specimens filled the plate. */
.specimen-grid {
    display: grid;
    grid-template-columns: repeat(
        auto-fill,
        minmax(min(var(--tile-min, 9.5rem), calc(50% - 0.25rem)), 1fr)
    );
    gap: 0.5rem;
}
/* FIFTY-FIFTH — the wider dropdown seats larger tiles: four across at the
   desk (42rem), two on a phone (the half-row floor below). */
[data-density="menu"] .specimen-grid {
    --tile-min: 8rem;
}
/* X-DS r7 pass 14 (KF-C14-03) — the stage seats a FAMILY per row. Its track
   count came from the container alone (auto-fill: 4 at the 1440 stage), so the
   in / out / in-out triads each left an empty fourth slot and Standard stranded
   ease-in-out alone on a row. The track floor is now never less than a third of
   the row (less two gaps), so the stage holds at most three columns: every
   triad fills one row with in | out | in-out in the same columns, and a
   family's extra curve (Standard's 3+2, Cubic's smooth-step, Back's bounce)
   follows on the next. The two-column floor at 390 (KF-C4-06) is unchanged:
   half the row is wider than a third. */
[data-density="stage"] .specimen-grid {
    grid-template-columns: repeat(
        auto-fill,
        minmax(
            max(min(var(--tile-min, 9.5rem), calc(50% - 0.25rem)), calc((100% - 1rem) / 3)),
            1fr
        )
    );
}
/* A tile holds two lines (the curve + the name): the multi-line field rung,
   never the producer item's stadium. content-visibility gates off-screen work.
   X-DS r3 pass 2 (KF-C21-01) — KF-C9-02's tile reset, at the root of every
   specimen tile (the Spring preset cells' idiom): the producer item paints its
   plate as a background-IMAGE (the control-surface gradient) and an inset edge
   stack, so a background-colour reset left the lit plate on every tile, the
   selected one included. The shorthand clears the image; the tile is a hairline
   at the field radius. The consumer choosing its own tile paint (O-59 tile
   axis); no glass lighting token is touched (O-87). */
.specimen-tile {
    border-radius: var(--radius-field);
    border: 1px solid var(--border);
    background: transparent;
    box-shadow: none;
    content-visibility: auto;
    contain-intrinsic-size: auto 132px;
    align-items: stretch;
    /* X-DS r6 pass 10 (KF-C10-02) — ONE ROW BASELINE. The producer item
       centres its contents on the block axis, so the one tile that carries a
       note (KF-C9-07) rode its stage and name ~14 px above its siblings. The
       contents start at the tile's top: stage and name sit on the same lines
       in every tile, and a note hangs into the row's spare height. */
    justify-content: flex-start;
    height: auto;
}
/* FIFTY-FIFTH — while a swap lands the menu's rows (`swapRows`), each tile is
   laid out at its rendered size from the first layout, never its placeholder,
   so the rows are placed once, on the frame they arrive. */
.specimen-grid-group[data-landing] .specimen-tile {
    content-visibility: visible;
}
/* X-DS pass 3 · KF-C3-03 — the stage keeps a 2:1 aspect, not a fixed 3.25rem
   band: on a ~180px tile the band drew each sparkline ~165x34 (5:1), so ease,
   ease-in, ease-in-sine and ease-out-sine flattened into one another and the
   comparative read the gallery exists for was lost. The plot's overshoot
   headroom (below) is unchanged. */
.tile-stage {
    position: relative;
    display: block;
    width: 100%;
    aspect-ratio: 2 / 1;
}
/* The plot box: the sparkline and the ball's carriage share it (curvePlot's
   placement idiom, design-idioms `.curve-carriage`). 18% headroom top and
   bottom + visible overflow keep overshoot unclipped; the inline inset is half
   a ball, so a ball on either end of the curve stays on the tile. */
.tile-plot {
    position: absolute;
    inset: 18% 7px;
}
.tile-sparkline {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    overflow: visible;
}
/* X-DS r7 pass 7 (KF-C7-04) — THE CURVE IS THE TILE'S CONTENT. An off tile
   drew it at 22 % foreground, a hairline fainter than its own mono caption and
   the violet start ball, so the content read below its label. It takes the
   label's ink (`--muted-foreground`, the `.tile-name` colour) at full
   strength; the selected tile keeps the stronger ink curve and outline (§5). */
.tile-sparkline path {
    fill: none;
    stroke: var(--muted-foreground);
    /* owner-1112 (item 9, "lines on the easing page should be thicker") —
       the curve is the tile's content, drawn at 2 px (was 1.25). */
    stroke-width: 2;
    stroke-linecap: round;
    stroke-linejoin: round;
}
.tile-carriage {
    will-change: transform;
}
.tile-ball {
    --ball-size: 14px;
}
[data-density="menu"] .tile-ball {
    --ball-size: 10px;
}
/* The name: beneath the curve, NEVER truncated — a name longer than the tile
   wraps at its own hyphens; it never ellipsizes. */
.tile-name {
    text-transform: none; /* identifiers read as-cased */
    text-align: center;
    letter-spacing: 0;
    white-space: normal;
    overflow-wrap: anywhere;
    text-wrap: balance;
    line-height: 1.35;
    padding-bottom: 0.125rem;
    color: var(--muted-foreground);
    /* owner-1112 hover law — the hover and selection ink eases in and out on
       glass's motion tokens (it cut: the computed transition was `all 0s`).
       Colour only. */
    transition: color var(--duration-fast) var(--ease-standard);
}
.tile-note {
    text-align: center;
    line-height: 1.2;
    padding-bottom: 0.25rem;
    color: var(--muted-foreground);
}
.specimen-tile:hover .tile-name {
    color: var(--foreground);
}

/* ── 5 · selection: ink + ring, never a grey plate ── */
.specimen-tile[data-state="on"],
.specimen-tile[data-state="on"]:hover:not(:disabled) {
    outline: 1.5px solid var(--foreground);
    outline-offset: -1.5px;
}
.specimen-tile[data-state="on"] .tile-sparkline path {
    stroke: var(--foreground);
    stroke-width: 2.5;
}
/* owner-1112 (item 1a) — the hover trace (see `onTileEnter`): the foreground
   stroke revealed to the ball's time fraction, faded by its ink. The clip's
   block and start insets stay open so an overshooting curve and the round cap
   are never cut. */
.tile-trace {
    opacity: var(--trace-ink, 0);
    clip-path: inset(-100% calc((1 - var(--trace-draw, 0)) * 100%) -100% -0.5rem);
}
.tile-trace path {
    stroke: var(--foreground);
    stroke-width: 2.5;
}
/* owner-1112 (item 9) — the selected name is marked by ink alone, at the same
   weight as its siblings (restraint: options are not bold). The weight is
   glass's: since 11.1.1 a selected ToggleGroupItem keeps its resting 500. */
.specimen-tile[data-state="on"] .tile-name {
    color: var(--foreground);
}
@media (forced-colors: active) {
    .specimen-tile[data-state="on"] {
        outline-color: Highlight;
    }
}
</style>
