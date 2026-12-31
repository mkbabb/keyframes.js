/**
 * The demo's real module-graph root.
 *
 * The bootstrap formerly lived as an inline `<script type="module">` in
 * `index.html` — a graph LEAF rolldown was free to (and did) tree-shake,
 * which shipped a blank production build: a 698-byte preload shim, no app
 * entry, no CSS. A named entry referenced by `<script src>` is a graph
 * ROOT by construction — not DCE-eligible (B.W4 §1).
 */
import { createApp } from "vue";
import App from "./App.vue";
import { router } from "./scene/router";
import { arrive } from "@utils/arrive";
// The CSS cascade enters the graph through the entry so the bundle emits a
// deterministic, named `index-*.css` asset — the asset criticalCSSPlugin
// (instant first paint) and deferLazyCSSPlugin match by name.
// EditorShell.vue also imports these; Vite dedupes the shared modules, so
// dev and prod resolve identically.
import "@styles/style.css";
// Glass's faces, as files (fonts.css says why they are not in style.css).
import "@styles/fonts.css";
// L.W8 S1 ED-3 DOGFOOD INVERSION — the demo consumes the PUBLISHED kf barrel; the
// HEAVY surface (CSSKeyframesAnimation / AnimationGroup / presets / …) rides the
// barrel's `loadAnimationEngine()` dynamic boundary. The scene-machine reconcile
// constructs an empty placeholder `AnimationGroup` SYNCHRONOUSLY on every scene
// switch and feeds it into non-null prop contracts (EditorShell → controls), so
// the engine is warmed ONCE here before mount and read synchronously thereafter
// (demo/kf-engine.ts). This is the honest dogfood: the demo boots on the
// same dynamic engine chunk a `npm i` consumer reaches — value.js still never
// lands on the LIGHT static barrel (proof:boundary stays green). The first-paint
// skeleton + critical CSS are JS-independent (criticalCSSPlugin inlines them), so
// this boot await does not block the visual first paint.
import { warmKfEngine } from "@kf-engine";
import { warmScene } from "./scene/scenes";

// FORTY-SIXTH E — the address is the page: nothing of the view is kept in
// browser storage any more. A returning visitor's records from before are
// removed once. (Remove this line one release on.)
for (const key of ["keyframes-js-scene-machine", "animation-groups-options-store", "animation-groups-control-options-store"]) {
    try {
        localStorage.removeItem(key);
    } catch {}
}

const app = createApp(App);
app.use(router);

// OD19-ALL (load) — a deep link's scene chunk is fetched BESIDE the engine
// chunk, not after it: the mount below waits on the engine, and the scene's
// `<Suspense>` would only start its import at that mount, one round trip and
// one evaluation later. The warm shares the scene's own loader (Vite caches
// the module), so the mount resolves on the module already in flight. Home and
// the cube are in the boot chunk; their warm is a no-op.
void router.isReady().then(() => warmScene(String(router.currentRoute.value.name)));

// The page's stylesheet does not block the first paint (criticalCSSPlugin holds
// it at `media="print"` until it has loaded), so nothing else keeps the app from
// mounting ahead of it, unstyled. On a slow line the scripts can win.
const styled = Promise.all(
    [...document.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"][media="print"]')].map(
        (link) =>
            new Promise((resolve) => {
                link.addEventListener("load", resolve);
                link.addEventListener("error", resolve);
            }),
    ),
);

// The mount waits for the sheet, the engine and the address, not for a face: the faces are
// files the head preloads, and a dock measured in the fallback measures itself
// again when its text changes size (glass's ResizeObserver).
void Promise.all([styled, warmKfEngine().catch(() => undefined), router.isReady()]).finally(
    () => {
        // LAST-TEN KF-31 — the app arrives by a short fade over the first
        // paint's ground, never whole in one frame.
        arrive(document.getElementById("app"));
        app.mount("#app");
    },
);

// Dev-only Long Animation Frames observer — the attribution source for the
// perf measurement + the demo bench (B.W4 §4). The `import.meta.env.DEV`
// guard is a code condition bundlers DCE, so the observer ships ZERO bytes
// to the production build; the dynamic import keeps it off the dev
// critical path too.
if (import.meta.env.DEV) {
    void import("./lifecycle/loaf-observer").then(({ observeLongAnimationFrames }) => {
        observeLongAnimationFrames();
    });
}
