/**
 * A dock seat's hint opens for a pointer that hovers and never for a tap
 * (owner, FORTY-SIXTH A: a tap on the theme seat opened "Dark mode" under the
 * finger). The rule is the pointer's own, not the screen's: a touch screen
 * used with a mouse or a trackpad gets its hints.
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

const HINT = '[role="tooltip"]';

test.describe("a touch screen", () => {
    test.use({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });

    const seat = '[data-dock-tether="bottom"] [aria-label="Play animation"]';

    test("a tap on a seat opens no hint", async ({ page }) => {
        await page.goto(at("/easing"));
        await page.waitForSelector(seat, { timeout: 20_000 });
        await page.waitForTimeout(600);
        // Every hint that ever opens, from the tap on.
        await page.evaluate((sel) => {
            window.__hints = 0;
            new MutationObserver(() => {
                window.__hints += document.querySelectorAll(sel).length;
            }).observe(document.body, { childList: true, subtree: true });
        }, HINT);
        const b = await page.locator(seat).boundingBox();
        await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2);
        await expect(page.locator('[data-dock-tether="bottom"] [aria-label="Pause animation"]')).toBeVisible();
        await page.waitForTimeout(1200);
        expect(await page.evaluate(() => window.__hints)).toBe(0);
    });

    test("a mouse resting on a seat opens its hint", async ({ page }) => {
        await page.goto(at("/easing"));
        await page.waitForSelector(seat, { timeout: 20_000 });
        await page.waitForTimeout(600);
        const b = await page.locator(seat).boundingBox();
        await page.mouse.move(b.x + b.width / 2 - 6, b.y + b.height / 2);
        await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 4 });
        await expect(page.locator(HINT).first()).toHaveText(/play/i, { timeout: 5_000 });
    });
});
