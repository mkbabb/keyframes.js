import { nextTick, ref, type Ref } from "vue";
import { viewTransition, type ViewTransitionHandle } from "@mkbabb/keyframes.js";
import { allScenes, loadScene, prepareScene, warmScenesAtIdle } from "../scene/scenes";
import { clearDockSwap, dockWidths, markDockSwap, pinDockGlides } from "../dock/dockSwap";
import { nextPaint } from "@utils/nextPaint";
import { loadControlsPane } from "@components/instrument/pane/controlsPane";
import { HOME_SCENE_ID } from "@state";

/**
 * Routes the scene-id mutation through the platform's native View Transitions.
 *
 * S.F1 VT-d DOGFOOD — the scene-swap (the demo's most-seen motion) now rides kf's
 * OWN LIGHT `viewTransition` dispatch (`@mkbabb/keyframes.js`), not glass-ui's
 * helper: the library eats its own View-Transitions cooking. The
 * compositor cross-fades the old scene paint into the new one, with the
 * shared-element morph riding the `view-transition-name` on the scene host
 * (`App.vue`, ≤ 1 element per state so names never collide) and the PRM degrade
 * routed through kf's ONE `withReducedMotion` gate (a `reduce` query snaps the
 * mutate directly — `backend: "immediate"`). The glass-ui `view-transition.css`
 * (loaded via `@import "@mkbabb/glass-ui/styles"`) owns the LOOK of the swap (the
 * untyped cross-fade + the `scene-subject` shared-element morph); kf owns the
 * DISPATCH. The demo carries NO `::view-transition-*` CSS of its own (S.G2 S11 /
 * proof:icon-paint-live — those animation glyphs are glass-ui-owned).
 *
 * o1105 kf-load L7 — the swap is TYPED `lateral`, glass's route grammar for
 * moving between siblings, with `--route-direction` on the root: the sign of
 * the destination's dock index minus the source's (Home = 0). The scene host
 * carries `gl-route-window` while a transition runs (App.vue), so the window
 * slides in from the side the dock names. The look is glass's
 * (view-transition.css); the docks keep their own groups, outside the route
 * names. A pick of the scene already showing has direction 0.
 *
 * KFA-25 / KFA-76 / KFA-26 / KFA-201 (X.KF.W13X.scene) — the swap is ONE
 * cross-dissolve from the source scene to the destination scene, whole:
 *   1. BEFORE the transition starts, the destination chunk is resolved
 *      (`loadScene`; every chunk is also fetched at idle after first paint) and
 *      the press's own frame is painted. An overlay the pick just closed (the
 *      Scene list) is not waited for: it leaves inside the transition, as a
 *      group of its own (page-swap.css).
 *   2. The update callback mutates the scene id and then AWAITS the scene's
 *      commit point (`whenSceneReady`: the new scene bound, the chrome flipped
 *      with it) — so the new-state capture is the resolved scene, never the
 *      `<Suspense>` skeleton, and the chunk's evaluation never lands inside the
 *      visible cross-fade (the platform holds the old paint while it runs).
 * A newer switch supersedes one still preparing (a generation count), so a
 * fast double pick lands on the last pick only.
 *
 * KFA-24 — this is the ONE scene-nav entry: the dock pick, the SharePopover
 * restore AND every URL change (a direct hash, back/forward — the route
 * reader in `useSceneMachineRouterBinding`) run through `runSceneSwitch`.
 *
 * Feature-detect is built into the dispatch: where `document.startViewTransition`
 * is absent it calls `mutate()` synchronously and settles `finished` immediately
 * (`backend: "immediate"`), so the no-VT path falls through to the engine-
 * dogfooding `SpringProgress` cross-dissolve (`useSceneSwap`) UNCHANGED — the
 * dogfood fallback is preserved, not removed.
 *
 * FORTY-SIXTH A (the motion law: reduced motion is a fade, never a cut) —
 * under `prefers-reduced-motion: reduce` the swap is still a View Transition,
 * typed only `kf-page` (not lateral) and with nothing named but the page (App.vue unnames every element
 * for it): the two pages cross-fade in place, opacity only. The fade is
 * glass's (view-transition.css: every transition's two pictures cross over
 * 150 ms under reduced motion, added, so what both pages share holds still).
 * kf's dispatch used to snap there (`respectReducedMotion`, its default), so
 * the docks, the transport and the die changed between two frames.
 *
 * a11y MANDATORY: View Transitions morph layout but do not manage focus. On
 * `finished` we route focus to the new scene's host container (`tabindex="-1"`),
 * announcing the context change to keyboard/AT users — an upgrade the spring fade
 * lacked. The helper's `finished` never rejects (a skipped/aborted transition
 * settles cleanly), so the focus route always runs.
 */
export function useSceneTransition(opts: {
    mutate: (id: string) => void;
    sceneHost: Ref<HTMLElement | null>;
    /** Resolves at the scene's commit point with `land`, which starts the
     *  auto-play the entry owes; it is called once the swap has landed. */
    whenSceneReady: (id: string) => Promise<() => void>;
    /** The scene showing now (the swap's source). */
    currentId: () => string;
}) {
    const { mutate, sceneHost, whenSceneReady, currentId } = opts;

    // KFA-12 (X.KF.W13V.k) — the backend that carried the LAST switch, read
    // off the dispatch's own handle. `useSceneSwap` stands its spring down only
    // when this reads "view-transition": a feature probe said "VT owns the
    // motion" even when the call threw and hard-cut.
    const lastSwapBackend = ref<ViewTransitionHandle["backend"] | null>(null);

    // KF-RES-1 (OD19 residue-2, COHESION §0gq.3) — the idle warm of every
    // scene chunk starts once the FIRST scene's content has painted, never at
    // the shell's mount. An idle callback has no deadline: on a deep link the
    // main thread idles while the route's own chunk is in flight, so a warm
    // armed at mount fetched every other scene (and Home's Aurora) before the
    // route's content (cold #/amiga: 1707 KB against 1427). `onSceneContent`
    // is the scene host's <Suspense> resolve; the warm is armed in the next
    // frame, so its idle period comes after that frame's paint.
    let warmArmed = false;
    function onSceneContent() {
        if (warmArmed) return;
        warmArmed = true;
        requestAnimationFrame(warmScenesAtIdle);
    }

    let generation = 0;

    async function runSceneSwitch(id: string) {
        const gen = ++generation;
        const start = performance.mark("scene-swap:start").startTime;
        // A rejected chunk is not handled here: the mount below surfaces it
        // through <Suspense>, exactly as an un-preloaded switch would.
        // owner-1112 (item 6) — and the scene's own pre-swap work (the Amiga's
        // room) runs here too, while the leaving scene still shows: the
        // cross-fade starts only once the incoming scene can present whole.
        await Promise.allSettled([
            loadScene(id).then(() => prepareScene(id)),
            pressPainted(),
        ]);
        if (gen !== generation) return;
        performance.measure("scene-swap:prepare", { start });
        const root = document.documentElement;
        root.style.setProperty("--route-direction", String(routeDirection(currentId(), id)));
        // FORTY-SIXTH A (K-1) — each dock's width before the swap; after its
        // DOM update the root is marked with the docks that grow or shrink,
        // and the dock-swap look draws the wider plate (@app/dock/dockSwap).
        const docks = dockWidths();
        const reduced = prefersReducedMotion();
        let land: (() => void) | null = null;
        const { ready, finished, backend } = viewTransition(async () => {
            const commit = performance.now();
            const ready = whenSceneReady(id);
            mutate(id);
            land = await ready;
            await nextTick();
            markDockSwap(docks);
            performance.measure("scene-swap:commit", { start: commit });
        }, { types: reduced ? [PAGE_TRANSITION] : ["lateral", PAGE_TRANSITION], respectReducedMotion: false });
        lastSwapBackend.value = backend;
        // Each gliding dock's window stays where the swap laid it, though
        // glass's fold narrows the box beneath it mid-swap (@app/dock/dockSwap).
        if (!reduced && backend === "view-transition") {
            void ready.then(() => {
                if (gen === generation) pinDockGlides();
            });
        }
        finished.finally(() => {
            if (gen === generation) {
                root.style.removeProperty("--route-direction");
                clearDockSwap();
            }
            performance.measure("scene-swap:total", { start });
            sceneHost.value?.focus();
            if (gen === generation) land?.();
            // The controls pane where the change did not wait for it (`prepareScene`).
            if (id !== HOME_SCENE_ID) void nextPaint().then(loadControlsPane).catch(() => {});
        });
    }

    return { runSceneSwitch, lastSwapBackend, onSceneContent };
}

/**
 * The page change's own View-Transition type. Every name and rule the site
 * sets for a page change (the docks, the die, the panes, the route window,
 * the reduced-motion fade) matches `:active-view-transition-type(kf-page)`,
 * never every transition: glass's theme flip is a View Transition too, and a
 * dock named through it is a backdrop root that blurs nothing behind it.
 */
export const PAGE_TRANSITION = "kf-page";

function prefersReducedMotion(): boolean {
    return typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** The sign of the move along the dock's scene order (Home first, at 0). */
export function routeDirection(from: string, to: string): -1 | 0 | 1 {
    const order = allScenes.map((s) => s.id);
    return Math.sign(order.indexOf(to) - order.indexOf(from)) as -1 | 0 | 1;
}

/**
 * One frame: the press is answered (the list closes and begins to fade, the
 * seat shows its press) before the page holds still for the new scene.
 *
 * A closing list's fade used to hold the whole swap, because the lateral route
 * does not draw the old page and the list was cut off in the swap's first
 * frame. It now carries its own name while a swap runs (page-swap.css), so its
 * fade goes on over the arriving scene and the swap waits for nothing.
 */
function pressPainted(): Promise<void> {
    return new Promise((resolve) => requestAnimationFrame(() => resolve()));
}
