<script setup lang="ts">
import "@styles/dock-swap.css";
import { computed, inject, nextTick, ref, watch, useTemplateRef, type Component } from "vue";
import { CONTROLS_PANE_HOVER_KEY } from "@components/instrument/transport/injectionKeys";
import { useMediaQuery } from "@vueuse/core";
import { Activity, Atom, SlidersHorizontal, Braces, Clock, Grid3X3 } from "@lucide/vue";
import { GlassDock, DockControl, DockSeparator } from "@mkbabb/glass-ui/dock";
import { Tooltip, TooltipContent, TooltipTrigger } from "@mkbabb/glass-ui/tooltip";
import { DockTrigger } from "@mkbabb/glass-ui/dock-trigger";
import { DarkModeToggle } from "@mkbabb/glass-ui/dark-mode-toggle";
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuRadioGroup,
    DropdownMenuRadioItem,
} from "@mkbabb/glass-ui/menu";
import { provideDockPlate, useDockEdgeOffset } from "@composables/dockEdge";
import { fetchChunks } from "@utils/pageChunks";
import { surfaceLanded } from "@utils/surfaceLanded";
import { whenIdle } from "@utils/whenIdle";
// T.C1 — the elision RENDER consumes T.B5's AUTHORITATIVE cardinality model
// (the DFA projection — ONE source of the count arithmetic, per lane 18's
// dual-formula rule).
import {
    BUILT_IN_SURFACES,
    dockSurfaceItems,
    type ChannelFacet,
    type ControlSurface,
    type ControlSurfaceTab,
    type DockSurfaceItem,
} from "@state/controlSurfaces";
// m-3 / R3-6 — one import granularity: every glass-ui family here comes from
// its own subpath (`./dock`, `./button`, `./select`, `./menu`), never the root barrel.
import {
    Select,
    SelectContent,
    SelectGroup,
    SelectItem,
    SelectLabel,
    SelectValue,
} from "@mkbabb/glass-ui/select";
// ChromeDock D-24 — the `StatusDot` import is GONE with the rows that misused it.
// A health-status primitive (`online` green / dashed `unknown` ring, one per
// NON-current row) was carrying the SELECTION signal in three menus, against
// this dock's own "never a saturated brand hue" register — while the primitive
// built for the job, the producer's SelectItem INDICATOR, was switched off at
// every one of those rows by `hide-indicator`. The demo hid the selection
// vocabulary and then re-invented it out of a health vocabulary. Now the
// indicator is simply left on: reka renders it for `data-state="checked"` alone,
// so the CURRENT row is marked instead of every OTHER row being marked
// "unknown". X.KF.W13X.dock · UIA-KF-108 — the indicator is the ONE selection
// channel: the consumer `font-bold` that rode the current row as a second mark
// is gone, so the dock's selects mark the current row the way the pane's do.
//
// WHY `--select-dot-color` IS BOUND EXPLICITLY (measured, not preferred). The
// producer's dot paints
//   background-color: var(--select-dot-color, var(--glass-accent, currentColor))
// and in THIS app the middle link is dead: `--glass-accent: var(--color-gold)`
// is declared by the producer where `--color-gold` is not yet defined and the
// property is registered, so it falls to its transparent initial value —
// measured `rgba(0, 0, 0, 0)` at both `:root` and `body`, while the demo's own
// `--color-gold` measures `#d9a520` one scope later. Leaving the chain alone
// would have swapped a wrong-but-visible signal for an INVISIBLE one, so the
// binding names the chain's own terminal link, `currentColor`: the row's ink,
// legible in both themes for free, and pointedly NOT a saturated brand hue —
// this dock's own register.
//
// `--dock-selected-accent` is NOT what gets bound, and the reason is measured
// too: its only consumer in the dist is
// `.glass-dock.vertical .dock-icon-button:is(.is-active, …)::before` — a
// VERTICAL rail accent strip — and it resolves to a 14% wash
// (`oklab(0.216 … / 0.14)`) sized for a 3px bar. Piping that into an 8px dot on
// a horizontal dock authors an invisible affordance. The row's premise that the
// token sits unused is TRUE and stays true; at this dock's orientation it is
// unreachable, and a Select's own vocabulary is what a Select consumes.
// Recorded, not silently dropped.


// The popup mutex and re-expand watch keep this dock open while one of its own
// popovers owns interaction.

// H.W5.S1/S2: the dock no longer holds a parallel string-keyed `sceneIcons`
// Record of imported image URLs (the D8 drift root cause). Each scene carries
// its own `icon` component on the descriptor (scenes.ts) and the dock renders
// `<component :is="scene.icon">`, so the BINDING is single-sourced.
// X.KF.W13X.esc2 · ESC-dock-3 (UIA-KF-132) — home too: its descriptor carries
// `HomeMini.vue`, so the three lucide `<Home>` fallbacks (the trigger, the
// collapsed face and the Home row) are gone and every glyph is a descriptor's.
//
// KF.W13U.d2 (OA-32) — the scene icon is the scene's living miniature. The
// CHOSEN scene's icon (the expanded trigger AND the collapsed face below) is
// rendered `live` while its transport plays (X-DS r6 pass 10, KF-C10-04: a
// settled or paused scene's glyph rests) and plays the scene's own animation
// in miniature; every row
// in the scene menu renders the same component at rest. PRM stills both (the engine's own gate).
//
// D-3 — what that binding does NOT do is theme every glyph via currentColor
// (the claim this block used to make). The miniatures paint in their scenes'
// own colours (the crayon faces, the Boing ball, the tour and `--rainbow-*`
// tokens, the easing violet, Home's rainbow ellipsis); only the lucide tab
// icons follow ink.
//
// THE INK POLICY (D-2-RESCOPED + RR-1 MISSED #2): no glyph declares its own
// ink. Every glyph inherits `currentColor` from the control or row it sits in,
// so on the trigger it rides the rest→hover ladder and the `--dock-fg-on-aurora`
// flip its label already follows, and in the portalled menu a row's glyph
// takes its row's ink instead of the root-scope muted grey that read as a
// DISABLED affordance (the lucide Home glyph's defect beside five saturated
// icons, until ESC-dock-3 gave Home a miniature). Every glyph is decorative
// beside a text or aria-label name, so each is `aria-hidden` (RR-1 MISSED #3 —
// the producer's own convention). The raster format and its non-integer scale
// (D-4) are the asset owner's, not this file's.


const TAB_ICONS: Record<string, Component> = {
    SlidersHorizontal,
    Braces,
    Clock,
    Grid3X3,
    Activity,
    Atom,
};

const props = defineProps<{
    /** The scene the dock SHOWS — the App's RESOLVED scene (X.KF.W13U.d5,
     *  COHESION §0cd), not the route: while a swap is pending it stays the
     *  source scene, and it flips at resolve together with the Controls
     *  selection and the controls pane (one commit point). The Scene trigger's
     *  label (`<SelectValue>` off the Select's model), its glyph and the
     *  menu's checked row all read it. */
    currentSceneId: string;
    scenes: { id: string; label: string; icon: Component }[];
    /** R3-4 — the home descriptor's id AND label, single-sourced from the scene
     *  registry like the six rows beside it (the menu used to hard-code "Home"
     *  while the App passed only the id, so a rename desynced trigger and row). */
    homeScene: { id: string; label: string; icon: Component };
    isControlsPanelOpen: boolean;
    selectedControl?: string;
    /** The active scene's valid BUILT-IN editor surfaces (the DFA projection,
     *  H.W11.S4 / I2). The dock renders the {controls,keyframes,timeline} triad
     *  FROM this set — an invalid built-in surface CANNOT render. Defaults to the
     *  full triad when absent (non-App hosts that don't drive the DFA). */
    controlSurfaces?: readonly ControlSurface[];
    extraControlTabs?: readonly ControlSurfaceTab[];
    /** X-DS KF-C12-01 — the conditional facets the shown scene's channels
     *  carry (`channelFacetsOf`), so a facet slot with no live facet names the
     *  one the scene could show (cube → "Matrix: select the Matrix channel"). */
    channelFacets?: readonly ChannelFacet[];
    /** X-DS r6 pass 10 (KF-C10-04) — whether the shown scene's transport is
     *  PLAYING (the machine's status). The chosen scene's miniature plays only
     *  then: a settled or paused scene's glyph rests, so the dock's chrome
     *  never animates with no state behind it. */
    scenePlaying?: boolean;
}>();

// The shown scene's miniature for the trigger + collapsed pill, read off its
// descriptor (home's included). `currentSceneId` is the App's RESOLVED scene,
// always a descriptor this dock was given; an id outside them resolves to the
// home descriptor, the scene the App falls back to.
const currentIcon = computed<Component>(
    () =>
        props.scenes.find((s) => s.id === props.currentSceneId)?.icon ??
        props.homeScene.icon,
);

// X.KF.W13V.s (OA-37/46/51) — the dock's editor surfaces are ITEMS, one per
// kind, from the ONE shared descriptor (`dockSurfaceItems`). The derived set
// (`controlSurfaces` = the scene's `surfacesFor` projection, built-in half,
// + `extraControlTabs`, the facet half) decides only which items are LIVE;
// the item set itself is identical on every scene. Home (no scene) shows none.
const derivedSurfaces = computed<ControlSurface[]>(() => [
    ...(props.controlSurfaces ?? BUILT_IN_SURFACES).filter((s) =>
        BUILT_IN_SURFACES.includes(s),
    ),
    ...(props.extraControlTabs ?? []).map((t) => t.value),
]);
const surfaceItems = computed(() =>
    dockSurfaceItems(derivedSurfaces.value, props.channelFacets),
);
const isHome = computed(() => props.currentSceneId === props.homeScene.id);
const showSurfaceItems = computed(() => !isHome.value);
/** OD19-K6 — the menu's rows: every titled item (the blank facet seat has no
 *  name to show). */
const menuItems = computed(() => surfaceItems.value.filter((i) => i.title !== ""));
/** The selected surface's row: the one the pane holds. */
const selectedItem = computed<DockSurfaceItem | undefined>(() =>
    menuItems.value.find((i) => i.enabled && i.surface === props.selectedControl),
);
/** The trigger's face: the selected surface's glyph (the one the pane shows),
 *  else the first live surface's. */
const faceItem = computed<DockSurfaceItem | undefined>(
    () => selectedItem.value ?? menuItems.value.find((i) => i.enabled),
);
/** C3-KF-04 — whether the pane is showing its surface: the desktop rail while
 *  open; the phone sheet always, since it never closes (ControlsPaneWrapper
 *  parks it at PEEK, its surface's title row in view). The SAME 1023px boundary
 *  the sheet uses. */
const isSheetLayout = useMediaQuery("(max-width: 1023px)");
const paneShowsSurface = computed(() => props.isControlsPanelOpen || isSheetLayout.value);

function iconFor(icon: string): Component {
    return TAB_ICONS[icon] ?? SlidersHorizontal;
}

/** The item whose surface the pane is showing: the face's own row (one read,
 *  so face and checked row never disagree), while the pane shows it. */
function isSurfaceShowing(item: DockSurfaceItem): boolean {
    return paneShowsSurface.value && item === selectedItem.value;
}
/** C1-KF-10 — a row's value in the menu's radio group (a facet seat with no
 *  surface still needs a scalar). */
function rowKey(item: DockSurfaceItem): string {
    return item.kind + ":" + (item.surface ?? "none");
}
/** The checked row: the one the open pane is showing, else none (""), so the
 *  producer's own radio dot marks it, as the Scene list's dot marks its scene. */
const showingRowKey = computed(() => {
    const item = menuItems.value.find(isSurfaceShowing);
    return item ? rowKey(item) : "";
});

const emit = defineEmits<{
    (e: "switchScene", id: string): void;
    (e: "warmScene", id: string): void;
    (e: "toggleControlsPanel"): void;
    /** `channel`: a latent facet's channel, selected before the surface opens. */
    (e: "updateSelectedControl", value: ControlSurface, channel?: string): void;
}>();

// X.KF.W13U.d · OA-33 — the shortcuts dialog, its open state and its `?`
// shortcut moved to MbabbMenu.vue with the one command that opens them.

// m-8 + C-8 (the emit half) — the Selects' `AcceptableValue` is validated at the
// boundary instead of laundered through `String(…)` (an object value used to
// become the scene id "[object Object]" and travel to `runSceneSwitch`
// unchecked). A value is emitted only if it names a row this dock rendered, and
// the controls emit is typed in the DFA's own alphabet, `ControlSurface`, not
// widened to `string`.
function onScenePick(id: unknown): void {
    if (id === props.homeScene.id) emit("switchScene", props.homeScene.id);
    else {
        const scene = props.scenes.find((s) => s.id === id);
        if (scene) emit("switchScene", scene.id);
    }
}
/** Press an item: open the shared pane on its surface; pressing the item the
 *  open pane is already showing closes the pane (the item is its toggle). */
function onSurfaceItem(item: DockSurfaceItem): void {
    if (!item.enabled || item.surface === undefined) return;
    if (isSurfaceShowing(item)) {
        emit("toggleControlsPanel");
        return;
    }
    emit("updateSelectedControl", item.surface, item.channel);
    if (!props.isControlsPanelOpen) emit("toggleControlsPanel");
}

// ── FIFTY-FOURTH D — the dock reads no pixels back from Home's wash ──
// D-23 / C-5 handed glass the home hero's Aurora <canvas> (`backgroundCanvas`),
// so the dock's live luma sampler drew that WebGPU canvas back to the CPU at
// every sample: 23.6 ms at 1x on a 1440 desk, 4 a second while the wash runs,
// landing as frames of 50 to 109 ms while a hand orbits the die on Home and for
// 2 s after a swap into Home (production 2a11fb1f, the 27 Nov performance
// study). That was Home's stutter ("cube scrolling and performance is bad on
// this page"), not the cube. So the dock names no canvas.
// What it costs: nothing visible. Off Home the getter already returned null
// and glass's live dock reports its backdrop "unavailable" there (it never
// falls back to walking the painted page), so the veil rests at its tier; Home
// now rests the same way, under a wash held at a tenth of its strength
// (`HERO_AURORA_OPACITY_CEILING`). `backdrop-mode="static"` would also stop the
// sampler, but glass's static plate is the opaque card under the veil with no
// blur: the dock would stop being glass on every page. A live dock that reads
// a GPU canvas for luma, and reports "unavailable" instead of walking the
// page, is glass's to cure (relayed).

// ── Dock ref + controls pane hover sync ──
const dockRef = useTemplateRef<InstanceType<typeof GlassDock>>("dockRef");
const controlsPaneHover = inject(CONTROLS_PANE_HOVER_KEY, null);

// ── Popup mutex: only one dropdown at a time ──
type PopupKey = "scene" | "surface";
const openPopup = ref<PopupKey | null>(null);
// The dock stays expanded while one of THIS component's own dropdowns is open
// (the scene/controls Selects, one at a time through the mutex above) — holding
// is what keeps the trigger's layer from collapsing to visibility:hidden
// mid-gesture (BLK-8 / D9).
//
// M-4 (kf-ChromeDock) — the slotted-popup prop this term used to OR in is GONE,
// and with it the five-site round-trip (App.vue ref → prop → this term →
// MbabbMenu's `defineModel` → back). It existed to serve a claim about Vue that
// the registry killed and `test/demo/app/dock-context-slot-resolution.test.ts`
// now falsifies in a mounted render: `inject` resolves along the RUNTIME PARENT
// chain, so slot content authored in App.vue resolves THIS `<GlassDock>`'s
// context and holds the dock open itself (`useOptionalDockContext().keepOpen()`
// — MbabbMenu.vue). The producer's own portalled `SelectContent`, authored as
// slot content right here, has always relied on exactly that resolution.
const isSelectOpen = computed(() => openPopup.value !== null);
function popupModel(key: PopupKey) {
    return computed({
        get: () => openPopup.value === key,
        set: (open: boolean) => {
            if (open) {
                openPopup.value = key;
            } else if (openPopup.value === key) {
                openPopup.value = null;
            }
        },
    });
}
const sceneSelectOpen = popupModel("scene");
const surfaceMenuOpen = popupModel("surface");

// X.KF.W13X.dock · UIA-KF-131 — the dock's popups open below the dock, not
// inside it: the plate (the GlassDock's own root element, through this file's
// component ref) is provided to the slot's popup triggers (MbabbMenu), and the
// scene list reads it directly. Not the wrapper div: it runs 6-7 px past the
// plate (served 390: wrapper bottom 89, plate 83).
const dockPlate = computed<HTMLElement | null>(() => (dockRef.value?.$el as HTMLElement | undefined) ?? null);
provideDockPlate(dockPlate);
const sceneListOffset = useDockEdgeOffset(() => sceneTrigger.value?.$el, sceneSelectOpen, dockPlate);
const surfaceTrigger = useTemplateRef<{ $el: HTMLElement }>("surfaceTrigger");
const surfaceMenuOffset = useDockEdgeOffset(() => surfaceTrigger.value?.$el, surfaceMenuOpen, dockPlate);

// X.KF.W13X.dock · UIA-KF-242 — warm on INTENT, and the intent is OPENING the
// list (a hover never comes before a tap, and the keyboard hovers no row):
// every scene's chunk is fetched and evaluated ahead of the pick, Home's
// backdrop with them (C3-KF-02). Latency only: a pick that comes first loads
// its own scene (`loadScene`), and a repeat warm is a cached import.
// The warm never runs in the opening: evaluating the scenes, three.js among
// them, in the press held the list back and shook its first frames. It starts
// once the list has landed, one scene to an idle period, and stops when the
// list closes.
watch(sceneSelectOpen, (open, _was, onCleanup) => {
    if (!open) return;
    const queue = [props.homeScene.id, ...props.scenes.map((s) => s.id)];
    let closed = false;
    let cancel = (): void => {};
    onCleanup(() => {
        closed = true;
        cancel();
    });
    const warmNext = (): void => {
        const id = queue.shift();
        if (id === undefined) return;
        emit("warmScene", id);
        cancel = whenIdle(warmNext);
    };
    void nextTick(() => {
        const list = document.getElementById(sceneTrigger.value?.$el.getAttribute("aria-controls") ?? "");
        void surfaceLanded(list).then(() => {
            if (!closed) cancel = whenIdle(warmNext);
        });
    });
});
// The Home seat is a page change too, and its own intent: reaching for it
// (a hover, the press itself, focus) loads Home's backdrop before the press
// lands, so the swap waits on less (the perf study's kf-3).
const warmHome = (): void => emit("warmScene", props.homeScene.id);

// ── T.G9 — the Monaco keyframes-pane INTERACTION WARM, re-homed HERE ─────────
// The interaction half of T.G9 used to hang off the in-panel pill strip's own
// `@pointerenter`/`@focusin`. That strip never rendered — the App provides
// `TABS_EXTERNALLY_MANAGED_KEY` unconditionally, so its host `v-if` was
// permanently false — so the interaction warm fired for nobody and the pane
// waited on the idle warm alone. THIS `<Select>` is the shipped control-surface
// switcher, so the warm re-homes onto it: reaching for the control tabs
// prefetches the Monaco-heavy keyframes pane, and the pane's own
// `useKeyframesPaneReveal` idle/select warm then mounts it off an already-warm
// module cache (the mount stays instant; only WHEN the bytes arrive changes).
// The Vite dynamic-import warmup, the same shape the scene warm uses
// (`app/scene/scenes.ts` `warmScene`): a rejected warm is swallowed here, and
// the real mount surfaces any error through the pane's own async boundary.
// The editor itself (Monaco, and the formatter its text goes through) is only
// fetched here, never evaluated: that is a long task, and it is the surface's
// own, after it has opened (CSSCodeEditor). The whole warm waits for idle: on a
// touch screen a hand "enters" the trigger at the press itself.
const warmControlSurfaces = (): void => {
    whenIdle(() => {
        fetchChunks(["vendor-monaco", "vendor-prettier"]);
        void import("@components/instrument/keyframes/KeyframesStringControls.vue").catch(
            () => {},
        );
    });
};

// ── The dock watcher: the hover mirror and the touch-gate watchdog (ONE) ──
// C-14 — one watcher on the dock's state, not two on the same `expanded` read.
//
// R3-2 — `expanded` is hover ∪ PINNED, but the controls pane's sole reader of
// `controlsPaneHover` treats it as HOVER (its F9 idle rest-dim). Mirroring
// `expanded` let a pinned dock defeat the rest-dim for the life of the pin, so
// the mirror is HOVER only: expanded and not pinned.
//
// M-5 / C-6 — the watchdog, and the TRUE mechanism it answers. `keepOpen()`
// blocks the idle-timer collapse, and the dock's document-pointerdown path is
// already hold-guarded and portal-stamp exempt (`data-glass-dock-portal`), so a
// tap inside an open portalled menu does NOT collapse the dock by that route.
// The route that does exist is the producer's TOUCH GATE: when its
// `isActive` falls, it calls the dock's `collapse()` for any expanded,
// un-pinned dock WITHOUT consulting the hold counter — so on a touch device a
// tap in a portalled menu collapses the dock underneath it. The watchdog stays
// for exactly that path: a dock that slips to collapsed while anything holds
// it (this file's Selects, or a slot child holding through the dock context —
// MbabbMenu) is re-expanded, at most once per spurious collapse. The cure of
// record is the producer's (the gate should consult the hold counter and the
// portal stamp) and rides the BH relay; this is the consumer's accommodation.
watch(
    () => [dockRef.value?.expanded, dockRef.value?.isPinned] as const,
    ([isExpanded, isPinned]) => {
        if (controlsPaneHover) controlsPaneHover.value = !!isExpanded && !isPinned;
        if (isExpanded === false && dockRef.value?.isHeld) dockRef.value.expand();
    },
);

// D-18 / C-1 — the collapsed Button's KEYBOARD hand-off. Tabbing onto it
// focus-expands the dock (the producer's own focusin path), and that same
// expansion makes the summary layer `inert` — which would drop focus to the
// document and let the focus-out re-arm the collapse. So a keyboard focus is
// handed, after the render that swaps the layers, to the scene trigger: the
// expanded face of the same command. A POINTER focus (`:focus-visible` false)
// is left alone — the summary's click-to-pin and the hover-expand own that
// gesture, and expanding under a live press would re-target its click.
const sceneTrigger = useTemplateRef<{ $el: HTMLElement }>("sceneTrigger");
async function onCollapsedFocus(event: FocusEvent): Promise<void> {
    const control = event.currentTarget;
    if (!(control instanceof HTMLElement) || !control.matches(":focus-visible")) return;
    dockRef.value?.expand();
    await nextTick();
    sceneTrigger.value?.$el.focus();
}

// RR-2 MISSED #1 — an open Select holds the dock and does nothing else. The
// `expand()` that used to ride here could only ever DEMOTE: a Select opens from
// the expanded (non-inert) layer, so the dock is never collapsed at this point,
// and `expand()` writes "hover" unconditionally — turning a user's pin (exit:
// click outside) into a timed auto-collapse once the hold drained.
watch(isSelectOpen, (open) => {
    if (open) dockRef.value?.keepOpen();
    else dockRef.value?.release();
});

/** Open the Scene list from outside the dock (Home's headline names it): the
 *  dock unfolds to the face that holds the trigger, then the list opens. */
async function openSceneList(): Promise<void> {
    dockRef.value?.expand();
    await nextTick();
    sceneSelectOpen.value = true;
}

defineExpose({ openSceneList });
</script>

<template>
    <div
        data-dock-tether="top"
        class="fixed left-0 right-0 z-dock flex items-center justify-center pointer-events-none"
        style="top: var(--dock-top-anchor);"
    >
        <div class="pointer-events-auto dock-vt-group" data-dock-swap="chrome-dock">
            <!-- G.W12.S2: the :always-expanded="isMobile" occlusion-dodge mask is
                 REMOVED — glass-ui's rebuilt dock owns the no-occlusion
                 contract; the occlusion gate re-runs mask-free as the lock. The
                 dead single-layer DockLayerGroup/DockLayer costume is collapsed —
                 the items mount directly in the GlassDock default slot. -->
            <!-- X.KF.W13T.k (OA-6) — the dock CONTAINS its controls, by layout.
                 The band spans the viewport (`left-0 right-0`, the
                 TransportDock band's idiom; OD19-K2 retired ESC-dock-2's
                 stage-column inset, so the dock centres on the viewport): the former `left-1/2 -translate-x-1/2` gave the
                 dock a shrink-to-fit containing block of 50vw, a cap no token
                 declared, so at 390/768 with a scene active the Controls tab,
                 the panel toggle and @mbabb painted past the capsule. The
                 producer's own stage cap governs. Since glass 9.0.0 (the
                 GlassDock props fold onto `collapse`) the over-cap recipe is
                 the producer's: a capped axis IS a scroll axis, the run
                 scrolls natively; `overflow`, `collapseDelay` (every dock idles
                 one 3600 ms window) and `--dock-max-inline-size` are gone.
                 Never a clip. `collapse="closed"` is the former
                 `start-collapsed`: the dock mounts collapsed. -->
            <GlassDock
                ref="dockRef"
                collapse="closed"
                :fit-content="true"
            >
                        <!-- D-22 + RR-1 MISSED #1 — NO WRAPPER HERE. The dock's
                             own `.dock-layer` already IS the flex row
                             (`display:flex; align-items:center;
                             gap: var(--dock-layer-gap)`), so a
                             `flex items-center gap-2` div bought nothing and
                             cost two things: it substituted 8px for the token'd
                             6px, and — the consequential half — it made itself
                             the SINGLE direct child of the slot, so every onset
                             step of the producer's staggered reveal
                             (`.dock-layer.is-active > *:nth-child(2 of *)`,
                             `:nth-child(3 of *)`, `:nth-child(n+4):nth-child(-n+5)`
                             and their `nth-last-child` mirrors) matched that one
                             div and the whole row faded and scaled as one block.
                             The signature expand animation was silently lost on
                             the app's most-seen chrome. The controls now sit
                             DIRECTLY in the slot and each takes its own onset.
                             If 8px is wanted it is `--dock-layer-gap`'s to say;
                             the magnitude is KF.W9's. -->

                        <!-- T.C1 — THE COMPASS RECUT (rail-core | section | nav on
                             glass-ui DockSeparator; separators derive from INHABITED
                             zones by construction — zero hand-rolled dock-separator
                             divs). Identity LEADS (the scene trigger is rail-core);
                             the controls tab is the contextual section (≥2 only, the
                             elision render); the panel-collapse toggle + @mbabb chip
                             trail as nav (the toggle NEVER leads — VERDICT #6). -->

                        <!-- Home: the dock's first seat on every scene (owner
                             2026-11-12, "have a home button"; glass: a Home seat
                             is an ordinary first seat). Its glyph is the Home
                             row's own, so the seat and the list agree. On Home
                             the scene trigger already reads Home, so the seat is
                             not offered there (owner [110]: Home on Home is not
                             an option). -->
                        <template v-if="!isHome">
                            <Tooltip>
                                <TooltipTrigger as-child>
                                    <DockControl shape="icon" aria-label="Home" data-dock-home @pointerenter="warmHome" @pointerdown="warmHome" @focus="warmHome" @click="emit('switchScene', homeScene.id)">
                                        <component :is="homeScene.icon" class="dock-glyph" aria-hidden="true" />
                                    </DockControl>
                                </TooltipTrigger>
                                <TooltipContent>Home</TooltipContent>
                            </Tooltip>
                            <DockSeparator />
                        </template>

                        <!-- rail-core: the scene trigger (identity first) -->
                        <Select
                            :model-value="currentSceneId"
                            v-model:open="sceneSelectOpen"
                            @update:model-value="onScenePick"
                        >
                            <!-- X.KF.W13X.dock · UIA-KF-237 — below 480 px (400 until FIFTY-FOURTH) the word is hidden
                                 (OA-40, below), which took its 24 px line box with it: the
                                 glyph-only trigger fell to 30 px beside the 32 px @mbabb
                                 trigger (served 360/390). It keeps the label's line box
                                 (1lh) inside the producer's own trigger padding, so the two
                                 dock triggers stand one height. -->
                            <DockTrigger ref="sceneTrigger" for="select" aria-label="Scene" class="dock-label max-[480px]:min-h-[calc(1lh_+_2_*_var(--dock-trigger-padding-block))]">
                                <component :is="currentIcon" :live="scenePlaying" class="dock-glyph" aria-hidden="true" />
                                <!-- X.KF.W13V.s (OA-40): below 400 px the four
                                     surface items leave no room for the
                                     scene's word beside its glyph, so the word
                                     is visually hidden there (still the
                                     trigger's announced value) and the dock
                                     stays ONE row at 360.
                                     FIFTY-FOURTH (owner, 23 Nov: the theme
                                     toggle wraps off screen on a phone) — with
                                     the word, the expanded run is 416 px, so
                                     from 400 to 439 px (iPhone Pro 402, Plus
                                     and Pro Max 414 to 430) the theme seat
                                     stood 2 to 20 px past the screen's edge;
                                     on /sequence, whose word is the longest,
                                     the run overran its plate up to 469 px
                                     (at 440, the iPhone 16 and 17 Pro Max,
                                     the theme seat was cut at the dock's
                                     end). The word leaves under 480, so every
                                     phone draws the run 390's phones do. -->
                                <SelectValue class="max-[480px]:sr-only" />
                            </DockTrigger>
                            <SelectContent
                                :side-offset="sceneListOffset"
                                class="min-w-[var(--dropdown-min-width)]"
                                :style="{ '--select-dot-color': 'currentColor' }"
                            >
                                <SelectGroup class="dock-label">
                                    <SelectLabel class="sr-only">Scenes</SelectLabel>
                                    <SelectItem :value="homeScene.id">
                                        <span class="flex items-center gap-2">
                                            <component :is="homeScene.icon" class="dock-glyph" aria-hidden="true" />
                                            <span>{{ homeScene.label }}</span>
                                        </span>
                                    </SelectItem>
                                    <SelectItem
                                        v-for="scene in scenes"
                                        :key="scene.id"
                                        :value="scene.id"
                                    >
                                        <span class="flex items-center gap-2">
                                            <component :is="scene.icon" class="dock-glyph" aria-hidden="true" />
                                            <span>{{ scene.label }}</span>
                                        </span>
                                    </SelectItem>
                                </SelectGroup>
                            </SelectContent>
                        </Select>

                        <!-- section: the scene's editor SURFACES (X.KF.W13V.s ·
                             OA-37/46/51), now ONE dock trigger and its menu
                             (OD19-K6: "the sliders/{ }/clock icon trio becomes a
                             dropdown with titled items"). The trigger is the glass
                             `DockTrigger for="dropdown"` + `DropdownMenu`, the
                             @mbabb menu's own pair; its face is the showing
                             surface's glyph. The rows come from the ONE shared
                             descriptor (`dockSurfaceItems`), identical on every
                             scene, each a glyph + its title: a surface the scene
                             has no data for is a DISABLED row that keeps its
                             title (the facet's name, "Matrix"; C2-KF-03: its
                             reason, "Select the Matrix channel", is the row's
                             aria-description, not its title), never dropped.
                             Picking a row opens the
                             shared pane on its surface; re-picking the row the
                             open pane is showing closes the pane. The blank facet
                             seat (KF-C13-01) has no name, so it is no row. Home
                             has no scene, so no trigger. -->
                        <template v-if="showSurfaceItems">
                            <DockSeparator />
                            <DropdownMenu v-model:open="surfaceMenuOpen">
                                <Tooltip>
                                    <TooltipTrigger as-child>
                                        <DockTrigger
                                            ref="surfaceTrigger"
                                            for="dropdown"
                                            aria-label="Editor surfaces"
                                            data-dock-surface-trigger
                                            :data-surface="faceItem?.surface"
                                            @pointerenter="warmControlSurfaces"
                                            @focusin="warmControlSurfaces"
                                        >
                                            <component :is="iconFor(faceItem?.icon ?? '')" class="dock-glyph" aria-hidden="true" />
                                        </DockTrigger>
                                    </TooltipTrigger>
                                    <TooltipContent>Editor surfaces</TooltipContent>
                                </Tooltip>
                                <!-- `reference`: the tooltip around the trigger is the
                                     nearer popper root, so the trigger anchors the
                                     tooltip; the menu is placed on it by name. -->
                                <DropdownMenuContent align="center" :side-offset="surfaceMenuOffset" :collision-padding="16" :reference="surfaceTrigger?.$el" class="text-body p-1.5">
                                    <!-- C1-KF-10 — the showing surface is marked by the
                                         producer's own radio item (its leading dot,
                                         `aria-checked`), the affordance the Scene
                                         list's dot gives the current scene; no local
                                         selected style. The group is read-only here:
                                         `@select` routes the press (re-picking the
                                         checked row closes the pane). -->
                                    <DropdownMenuRadioGroup :model-value="showingRowKey">
                                        <DropdownMenuRadioItem
                                            v-for="item in menuItems"
                                            :key="rowKey(item)"
                                            :value="rowKey(item)"
                                            data-dock-surface-item
                                            :data-surface="item.surface"
                                            :text-value="item.title"
                                            :disabled="!item.enabled"
                                            class="gap-2.5 py-1"
                                            @select="onSurfaceItem(item)"
                                        >
                                            <span class="w-7 shrink-0 flex justify-center"><component :is="iconFor(item.icon)" class="w-5 h-5" aria-hidden="true" /></span>
                                            <span class="flex-1 min-w-0 text-small">{{ item.title }}</span>
                                        </DropdownMenuRadioItem>
                                    </DropdownMenuRadioGroup>
                                </DropdownMenuContent>
                            </DropdownMenu>
                        </template>

                        <DockSeparator v-if="$slots.items" />

                        <!-- Header items slot (@mbabb chip) -->
                        <slot name="items" />
                        <!-- The theme: the trailing zone's last seat, glass's own
                             sun-to-moon toggle at the dock's control cell. Its
                             name is the state it sets and stays put; `aria-pressed`
                             says whether it is on. -->
                        <Tooltip>
                            <TooltipTrigger as-child>
                                <DarkModeToggle size="dock" aria-label="Dark mode" data-dock-theme />
                            </TooltipTrigger>
                            <TooltipContent>Dark mode</TooltipContent>
                        </Tooltip>

                        <!-- X.KF.W13U.d · OA-33 (COHESION §0bi) — the trailing APP zone
                             is ONE control. W13T.k3 (R-k-1) had seated Share ·
                             Keyboard shortcuts · theme here as three dock controls
                             beside the @mbabb menu that already held Share and the
                             theme toggle — the same two commands twice, and three
                             more stagger children in every expand morph. The owner:
                             "one icon in the dock, just the mbabb logo, and then
                             have a dropdown like before". So the zone is the
                             slotted @mbabb trigger alone and its dropdown
                             (MbabbMenu.vue) holds Share, Keyboard shortcuts (with
                             the `?` hint; the dialog and its shortcut moved there
                             WITH the command) and the theme toggle. -->

                <!-- Collapsed state.
                     K.W4 F6 (U-K20-adjacent) — glass-ui's collapsed
                     dock necks to a PERFECT CIRCLE (the summary pane floors to
                     `--dock-collapsed-summary-min-size` with `aspect-ratio: 1`),
                     and a circle cannot hold the icon + the scene name + a chevron
                     — the former three-part chip CLIPPED the label ("Cube" → "Cub").
                     The collapsed content is now ICON-FORWARD: only the scene's
                     colourful glyph, centred cleanly in the circle (the scene's
                     identity moment is the glyph, which is already the brand-voice
                     pop — the J.W7a §3 anti-goal that the label stays uncoloured is
                     trivially satisfied when the label is absent). The serif
                     scene-title + chevron belong to the EXPANDED bar (already good);
                     the EXPANDED scene <Select> trigger above carries the
                     scene's name through its `<SelectValue/>` (M-3: there is no
                     `currentLabel` interpolation, and no such prop). This is a kf-CONSUME
                     fit (no GlassDock patch) — the slot content shrinks to what the
                     circle holds. -->
                <!-- D-18 / C-1 — the collapsed face is REACHABLE. The producer
                     renders the full layer `inert` while collapsed and the
                     summary as a bare click-only `<div>`, so a pointer-idle dock
                     used to hold ZERO tab stops and the app's only scene
                     navigation went keyboard-dead 2.5 s after any hover. The
                     glyph now sits in a real focusable Button (the house pattern
                     TransportDock's collapsed Play set). A pointer click still
                     bubbles to the summary's own click (pin) exactly as before;
                     KEYBOARD focus hands off to the expanded scene trigger, which
                     is the command this control stands for.
                     TD-39's rider: the Button is copied, the name split is NOT —
                     one logical command, one stable name ("Scene", the expanded
                     trigger's own), never suffixed with transient chrome state. -->
                <!-- The face is the dock's own control cell (DockControl, the
                     transport's folded seat), not a glass Button: the Button's
                     coarse-scale box (54 px) widened the fold to a 70x60 oval,
                     where the cell keeps it the circle the producer draws. -->
                <template #collapsed>
                    <Tooltip>
                        <TooltipTrigger as-child>
                            <DockControl aria-label="Scene" @focus="onCollapsedFocus">
                                <component :is="currentIcon" :live="scenePlaying" class="dock-glyph" aria-hidden="true" />
                            </DockControl>
                        </TooltipTrigger>
                        <TooltipContent>Scene</TooltipContent>
                    </Tooltip>
                </template>
            </GlassDock>
        </div>
    </div>
</template>

<style scoped>
/* KFA-77 · FORTY-SIXTH A (K-1) — a page change shows ONE dock whose width
   glides (@styles/dock-swap.css holds the look). The dock is its own
   View-Transition group, so its width moves on the route's lateral clock
   (glass's list-item group) instead of changing between two frames inside the
   root, which glass's lateral route does not animate. Each seat of the face
   showing is a group of its own (`match-element`: the same element on both
   pages glides; a seat on one page fades), so the dock's image is the plate
   alone, drawn at its size and cut to the gliding capsule: never the old dock
   magnified to the new width over the new one. Named only while a transition
   runs (X-DS pass 4, KF-C4-03): a standing name makes the group a backdrop root,
   and the plate then blurred nothing behind the dock. While glass opens or
   folds the dock its seats are not groups (glass's morph clips them, and a
   group would escape the clip): the dock-swap look draws that dock live.
   Until glass's seat glide (G3) lands. */
:root:active-view-transition-type(kf-page) .dock-vt-group {
    view-transition-name: chrome-dock;
    view-transition-class: gl-list-item kf-dock;
}
:root:active-view-transition-type(kf-page) .dock-vt-group :deep(.glass-dock:not([data-morphing]) .dock-layer.is-active > :not(.dock-run-mark)) {
    view-transition-name: match-element;
    view-transition-class: gl-list-item kf-dock-seat;
}
/* A seat whose face changes across the swap (the scene seat's "Cube" to
   "Home"; @app/dock/dockSwap marks it) trades on the seats' clock: its old
   face out, then its new one in (@styles/dock-swap.css). Glass's route label
   swapped the two words in 42 ms, out and in together, so a frame caught
   "Cube" and "Home" drawn over each other: a cut. */
:root:active-view-transition-type(kf-page) .dock-vt-group :deep(.glass-dock:not([data-morphing]) .dock-layer.is-active > [data-dock-trade]:not(.dock-run-mark)) {
    view-transition-class: gl-list-item kf-dock-seat kf-dock-trade;
}

/* ChromeDock D-5 (co-id: the F4 row of the deleted header fork's record) — ONE
   glyph rung in the dock row, and it is the DOCK's own.

   Three defects, one root: the demo's `icon-{xs,sm,md,lg}` @utility family
   (14/16/20/24px) shadows glass-ui's `--icon-*` scale (12/14/16/20px) under
   IDENTICAL stems, uniformly one rung up. Reading those stems inside the dock
   (a) put FOUR glyph rungs in one row, (b) let `icon-lg` — a `@layer utilities`
   rule, so later than `@layer components` — defeat
   `.dock-icon-button > svg { width: var(--dock-icon-glyph) }`, drifting the
   dock's invariant 0.5 glyph:control ratio, and (c) inverted the file's own
   grammar: the IDENTITY glyph was the smallest thing in the row (`icon-sm`, 16)
   and the panel toggle the largest (`icon-lg`, 24).

   The cure is the KF-APP-25/-26 shape — retire the shadowed rung at the site
   and read the PRODUCER's token. `--dock-icon-glyph` is
   `max(--dock-layer-height * --dock-icon-glyph-ratio, --dock-icon-glyph-floor)`
   and is declared at `:root` as well as on `.glass-dock[data-size]`, so it
   resolves inside the PORTALLED SelectContent too. The DockControl glyphs carry
   no class at all now: the producer already sizes its own `> svg` from the same
   token, which is exactly the invariant `icon-lg` was defeating. Identity and
   nav therefore render at one rung, by the dock's arithmetic and not by a demo
   choice; the rendered ladder stays KF.W9's. The `icon-*` family's own
   corpus-wide disposition is W6-D's audit row, not this file's. */
.dock-glyph {
    width: var(--dock-icon-glyph);
    height: var(--dock-icon-glyph);
    /* D-12 — the glyph never yields to shrink pressure. `shrink-0` sat on 3 of 9
       sites (the controls TRIGGER glyph among the six without it); the rule
       that sizes every glyph is the one place that says so. */
    flex-shrink: 0;
}

/* THEME_IN_MENU — the theme seat leaves the run where the run cannot hold it.
   The theme toggle is the run's last seat; under 390 px of width the expanded
   run holds more than its plate (23 to 26 px at 360, on every scene), so the
   toggle stood past the run's end, reached only by a sideways pan of glass's
   snap strip with nothing to show it was there (the sideways-scroll census,
   K-3). There the seat is left out and the @mbabb menu carries the theme
   (MbabbMenu.vue, the same width), until glass's theme seat stands beside
   the dock. */
@media (max-width: 389px) {
    [data-dock-theme] {
        display: none;
    }
}
</style>
