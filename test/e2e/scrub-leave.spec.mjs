/**
 * A mouse over the playing scrub hands the fill to glass, which glides a little
 * behind the clock. When the mouse leaves, the fill closes on the clock over a
 * few frames; it does not jump there in one.
 *
 * Local: serves dist/gh-pages (build it first: npm run gh-pages).
 * KF_GESTURE_BASE=https://keyframes.babb.dev runs it against a deploy.
 */
import { test, expect } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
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

const at = (hash) => (REMOTE ? `${base}/#${hash}` : `${base}/index.html#${hash}`);

const SCRUB = '[role="slider"][aria-label="Scrub animation timeline"]';

test.use({ viewport: { width: 1440, height: 900 } });

test("the mouse leaves a playing scrub and the fill does not jump to the clock", async ({ page }) => {
    await page.goto(at("/cube"));
    await page.waitForSelector(SCRUB, { state: "attached", timeout: 30_000 });
    await expect(page.locator('[aria-label="Pause animation"]').first()).toBeAttached({ timeout: 20_000 });
    await page.waitForTimeout(1500);
    const band = await page.$eval(SCRUB, (el) => {
        el.scrollIntoView({ block: "center" });
        const r = el.closest(".glass-slider").getBoundingClientRect();
        return { x: r.x, y: r.y, w: r.width, h: r.height };
    });
    const leaps = [];
    for (let round = 0; round < 4; round++) {
        await page.mouse.move(band.x + band.w / 2, band.y + band.h / 2, { steps: 4 });
        await page.waitForTimeout(1200);
        // Each frame's time and where the fill ends, from before the mouse leaves until after.
        const film = page.evaluate(
            (sel) =>
                new Promise((done) => {
                    const thumb = document.querySelector(sel);
                    const root = thumb.closest(".glass-slider");
                    const out = [];
                    const tick = (t) => {
                        out.push([t, thumb.getBoundingClientRect().left - root.getBoundingClientRect().left]);
                        if (t - out[0][0] < 1000) requestAnimationFrame(tick);
                        else done(out);
                    };
                    requestAnimationFrame(tick);
                }),
            SCRUB,
        );
        await page.waitForTimeout(300);
        await page.mouse.move(700, 450, { steps: 3 });
        const steps = (await film).map(([t, x], i, all) => (i ? { ms: t - all[i - 1][0], px: x - all[i - 1][1] } : null)).slice(1);
        // The loop's wrap goes back; every other step is forward. The clock's own pace is their mean.
        const forward = steps.filter((s) => s.px >= 0);
        const pace = forward.reduce((n, s) => n + s.px, 0) / forward.reduce((n, s) => n + s.ms, 0);
        leaps.push(Math.max(...forward.map((s) => s.px - pace * s.ms)));
    }
    // What the largest step has beyond the clock's own travel in that frame.
    for (const leap of leaps) expect(leap, leaps.join(" ")).toBeLessThan(3);
});
