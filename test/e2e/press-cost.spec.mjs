/**
 * What a press waits for, held by counts: the Controls press mounts none of
 * the pane, the Keyframes surface shows its text before any editor stands, a
 * dragged spring parameter places no shut popover, and Escape closes what is
 * open without stopping the scene.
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
const shown = (page, selector) => page.locator(selector).filter({ visible: true }).first();
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true };

test.describe("on a phone", () => {
    test.use(PHONE);

    for (const scene of ["/cube", "/spring", "/easing"]) {
        test(`${scene}: the Controls press adds the sheet and none of the pane, which is mounted already`, async ({ page }) => {
            await page.goto(at(scene));
            const seat = shown(page, "[data-controls-seat]");
            await seat.waitFor({ timeout: 30_000 });
            // Mounted while the page idles, parked unseen.
            await page.waitForFunction(() => document.querySelector(".sheet-pane-park .ribbon-bar"), null, { timeout: 20_000 });
            await page.waitForTimeout(500);
            await page.evaluate(() => {
                const pane = document.querySelector(".sheet-pane-park .controls-pane");
                const R = (window.__press = { pane, inPane: 0, seatedIn: 0, frames: 0 });
                new MutationObserver((records) => {
                    for (const r of records)
                        if (pane.contains(r.target)) for (const n of r.addedNodes) if (n.nodeType === 1) R.inPane += 1 + n.querySelectorAll("*").length;
                }).observe(document.body, { childList: true, subtree: true });
                document.addEventListener("click", () => {
                    const look = () => {
                        R.frames++;
                        if (pane.closest("[data-slot=sheet-content]")) R.seatedIn ||= R.frames;
                        else requestAnimationFrame(look);
                    };
                    requestAnimationFrame(look);
                }, { once: true });
            });
            await seat.tap();
            await page.waitForFunction(() => window.__press.seatedIn > 0, null, { timeout: 5000 });
            const r = await page.evaluate(() => ({ ...window.__press, pane: undefined }));
            // The same pane, carried in after the press's own frame.
            expect(r.inPane, "elements mounted in the pane").toBeLessThan(12);
            expect(r.seatedIn, "the frame the pane is carried in").toBeGreaterThan(1);
            await expect(shown(page, "[data-slot=sheet-content] .controls-pane")).toHaveCSS("opacity", "1");
        });
    }

    test("Escape closes the Scene list and the sheet, and the die plays on", async ({ page }) => {
        await page.goto(at("/cube"));
        const pause = shown(page, 'button[aria-label="Pause animation"]');
        await pause.waitFor({ timeout: 30_000 });
        await page.waitForTimeout(800);
        await shown(page, "[data-controls-seat]").tap();
        await page.locator("[data-slot=sheet-content]").waitFor();
        await page.waitForTimeout(700);
        await page.keyboard.press("Escape");
        await expect(page.locator("[data-slot=sheet-content]")).toHaveCount(0);
        await expect(pause).toBeVisible();

        await shown(page, '[aria-label="Expand dock"], [aria-label="Scene"]').tap();
        await page.waitForTimeout(700);
        if (!(await page.locator("[role=listbox]").count())) await shown(page, 'button[role=combobox][aria-label="Scene"]').tap();
        await page.locator("[role=listbox]").waitFor();
        await page.waitForTimeout(400);
        await page.keyboard.press("Escape");
        await expect(page.locator("[role=listbox]")).toHaveCount(0);
        await expect(pause).toBeVisible();
    });
});

/** Open the folded dock under a pointer, then press the surfaces menu's row. */
async function pickSurface(page, which) {
    const dock = await page.locator(".glass-dock").first().boundingBox();
    await page.mouse.move(5, 5);
    await page.mouse.move(dock.x + dock.width / 2, dock.y + dock.height / 2);
    await page.waitForTimeout(700);
    await page.locator("[data-dock-surface-trigger]").first().click();
    const row = page.locator(`[data-dock-surface-item][data-surface="${which}"]`).first();
    await row.waitFor({ state: "visible" });
    await row.click();
}

test.describe("on a desk", () => {
    test.use({ viewport: { width: 1440, height: 900 } });

    test("the Keyframes surface shows its text before the editor stands, on the editor's own lines, and never changes height", async ({ page }) => {
        await page.goto(at("/cube?play=0"));
        await page.waitForFunction(() => document.querySelector(".pane-frame"), null, { timeout: 30_000 });
        await page.waitForTimeout(1500);
        await page.evaluate(() => {
            const R = (window.__well = { plain: null, editor: null, heights: [] });
            const boxes = (nodes) => [...nodes].map((n) => n.getBoundingClientRect()).map((b) => [b.top, b.height]).sort((a, b) => a[0] - b[0]);
            const look = () => {
                const well = document.querySelector(".code-well__body");
                const plain = well?.querySelector("pre");
                const editor = well?.querySelector(".monaco-editor .view-line");
                if (plain && !editor) {
                    const top = well.getBoundingClientRect().top;
                    R.plain = {
                        text: [...plain.querySelectorAll("code")].map((c) => c.textContent).join("\n").trimEnd(),
                        numbers: boxes(plain.querySelectorAll("[aria-hidden]")).map(([y]) => y - top),
                        left: plain.querySelector("code span span").getBoundingClientRect().left,
                    };
                }
                if (well && (plain || editor)) R.heights.push(Math.round(well.getBoundingClientRect().height));
                requestAnimationFrame(look);
            };
            look();
        });
        await pickSurface(page, "keyframes");
        await page.locator(".monaco-editor .view-line").first().waitFor({ timeout: 20_000 });
        await expect(page.locator(".code-well__body pre")).toHaveCount(0);
        const r = await page.evaluate(() => {
            const well = document.querySelector(".code-well__body");
            const top = well.getBoundingClientRect().top;
            return {
                ...window.__well,
                numbers: [...well.querySelectorAll(".line-numbers")].map((n) => n.getBoundingClientRect().top - top).sort((a, b) => a - b),
                left: well.querySelector(".view-line span span").getBoundingClientRect().left,
            };
        });
        expect(r.plain, "the plain text stood first").not.toBeNull();
        expect(r.plain.text).toContain("@keyframes");
        // Every number, wrapped lines counted, stands where the editor puts it.
        expect(r.plain.numbers.length).toBeGreaterThanOrEqual(r.numbers.length);
        for (const [i, y] of r.numbers.entries()) expect(Math.abs(r.plain.numbers[i] - y), `line ${i + 1}`).toBeLessThan(1.5);
        expect(Math.abs(r.plain.left - r.left), "the text's column").toBeLessThan(1.5);
        expect(Math.max(...r.heights) - Math.min(...r.heights), "the well's height").toBeLessThanOrEqual(1);
    });

    test("dragging a spring parameter does not lay the page out in every frame", async ({ page }) => {
        await page.goto(at("/spring"));
        const slider = page.locator(".param-row .glass-slider").first();
        await slider.waitFor({ timeout: 30_000 });
        await page.waitForTimeout(1500);
        const b = await slider.boundingBox();
        const y = b.y + b.height / 2;
        const cdp = await page.context().newCDPSession(page);
        await cdp.send("Performance.enable");
        const layouts = async () => (await cdp.send("Performance.getMetrics")).metrics.find((m) => m.name === "LayoutCount").value;
        await page.mouse.move(b.x + b.width / 2, y);
        await page.mouse.down();
        await page.waitForTimeout(300);
        await page.evaluate(() => {
            window.__frames = 0;
            const count = () => (window.__frames++, requestAnimationFrame(count));
            requestAnimationFrame(count);
        });
        const from = await layouts();
        for (let i = 0; i < 60; i++) {
            await page.mouse.move(b.x + b.width * (0.5 + 0.35 * Math.sin(i / 9)), y);
            await page.evaluate(() => new Promise((r) => requestAnimationFrame(r)));
        }
        const spent = (await layouts()) - from;
        const frames = await page.evaluate(() => window.__frames);
        await page.mouse.up();
        // A move spans some three drawn frames, so it is the frames that count:
        // 0.55 here, 0.97 on glass 11.1 and 1.6 on glass 11.4 as it shipped.
        expect(spent / frames, "layouts a frame").toBeLessThan(0.75);
    });
});

test("the embed names its icon and asks for nothing that is not there", async ({ page }) => {
    const missing = [];
    page.on("response", (r) => r.status() >= 400 && missing.push(r.url()));
    await page.goto(REMOTE ? `${base}/embed/#/cube` : `${base}/embed/index.html#/cube`);
    await page.waitForSelector(".cube", { timeout: 20_000 });
    const icon = await page.locator('link[rel="icon"]').evaluate((l) => l.href);
    expect((await page.request.get(icon)).status()).toBe(200);
    expect(missing).toEqual([]);
});
