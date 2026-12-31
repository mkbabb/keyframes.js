/**
 * Reverse's arrow under reduced motion. The disc does not turn its arrow
 * there: the arrow and its mirror swap by a fade in place, one at a time
 * (both at once would draw the two-way arrow, which means "alternate").
 *
 * - A press fades the arrow out, then its mirror in, over the whole swap: no
 *   60th of a second carries more than a fifth of either glyph's light, and
 *   the two never show together.
 * - A press undone mid-way turns back from where the arrow stands: it rises
 *   at once and never falls again, and its mirror never rises.
 * - The disc's ink fades to its pressed colour with the plate, under either
 *   motion; it does not cut while the arrow still stands.
 *
 * Each press is read from the moment it lands: the disc's running
 * transitions are paused and stepped through their whole course, so the
 * readings do not depend on how fast a loaded machine paints.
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

const springUrl = () => (REMOTE ? `${base}/#/spring` : `${base}/index.html#/spring`);

// `reducedMotion` is a context option, not a test option of its own.
test.use({ viewport: { width: 1440, height: 900 }, contextOptions: { reducedMotion: "reduce" } });

const DISC = "button[aria-pressed]:has(> .reverse-glyphs)";

/**
 * Press the disc and read both glyphs' opacity over the next 400 ms, in 4 ms
 * steps, by pausing the disc's transitions the moment the press lands and
 * seeking them. With `undoAt` (ms), the first press's swap is seeked to that
 * point and the disc is pressed again there; the readings are then the undo's.
 */
const swap = (page, undoAt) =>
    page.evaluate(
        async ({ disc, undoAt }) => {
            const btn = document.querySelector(disc);
            const flip = btn.querySelector('[data-glyph="flip"]');
            const mirror = btn.querySelector('[data-glyph="mirrored"]');
            const o = (e) => +getComputedStyle(e).opacity;
            // A colour as painted (8-bit sRGB), whatever space it is written in.
            const paint = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
            const ink = () => {
                paint.clearRect(0, 0, 1, 1);
                paint.fillStyle = getComputedStyle(btn).color;
                paint.fillRect(0, 0, 1, 1);
                return [...paint.getImageData(0, 0, 1, 1).data.slice(0, 3)];
            };
            const pressed = () => btn.getAttribute("aria-pressed") === "true";
            // The press lands within Vue's flush, before the next frame, so
            // the swap is caught at its first instant.
            const press = async () => {
                const was = pressed();
                btn.click();
                for (let i = 0; i < 50 && pressed() === was; i++) await Promise.resolve();
                if (pressed() === was) throw new Error("the press did not land before the next frame");
                const anims = btn.getAnimations({ subtree: true });
                for (const a of anims) a.pause();
                return anims;
            };
            const inkBefore = ink();
            let anims = await press();
            let atUndo = null;
            if (undoAt != null) {
                for (const a of anims) a.currentTime = (a.currentTime ?? 0) + undoAt;
                atUndo = { arrow: o(flip), mirror: o(mirror) };
                anims = await press();
            }
            const start = anims.map((a) => a.currentTime ?? 0);
            const rows = [];
            for (let t = 0; t <= 400; t += 4) {
                anims.forEach((a, i) => (a.currentTime = start[i] + t));
                rows.push({ t, arrow: o(flip), mirror: o(mirror), ink: ink() });
            }
            for (const a of btn.getAnimations({ subtree: true })) a.finish();
            return { rows, atUndo, inkBefore, inkAfter: ink(), pressed: btn.getAttribute("aria-pressed") };
        },
        { disc: DISC, undoAt },
    );

async function openSpring(page) {
    await page.goto(springUrl());
    const disc = page.locator(DISC).first();
    await disc.waitFor({ state: "visible", timeout: 20_000 });
    expect(await page.evaluate(() => matchMedia("(prefers-reduced-motion: reduce)").matches)).toBe(true);
    await page.waitForTimeout(800);
    return disc;
}

test("a press swaps the arrow for its mirror by a fade spread over the swap, one at a time", async ({ page }) => {
    await openSpring(page);
    for (const want of ["true", "false"]) {
        const { rows, pressed } = await swap(page);
        expect(pressed).toBe(want);
        const leaving = want === "true" ? "arrow" : "mirror";
        const arriving = want === "true" ? "mirror" : "arrow";
        expect(rows[0][leaving]).toBeGreaterThan(0.95);
        expect(rows.at(-1)[leaving]).toBe(0);
        expect(rows.at(-1)[arriving]).toBe(1);
        let steepest = 0;
        for (let i = 0; i + 4 < rows.length; i++) {
            // 16 ms, a 60 Hz frame, is four steps.
            for (const k of ["arrow", "mirror"]) steepest = Math.max(steepest, Math.abs(rows[i + 4][k] - rows[i][k]));
            // One at a time: whichever is showing, the other is out.
            expect(Math.min(rows[i].arrow, rows[i].mirror)).toBeLessThan(0.05);
        }
        expect(steepest).toBeLessThanOrEqual(0.2);
    }
});

test("a press undone mid-way turns the arrow back from where it stands", async ({ page }) => {
    await openSpring(page);
    // Undone 60 ms in: the arrow is part-way out, its mirror not yet in.
    const { rows, atUndo, pressed } = await swap(page, 60);
    expect(pressed).toBe("false");
    expect(atUndo.arrow).toBeGreaterThan(0.05);
    expect(atUndo.arrow).toBeLessThan(0.95);
    // It turns from where it stood, and rises at once: a 60 Hz frame later
    // it stands higher.
    expect(rows[0].arrow).toBeGreaterThan(atUndo.arrow - 0.02);
    expect(rows[4].arrow).toBeGreaterThan(rows[0].arrow + 0.05);
    for (let i = 1; i < rows.length; i++) {
        expect(rows[i].arrow).toBeGreaterThanOrEqual(rows[i - 1].arrow - 1e-3);
        expect(rows[i].mirror).toBeLessThanOrEqual(atUndo.mirror + 1e-3);
    }
    expect(rows.at(-1).arrow).toBe(1);
    expect(rows.at(-1).mirror).toBe(0);
});

for (const motion of ["reduce", "no-preference"]) {
    test.describe(`the ink, ${motion === "reduce" ? "reduced" : "normal"} motion`, () => {
        test.use({ contextOptions: { reducedMotion: motion } });

        test("a press fades the disc's ink to its pressed colour, and back", async ({ page }) => {
            await page.goto(springUrl());
            await page.locator(DISC).first().waitFor({ state: "visible", timeout: 20_000 });
            await page.waitForTimeout(800);
            for (const want of ["true", "false"]) {
                const { rows, inkBefore, inkAfter, pressed } = await swap(page);
                expect(pressed).toBe(want);
                // Within one step of 8-bit rounding (the fade is drawn in oklab).
                const same = (a, b) => a.every((v, i) => Math.abs(v - b[i]) <= 1);
                expect(same(inkAfter, inkBefore)).toBe(false);
                // It starts from the ink it had, ends at the new one, and
                // passes through the colours between.
                expect(rows[0].ink).toEqual(inkBefore);
                expect(same(rows.at(-1).ink, inkAfter)).toBe(true);
                const between = new Set(
                    rows.filter((r) => !same(r.ink, inkBefore) && !same(r.ink, inkAfter)).map((r) => r.ink.join()),
                );
                expect(between.size).toBeGreaterThanOrEqual(5);
            }
        });
    });
}
