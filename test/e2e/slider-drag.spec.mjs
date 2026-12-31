/**
 * A finger drags a slider on a phone: each frame costs one style pass and at
 * most one layout, and the numbers that follow it change inside the text nodes
 * that are there (a replaced node makes every `:has()` rule re-check all its
 * ancestors). Counts do not depend on how busy the machine is.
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

const SLIDERS = ".controls-drawer-content .glass-slider";

test.use({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });

for (const [scene, nth, name] of [
    ["/spring", 0, "response"],
    ["/spring", 1, "damping"],
    ["/easing", 0, "duration"],
]) {
    test(`${scene}: dragging ${name} costs one pass a frame`, async ({ page }) => {
        await page.goto(at(`${scene}?sheet=1`));
        const slider = page.locator(SLIDERS).nth(nth);
        await slider.waitFor({ state: "attached", timeout: 30_000 });
        await page.waitForTimeout(2500);
        await slider.evaluate((el) => el.scrollIntoView({ block: "center" }));
        await page.waitForTimeout(400);
        const b = await slider.boundingBox();
        const y = b.y + b.height / 2;
        const xs = Array.from({ length: 90 }, (_, i) => b.x + b.width * (0.5 + 0.35 * Math.sin(i / 9)));
        const cdp = await page.context().newCDPSession(page);
        await cdp.send("Performance.enable");
        const counts = async () => {
            const { metrics } = await cdp.send("Performance.getMetrics");
            const of = (key) => metrics.find((m) => m.name === key).value;
            return { styles: of("RecalcStyleCount"), layouts: of("LayoutCount") };
        };
        const touch = (type, x) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: x === undefined ? [] : [{ x, y }] });
        // The press and the ground's growth are over before the count starts.
        await touch("touchStart", xs[0]);
        for (const x of xs.slice(0, 20)) await touch("touchMove", x);
        await page.waitForTimeout(400);
        await expect(slider).toHaveAttribute("data-held", /.*/);
        await page.evaluate(() => {
            window.__texts = { replaced: 0, written: 0 };
            new MutationObserver((records) => {
                for (const r of records) {
                    if (r.type === "characterData") window.__texts.written++;
                    else if ([...r.addedNodes].some((n) => n.nodeType === Node.TEXT_NODE && n.data)) window.__texts.replaced++;
                }
            }).observe(document.body, { childList: true, characterData: true, subtree: true });
            window.__frames = 0;
            const tick = () => (window.__frames++, requestAnimationFrame(tick));
            requestAnimationFrame(tick);
        });
        const from = await counts();
        for (const x of xs.slice(20)) {
            await touch("touchMove", x);
            await page.waitForTimeout(12);
        }
        const to = await counts();
        const { frames, texts } = await page.evaluate(() => ({ frames: window.__frames, texts: window.__texts }));
        await touch("touchEnd");
        expect(frames).toBeGreaterThan(20);
        expect((to.styles - from.styles) / frames, "style passes a frame").toBeLessThan(1.25);
        expect((to.layouts - from.layouts) / frames, "layouts a frame").toBeLessThan(1.1);
        expect(texts.written, "live numbers written").toBeGreaterThan(0);
        expect(texts.replaced, "text nodes replaced").toBe(0);
    });
}
