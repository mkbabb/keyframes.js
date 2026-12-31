<template>
    <!-- DP-02 (CC-03) — the ONE root tooltip context, and now the ONE tooltip
         CONFIG too. Every Tooltip in the app (dock, transport, controls)
         resolves its `TooltipProviderContext` injection here; without this root
         provider each `<Tooltip>` throws "must be used within
         `TooltipProvider`" and the whole route blanks. The documented
         Glass-7/reka root-provider pattern; reka's provider is renderless, so
         it adds no layout wrapper.

         The delays are the UNIFICATION (KF-APP-21). Two descendants
         (`AnimationControlsGroup`, `ChannelControls`) each nested a SECOND
         provider carrying `100 / 0`, which shadowed this root's defaults for
         their subtrees — so a tooltip's delay depended on which ancestor
         happened to wrap it, and the app shipped two different hover feels. The
         nested providers are deleted and their config is hoisted HERE: 100ms /
         0ms is the value two authors independently chose for the surfaces users
         actually hover; reka's 700ms default was chosen by nobody. One context,
         one config, no shadowing. -->
    <TooltipProvider :delay-duration="100" :skip-delay-duration="0">
    <ChromeDock
        v-if="topDockDue"
        ref="chromeDockRef"
        :current-scene-id="resolvedScene.id"
        :scenes="scenes"
        :home-scene="homeScene"
        :is-controls-panel-open="storedControls.isControlsPanelOpen"
        :selected-control="dockSelectedControl"
        :control-surfaces="controlSurfaces"
        :extra-control-tabs="extraControlTabs"
        :channel-facets="channelFacets"
        :scene-playing="machine.status.value === 'playing'"
        @switch-scene="runSceneSwitch"
        @warm-scene="warmScene"
        @toggle-controls-panel="storedControls.isControlsPanelOpen = !storedControls.isControlsPanelOpen"
        @update-selected-control="onDockSelectControl"
    >
        <template #items>
            <MbabbMenu :skins="resolvedScene.id === HOME_SCENE_ID || resolvedScene.id === CUBE_SCENE_ID" />
        </template>
    </ChromeDock>

    <EditorShell
        :animation-group="currentAnimationGroup"
        :channels="currentChannels"
        :super-key="resolvedScene.superKey"
        :show-start-screen="showStartScreen"
        :hide-controls="isHome"
        :auto-play="autoPlayNext"
        :stage-mode="stageMode"
        :grid-background="resolvedScene.id !== AMIGA_SCENE_ID"
        :has-control-surfaces="controlSurfaces.length > 0"
        @play-state-change="onPlayStateChange"
        @start-state-change="onStartStateChange"
    >
        <!-- T.D13 (OD-2: AURORA-ON-HERO, more subtle) — glass-ui's Aurora as
             the home hero's ambient background, mounted BY DEFAULT (the owner
             blessed the P-HERO ?light=1 fork AS the default; the review-lever
             query toggle is gone). Home only; navigating away tears the layer
             down. The subtlety bound lives in HeroAurora
             (HERO_AURORA_OPACITY_CEILING). -->
        <!-- FORTY-SIXTH E1 (J5, J6) — the wash comes and goes by a fade: in
             by its own entrance (HeroAurora), out over the swap's length
             while it stays mounted (useBackdropLeave), never in one frame. -->
        <template #backdrop>
            <HomeBackdrop v-if="homeBackdropMounted" ref="homeBackdrop" />
        </template>

        <template #start-screen>
            <EditorStartScreen
                hint="or drag M. cubert &#x1F642;&#x200D;&#x2194;&#xFE0F;"
                @pick-scene="chromeDockRef?.openSceneList()"
            />
        </template>

        <template #tabs-content>
            <component :is="resolvedScene.api?.tabsContent" v-if="resolvedScene.api?.tabsContent" />
        </template>

        <template #target>
            <!-- Scene host. A keyed <Suspense> resolves the active scene's
                 async chunk and shows #fallback while it loads. NO <KeepAlive>,
                 NO wrapping <Transition>: both broke the async loader outright
                 (wrapping a keyed <Suspense> over a `defineAsyncComponent`
                 never triggered the chunk fetch — amiga/square/easing/spring
                 shipped a BLANK viewport, B.W3's headline blocker). The lazy
                 boundary survives on the BARE <Suspense> alone; the fade rides
                 `sceneSwapStyle` on this SIBLING <div> (SpringProgress +
                 rationale in `useSceneSwap`), never a wrapper <Transition>, so
                 the re-break can't recur. -->
            <!-- UIA-KF-066 — the first press on the stage engages the subject
                 and dismisses the start screen (`useStartScreen`); off home it
                 is inert. -->
            <div
                ref="sceneHostEl"
                class="scene-host h-full w-full"
                tabindex="-1"
                :style="sceneSwapStyle"
                @pointerdown="engageStartScreen"
            >
                <!-- The page's first scene mounts in a task of its own, once
                     the shell and its docks have been painted: together they
                     held a phone still for most of a second. -->
                <Suspense
                    v-if="sceneDue"
                    :key="activeSceneKey"
                    @fallback="onSceneFallback(); onSceneAwaited()"
                    @resolve="onSceneResolved(); onSceneResolve(); onSceneContent(); onFirstScene()"
                >
                    <component
                        :is="activeSceneComponent"
                        ref="sceneRef"
                        v-bind="activeSceneProps"
                    />
                    <template #fallback>
                        <SceneSkeleton />
                    </template>
                </Suspense>
            </div>
        </template>
    </EditorShell>
    <!-- UIA-KF-001/002 — the ONE toast surface: glass's Toaster (fixed on the
         --z-toast layer), mounted here, above every scene key, so a toast
         raised just before a scene switch survives it. On a phone's narrow
         window it stands at the top: the transport dock is at the foot. -->
    <Toaster :position="narrow ? 'top-right' : 'bottom-right'" />
    <!-- A2-KE-L1-15 (c) — the document-level singleton (the rainbow-gradient
         paint server the ribbon's Apply glyph strokes): the app's, mounted
         ONCE here. It rode the super-keyed controls group, so every scene
         switch tore the defs down and mounted them again. -->
    <DemoGlobalChrome />
    </TooltipProvider>
</template>

<script setup lang="ts">
// The ppmycota brand-mark rules (uncaged from utils.css, D.W2.S2) — a single
// non-scoped partial is the smallest shared scope for every brand-mark consumer
// App.vue mounts (header logo, CubeScene hover-card logo, CubeTarget cube face).
import "@styles/brand.css";
// FIFTY-FOURTH I — a page's own parts (the controls pane, Home's start screen)
// go fully out, then the new page's come fully in (@styles/page-swap.css).
import "@styles/page-swap.css";
// S.G2 S11 — the scene swap is glass's `lateral` route type over the
// `gl-route-window` scene host (useSceneTransition), its look glass's
// (`view-transition.css`, loaded via `@import "@mkbabb/glass-ui/styles"`). The
// site's own share is the docks (dock-swap.css), the die (CubeTarget.css) and
// the page's parts (page-swap.css). The former Q.WC3 demo-side
// `scene-transition.css` (typed `forward`/`backward` slide keyframes) stays
// deleted.

import {
    computed,
    markRaw,
    nextTick,
    onMounted,
    provide,
    ref,
    shallowRef,
    useTemplateRef,
    watchEffect,
    type ComponentPublicInstance,
} from "vue";
import {
    ACTIVE_SCENE_KEY,
    CONTROLS_PANE_HOVER_KEY,
    RIBBON_SEAT_KEY,
    createRibbonSeat,
} from "@components/instrument/transport/injectionKeys";

import { EditorShell } from "@components/instrument/shell";
import { loadControlsPane } from "@components/instrument/pane/controlsPane";
import { arrive } from "@utils/arrive";
import { nextPaint } from "@utils/nextPaint";
import EditorStartScreen from "./hero/EditorStartScreen.vue";
// T.D13 — the home hero's Aurora backdrop (colocated in shell/ beside
// the start screen it backs; imported directly, not via the barrel — a
// single-consumer leaf, the P-HERO import shape).
//
// KF-APP-15 — the boundary is ASYNC: a static import would pull the whole
// aurora module (shaders, palette derivation, the WebGPU/WebGL2 substrate) into
// the boot chunk of every route. C3-KF-02 (OD19 repair 3) — the async boundary
// is `HomeBackdrop` (app/scene/scenes.ts), declared with the scenes' own loader,
// so the idle warm, the Scene-menu warm and the switch's pre-transition load
// settle its chunk before a move into Home, as they do a scene's.
import DemoGlobalChrome from "./DemoGlobalChrome.vue";
import SceneSkeleton from "./SceneSkeleton.vue";
import { ChromeDock, MbabbMenu } from "@app/dock";
// DP-02 (CC-03) — the root tooltip provider (see the template wrap). The
// Glass-7/reka root-provider pattern; demo-owned, no Glass ask.
import { TooltipProvider } from "@mkbabb/glass-ui/tooltip";
import { useMediaQuery } from "@vueuse/core";
import { Toaster } from "@mkbabb/glass-ui/toast";

import type { AnimationGroup } from "@mkbabb/keyframes.js";
import { kfEngine } from "@kf-engine";
import {
    getStoredAnimationGroupControlOptions,
    HOME_SCENE_ID,
    surfacesFor,
    channelFacetsOf,
    useSceneMachine,
} from "@state";

import { useSceneMachineRouterBinding } from "./scene/useSceneMachineRouterBinding";
import { useSceneUrlState } from "./scene/useSceneUrlState";
import { useSceneMachineShellBinding } from "./scene/useSceneMachineShellBinding";
import { useStartScreen } from "./scene/useStartScreen";
import { useSceneSwap } from "./transition/useSceneSwap";
import { useSceneTransition } from "./transition/useSceneTransition";
import { scenes, sceneMap, warmScene, homeScene, HomeBackdrop } from "./scene/scenes";
import { useBackdropLeave } from "./hero/useBackdropLeave";
// X-DS pass 4 (KF-C4-16) — the Boing room draws its own floor and wall grid,
// so the shell's graph paper stays off on that one scene: two grids at two
// pitches interleaved behind the ball as a moiré. The room is the only ground.
import { AMIGA_SCENE_ID } from "../scenes/amiga/amigaKeys";
import { CUBE_SCENE_ID } from "../scenes/cube/cubeKeys";
import type { SceneExposedApi } from "./scene/sceneExposedApi";
import { useMonacoCancellationGuard } from "./lifecycle/useMonacoCancellationGuard";

// Swallow Monaco's benign "Canceled" CancellationError (keyframes-pane editor
// disposed mid-async on a fast scene switch) — app-lifetime, scope-managed.
useMonacoCancellationGuard();

// Dock hover → controls pane opacity. Provided here because the writer and the
// reader are cousins: ChromeDock (a sibling of EditorShell) is the SOLE writer —
// it mirrors its dock's HOVER state — and the controls pane's `usePaneHover`
// (inside EditorShell) is the sole reader, for its idle rest-dim. TransportDock
// neither reads nor writes it (kf-ChromeDock R3-8).
const dockHoveredRef = ref(false);
provide(CONTROLS_PANE_HOVER_KEY, dockHoveredRef);

// ── The ONE authority: the scene+playback state machine ──────────────────────
// The machine OWNS the active-scene fact + the per-scene playback snapshot.
// Route reconcile (ONE reader + ONE writer + echo guard) + the first-load seed
// + the ?anim= projection + boot GC all live in useSceneMachineRouterBinding (it
// owns the router binding). App reads the machine's readonly refs only.
const machine = useSceneMachine();
useSceneMachineRouterBinding({ getRunSceneSwitch: () => runSceneSwitch });

const currentSceneId = computed(() => machine.activeScene.value);
const isHome = computed(() => currentSceneId.value === HOME_SCENE_ID);
const { showStartScreen, engage: engageStartScreen } = useStartScreen(isHome);
// T.B8 — the `machinePlaying` computed (the machine → transport intent edge) is
// RETIRED: `useAnimationGroupPlayback` derives `isPlaying` directly from
// `machine.status` now, so the transport can never read a stale `false` — the
// S.A0 race it papered over is impossible by construction. No prop is threaded.
const currentScene = computed(() => sceneMap.get(currentSceneId.value) ?? sceneMap.get(HOME_SCENE_ID)!);
const currentSuperKey = computed(() => currentScene.value.superKey);

// The mobile STAGE mode-class (H.W7.S1c) — drives whether the mobile overlay
// full-bleeds the stage (subject: cube/amiga/square) or keeps a content card
// (editor: easing; storyboard: spring/sequence/path). Read off the active
// scene descriptor (the mode IS scene data, single-sourced on the descriptor;
// R.W5 C.5). `currentScene` always resolves (home fallback), so no `?? subject`.
// (Read off the RESOLVED scene below — the pane's mode flips with the pane.)
const stageMode = computed(() => resolvedScene.value.stageMode);

// The control-surface DFA projection (H.W11.S4 / I2) — the active scene's valid
// BUILT-IN editor triad ({controls,keyframes,timeline} subset). The dock renders
// the triad FROM this set (the easing scene → [], so NO keyframes/timeline tab
// node exists for it), then unions the machine-projected `extraControlTabs`
// (below). The DFA gates what CAN render per scene — the reka-tab-fallback
// hacks the scenes carried are SUPERSEDED.
const controlSurfaces = computed(() => machine.controlSurfaces.value);

const sceneRef = shallowRef<SceneExposedApi | null>(null);

// The page mounts in turns, each painted before the next begins: the shell with
// the transport dock and Home's words; the top dock and its menus; the scene;
// and on a scene page the controls pane, a chunk of its own (`controlsPane`).
// The transport dock is first because the page is laid out from its measured
// height: mounted later, it moved the top dock.
const topDockDue = shallowRef(false);
const sceneDue = shallowRef(false);
onMounted(async () => {
    // Two frames: Home's words begin their fade in the second.
    await nextPaint();
    await nextPaint();
    topDockDue.value = true;
    await nextTick();
    arrive(document.querySelector<HTMLElement>("[data-dock-tether=top]"));
    await nextPaint();
    sceneDue.value = true;
});
let firstScene = true;
let sceneAwaited = false;
const onSceneAwaited = () => {
    sceneAwaited = true;
};
const onFirstScene = () => {
    if (!firstScene) return;
    firstScene = false;
    // The shell is on the screen by now, so the scene comes in by an arrival of
    // its own. One whose chunk was waited for has its fade from the scene swap.
    if (!sceneAwaited) arrive(sceneHostEl.value);
    if (!isHome.value) void nextPaint().then(loadControlsPane);
};

// The scene-swap subject: the host the View Transition morphs and the focus
// target routed to on `transition.finished` (the a11y MANDATORY).
const sceneHostEl = useTemplateRef<HTMLElement>("sceneHostEl");
// FORTY-SIXTH E1 (J5) — Home's wash fades out over 240 ms (six tenths of the
// route's 400 ms arrival), mounted until its fade has finished.
const homeBackdrop = useTemplateRef<ComponentPublicInstance>("homeBackdrop");
const homeBackdropMounted = useBackdropLeave(() => isHome.value, () => homeBackdrop.value?.$el, 240);
const chromeDockRef = useTemplateRef<InstanceType<typeof ChromeDock>>("chromeDockRef");

// Start with an empty AnimationGroup. The active scene's real group is bound
// once the scene exposes it (after mount). markRaw groups are NEVER held in the
// machine context (MED-6) — only their serializable snapshots are.
const currentAnimationGroup = shallowRef<AnimationGroup<any>>(
    markRaw(new (kfEngine().AnimationGroup)()),
);
const autoPlayNext = ref(false);

// KF.W13U repair (ESC-d-1, OA-26 "jittery") — PENDING is not EMPTY. The keyed
// <Suspense :key="activeSceneKey"> unmounts the leaving scene before the
// destination resolves, so mid-swap `sceneRef` is null (or, for one pre-flush,
// still the OUTGOING scene). `sceneRef` is bound to THE CURRENT scene only
// once its exposed `superKey` is the route's — the same predicate the shell
// binding's targets-attached gate uses. Home is always bound (no scene
// facility is ever read there; home and cube share the one "cube" Suspense
// key, so a home swap has no pending window).
const sceneBoundToCurrent = computed(
    () =>
        isHome.value ||
        sceneRef.value?.superKey === currentSuperKey.value,
);

// ── THE RESOLVED SCENE — the ONE commit point (X.KF.W13U.d5, COHESION §0cd) ──
// Every scene-derived read the dock and the controls pane take projects THIS,
// never the route: the dock's Scene trigger (ChromeDock `current-scene-id`),
// the stored-controls key (so the dock's selected surface is the bound scene's
// own pick against the bound scene's own set), EditorShell's `channels` +
// `super-key` (its `AnimationControlsGroup` key) + `stage-mode`, and the
// `#tabs-content` render fn and the ribbon seat's scene source. While a swap is pending the
// projection HOLDS the source scene whole (its descriptor and its exposed api);
// the moment `sceneBoundToCurrent` turns true it flips, all reads together, in
// the resolve flush. Before .d5 the route-keyed reads flipped at the pick while
// the machine's surface set held until resolve: the destination's stored pick
// was projected against the source set (falling back to its first surface —
// the Controls → Curve reversal), the pane unmounted its channels for the
// pending frames, and the Scene label stepped the dock width a frame before
// the Controls label did. The route (`currentSceneId`/`currentSuperKey`) stays
// the authority for what the machine and the scene host DO; this is only what
// the chrome SHOWS. Boot (no prior value) projects the route.
const resolvedScene = computed<{
    id: string;
    superKey: string;
    stageMode: typeof currentScene.value.stageMode;
    api: SceneExposedApi | null;
}>((held) =>
    held && !sceneBoundToCurrent.value
        ? held
        : {
              id: currentSceneId.value,
              superKey: currentSuperKey.value,
              stageMode: currentScene.value.stageMode,
              api: sceneRef.value,
          },
);

// X.KF.W13X.r4ribbon · A2-KE-L1-24 — the ribbon seat. The one PlaybackRibbon
// mount (RibbonBar) reads its binding here: the RESOLVED scene's transport for
// a facet surface (easing's Curve, spring's Physics), and the selected
// channel's, which its host publishes, for Controls. The scenes' transport
// used to arrive as a VNode through a `#ribbon-content` slot four components
// deep; a scene now hands a typed binding source and mounts nothing.
provide(
    RIBBON_SEAT_KEY,
    createRibbonSeat(() => resolvedScene.value.api?.ribbonContent),
);

// T.B1-β STAGE 1 — the transport axis comes from the resolved scene's
// `SceneFacility.channels` when it exposes one (the honest channel set: labels,
// host mounts, selection, the scrub round-trip); `undefined` for home / a
// non-facility scene, in which case the transport falls back to the group keys.
const currentChannels = computed(() => resolvedScene.value.api?.facility?.channels);

const storedControls = computed(() => getStoredAnimationGroupControlOptions(resolvedScene.value.superKey));

// KF-URL — the view every scene shares (channel, surface, sheet, preview,
// timeline, play) lives in the URL; each scene binds its own keys itself.
useSceneUrlState({ resolvedScene, storedControls, bound: sceneBoundToCurrent });

provide(ACTIVE_SCENE_KEY, currentSuperKey);

// ── THE CONTROL-SURFACE DERIVATION (T.B2 — the inversion) ────────────────────
// The valid surface set is DERIVED from the active scene's live facility × the
// selected channel (`surfacesFor`), no longer a table row keyed by `activeScene`.
// The triad is COMPUTED from "does the selected channel paint" (a painting group
// can never be denied it — the #25 asymmetry cure), unioned with the facility's
// additive facets (easing Curve, spring Physics) and the SELECTED channel's own
// conditional facets (cube's matrix-controls — visible only while the Matrix
// channel is selected, so the old `activeControlConditionals` threading DIED).
// The App is the only place both the facility (on the mounted scene) and the
// selection are visible, so it feeds the derived set to the machine — the ONE
// writer the dock/panel projections read (`machine.controlSurfaces`).
// Home renders the SAME CubeScene component (the backdrop) — so `sceneRef` on
// home exposes cube's PAINTING facility. Home is the landing with NO controls
// (the start screen), so it derives [] explicitly, never cube's triad (the
// home↔cube split — home registers no adapter, shows no rail).
const derivedSurfaces = computed(() =>
    isHome.value
        ? []
        : surfacesFor(
              sceneRef.value?.facility,
              storedControls.value.selectedAnimation ?? undefined,
          ),
);
// KF.W13U repair (ESC-d-1) — `surfacesFor(undefined)` read the pending
// window as "no surfaces" and the dock + controls pane dropped their Controls
// tab/panel for ~3 frames (dock 410 → 219 → 410 px). The machine is fed only
// while `sceneBoundToCurrent` (above), so the surface set changes ONCE per
// swap, at resolve — the same commit point as `resolvedScene`. Home feeds []
// directly.
watchEffect(() => {
    if (!sceneBoundToCurrent.value) return;
    machine.setActiveSurfaces(derivedSurfaces.value);
});

// ── The dock's extra control tabs — DERIVED (T.B2 / J.W0.S3) ─────────────────
// The scene-specific facet surfaces' tab metadata (easing→Easing, spring→Spring,
// cube→Matrix Controls) derives from the machine's fed surface SET through the
// ONE `SURFACE_META` registry, so the dock trigger label settles synchronously
// with `setActiveSurfaces` — never a tick-late `sceneRef.extraControlTabs`
// re-bind gated on the destination's <Suspense> mount.
const extraControlTabs = computed(() => machine.extraControlTabs());
// X-DS KF-C12-01 — the resolved scene's conditional facets (cube's Matrix
// channel → matrix-controls), so the dock's facet slot names the facet a
// channel would show instead of a generic placeholder.
const channelFacets = computed(() => channelFacetsOf(currentChannels.value));

// The dock trigger's SELECTED surface — the SAME I.W2 machine projection the
// in-panel tab host binds (`AnimationControls` `<Tabs> :model-value`), extended
// to the dock READ. The raw `storedControls.selectedControl` is the per-superKey
// stored PICK; on a transition-arrival it can hold an invalid surface for the
// destination until the single writer corrects the store — binding the
// projection makes the trigger label born-correct on the rest tick.
const dockSelectedControl = computed(
    () =>
        machine.selectedControlSurface(storedControls.value.selectedControl) ??
        storedControls.value.selectedControl,
);

// ── Home ↔ cube SPLIT (the alias is DEAD — two distinct machine states) ──────
// home and cube are DISTINCT states: home = the cube backdrop with NO group +
// the start screen; cube = the same component WITH its group registered. The
// component/key are shared (CubeScene), but `home` registers no adapter and
// shows no controls — the impossible-routed-state source is gone.
const activeSceneComponent = computed(() => currentScene.value.component);
const activeSceneKey = computed(() => {
    if (isHome.value || currentSceneId.value === "cube") return "cube";
    return currentSceneId.value;
});
const activeSceneProps = computed(() => {
    if (isHome.value || currentSceneId.value === "cube") {
        return { hideLoader: isHome.value };
    }
    return {};
});

// J.W2 S2 — the dock's pick lands as a DFA PROJECTION of the pick, never the
// raw value: the store (keyed by the ACTIVE superKey, atomic with the scene)
// only ever holds projections of the single authority. The dock itself renders
// only DFA-valid tabs, so this is normally an identity — the projection is the
// belt against a mid-transition emit racing the store key.
// owner-1112 (item 4) — a latent facet row (cube's Matrix) names its channel:
// the channel is selected first and the derived surface set re-fed at once, so
// the facet is a valid projection on this same press.
function onDockSelectControl(v: string, channel?: string) {
    if (channel) {
        storedControls.value.selectedAnimation = channel;
        if (sceneBoundToCurrent.value) machine.setActiveSurfaces(derivedSurfaces.value);
    }
    storedControls.value.selectedControl =
        machine.selectedControlSurface(v) ?? v;
}

// ── The scene-machine ↔ App-shell reconcile (S2/S4/S5) ───────────────────────
// Adapter registration, the targets-attached SCENE_READY emit, the bottom-bar
// play/pause routing, the scene switch, and the tab-visibility fold all live in
// the colocated binding. `runSceneSwitch` is read lazily
// (defined just below — the VT wrap), resolving the cyclic reference.
const {
    onSceneResolved,
    onPlayStateChange,
    onStartStateChange,
    switchScene,
    whenSceneReady,
} = useSceneMachineShellBinding({
    sceneRef,
    currentSceneId,
    currentSuperKey,
    isHome,
    currentAnimationGroup,
    autoPlayNext,
    getRunSceneSwitch: () => runSceneSwitch,
});

/** Glass's own phone width for its toasts (`sm`). */
const narrow = useMediaQuery("(max-width: 639px)");

// Native View Transitions wrap the (synchronous) scene-id mutation; the no-VT
// path falls through to the SpringProgress cross-dissolve unchanged, and focus
// routes to the scene host on `finished` (a11y). Every scene-nav entry (the dock
// @switch-scene, a URL change) goes through this.
const { runSceneSwitch, lastSwapBackend, onSceneContent } = useSceneTransition({
    mutate: switchScene,
    sceneHost: sceneHostEl,
    whenSceneReady,
    currentId: () => currentSceneId.value,
});

// Scene-swap cross-dissolve (SpringProgress) — PRESERVED driver (S7), the
// fallback for any swap no native View Transition carried (KFA-12: read off the
// dispatch handle's `backend`). The per-scene playback codec is the machine +
// its ScenePlayback adapters.
const { sceneSwapStyle, onSceneFallback, onSceneResolve } = useSceneSwap(
    activeSceneKey,
    lastSwapBackend,
);

// The @mbabb dock dropdown (brand menu + the D9 pointerdown-synthesis workaround)
// lives in @app/dock/menu/MbabbMenu.vue (S.D1 · a23 F2). M-4: the App no longer
// mirrors its open state anywhere. The menu is authored HERE but RENDERED inside
// ChromeDock's `<GlassDock>`, so it injects that dock's context and takes the
// keep-open hold itself — the layer-collapse half of the D9 fix, held one level
// away from the state it belongs to (proof:
// `test/demo/app/dock-context-slot-resolution.test.ts`).
</script>

<style scoped>
/* The scene-swap subject for the View Transition: a single, stable
   `view-transition-name` on the scene host means exactly ONE element per VT
   state (so names never collide, the runtime MANDATORY), and the compositor
   morphs the old scene paint into the new across every nav. The PRM degrade
   (`::view-transition-* { animation: none }`) rides glass-ui's
   view-transition.css, already loaded via the demo's `@import
   "@mkbabb/glass-ui/styles"` — no demo-side VT CSS duplicates it. */
/* T.G1 (THE BLUR DE-LAYER — the perf keystone). The former `contain: paint`
       here was a FALSIFIED mitigation: lane-11 CDP sampling measured it
       neutral-to-WORSE (cube 90→73, home 95→84), and the mechanism proves why —
       `contain: paint` on the scene-host *sibling* cannot remove the moving
       subject's pixels from a *sibling* glass surface's `backdrop-filter`
       BACKDROP. A live `backdrop-filter` re-rasterizes whenever ANY paint in its
       backdrop root changes within its footprint, so every frame the stage
       subject animates the glass chrome's blur re-samples it (over the surviving
       scene set the `easing` stage is heaviest-coupled: 26→65fps here / the
       wave's 33→39.5fps @1440×dpr2 when the chrome blur is neutralized — VERDICT
       #19 root cause #1). The de-layer contract this host now holds: it is composited
       OUTSIDE any `backdrop-filter` ANCESTOR subtree (the stage never sits inside
       a filtered subtree)
       and carries NO falsified paint-wall. The remaining coupling — the glass
       chrome's LIVE blur re-sampling the moving stage as its backdrop — has NO
       pure-CSS kf-side cure (isolation/z-index/radius-cap/geometry all measured
       neutral); it is the glass-ui `blur-source="static"` frozen-backdrop
       capability, queued to Glass BI for its 6.0.0 cut. */

/* X-DS pass 4 (KF-C4-03) — THE NAME EXISTS ONLY WHILE A TRANSITION RUNS. A
   `view-transition-name` makes its element a BACKDROP ROOT (filter-effects-2),
   so a standing name on this host cut every stage plate's `backdrop-filter`
   off from the page behind the host: the plates computed `blur(16px)` and
   sampled nothing, and the fixed graph paper ran through every instrument at
   full sharpness (served: hiding the name alone took the paper's line contrast
   inside the square plate from 26.5 to 0). `:active-view-transition` matches
   from `startViewTransition()` until the transition ends, which covers the old
   state's capture and the new state's, so the morph is unchanged.
   Every name and rule a page change sets is scoped to the page change's own
   type, `kf-page` (useSceneTransition), never to any View Transition: glass's
   theme flip is one too, and a dock named for its 200 ms is a backdrop root
   that blurs nothing behind it (glass BM, keyframes note, question 5). */
:root:active-view-transition-type(kf-page) .scene-host {
    view-transition-name: gl-route-window;
}
/* LAST-TEN KF-15 / KF-24 — the shared elements of a scene swap (the die,
   CubeTarget.css; the two dock pills below) travel on the ROUTE's lateral
   clock, the clock the window itself slides on, not on the UA's 250 ms
   `ease`: glass's list-item grammar reads `--vt-duration` / `--vt-ease`, and
   the view-transition pseudo-elements inherit them from the root. `:global`:
   a scoped `:root` selector carries this file's attribute and matches no
   root. */
:global(:root:active-view-transition-type(kf-page)) {
    --vt-duration: var(--route-lateral-clock);
    --vt-ease: var(--route-lateral-spring);
    /* The swap's fades, delays and the fold's trade (dock-swap.css,
       page-swap.css) keep a length of their own: a trade read off the route's
       clock would begin late whenever glass lengthens that clock. The glides
       keep `--vt-duration`. */
    --kf-swap-clock: calc(0.21s * var(--motion-tempo));
}
/* FORTY-SIXTH A (reduced motion is a fade, never a cut) — under reduced
   motion a swap is one fade of the page (useSceneTransition), so nothing in
   it is named: a named element would stand at its new place at once, its two
   images over each other (glass's reduced-motion sheet stills each group). */
@media (prefers-reduced-motion: reduce) {
    :global(:root:active-view-transition-type(kf-page) *) {
        view-transition-name: none !important;
    }
}

/* X.KF.W13W.m (OA-64) · KF-M1 — below lg the stage sits on the page gutter at
   ONE place: the mobile `.stage-cell` (AnimationControlsGroup.css), whose
   content box is the visible-stage box V every scene mounts in. The gutter
   was spelled here as well, which the stage box would have counted twice; no
   scene carries its own inline offset (layout.css `--page-gutter`). */

/* The host is `tabindex="-1"` solely to receive PROGRAMMATIC focus after the
   transition (the a11y route); it is not a keyboard tab-stop, so suppress its
   focus ring — the focus moves context for AT without a stray outline. */
.scene-host:focus {
    outline: none;
}
</style>
