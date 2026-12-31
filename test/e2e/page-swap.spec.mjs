/**
 * A page change goes fully out, then fully in (owner, FIFTY-FOURTH I:
 * "transition animation going from page to page, like cube to home is very
 * slow, not performant, and not well defined--they should be proper and FULLY
 * in and out").
 *
 *   P-1. The cube to Home at 1440, by the open dock's Home seat. Every frame
 *        the page draws while the swap runs is read (its clock neither held
 *        nor seeked):
 *        - the cube's controls pane leaves by a fade: it is drawn in the swap,
 *          its strength falling over three frames or more, never cut out in
 *          the swap's first frame (glass's lateral route never draws the old
 *          page, so an unnamed pane vanished between two frames);
 *        - Home's start screen arrives after it: no frame shows the leaving
 *          pane and the arriving start screen both above half strength;
 *        - the die is drawn once: while it is on both pages, its old image is
 *          never drawn (its two images at two rolls cross-faded: two dice).
 *   P-2. The same the other way (Home to the cube): Home's start screen leaves
 *        by a fade over three frames or more.
 *   P-3. 844 x 390, the cube to Home: the side sheet (glass's frosted plate)
 *        leaves by a fade, and its frost leaves with it: the platform carries
 *        a captured element's backdrop-filter on its group, at full strength
 *        for the whole swap, so the faded sheet's frost stood on as a plate of
 *        blurred page with no sheet in it until the swap ended.
 *   P-4. 1440, Home to the cube: the pane arrives whole. No frame shows the
 *        pane without its controls (its frame came in with the page and stood
 *        empty until the controls mounted after the swap), and it fades in
 *        over three frames or more.
 *   P-5. 1440 and 390, a pick from the Scene list: the page change is asked for
 *        while the list is still leaving (it used to wait for the list's whole
 *        exit, a fifth of a second at a desk and half a second on a phone),
 *        and the list goes on fading over the arriving page, never cut off in
 *        the swap's first frame and never drawn twice.
 *
 * Local: serves dist/gh-pages (build it first: npm run gh-pages).
 * KF_GESTURE_BASE=https://keyframes.babb.dev runs it against a deploy.
 */
import { test, expect, chromium } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { serveDist } from "../../scripts/lib/demo-driver.mjs";

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const DIST = path.join(REPO, "dist", "gh-pages");
const REMOTE = process.env.KF_GESTURE_BASE?.replace(/\/$/, "");

let server = null;
let base = REMOTE ?? "";
// A real frame's length needs the GPU: one browser for the file, a context per test.
let gpu = null;

test.beforeAll(async () => {
    gpu = await chromium.launch({ args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"] });
    if (REMOTE) return;
    if (!fs.existsSync(path.join(DIST, "index.html"))) {
        throw new Error("dist/gh-pages is absent: run `npm run gh-pages` first");
    }
    server = await serveDist(DIST);
    base = server.url;
});

test.afterAll(async () => {
    await gpu?.close();
    await server?.close();
});

const at = (hash) => `${REMOTE ? `${base}/` : `${base}/index.html`}#${hash}`;

/** Every frame from `__record()` to `__stop()`: whether a View Transition
 *  runs, and the strength of each page part's images while it does (null
 *  when that image is not drawn: no box). */
const FRAMES = () => {
    let rows = null;
    // An image is read only when its name has a group in this swap (the
    // group's box is laid out from the captured element; a name with no
    // element has none): a pseudo-element that does not exist still answers
    // getComputedStyle. Each part here is on one page only, or (the die) on
    // both, so its group stands for the image the test reads.
    const image = (root, which, name) => {
        const group = parseFloat(getComputedStyle(root, `::view-transition-group(${name})`).width);
        if (!(group > 0)) return null;
        return Number(getComputedStyle(root, `::view-transition-${which}(${name})`).opacity);
    };
    const frost = (root, name) => {
        const group = getComputedStyle(root, `::view-transition-group(${name})`);
        if (!(parseFloat(group.width) > 0)) return null;
        const old = getComputedStyle(root, `::view-transition-old(${name})`);
        return Math.max(group.backdropFilter !== "none" ? 1 : 0, old.backdropFilter !== "none" ? Number(old.opacity) : 0);
    };
    /** The desk's pane as drawn: its own strength times its rail's (null when absent). */
    const paneShown = () => {
        const pane = document.querySelector(".controls-pane-wrapper .controls-pane");
        if (!pane || !(pane.getBoundingClientRect().width > 0)) return null;
        if (getComputedStyle(pane).visibility !== "visible") return 0;
        let o = 1;
        for (let el = pane; el && el !== document.body; el = el.parentElement) o *= Number(getComputedStyle(el).opacity);
        return o;
    };
    window.__record = () => {
        const mine = (rows = []);
        const loop = (t) => {
            if (rows !== mine) return;
            const root = document.documentElement;
            const vt = root.matches(":active-view-transition");
            mine.push({
                t,
                vt,
                // The swap's pseudo-elements stand (its animations run): the
                // frames before (the update, the capture) draw the old page.
                drawn: vt && document.getAnimations().some((a) => a.effect?.pseudoElement?.startsWith("::view-transition")),
                paneOld: vt ? image(root, "old", "kf-page-pane") : null,
                startNew: vt ? image(root, "new", "kf-page-start") : null,
                startOld: vt ? image(root, "old", "kf-page-start") : null,
                dieOld: vt ? image(root, "old", "kf-subject") : null,
                dieNew: vt ? image(root, "new", "kf-subject") : null,
                listOld: vt ? image(root, "old", "kf-page-list") : null,
                listNew: vt ? image(root, "new", "kf-page-list") : null,
                sheetOld: vt ? image(root, "old", "kf-page-sheet") : null,
                // The sheet's frost: its strength wherever it is drawn (on the
                // group, at full; on the old image, at that image's strength).
                sheetFrost: vt ? frost(root, "kf-page-sheet") : null,
                // The live pane (after the swap, or the new page's): its
                // strength as drawn, and whether its controls are mounted.
                pane: paneShown(),
                controls: document.querySelectorAll(".controls-surface").length,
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

/** Open the main dock as a hand does at a desk: the pointer on it. */
async function openDock(page) {
    const box = await page.locator(".glass-dock").first().boundingBox();
    // From elsewhere on the page: the dock opens for a pointer that moves onto it.
    await page.mouse.move(5, 5);
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page
        .waitForFunction(() => !document.querySelector(".glass-dock")?.classList.contains("collapsed"), null, { timeout: 4000 })
        .catch(() => {});
    await page.waitForTimeout(700);
}

const DESK = { viewport: { width: 1440, height: 900 } };
const LANDSCAPE = { viewport: { width: 844, height: 390 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true };

/** Every frame from the press to 300 ms after the swap (`all`), and the frames
 *  the swap draws. */
async function filmAll(start, go, landed, cell = DESK) {
    const context = await gpu.newContext(cell);
    try {
        await context.addInitScript(FRAMES);
        const page = await context.newPage();
        await page.goto(at(start));
        await page.waitForSelector("[data-dock-theme]", { state: "attached", timeout: 20_000 });
        await page.waitForTimeout(2500);
        if (cell.hasTouch) {
            await page.locator(".glass-dock").first().tap();
            await page.waitForTimeout(700);
        } else await openDock(page);
        await page.evaluate(() => window.__record());
        await go(page);
        await page.waitForFunction(landed, null, { timeout: 20_000 });
        await page.waitForFunction(() => !document.documentElement.matches(":active-view-transition"), null, { timeout: 20_000 });
        await page.waitForTimeout(300);
        const all = await page.evaluate(() => window.__stop());
        return { all, drawn: all.filter((r) => r.drawn) };
    } finally {
        await context.close();
    }
}

const film = async (start, go, landed, cell) => (await filmAll(start, go, landed, cell)).drawn;

const fmt = (v) => (v === null ? "-" : v.toFixed(2));

/** A part that leaves: drawn from the swap's start, at full strength first,
 *  falling to nothing over three frames or more, in steps of two fifths or less. */
function leaves(rows, key) {
    const seq = rows.map((r) => r[key]);
    const trace = seq.map(fmt).join(" ");
    expect(seq.length, `frames of the swap: ${trace}`).toBeGreaterThanOrEqual(5);
    expect(seq[0], `drawn in the swap's first frame, at full strength: ${trace}`).toBeGreaterThan(0.6);
    const fading = seq.filter((o) => o !== null && o > 0.02 && o < 0.98).length;
    expect(fading, `frames it fades in: ${trace}`).toBeGreaterThanOrEqual(3);
    const drawn = seq.map((o) => o ?? 0);
    const steps = drawn.slice(1).map((o, i) => Math.abs(o - drawn[i]));
    expect(Math.max(...steps), `its largest step: ${trace}`).toBeLessThanOrEqual(0.4);
}

test("P-1. 1440: the cube to Home: the pane goes out, then the start screen comes in, and one die glides", async () => {
    const rows = await film(
        "/cube",
        (page) => page.locator("[data-dock-home]").first().click(),
        () => !location.hash.startsWith("#/cube"),
    );
    leaves(rows, "paneOld");
    const both = rows.filter((r) => (r.paneOld ?? 0) > 0.5 && (r.startNew ?? 0) > 0.5);
    expect(both.map((r) => `${fmt(r.paneOld)}/${fmt(r.startNew)}`), "frames with the leaving pane and the arriving start screen both above half").toEqual([]);
    const arrived = rows.map((r) => r.startNew ?? 0);
    expect(Math.max(...arrived), `the start screen arrives within the swap: ${arrived.map(fmt).join(" ")}`).toBeGreaterThan(0.6);
    const paired = rows.filter((r) => r.dieOld !== null && r.dieNew !== null);
    expect(paired.length, "frames the die is on both pages").toBeGreaterThanOrEqual(3);
    expect(paired.filter((r) => r.dieOld > 0.02).map((r) => `old ${fmt(r.dieOld)} new ${fmt(r.dieNew)}`), "frames with the old die drawn").toEqual([]);
});

test("P-2. 1440: Home to the cube: the start screen goes out by a fade", async () => {
    const rows = await film(
        "/",
        (page) => page.evaluate(() => (location.hash = "#/cube")),
        () => location.hash.startsWith("#/cube"),
    );
    leaves(rows, "startOld");
});

test("P-3. 844x390: the cube to Home: the side sheet leaves by a fade, and its frost leaves with it", async () => {
    const rows = await film(
        "/cube",
        (page) => page.locator("[data-dock-home]").first().tap(),
        () => !location.hash.startsWith("#/cube"),
        LANDSCAPE,
    );
    leaves(rows, "sheetOld");
    const bare = rows.filter((r) => r.sheetFrost !== null && r.sheetFrost > (r.sheetOld ?? 0) + 0.02);
    expect(
        bare.map((r) => `frost ${fmt(r.sheetFrost)} sheet ${fmt(r.sheetOld)}`),
        "frames whose frost stands stronger than the sheet it belongs to",
    ).toEqual([]);
});

test("P-4. 1440: Home to the cube: the pane arrives whole, its controls in it, by a fade", async () => {
    const { all } = await filmAll(
        "/",
        (page) => page.evaluate(() => (location.hash = "#/cube")),
        () => location.hash.startsWith("#/cube") && document.querySelectorAll(".controls-surface").length > 0,
    );
    const live = all.filter((r) => !r.vt && r.pane !== null);
    const trace = live.map((r) => `${fmt(r.pane)}${r.controls ? "" : "!"}`).join(" ");
    expect(live.length, `frames after the swap: ${trace}`).toBeGreaterThanOrEqual(5);
    const empty = live.filter((r) => r.pane > 0.02 && r.controls === 0);
    expect(empty.length, `frames showing the pane without its controls (!): ${trace}`).toBe(0);
    const fading = live.filter((r) => r.pane > 0.02 && r.pane < 0.98).length;
    expect(fading, `frames it fades in: ${trace}`).toBeGreaterThanOrEqual(3);
    const steps = live.slice(1).map((r, i) => Math.abs(r.pane - live[i].pane));
    expect(Math.max(...steps), `its largest step: ${trace}`).toBeLessThanOrEqual(0.4);
});

const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true };

for (const [where, cell] of [["1440", DESK], ["390", PHONE]]) {
    test(`P-5. ${where}: a pick from the Scene list: the swap does not wait for the list, and the list fades within it`, async () => {
        const context = await gpu.newContext(cell);
        try {
            await context.addInitScript(FRAMES);
            await context.addInitScript(() => {
                const start = Document.prototype.startViewTransition;
                Document.prototype.startViewTransition = function (arg) {
                    const list = document.querySelector('[role="listbox"]');
                    window.__asked = list ? list.dataset.state : "gone";
                    return start.call(this, arg);
                };
            });
            const page = await context.newPage();
            await page.goto(at("/easing"));
            await page.waitForSelector("[data-dock-theme]", { state: "attached", timeout: 20_000 });
            await page.waitForTimeout(2500);
            const press = (target) => (cell.hasTouch ? target.tap() : target.click());
            if (cell.hasTouch) {
                await page.locator(".glass-dock").first().tap();
                await page.waitForTimeout(700);
            } else await openDock(page);
            await press(page.locator('button[role="combobox"][aria-label="Scene"]').first());
            const row = page.locator('[role="listbox"] [role="option"]').filter({ hasText: "Spring" });
            await row.waitFor();
            await page.waitForTimeout(700);
            await page.evaluate(() => window.__record());
            await press(row);
            await page.waitForFunction(() => location.hash.startsWith("#/spring"), null, { timeout: 20_000 });
            await page.waitForFunction(() => !document.documentElement.matches(":active-view-transition"), null, { timeout: 20_000 });
            const rows = (await page.evaluate(() => window.__stop())).filter((r) => r.drawn);
            expect(await page.evaluate(() => window.__asked), "the list as the change is asked for").toBe("closed");
            leaves(rows, "listOld");
            expect(rows.filter((r) => (r.listNew ?? 0) > 0.02).length, "frames with the live list drawn as well").toBe(0);
        } finally {
            await context.close();
        }
    });
}
