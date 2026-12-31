/**
 * The site's share of the dock study (owner, FORTY-SIXTH A: "the dock needs a
 * bit of refinement in animations at the begin and end ... it should not shift
 * around in flow of the page horizontally in animation ... hovering the
 * darkmode toggle or toggling it should not shift it around").
 *
 *   K-1. A page change (Home to the cube, dock open) shows ONE dock whose width
 *        glides: on every frame of the swap each dock's painted width is read
 *        (its View-Transition group's box while it has one, else the live
 *        dock, which the root's new image paints as it stands), and a dock
 *        that changes width passes through widths between its old and its new
 *        one, never from one to the other between two frames. While a dock's
 *        width moves, one plate is painted, never the old dock over the new.
 *        So too a dock glass is opening or folding as the page changes (a
 *        tap on the folded transport's Play held sideways; Play with the
 *        dock open on a phone, glass morphing its seats): it is cut to a
 *        capsule that glides from the width it was painted at.
 *   K-1, frame by frame. The same glide as it is drawn: every frame the page
 *        draws while the swap runs, its clock neither held nor seeked, so a
 *        long frame inside the glide is read as the step it makes. No frame
 *        moves a dock more than two fifths of its travel (the motion canon's
 *        check, P0a), and the glide takes five frames or more. Home to the
 *        cube at 1440 (the controls pane's host arrived inside the glide)
 *        and a first visit of Home from the cube at 1440 and 390 (Home's
 *        wash came up inside it).
 *   K-1, painted through a long frame. The glide as the screen shows it: a
 *        task of 200 ms is run on the page's main thread inside the glide
 *        (as the controls pane's host and Home's wash once were, and as any
 *        slow phone makes of the site's work), and every frame the browser
 *        paints meanwhile is read from its screencast. The plate goes on
 *        gliding through the task: no painted frame moves it more than two
 *        fifths of its travel, and it is painted at three widths or more
 *        while the task runs. A glide the main thread animates (the group's
 *        width, a clip-path) stands still through the task and then lands.
 *   K-5. Under reduced motion a page change is a fade, never a cut: the new
 *        page's image fades in over the old one, its opacity rising in steps
 *        of two fifths or less over five frames or more.
 *   K-4. On a phone a tap on the theme seat opens no tooltip under the dock.
 *   K-6. A View Transition that is not a page change (glass's theme flip, one
 *        untyped transition) names nothing of the site's: the docks, the route
 *        window and the die stand unnamed, so the dock's plate keeps its blur
 *        through the flip; a page change still names them.
 *
 * Local: serves dist/gh-pages (build it first: npm run gh-pages).
 * KF_GESTURE_BASE=https://keyframes.babb.dev runs it against a deploy.
 */
import { test, expect, chromium } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { PNG } from "pngjs";
import { serveDist } from "../../scripts/lib/demo-driver.mjs";

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const DIST = path.join(REPO, "dist", "gh-pages");
const REMOTE = process.env.KF_GESTURE_BASE?.replace(/\/$/, "");

let server = null;
let base = REMOTE ?? "";

test.beforeAll(async () => {
    if (REMOTE) return;
    if (!fs.existsSync(path.join(DIST, "index.html"))) {
        throw new Error("dist/gh-pages is absent: run `npm run gh-pages` first");
    }
    server = await serveDist(DIST);
    base = server.url;
});

test.afterAll(async () => {
    await server?.close();
});

const root = () => (REMOTE ? `${base}/` : `${base}/index.html`);
const at = (hash) => `${root()}#${hash}`;

/** Each dock's painted width: its View-Transition group's animated box while
 *  it is a group (with the opacities of its two plate images), less the cut
 *  of a dock that opens as the page changes (the image-pair's `clip-path`
 *  inset, its sides), else the live dock, which the root's new image paints
 *  as it stands. */
const PAINTED = () => {
    // Read when asked: the init script runs before the document has its root.
    const html = () => document.documentElement;
    // A length of the inset (`12px`, `25%`, `calc(25% - 15px)`) against `box`.
    const length = (text, box) => {
        let sum = 0;
        for (const [, sign, n, unit] of text.replace(/calc\(|\)/g, "").matchAll(/([+-]?)\s*(-?[\d.]+)(%|px)/g)) {
            sum += (sign === "-" ? -1 : 1) * (unit === "%" ? (Number(n) * box) / 100 : Number(n));
        }
        return sum;
    };
    // The sides the image-pair's inset cuts from each edge, across.
    const cut = (clip, box) => {
        const inner = /^inset\((.*?)(?:\sround\s.*)?\)$/.exec(clip)?.[1];
        if (!inner) return 0;
        const parts = [];
        let depth = 0;
        let word = "";
        for (const ch of inner) {
            depth += ch === "(" ? 1 : ch === ")" ? -1 : 0;
            if (ch === " " && depth === 0) {
                if (word) parts.push(word);
                word = "";
            } else word += ch;
        }
        if (word) parts.push(word);
        return length(parts[1] ?? parts[0], box);
    };
    const read = (name, sel) => {
        const root = html();
        const group = getComputedStyle(root, `::view-transition-group(${name})`);
        const w = parseFloat(group.width);
        if (root.matches(":active-view-transition") && Number.isFinite(w) && w > 0) {
            const o = (k) => Number(getComputedStyle(root, `::view-transition-${k}(${name})`).opacity);
            const pair = getComputedStyle(root, `::view-transition-image-pair(${name})`);
            const sides = pair.clipPath && pair.clipPath !== "none" ? cut(pair.clipPath, w) : 0;
            // A dock cut by two nested clips that move (the group's, the
            // image-pair's): the window they leave is the group's width less
            // the pair's move.
            const moved = pair.translate && pair.translate !== "none" ? Math.abs(parseFloat(pair.translate)) || 0 : 0;
            // An opening or folding dock's glide starts at the width the swap
            // read it at: the window at the glide's start.
            const span = parseFloat(getComputedStyle(root).getPropertyValue(`--kf-dock-span-${name}`));
            const p0 = parseFloat(getComputedStyle(root).getPropertyValue(`--kf-dock-p0-${name}`));
            const from = parseFloat(getComputedStyle(root).getPropertyValue(`--kf-dock-from-${name}`));
            const at = Number.isFinite(span) && Number.isFinite(p0) ? span - Math.abs(p0) : from;
            const folds = root.dataset.dockFolds?.split(" ").includes(name) ?? false;
            const live = root.dataset.dockOpens?.split(" ").includes(name) || folds;
            return { w: w - 2 * sides - moved, group: 1, old: o("old"), new: o("new"), folds, ...(live && Number.isFinite(at) ? { at } : {}) };
        }
        const live = document.querySelector(sel);
        return live ? { w: live.getBoundingClientRect().width, group: 0 } : null;
    };
    window.__painted = () => ({
        top: read("chrome-dock", '[data-dock-tether="top"] .glass-dock'),
        bottom: read("transport-dock", '[data-dock-swap="transport-dock"] .glass-dock'),
    });
    // The swap, read at fixed points of its clock: once its animations run,
    // they are held, set to 0, 1/4, 1/2, 3/4 and the end of their run, the
    // docks read at each, and let go where they were. A headless machine
    // paints a swap's frames 50 to 130 ms apart, so reading frames as they
    // come can miss the glide; reading its clock cannot.
    window.__swap = new Promise((done) => {
        const look = () => {
            const anims = document.getAnimations().filter((a) => a.effect?.pseudoElement?.startsWith("::view-transition"));
            if (!html().matches(":active-view-transition") || !anims.length) return requestAnimationFrame(look);
            const at = anims.map((a) => a.currentTime);
            const end = Math.max(...anims.map((a) => a.effect.getComputedTiming().endTime));
            // The quarter points are read on the swap's own clock, the one its
            // fades and the fold's trade run on (`--kf-swap-clock`, 0.21 s:
            // the lateral clock's length on glass 11.1.1), the end at the last
            // animation's end. From glass 11.1.2 the docks' glides ride the
            // dock spring on its own clock to within 0.1 % of rest (0.43 s):
            // the same path (half at 76 ms, 0.9 at 158 ms), with a settle tail
            // inside 2 px of the rest after it. Where the property is not set
            // (a build before it), the swap's clock is the run's end, as before.
            const probe = document.createElement("i");
            probe.style.transitionDuration = "var(--kf-swap-clock, 0s)";
            document.body.append(probe);
            const clock = parseFloat(getComputedStyle(probe).transitionDuration) * 1000 || end;
            probe.remove();
            anims.forEach((a) => a.pause());
            const points = [0, 0.25, 0.5, 0.75, 1].map((f) => {
                anims.forEach((a) => (a.currentTime = f === 1 ? end : f * clock));
                return { f, ...window.__painted() };
            });
            anims.forEach((a, i) => {
                a.currentTime = at[i];
                a.play();
            });
            done(points);
        };
        window.__armSwap = () => requestAnimationFrame(look);
    });
};

/** Every frame the page draws, from `__record()` to `__stop()`: whether a View
 *  Transition runs, each dock's painted width (`__painted`), and the new
 *  page image's opacity. */
const FRAMES = () => {
    let rows = null;
    window.__record = () => {
        const mine = (rows = []);
        const loop = (t) => {
            if (rows !== mine) return;
            const root = document.documentElement;
            const vt = root.matches(":active-view-transition");
            const p = window.__painted();
            // The new page's image, once it stands: laid out, its width is in px
            // (before that the style reads the sheet's own `100%`).
            const image = vt ? getComputedStyle(root, "::view-transition-new(root)") : null;
            mine.push({
                t,
                vt,
                top: p.top?.w ?? null,
                bottom: p.bottom?.w ?? null,
                page: image && image.width.endsWith("px") && parseFloat(image.width) > 0 ? Number(image.opacity) : null,
            });
            requestAnimationFrame(loop);
        };
        requestAnimationFrame(loop);
    };
    window.__stop = () => {
        const out = rows;
        rows = null;
        return out;
    };
};

/** A dock's painted widths through a swap's frames (two either side of it), with the largest one-frame step as
 *  a share of its travel and the frames it moved in. */
function glide(rows, key) {
    const a = rows.findIndex((r) => r.vt);
    const b = rows.findLastIndex((r) => r.vt);
    if (a < 0) return null;
    const seq = rows.slice(Math.max(0, a - 2), b + 3).filter((r) => r[key] !== null);
    const ws = seq.map((r) => r[key]);
    const travel = Math.max(...ws) - Math.min(...ws);
    let worst = { share: 0, t: 0, dt: 0 };
    let moves = 0;
    for (let i = 1; i < seq.length; i++) {
        const d = Math.abs(seq[i][key] - seq[i - 1][key]);
        if (d > 0.5) moves++;
        if (travel > 0 && d / travel > worst.share) worst = { share: d / travel, t: seq[i].t, dt: seq[i].t - seq[i - 1].t };
    }
    const trace = seq.map((r) => `${Math.round(r.t)}:${r[key].toFixed(0)}${r.vt ? "" : "L"}`).join(" ");
    return { travel, worst, moves, trace };
}

const GPU = ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"];

const CELLS = {
    "1440": { viewport: { width: 1440, height: 900 } },
    "390": { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true },
    "844x390": { viewport: { width: 844, height: 390 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true },
};

/** Open the main dock as a hand does: a hover on a desk, a tap on a phone. The
 *  mouse comes from elsewhere on the page: glass's dock opens for a pointer
 *  that moves onto it, not for one that is first seen there. */
async function openDock(page, touch) {
    if (!touch) await page.mouse.move(5, 5);
    const box = await page.locator(".glass-dock").first().boundingBox();
    if (touch) await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
    else await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page
        .waitForFunction(() => !document.querySelector(".glass-dock")?.classList.contains("collapsed"), null, { timeout: 4000 })
        .catch(() => {});
    await page.waitForTimeout(700);
}

/** The page changes K-1 films: the dock open at a desk (Home to the cube, the
 *  pointer on the dock), the dock open on a phone (the cube to Home by its Home
 *  seat), Home's Play on a phone with the dock folded (the transport grows
 *  from Play's circle to the bar), the same with the dock open (glass morphs
 *  it from Home's seats to the cube's as the page changes), and Home's Play
 *  on a phone held sideways, where the tap has glass opening the folded
 *  transport as the page changes. */
const SWAPS = [
    {
        name: "1440: Home to the cube, the dock open",
        cell: "1440",
        start: "/",
        open: true,
        go: (page) => page.evaluate(() => (location.hash = "#/cube")),
        landed: () => location.hash.startsWith("#/cube"),
    },
    {
        name: "390: the cube to Home by the dock's Home seat",
        cell: "390",
        start: "/cube",
        open: true,
        go: (page) => page.locator("[data-dock-home]").first().tap(),
        landed: () => !location.hash.startsWith("#/cube"),
    },
    {
        name: "390: Home's Play, the dock folded",
        cell: "390",
        start: "/",
        open: false,
        go: (page) => page.locator('[aria-label="Play animation"]').first().tap(),
        landed: () => location.hash.startsWith("#/cube"),
    },
    {
        name: "390: Home's Play with the dock open, glass morphing it",
        cell: "390",
        start: "/",
        open: true,
        go: (page) => page.locator('[aria-label="Play animation"]').first().tap(),
        landed: () => location.hash.startsWith("#/cube"),
    },
    {
        name: "844x390: Home's Play, the tap opening the folded transport",
        cell: "844x390",
        start: "/",
        open: false,
        go: (page) => page.locator('[aria-label="Play animation"]').first().tap(),
        landed: () => location.hash.startsWith("#/cube"),
    },
];

for (const swap of SWAPS) {
    test.describe(swap.name, () => {
        test.use(CELLS[swap.cell]);

        test("K-1. a page change shows one dock per band, whose width glides", async ({ page, context }) => {
            await context.addInitScript(PAINTED);
            await page.goto(at(swap.start));
            await page.waitForSelector("[data-dock-theme]", { state: "attached", timeout: 20_000 });
            await page.waitForTimeout(2500);
            if (swap.open) await openDock(page, swap.cell === "390");
            const before = await page.evaluate(() => window.__painted());
            await page.evaluate(() => window.__armSwap());
            await swap.go(page);
            const points = await page.evaluate(() => window.__swap);
            await page.waitForFunction(swap.landed, null, { timeout: 20_000 });
            let moved = 0;
            for (const key of ["top", "bottom"]) {
                // From where it stood to where the swap leaves it (an open
                // dock may fold after that, by glass's own motion).
                if (!before[key] || !points[4][key]) continue;
                const from = before[key].w;
                const to = points[4][key].w;
                if (Math.abs(to - from) < 8) continue;
                moved++;
                const trace = `${key} dock ${from.toFixed(0)} to ${to.toFixed(0)}: ${points.map((p) => `${p.f}:${p[key].w.toFixed(0)}${p[key].group ? "g" : ""}`).join(" ")}`;
                // It starts where it stood: for a dock glass is opening or
                // folding, where it stood when the swap read it, glass's morph
                // no more than a quarter on from the press (the hold then
                // shows that width)...
                const start = points[0][key].at ?? from;
                if (points[0][key].at !== undefined) expect(Math.abs(start - from), `${trace}; read at ${start.toFixed(0)}`).toBeLessThan(0.25 * Math.abs(to - from));
                expect(Math.abs(points[0][key].w - start), trace).toBeLessThan(2);
                // ...and at a quarter, half and three quarters of the swap's
                // clock it is painted at widths between, in order: a glide,
                // never the old width and then the new one between two frames.
                const mid = points.slice(1, 4).map((p) => p[key].w);
                const lo = Math.min(start, to) + 2;
                const hi = Math.max(start, to) - 2;
                expect(mid.every((w) => w > lo && w < hi), trace).toBe(true);
                expect(mid.every((w, i) => i === 0 || Math.sign(w - mid[i - 1]) === Math.sign(to - from)), trace).toBe(true);
                // While it moves, one plate is painted (one of its two plate
                // images at 0), never the old dock over the new. A dock that
                // folds trades its open face for glass's circle inside the one
                // gliding capsule: the two images share that capsule's plate,
                // and neither is above half strength while the other shows
                // (motion canon P0a, in against out, 4).
                const two = points
                    .slice(1, 4)
                    .filter((p) => p[key].group && (p[key].folds ? Math.min(p[key].old, p[key].new) > 0.5 : Math.min(p[key].old, p[key].new) > 0.02));
                expect(two.map((p) => `${p.f}: old ${p[key].old} new ${p[key].new}`), `${key} dock: two plates`).toEqual([]);
            }
            // These pages differ in their docks' seats.
            expect(moved, "docks whose width changed").toBeGreaterThanOrEqual(1);
        });
    });
}

/** The swaps K-1 reads frame by frame: Home to the cube with the dock open at a
 *  desk (by its address), and a first visit of Home from the cube by the open
 *  dock's Home seat at a desk and on a phone. */
const FRAME_SWAPS = [
    {
        name: "1440: Home to the cube, the dock open",
        cell: "1440",
        start: "/",
        go: (page) => page.evaluate(() => (location.hash = "#/cube")),
        landed: () => location.hash.startsWith("#/cube"),
    },
    {
        name: "1440: a first visit of Home, from the cube by the dock's Home seat",
        cell: "1440",
        start: "/cube",
        go: (page) => page.locator("[data-dock-home]").first().click(),
        landed: () => !location.hash.startsWith("#/cube"),
    },
    {
        name: "390: a first visit of Home, from the cube by the dock's Home seat",
        cell: "390",
        start: "/cube",
        go: (page) => page.locator("[data-dock-home]").first().tap(),
        landed: () => !location.hash.startsWith("#/cube"),
    },
];

test.describe("frame by frame", () => {
    // A real frame's length needs the GPU (as the probes that found the fault
    // ran): one browser for these cells, a context per cell, both closed.
    let gpu = null;
    test.beforeAll(async () => {
        gpu = await chromium.launch({ args: GPU });
    });
    test.afterAll(async () => {
        await gpu?.close();
    });

    for (const swap of FRAME_SWAPS) {
        test(`K-1. ${swap.name}: no frame moves a dock more than two fifths of its travel`, async () => {
            const context = await gpu.newContext(CELLS[swap.cell]);
            try {
                await context.addInitScript(PAINTED);
                await context.addInitScript(FRAMES);
                const page = await context.newPage();
                await page.goto(at(swap.start));
                await page.waitForSelector("[data-dock-theme]", { state: "attached", timeout: 20_000 });
                await page.waitForTimeout(2500);
                await openDock(page, swap.cell === "390");
                await page.evaluate(() => window.__record());
                await swap.go(page);
                await page.waitForFunction(swap.landed, null, { timeout: 20_000 });
                // The swap has run its course and a few frames follow.
                await page.waitForFunction(() => !document.documentElement.matches(":active-view-transition"), null, { timeout: 20_000 });
                await page.waitForTimeout(300);
                const rows = await page.evaluate(() => window.__stop());
                expect(rows.filter((r) => r.vt).length, "frames drawn while the swap ran").toBeGreaterThanOrEqual(5);
                let moved = 0;
                for (const key of ["top", "bottom"]) {
                    const g = glide(rows, key);
                    if (!g || g.travel < 8) continue;
                    moved++;
                    const what = `${key} dock, travel ${g.travel.toFixed(0)} px: ${g.trace}`;
                    expect(g.worst.share, `${what}; largest step at ${Math.round(g.worst.t)} after a ${Math.round(g.worst.dt)} ms frame`).toBeLessThanOrEqual(0.4);
                    expect(g.moves, `${what}; frames it moved in`).toBeGreaterThanOrEqual(5);
                }
                expect(moved, "docks whose width changed").toBeGreaterThanOrEqual(1);
            } finally {
                await context.close();
            }
        });
    }
});

/** A task of `ms` on the page's main thread, run in the second frame of the
 *  next View Transition's animations (inside the docks' glide). */
const LONG_TASK_IN_GLIDE = (ms) => {
    window.__armLongTask = () => {
        let seen = 0;
        const look = () => {
            const running =
                document.documentElement.matches(":active-view-transition") &&
                document.getAnimations().some((a) => a.effect?.pseudoElement?.startsWith("::view-transition"));
            if (running && ++seen === 2) {
                const t0 = performance.now();
                while (performance.now() - t0 < ms) {
                    // the site's own work, as a long frame makes it
                }
                window.__longTask = { start: t0, end: performance.now() };
                return;
            }
            requestAnimationFrame(look);
        };
        requestAnimationFrame(look);
    };
};

/** The top dock's plate drawn as ink while a swap runs (glass's plate filled
 *  black in the two states the swap captures), so a painted frame shows the
 *  plate's extent; the live dock before and after the swap is drawn as it is. */
const INK_THE_PLATE = `
    :root:active-view-transition [data-dock-tether="top"] .dock-plate { background: #000 !important; }
`;

/** The longest run of dark pixels (luma under 110) on row `y` of a PNG frame
 *  that crosses column `x`: the inked plate's painted extent, in px. */
function inkRun(png, x, y) {
    const dark = (i) => {
        const o = (png.width * y + i) * 4;
        return 0.2126 * png.data[o] + 0.7152 * png.data[o + 1] + 0.0722 * png.data[o + 2] < 110;
    };
    if (!dark(x)) return 0;
    let a = x;
    let b = x;
    while (a > 0 && dark(a - 1)) a--;
    while (b < png.width - 1 && dark(b + 1)) b++;
    return b - a + 1;
}

test.describe("painted, through a long frame", () => {
    let gpu = null;
    test.beforeAll(async () => {
        gpu = await chromium.launch({ args: GPU });
    });
    test.afterAll(async () => {
        await gpu?.close();
    });

    test("K-1. 1440: Home to the cube, the dock open: the plate glides on through a 200 ms task", async () => {
        const context = await gpu.newContext(CELLS["1440"]);
        try {
            await context.addInitScript(LONG_TASK_IN_GLIDE, 200);
            const page = await context.newPage();
            await page.goto(at("/"));
            await page.waitForSelector("[data-dock-theme]", { state: "attached", timeout: 20_000 });
            await page.waitForTimeout(2500);
            await openDock(page, false);
            await page.addStyleTag({ content: INK_THE_PLATE });
            const dock = await page.locator('[data-dock-tether="top"] .glass-dock').first().boundingBox();
            const from = dock.width;
            // Each painted frame comes back as a PNG at the viewport's size.
            const scale = 1;
            const cdp = await context.newCDPSession(page);
            const frames = [];
            cdp.on("Page.screencastFrame", (f) => {
                frames.push({ at: f.metadata.timestamp * 1000, data: f.data });
                cdp.send("Page.screencastFrameAck", { sessionId: f.sessionId }).catch(() => {});
            });
            await cdp.send("Page.startScreencast", { format: "png", everyNthFrame: 1, maxWidth: 1440 * scale, maxHeight: 900 * scale });
            await page.waitForTimeout(300);
            await page.evaluate(() => window.__armLongTask());
            await page.evaluate(() => (location.hash = "#/cube"));
            await page.waitForFunction(() => location.hash.startsWith("#/cube"), null, { timeout: 20_000 });
            await page.waitForFunction(() => !document.documentElement.matches(":active-view-transition"), null, { timeout: 20_000 });
            await page.waitForTimeout(300);
            await cdp.send("Page.stopScreencast");
            const task = await page.evaluate(() => window.__longTask && { start: window.__longTask.start + performance.timeOrigin, end: window.__longTask.end + performance.timeOrigin });
            const to = (await page.locator('[data-dock-tether="top"] .glass-dock').first().boundingBox()).width;
            expect(task, "the task ran inside the glide").toBeTruthy();
            expect(Math.abs(to - from), "the dock's width changes").toBeGreaterThan(40);
            // The inked plate's width in each painted frame of the swap, read
            // 6 px under its top edge: above its seats (the capsule's round
            // ends take the same few px off every frame there).
            const x = Math.round((dock.x + dock.width / 2) * scale);
            const y = Math.round((dock.y + 6) * scale);
            const painted = frames
                .map((f) => ({ at: f.at, w: inkRun(PNG.sync.read(Buffer.from(f.data, "base64")), x, y) / scale }))
                .filter((f) => f.w > 20);
            const trace = painted.map((f) => `${Math.round(f.at - task.start)}:${f.w.toFixed(0)}`).join(" ");
            const travel = Math.abs(to - from);
            expect(painted.length, `frames painted while the swap ran: ${trace}`).toBeGreaterThanOrEqual(5);
            const steps = painted.slice(1).map((f, i) => Math.abs(f.w - painted[i].w));
            expect(Math.max(...steps) / travel, `the largest painted step, of ${travel.toFixed(0)} px travel: ${trace}`).toBeLessThanOrEqual(0.4);
            const during = painted.filter((f) => f.at > task.start + 16 && f.at < task.end);
            const widths = new Set(during.map((f) => Math.round(f.w / 4)));
            expect(widths.size, `widths painted while the task ran: ${trace}`).toBeGreaterThanOrEqual(3);
        } finally {
            await context.close();
        }
    });
});

/** The dark runs (luma under 110) on row `y` of a PNG frame, `min` px or longer: [left, right] in px of the frame. */
function inkRuns(png, y, min) {
    const runs = [];
    let a = -1;
    for (let i = 0; i <= png.width; i++) {
        const o = (png.width * y + i) * 4;
        const dark = i < png.width && 0.2126 * png.data[o] + 0.7152 * png.data[o + 1] + 0.0722 * png.data[o + 2] < 110;
        if (dark && a < 0) a = i;
        if (!dark && a >= 0) {
            if (i - a >= min) runs.push([a, i - 1]);
            a = -1;
        }
    }
    return runs;
}

test.describe("painted, on a slow phone", () => {
    let gpu = null;
    test.beforeAll(async () => {
        gpu = await chromium.launch({ args: GPU });
    });
    test.afterAll(async () => {
        await gpu?.close();
    });

    test("K-1. 390 at 4x CPU: Home's Play with the dock open: the folding plate's painted centre never moves", async () => {
        const context = await gpu.newContext(CELLS["390"]);
        try {
            const page = await context.newPage();
            const cdp = await context.newCDPSession(page);
            await page.goto(at("/"));
            await page.waitForSelector("[data-dock-theme]", { state: "attached", timeout: 20_000 });
            await page.waitForTimeout(2500);
            await openDock(page, true);
            await page.addStyleTag({ content: INK_THE_PLATE });
            // A swap longer than glass's fold, so the fold always ends inside it.
            await page.addStyleTag({ content: ":root { --route-lateral-clock: 0.7s !important; }" });
            const dock = await page.locator('[data-dock-tether="top"] .glass-dock').first().boundingBox();
            const centre = dock.x + dock.width / 2;
            // Whether glass's morph ended while the swap still ran: the case
            // this cell is for (on its own clock the swap ends first).
            await page.evaluate(() => {
                window.__morphEndedInSwap = false;
                let was = false;
                const look = () => {
                    const root = document.documentElement;
                    const vt = root.matches(":active-view-transition");
                    const morphing = document.querySelector('[data-dock-tether="top"] .glass-dock')?.hasAttribute("data-morphing") ?? false;
                    if (vt && was && !morphing) window.__morphEndedInSwap = true;
                    was = vt && morphing;
                    requestAnimationFrame(look);
                };
                requestAnimationFrame(look);
            });
            const frames = [];
            cdp.on("Page.screencastFrame", (f) => {
                frames.push({ at: f.metadata.timestamp * 1000, data: f.data });
                cdp.send("Page.screencastFrameAck", { sessionId: f.sessionId }).catch(() => {});
            });
            await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
            await cdp.send("Page.startScreencast", { format: "png", everyNthFrame: 1, maxWidth: 780, maxHeight: 1688 });
            await page.waitForTimeout(300);
            await page.locator('[aria-label="Play animation"]').first().tap();
            await page.waitForFunction(() => location.hash.startsWith("#/cube"), null, { timeout: 20_000 });
            await page.waitForFunction(() => !document.documentElement.matches(":active-view-transition"), null, { timeout: 20_000 });
            await page.waitForTimeout(400);
            await cdp.send("Page.stopScreencast");
            await cdp.send("Emulation.setCPUThrottlingRate", { rate: 1 });
            const ended = await page.evaluate(() => window.__morphEndedInSwap);
            const after = await page.locator('[data-dock-tether="top"] .glass-dock').first().boundingBox();
            // The inked plate in each painted frame, read 6 px under its top
            // (above its seats): the longest dark run on that row, wherever it
            // stands, and its centre, in CSS px (a frame comes at the size the
            // screencast chooses).
            const painted = frames
                .map((f) => {
                    const png = PNG.sync.read(Buffer.from(f.data, "base64"));
                    const scale = png.width / 390;
                    const runs = inkRuns(png, Math.round((dock.y + 6) * scale), 12 * scale);
                    const [a, b] = runs.sort((p, q) => q[1] - q[0] - (p[1] - p[0]))[0] ?? [];
                    return a === undefined ? null : { at: f.at, w: (b - a + 1) / scale, c: (a + b + 1) / 2 / scale };
                })
                .filter(Boolean);
            const t0 = painted[0]?.at ?? 0;
            const trace = painted.map((f) => `${Math.round(f.at - t0)}:${f.w.toFixed(0)}@${f.c.toFixed(0)}`).join(" ");
            expect(ended, `glass's morph ended inside the swap (the slow phone's case): ${trace}`).toBe(true);
            expect(after.width, "the dock folded").toBeLessThan(dock.width / 2);
            expect(painted.length, `frames painted while the swap ran: ${trace}`).toBeGreaterThanOrEqual(5);
            expect(Math.max(...painted.map((f) => f.w)) - Math.min(...painted.map((f) => f.w)), `the plate folds as it is painted: ${trace}`).toBeGreaterThan(dock.width / 2);
            // Its centre is the dock's on every painted frame: never thrown aside.
            const moved = painted.filter((f) => Math.abs(f.c - centre) > 3);
            expect(moved.map((f) => `${Math.round(f.at - t0)}: ${f.c.toFixed(1)}`), `painted centres off the dock's ${centre.toFixed(1)}: ${trace}`).toEqual([]);
            expect(Math.abs(after.x + after.width / 2 - centre), "the folded dock's centre, after").toBeLessThanOrEqual(3);
        } finally {
            await context.close();
        }
    });
});

test.describe("under reduced motion, 390", () => {
    test.use(CELLS["390"]);

    test("K-5. a page change is a fade of the page, never a cut", async ({ page, context }) => {
        await context.addInitScript(PAINTED);
        await context.addInitScript(FRAMES);
        await page.emulateMedia({ reducedMotion: "reduce" });
        await page.goto(at("/cube"));
        await page.waitForSelector("[data-dock-theme]", { state: "attached", timeout: 20_000 });
        await page.waitForTimeout(2500);
        expect(await page.evaluate(() => matchMedia("(prefers-reduced-motion: reduce)").matches), "reduced motion asked").toBe(true);
        await page.evaluate(() => window.__record());
        await page.evaluate(() => (location.hash = "#/"));
        await page.waitForFunction(() => !location.hash.startsWith("#/cube"), null, { timeout: 20_000 });
        await page.waitForFunction(() => !document.documentElement.matches(":active-view-transition"), null, { timeout: 20_000 });
        await page.waitForTimeout(300);
        const rows = await page.evaluate(() => window.__stop());
        // The frames that draw the swap: those with an image of the new page
        // (a transition's first frame holds the old page while the new one is
        // made).
        const fade = rows.filter((r) => r.page !== null).map((r) => r.page);
        const trace = fade.map((o) => o.toFixed(2)).join(" ");
        expect(fade.length, `frames of the swap: ${trace}`).toBeGreaterThanOrEqual(5);
        expect(fade[0], `the new page's first strength: ${trace}`).toBeLessThanOrEqual(0.4);
        const steps = fade.slice(1).map((o, i) => o - fade[i]);
        expect(Math.max(...steps.map(Math.abs)), `steps of the new page's strength: ${trace}`).toBeLessThanOrEqual(0.4);
        expect(1 - fade.at(-1), `the new page's last strength: ${trace}`).toBeLessThanOrEqual(0.4);
    });
});

test.describe("on a phone", () => {
    test.use(CELLS["390"]);

    test("K-4. a tap on the theme seat opens no tooltip", async ({ page }) => {
        await page.goto(at("/cube"));
        await page.waitForSelector("[data-dock-theme]", { state: "attached", timeout: 20_000 });
        await page.waitForTimeout(1500);
        await openDock(page, true);
        const theme = page.locator("[data-dock-theme]").first();
        const b = await theme.boundingBox();
        await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2);
        // A tooltip opens 100 ms after its trigger is reached (the root
        // provider's delay); watch the next second.
        const seen = await page.evaluate(
            () =>
                new Promise((done) => {
                    const t0 = performance.now();
                    let max = 0;
                    const f = () => {
                        max = Math.max(max, document.querySelectorAll('[role="tooltip"]').length);
                        if (performance.now() - t0 < 1000) requestAnimationFrame(f);
                        else done(max);
                    };
                    requestAnimationFrame(f);
                }),
        );
        expect(seen, "tooltips shown after the tap").toBe(0);
    });
});

/** The names the page wears while a View Transition runs: each dock's group,
 *  the route window, the die. A named dock is a backdrop root: its plate's
 *  blur samples nothing behind it. */
const NAMES_DURING = (kind) =>
    new Promise((done) => {
        const read = () => {
            const name = (sel) => {
                const el = document.querySelector(sel);
                return el ? getComputedStyle(el).viewTransitionName : null;
            };
            return {
                active: document.documentElement.matches(":active-view-transition"),
                chrome: name('[data-dock-swap="chrome-dock"]'),
                transport: name('[data-dock-swap="transport-dock"]'),
                window: name(".scene-host"),
                die: name(".graph-camera"),
            };
        };
        if (kind === "theme") {
            // Glass's theme flip, as its dock-redesign minor ships it: one
            // untyped View Transition whose update flips the scheme.
            let seen = null;
            const vt = document.startViewTransition(async () => {
                seen = read();
                document.documentElement.classList.toggle("dark");
            });
            vt.finished.finally(() => {
                document.documentElement.classList.toggle("dark");
                done(seen);
            });
            return;
        }
        // A page change: read in its first frame with the transition running.
        const look = () => {
            if (document.documentElement.matches(":active-view-transition")) return done(read());
            requestAnimationFrame(look);
        };
        requestAnimationFrame(look);
        location.hash = "#/";
    });

test.describe("the dock through a theme flip, 1440", () => {
    test.use(CELLS["1440"]);

    test("K-6. a View Transition that is not a page change names nothing of the site's, so the dock keeps its blur; a page change still names the docks and the die", async ({ page }) => {
        await page.goto(at("/cube"));
        await page.waitForSelector("[data-dock-theme]", { state: "attached", timeout: 20_000 });
        await page.waitForTimeout(1500);
        const rest = await page.evaluate(() => getComputedStyle(document.querySelector('[data-dock-swap="chrome-dock"] .dock-plate')).backdropFilter);
        expect(rest, "the dock's plate blurs at rest").not.toBe("none");
        const theme = await page.evaluate(NAMES_DURING, "theme");
        expect(theme.active, "the flip runs as a View Transition").toBe(true);
        expect(theme, "names during the theme flip").toMatchObject({ chrome: "none", window: "none", die: "none" });
        expect([null, "none"], "the transport's name during the theme flip (absent at a desk, or unnamed)").toContain(theme.transport);
        await page.waitForTimeout(600);
        const swap = await page.evaluate(NAMES_DURING, "page");
        expect(swap, "names during a page change").toMatchObject({ active: true, chrome: "chrome-dock", window: "gl-route-window", die: "kf-subject" });
    });
});
