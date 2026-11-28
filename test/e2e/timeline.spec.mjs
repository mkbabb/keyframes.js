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
});
