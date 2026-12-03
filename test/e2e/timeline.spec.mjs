/**
 * FIFTY-FOURTH C — the Timeline is the channel, in a real browser.
 *
 * - The pane holds no copy of the subject: on the cube, in every skin, the
 *   only die is the stage's (the copy lost its skin: a black die).
 * - A press on the track moves the stage's own die, and the frame under the
 *   track reads the CSS of that moment.
 * - A tap on a stop, while the scene plays, holds the scene there: Play shows,
 *   the stop is current, and the frame is that stop's rule (Pause's eased
 *   stop yields to the seek).
 * - On an upright phone, a finger dragged along the track scrubs it the whole
 *   way (the controls sheet never takes the pointer off the track), and
 *   nothing scrolls sideways.
 * - The frame under the track holds one height on every stop and between them
 *   (its card and the dock under it never jump).
 * - Nothing teleports: a tap on a stop walks the die there, and Remove blends
 *   its pose, over frames, never in one. An edit pressed inside a blend
 *   (Mod+Z on Remove's heels) leaves from the pose on screen.
 * - On an upright phone the dock's Time and the Timeline are one clock: a
 *   Timeline seek while paused moves both.
 * - Under reduced motion the die travels nowhere and never cuts: a tap on a
 *   stop, or Remove, fades it out, and it takes the new pose unseen.
 *
 * Local: serves dist/gh-pages (build it first: npm run gh-pages).
 * KF_GESTURE_BASE=<url> runs it against a deploy or a served build.
 */
import { test, expect } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { serveDist } from "../../scripts/lib/demo-driver.mjs";

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const DIST = path.join(REPO, "dist", "gh-pages");
const REMOTE = process.env.KF_GESTURE_BASE?.replace(/\/$/, "");
// The cube's skins, read from the scene's own list.
const SKINS = JSON.parse(
    fs
        .readFileSync(path.join(REPO, "demo/scenes/cube/CubeScene.vue"), "utf8")
        .match(/const SKINS = (\[[^\]]*\]) as const;/)[1],
);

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

const at = (hash) => (REMOTE ? `${base}/#${hash}` : `${base}/index.html#${hash}`);
const TRACK = '[role="slider"][aria-label="Playhead — scrub the animation"]';

/** The track's box once the pane (or the sheet) has come to rest around it. */
async function trackBox(page) {
    const el = page.locator(TRACK).first();
    await el.waitFor({ state: "visible", timeout: 15_000 });
    await el.scrollIntoViewIfNeeded();
    let prev = null;
    for (let i = 0; i < 30; i++) {
        await page.waitForTimeout(100);
        const b = await el.boundingBox();
        if (prev && b && Math.abs(b.y - prev.y) < 0.5 && Math.abs(b.x - prev.x) < 0.5) return b;
        prev = b;
    }
    return prev;
}
/** A point on the track's time column at `percent`. */
async function pointAt(page, percent) {
    const col = await page.locator(`${TRACK} .lane-track-column`).first().boundingBox();
    return { x: col.x + (col.width * percent) / 100, y: col.y + col.height / 2 };
}
const dieTransform = (page) =>
    page.evaluate(() => getComputedStyle(document.querySelector(".cube-stage .cube")).transform);
const frameText = (page) => page.locator("[data-timeline-frame]").first().textContent();
const frameHeight = (page) =>
    page.locator("[data-timeline-frame]").first().evaluate((e) => Math.round(e.getBoundingClientRect().height * 10) / 10);

/** Record the die's transform on every frame while `act` runs, and return the
 *  angle (degrees) it turned between each pair of frames. */
async function dieSteps(page, act, settleMs = 900) {
    await page.evaluate(() => {
        const w = window;
        w.__die = [];
        w.__dieOn = true;
        const tick = () => {
            if (!w.__dieOn) return;
            w.__die.push(getComputedStyle(document.querySelector(".cube-stage .cube")).transform);
            requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
    });
    await act();
    await page.waitForTimeout(settleMs);
    const rows = await page.evaluate(() => {
        window.__dieOn = false;
        return window.__die;
    });
    return stepsOf(rows);
}

/** The angle (degrees) the die turned between each pair of recorded
 *  transforms. */
function stepsOf(rows) {
    const R = (s) => {
        if (!s || s === "none") return null;
        const v = s.slice(s.indexOf("(")).match(/-?[\d.e-]+/g).map(Number);
        if (s.startsWith("matrix3d")) return [[v[0], v[4], v[8]], [v[1], v[5], v[9]], [v[2], v[6], v[10]]];
        return [[v[0], v[2], 0], [v[1], v[3], 0], [0, 0, 1]];
    };
    const angle = (A, B) => {
        if (!A || !B) return 0;
        let tr = 0;
        for (let i = 0; i < 3; i++) for (let k = 0; k < 3; k++) tr += A[k][i] * B[k][i];
        const s0 = Math.hypot(A[0][0], A[1][0], A[2][0]) ** 2;
        return (Math.acos(Math.max(-1, Math.min(1, (tr / s0 - 1) / 2))) * 180) / Math.PI;
    };
    const steps = [];
    for (let i = 1; i < rows.length; i++) steps.push(angle(R(rows[i - 1]), R(rows[i])));
    return steps;
}

/** How fast the die turned into each recorded frame (degrees per ms of the
 *  frame, a frame being at least a 60th of a second). A loaded machine stalls
 *  frames, and a blend or a walk then covers two frames' worth in one (its
 *  stall cap), which a turn per frame reads as a leap; a cut is a turn far
 *  faster than any motion of the die. */
function turnRates(rows) {
    const steps = stepsOf(rows.map((r) => r.tf));
    return steps.map((a, i) => a / Math.max(rows[i + 1].t - rows[i].t, 1000 / 60));
}

/** In the page, on frame-exact beats: run `beats[i].act` on the frame
 *  `beats[i].frame` after the recording starts, and record the die's
 *  transform on every frame until `frames`. Pressing inside a blend this way
 *  does not hang on the harness's timing (a late press would find the blend
 *  nearly done, and a cut too short to see). */
async function dieOnBeats(page, beats, frames = 60) {
    return stepsOf((await framesOnBeats(page, beats, frames)).map((r) => r.tf));
}
/** As `dieOnBeats`, each frame's transform, how much of the die shows, and
 *  when it was drawn. */
async function framesOnBeats(page, beats, frames = 60) {
    return page.evaluate(
        ({ beats, frames }) =>
            new Promise((resolve) => {
                const die = document.querySelector(".cube-stage .cube");
                const mac = /Mac|iPhone|iPad/.test(navigator.platform);
                const key = (el, init) => el.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, ...init }));
                const acts = {
                    remove: () => document.querySelector('[data-timeline-verb="remove"]').click(),
                    // Enter on the last keyframe: a "go there", as a tap is
                    enterLast: () => key([...document.querySelectorAll(".timeline-stop")].at(-1), { key: "Enter" }),
                    play: () => document.querySelector('[aria-label="Play animation"]').click(),
                    // Shift+Right on the keyframe the playhead rests on
                    keymove: () =>
                        key(document.querySelector('.timeline-stop[data-state="current"]'), { key: "ArrowRight", shiftKey: true }),
                    add: () => document.querySelector('[data-timeline-verb="add"]').click(),
                    undo: () =>
                        document.body.dispatchEvent(
                            new KeyboardEvent("keydown", { key: "z", code: "KeyZ", metaKey: mac, ctrlKey: !mac, bubbles: true }),
                        ),
                    redo: () =>
                        document.body.dispatchEvent(
                            new KeyboardEvent("keydown", {
                                key: "Z",
                                code: "KeyZ",
                                shiftKey: true,
                                metaKey: mac,
                                ctrlKey: !mac,
                                bubbles: true,
                            }),
                        ),
                };
                const out = [];
                let n = 0;
                const tick = () => {
                    let shown = 1;
                    for (let e = die; e; e = e.parentElement) shown *= Number(getComputedStyle(e).opacity);
                    out.push({ tf: getComputedStyle(die).transform, shown, t: performance.now() });
                    for (const beat of beats) if (beat.frame === n) acts[beat.act]();
                    n += 1;
                    if (n <= frames) requestAnimationFrame(tick);
                    else resolve(out);
                };
                requestAnimationFrame(tick);
            }),
        { beats, frames },
    );
}

/** Paused, a keyframe added at 40 % and moved to 70 % by keys (so the motion
 *  bends there), and the playhead resting on it. */
async function bentOnStop(page, touch = false) {
    await trackBox(page);
    // a locator's own press scrolls its target into view (the phone sheet's
    // verbs sit under its fold)
    const press = (loc) => (touch ? loc.tap() : loc.click());
    const pause = page.locator('[aria-label="Pause animation"]').first();
    if (await pause.count()) await press(pause);
    await expect(page.locator('[aria-label="Play animation"]').first()).toBeVisible();
    await trackBox(page);
    const p40 = await pointAt(page, 40);
    if (touch) await page.touchscreen.tap(p40.x, p40.y);
    else await page.mouse.click(p40.x, p40.y);
    await page.waitForTimeout(500);
    await press(page.locator('[data-timeline-verb="add"]').first());
    await page.waitForTimeout(400);
    const added = page.locator(".timeline-stop").nth(1);
    await added.focus();
    for (let i = 0; i < 3; i++) await page.keyboard.press("Shift+ArrowRight");
    await page.waitForTimeout(400);
    await press(added);
    await expect(added).toHaveAttribute("aria-current", "true");
    await page.waitForTimeout(600);
}

/** Record the die's transform and how much of it shows (its opacity times
 *  every ancestor's) on every frame while `act` runs. */
async function diePoses(page, act, settleMs = 900) {
    await page.evaluate(() => {
        const w = window;
        w.__pose = [];
        w.__poseOn = true;
        const tick = () => {
            if (!w.__poseOn) return;
            const die = document.querySelector(".cube-stage .cube");
            let shown = 1;
            for (let e = die; e; e = e.parentElement) shown *= Number(getComputedStyle(e).opacity);
            w.__pose.push({ tf: getComputedStyle(die).transform, shown });
            requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
    });
    await act();
    await page.waitForTimeout(settleMs);
    return page.evaluate(() => {
        window.__poseOn = false;
        return window.__pose;
    });
}
/** A pose change is never seen: each frame that turns the die shows none of
 *  it; the die goes unseen and comes back by a fade of frames. */
function expectFadeThrough(rows, what) {
    const changes = rows.filter((r, i) => i > 0 && r.tf !== rows[i - 1].tf);
    const trace = rows.map((r) => r.shown.toFixed(2)).join(" ");
    expect(changes.length, `${what}: the die takes the new pose`).toBeGreaterThanOrEqual(1);
    expect(Math.max(...changes.map((r) => r.shown)), `${what}: it turns only while unseen (${trace})`).toBeLessThan(0.05);
    const between = rows.filter((r) => r.shown > 0.05 && r.shown < 0.95);
    expect(between.length, `${what}: a fade of frames, never a cut (${trace})`).toBeGreaterThanOrEqual(3);
    expect(rows.at(-1).shown, `${what}: and it is back`).toBeGreaterThan(0.95);
}

test.describe("desk (1440x900, mouse)", () => {
    test.use({ viewport: { width: 1440, height: 900 } });

    for (const skin of SKINS) {
        test(`the pane holds no copy of the die (skin ${SKINS.indexOf(skin) + 1})`, async ({ page }) => {
            await page.goto(at(`/cube?pane=timeline&skin=${skin}`));
            await trackBox(page);
            const counts = await page.evaluate(() => ({
                inPane: document.querySelectorAll("[data-timeline] .cube").length,
                inPaneClone: document.querySelectorAll("[data-timeline-preview-subject]").length,
                onStage: document.querySelectorAll(".cube-stage .cube").length,
            }));
            expect(counts).toEqual({ inPane: 0, inPaneClone: 0, onStage: 1 });
        });
    }

    test("a press on the track moves the stage's own die; a tap on a stop holds it there", async ({ page }) => {
        await page.goto(at("/cube?pane=timeline"));
        await trackBox(page);
        // held, so the moment under the press stays put
        const pause = page.locator('[aria-label="Pause animation"]').first();
        if (await pause.count()) await pause.click();
        await expect(page.locator('[aria-label="Play animation"]').first()).toBeVisible();
        const p25 = await pointAt(page, 25);
        await page.mouse.click(p25.x, p25.y);
        await page.waitForTimeout(250);
        const pose25 = await dieTransform(page);
        await expect.poll(() => frameText(page)).toMatch(/^\s*2[4-6]% \{/);
        const p75 = await pointAt(page, 75);
        await page.mouse.click(p75.x, p75.y);
        await page.waitForTimeout(250);
        expect(await dieTransform(page), "the die moved with the track").not.toBe(pose25);

        // played again, a tap on a stop pauses and goes there in one gesture
        // (the eased stop yields to the seek; it never carries the die past it)
        await page.locator('[aria-label="Play animation"]').first().click();
        await expect(page.locator('[aria-label="Pause animation"]').first()).toBeVisible();
        await page.waitForTimeout(600);
        const last = page.locator(".timeline-stop").last();
        const b = await last.boundingBox();
        await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2);
        await expect(page.locator('[aria-label="Play animation"]').first()).toBeVisible();
        await expect(last).toHaveAttribute("aria-current", "true");
        const selector = await last.getAttribute("aria-valuetext");
        await expect.poll(() => frameText(page)).toContain(`${selector} {`);
    });
});

test.describe("desk (1440x900, mouse): nothing jumps", () => {
    test.use({ viewport: { width: 1440, height: 900 } });

    test("the frame holds one height on every stop and between them", async ({ page }) => {
        await page.goto(at("/cube?pane=timeline"));
        await trackBox(page);
        const pause = page.locator('[aria-label="Pause animation"]').first();
        if (await pause.count()) await pause.click();
        await expect(page.locator('[aria-label="Play animation"]').first()).toBeVisible();
        const heights = [];
        const stops = page.locator(".timeline-stop");
        for (let i = 0; i < (await stops.count()); i++) {
            const b = await stops.nth(i).boundingBox();
            await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2);
            await expect(stops.nth(i)).toHaveAttribute("aria-current", "true");
            await page.waitForTimeout(600);
            heights.push(await frameHeight(page));
        }
        const p37 = await pointAt(page, 37);
        await page.mouse.click(p37.x, p37.y);
        await page.waitForTimeout(400);
        heights.push(await frameHeight(page));
        expect(new Set(heights).size, `one height: ${heights.join(" ")}`).toBe(1);
    });

    test("a tap on a stop walks the die there, and Remove blends its pose", async ({ page }) => {
        await page.goto(at("/cube?pane=timeline"));
        await trackBox(page);
        const pause = page.locator('[aria-label="Pause animation"]').first();
        if (await pause.count()) await pause.click();
        await expect(page.locator('[aria-label="Play animation"]').first()).toBeVisible();
        const p40 = await pointAt(page, 40);
        await page.mouse.click(p40.x, p40.y);
        await page.waitForTimeout(500);
        // to the end stop: the die turns over frames, not in one
        const last = page.locator(".timeline-stop").last();
        const b = await last.boundingBox();
        const tap = await dieSteps(page, () => page.mouse.click(b.x + b.width / 2, b.y + b.height / 2));
        const moving = tap.filter((d) => d > 0.05);
        expect(moving.length, `a walk of frames: ${tap.map((d) => d.toFixed(1)).join(" ")}`).toBeGreaterThanOrEqual(5);
        expect(Math.max(...tap), "no frame turns it as far as a jump did (73-112°)").toBeLessThan(45);

        // Add at 40 %, move it, rest on it, Remove: the pose blends
        await page.mouse.click(p40.x, p40.y);
        await page.waitForTimeout(500);
        await page.locator('[data-timeline-verb="add"]').first().click();
        await page.waitForTimeout(400);
        const added = page.locator(".timeline-stop").nth(1);
        await added.focus();
        for (let i = 0; i < 3; i++) await page.keyboard.press("Shift+ArrowRight");
        await page.waitForTimeout(300);
        const ab = await added.boundingBox();
        await page.mouse.click(ab.x + ab.width / 2, ab.y + ab.height / 2);
        await expect(added).toHaveAttribute("aria-current", "true");
        await page.waitForTimeout(600);
        const removal = await dieSteps(page, () => page.locator('[data-timeline-verb="remove"]').first().click());
        const turned = removal.filter((d) => d > 0.05);
        expect(turned.length, `a blend of frames: ${removal.map((d) => d.toFixed(1)).join(" ")}`).toBeGreaterThanOrEqual(5);
        expect(Math.max(...removal), "never the one-frame 135° of a cut").toBeLessThan(45);
    });

    test("an edit pressed inside a blend leaves from the pose on screen", async ({ page }) => {
        await page.goto(at("/cube?pane=timeline"));
        await trackBox(page);
        const pause = page.locator('[aria-label="Pause animation"]').first();
        if (await pause.count()) await pause.click();
        await expect(page.locator('[aria-label="Play animation"]').first()).toBeVisible();
        // a bent channel: a stop added at 40 % and moved to 70 %, the playhead on it
        const p40 = await pointAt(page, 40);
        await page.mouse.click(p40.x, p40.y);
        await page.waitForTimeout(500);
        await page.locator('[data-timeline-verb="add"]').first().click();
        await page.waitForTimeout(400);
        const added = page.locator(".timeline-stop").nth(1);
        await added.focus();
        for (let i = 0; i < 3; i++) await page.keyboard.press("Shift+ArrowRight");
        await page.waitForTimeout(300);
        const ab = await added.boundingBox();
        await page.mouse.click(ab.x + ab.width / 2, ab.y + ab.height / 2);
        await expect(added).toHaveAttribute("aria-current", "true");
        await page.waitForTimeout(600);
        const show = (steps) => steps.map((d) => d.toFixed(1)).join(" ");

        // Remove, then Mod+Z three frames into its blend (about 50 ms)
        const undo = await dieOnBeats(page, [
            { frame: 1, act: "remove" },
            { frame: 4, act: "undo" },
        ]);
        expect(undo.filter((d) => d > 0.05).length, `it moved: ${show(undo)}`).toBeGreaterThanOrEqual(5);
        expect(Math.max(...undo), `no frame leaps to the first blend's end: ${show(undo)}`).toBeLessThan(45);
        await expect(page.locator(".timeline-stop")).toHaveCount(3);

        // Mod+Z, then Mod+Shift+Z three frames into its blend
        const twice = await dieOnBeats(page, [
            { frame: 1, act: "undo" },
            { frame: 4, act: "redo" },
        ]);
        expect(Math.max(...twice), `no frame leaps: ${show(twice)}`).toBeLessThan(45);

        // back on the stop: Remove, then Add three frames into its blend
        await page.waitForTimeout(300);
        const stop = page.locator(".timeline-stop").nth(1);
        const sb = await stop.boundingBox();
        await page.mouse.click(sb.x + sb.width / 2, sb.y + sb.height / 2);
        await expect(stop).toHaveAttribute("aria-current", "true");
        await page.waitForTimeout(600);
        const readd = await dieOnBeats(page, [
            { frame: 1, act: "remove" },
            { frame: 4, act: "add" },
        ]);
        expect(readd.filter((d) => d > 0.05).length, `it moved: ${show(readd)}`).toBeGreaterThanOrEqual(5);
        expect(Math.max(...readd), `no frame leaps: ${show(readd)}`).toBeLessThan(45);
    });

    test("a hand on the clock inside a blend never ends it in one frame; a key's move at rest blends", async ({ page }) => {
        await page.goto(at("/cube?pane=timeline"));
        await bentOnStop(page);
        const show = (steps) => steps.map((d) => d.toFixed(1)).join(" ");
        const restOnStop = async () => {
            const stop = page.locator(".timeline-stop").nth(1);
            const sb = await stop.boundingBox();
            await page.mouse.click(sb.x + sb.width / 2, sb.y + sb.height / 2);
            await expect(stop).toHaveAttribute("aria-current", "true");
            await page.waitForTimeout(600);
        };

        // A walk under a blend turns the die at most about 1.4°/ms here (23.5°
        // in a 17 ms frame); fc384d1a's cut nine frames in ran at 3.1°/ms
        // (80.4° in a 26 ms frame), and its key's move at 2.5°/ms.
        const rates = (rows) => turnRates(rows).map((r) => r.toFixed(2)).join(" ");
        const fastest = (rows) => Math.max(...turnRates(rows));

        // Remove, then Enter on the last keyframe nine frames into its blend
        // (about 150 ms): fc384d1a ended the blend in one frame (58° at 1440)
        const walk = await framesOnBeats(page, [
            { frame: 1, act: "remove" },
            { frame: 9, act: "enterLast" },
        ]);
        const walkSteps = stepsOf(walk.map((r) => r.tf));
        expect(walkSteps.filter((d) => d > 0.05).length, `it moved: ${show(walkSteps)}`).toBeGreaterThanOrEqual(5);
        expect(fastest(walk), `no frame leaps (°/ms): ${rates(walk)}`).toBeLessThan(2);
        await expect(page.locator(".timeline-stop").last()).toHaveAttribute("aria-current", "true");

        // the stop back, the playhead on it: Remove, then Play nine frames in
        // (fc384d1a: 44° in one frame)
        await page.keyboard.press("ControlOrMeta+z");
        await expect(page.locator(".timeline-stop")).toHaveCount(3);
        await page.waitForTimeout(400);
        await restOnStop();
        const play = await framesOnBeats(page, [
            { frame: 1, act: "remove" },
            { frame: 9, act: "play" },
        ]);
        expect(fastest(play), `no frame leaps (°/ms): ${rates(play)}`).toBeLessThan(2);
        // the run ends at 100 % on its own; a slow machine may still be in it
        const pause = page.locator('[aria-label="Pause animation"]').first();
        if (await pause.count()) await pause.click();
        await expect(page.locator('[aria-label="Play animation"]').first()).toBeVisible();
        await page.waitForTimeout(500);
        await page.keyboard.press("ControlOrMeta+z");
        await expect(page.locator(".timeline-stop")).toHaveCount(3);
        await page.waitForTimeout(400);
        await restOnStop();

        // Shift+Right on the keyframe the playhead rests on: the pose blends
        // (fc384d1a: 41° in one frame)
        const moved = await framesOnBeats(page, [{ frame: 1, act: "keymove" }]);
        const movedSteps = stepsOf(moved.map((r) => r.tf));
        expect(movedSteps.filter((d) => d > 0.05).length, `it moved: ${show(movedSteps)}`).toBeGreaterThanOrEqual(5);
        expect(fastest(moved), `no frame leaps (°/ms): ${rates(moved)}`).toBeLessThan(1);
    });
});

test.describe("phone (390x844, touch)", () => {
    test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

    test("a finger scrubs the track the whole way; nothing scrolls sideways", async ({ page, context }) => {
        await page.goto(at("/cube?pane=timeline&sheet=1"));
        await trackBox(page);
        const pause = page.locator('[aria-label="Pause animation"]').first();
        if (await pause.count()) await pause.tap();
        await expect(page.locator('[aria-label="Play animation"]').first()).toBeVisible();
        await trackBox(page);
        const cdp = await context.newCDPSession(page);
        // between the stops (0 % and 100 %): a press within a stop's 44 px
        // target takes the stop, not the scrub
        const from = await pointAt(page, 20);
        const to = await pointAt(page, 80);
        const values = [];
        await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: from.x, y: from.y }] });
        for (let i = 1; i <= 6; i++) {
            const x = from.x + ((to.x - from.x) * i) / 6;
            await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x, y: from.y }] });
            await page.waitForTimeout(80);
            values.push(Number(await page.locator(TRACK).first().getAttribute("aria-valuenow")));
        }
        await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
        // the playhead is under the finger at every step (20 % → 80 %)
        const expected = [30, 40, 50, 60, 70, 80];
        values.forEach((v, i) => expect(Math.abs(v - expected[i]), `the playhead followed the finger: ${values.join(" ")}`).toBeLessThanOrEqual(2));
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
        await cdp.detach();
    });

    test("the dock's Time and the Timeline are one clock after a Timeline seek while paused", async ({ page }) => {
        await page.goto(at("/cube?pane=timeline&sheet=1"));
        await trackBox(page);
        const pause = page.locator('[aria-label="Pause animation"]').first();
        if (await pause.count()) await pause.tap();
        await expect(page.locator('[aria-label="Play animation"]').first()).toBeVisible();
        await trackBox(page);
        const time = page.locator('[role="slider"][aria-label="Time"]').first();
        for (const percent of [37, 60]) {
            const p = await pointAt(page, percent);
            await page.touchscreen.tap(p.x, p.y);
            await page.waitForTimeout(500);
            const timeline = Number(await page.locator(TRACK).first().getAttribute("aria-valuenow"));
            const dock = Math.round(Number(await time.getAttribute("aria-valuenow")) * 100);
            expect(Math.abs(dock - timeline), `Time ${dock} against the Timeline ${timeline}`).toBeLessThanOrEqual(1);
        }
    });
});

test.describe("phone (390x844, touch), reduced motion", () => {
    test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

    test("a tap on a stop and Remove fade the die out and in; it never travels, never cuts", async ({ page }) => {
        await page.emulateMedia({ reducedMotion: "reduce" });
        await page.goto(at("/cube?pane=timeline&sheet=1"));
        await trackBox(page);
        const pause = page.locator('[aria-label="Pause animation"]').first();
        if (await pause.count()) await pause.tap();
        await expect(page.locator('[aria-label="Play animation"]').first()).toBeVisible();
        const p40 = await pointAt(page, 40);
        await page.touchscreen.tap(p40.x, p40.y);
        await page.waitForTimeout(500);

        const last = page.locator(".timeline-stop").last();
        const b = await last.boundingBox();
        expectFadeThrough(await diePoses(page, () => page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2)), "a tap on the end stop");

        // Add at 40 %, move it, rest on it, Remove
        await page.touchscreen.tap(p40.x, p40.y);
        await page.waitForTimeout(500);
        await page.locator('[data-timeline-verb="add"]').first().tap();
        await page.waitForTimeout(400);
        const added = page.locator(".timeline-stop").nth(1);
        await added.focus();
        for (let i = 0; i < 3; i++) await page.keyboard.press("Shift+ArrowRight");
        await page.waitForTimeout(300);
        const ab = await added.boundingBox();
        await page.touchscreen.tap(ab.x + ab.width / 2, ab.y + ab.height / 2);
        await expect(added).toHaveAttribute("aria-current", "true");
        await page.waitForTimeout(600);
        expectFadeThrough(await diePoses(page, () => page.locator('[data-timeline-verb="remove"]').first().tap()), "Remove");
    });

    test("a tap inside the fade, or a key's move at rest, changes the die's pose only while it is unseen", async ({ page }) => {
        await page.emulateMedia({ reducedMotion: "reduce" });
        await page.goto(at("/cube?pane=timeline&sheet=1"));
        await bentOnStop(page, true);
        const unseenOnly = (rows, what) => {
            const trace = rows.map((r) => r.shown.toFixed(2)).join(" ");
            const changes = rows.filter((r, i) => i > 0 && r.tf !== rows[i - 1].tf);
            expect(changes.length, `${what}: the die takes the new pose`).toBeGreaterThanOrEqual(1);
            expect(Math.max(...changes.map((r) => r.shown)), `${what}: it turns only while unseen (${trace})`).toBeLessThan(0.05);
            expect(rows.at(-1).shown, `${what}: and it is back`).toBeGreaterThan(0.95);
        };
        // Remove, then Enter on the last keyframe five frames in, while the die
        // fades out (fc384d1a: 135° while 70 % of it showed)
        unseenOnly(
            await framesOnBeats(page, [
                { frame: 1, act: "remove" },
                { frame: 5, act: "enterLast" },
            ]),
            "Remove, then a tap",
        );
        await expect(page.locator(".timeline-stop").last()).toHaveAttribute("aria-current", "true");
        await page.keyboard.press("ControlOrMeta+z");
        await expect(page.locator(".timeline-stop")).toHaveCount(3);
        await page.waitForTimeout(500);
        const stop = page.locator(".timeline-stop").nth(1);
        const sb = await stop.boundingBox();
        await page.touchscreen.tap(sb.x + sb.width / 2, sb.y + sb.height / 2);
        await expect(stop).toHaveAttribute("aria-current", "true");
        await page.waitForTimeout(600);
        // Shift+Right on the keyframe the playhead rests on (fc384d1a: 41°, all of it showing)
        unseenOnly(await framesOnBeats(page, [{ frame: 1, act: "keymove" }]), "a key's move");
    });
});
