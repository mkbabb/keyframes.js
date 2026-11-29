/**
 * Home's stutter is the dock's, not the cube's (owner, FIFTY-FOURTH D: "cube
 * scrolling and performance is bad on this page", Home).
 *
 * The top dock's legibility sampler was handed the Aurora wash's WebGPU canvas,
 * and read it back to the CPU four times a second while the wash ran: 23.6 ms a
 * sample at 1x on a 1440 desk, landing as frames of 50 to 109 ms while a hand
 * orbited the die and for 2 s after a swap into Home.
 *
 *   D-1. 1440, Home, the wash running, a trackpad orbiting the die: no canvas
 *        on the page is drawn back into a 2D context (the readback), and the
 *        dock is still glass (its plate blurs what is behind it; glass's
 *        static mode would have stopped the readback by making it an opaque
 *        card).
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
// The wash is WebGPU: one GPU browser for the file, a context per test.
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

/** Count every canvas drawn into a 2D context (`drawImage` with a canvas source). */
const COUNT_READBACKS = () => {
    window.__readbacks = 0;
    const draw = CanvasRenderingContext2D.prototype.drawImage;
    CanvasRenderingContext2D.prototype.drawImage = function (source, ...rest) {
        if (source instanceof HTMLCanvasElement || (typeof OffscreenCanvas !== "undefined" && source instanceof OffscreenCanvas)) window.__readbacks++;
        return draw.call(this, source, ...rest);
    };
};

test("D-1. 1440: Home with the wash running and a hand orbiting the die reads no canvas back", async () => {
    const context = await gpu.newContext({ viewport: { width: 1440, height: 900 } });
    try {
        await context.addInitScript(COUNT_READBACKS);
        const page = await context.newPage();
        await page.goto(at("/"));
        await page.waitForSelector(".hero-aurora canvas", { state: "attached", timeout: 20_000 });
        await page.waitForTimeout(2500);
        const before = await page.evaluate(() => window.__readbacks);
        const die = await page.locator(".cube-stage .cube").first().boundingBox();
        await page.mouse.move(die.x + die.width / 2, die.y + die.height / 2);
        // A trackpad's two-finger scroll over the die, easing off, then 2 s.
        for (let i = 0; i < 50; i++) {
            await page.mouse.wheel(0, Math.max(2, 14 - i * 0.24));
            await page.waitForTimeout(16);
        }
        await page.waitForTimeout(2000);
        const washing = await page.evaluate(() => {
            const canvas = document.querySelector(".hero-aurora canvas");
            return canvas !== null && canvas.getBoundingClientRect().width > 0;
        });
        expect(washing, "the wash is on the page").toBe(true);
        const after = await page.evaluate(() => window.__readbacks);
        expect(after - before, "canvases drawn back into a 2D context over 3 s on Home").toBe(0);
        const plate = await page.evaluate(() => {
            const el = document.querySelector('[data-dock-swap="chrome-dock"] .dock-plate');
            const dock = el?.closest(".glass-dock");
            return el ? { blur: getComputedStyle(el).backdropFilter, mode: dock?.getAttribute("data-backdrop-mode") } : null;
        });
        expect(plate, "the main dock's plate").not.toBeNull();
        expect(plate.mode, "the main dock's backdrop mode").toBe("live");
        expect(plate.blur, "the main dock's plate blurs what is behind it").not.toBe("none");
    } finally {
        await context.close();
    }
});
