/**
 * Under reduced motion a page change is one cross-fade in place, and what the
 * two pages share holds its own colour all the way through it: the two
 * pictures are added, so their strengths always sum to one. (A second fade of
 * the site's own over glass's drew a shared mid grey, 128, as bright as 170.)
 *
 * The transition's animations are held as they start and sought through their
 * course, so the reading does not depend on how fast a loaded machine paints.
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

/** From document start: the first page transition is held and read. */
const READ = () => {
    window.__swap = null;
    const start = document.startViewTransition;
    document.startViewTransition = function (...args) {
        const vt = start.apply(document, args);
        const types = [...(vt.types ?? [])];
        if (types.includes("kf-page") && !window.__swap) {
            window.__swap = vt.ready.then(async () => {
                // A frame, so that anything the site starts on `ready` runs too.
                await new Promise((r) => requestAnimationFrame(r));
                const root = document.documentElement;
                const anims = document.getAnimations().filter((a) => a.effect?.pseudoElement?.startsWith("::view-transition"));
                for (const a of anims) a.pause();
                const end = Math.max(0, ...anims.map((a) => Number(a.effect.getComputedTiming().endTime)));
                const picture = (k) => {
                    const cs = getComputedStyle(root, `::view-transition-${k}(root)`);
                    return { o: Number(cs.opacity), blend: cs.mixBlendMode };
                };
                const frames = [];
                for (let i = 0; i <= 10; i++) {
                    for (const a of anims) a.currentTime = (end * i) / 10;
                    const was = picture("old");
                    const now = picture("new");
                    // A shared mid grey, composited as the platform does: the
                    // new picture over the old one.
                    const shared = now.blend === "plus-lighter" ? 128 * (was.o + now.o) : 128 * (now.o + was.o * (1 - now.o));
                    frames.push({ i, was: was.o, now: now.o, shared: Math.round(shared) });
                }
                for (const a of anims) a.play();
                return { end, frames, types };
            });
        }
        return vt;
    };
};

for (const cell of [
    { name: "desk 1440", use: { viewport: { width: 1440, height: 900 } } },
    { name: "phone 390", use: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true } },
]) {
    test.describe(cell.name, () => {
        test.use({ ...cell.use, contextOptions: { reducedMotion: "reduce" } });
        test("Home to the cube: one fade, the shared page holding its colour", async ({ page, context }) => {
            await context.addInitScript(READ);
            await page.goto(at("/"));
            await page.locator('[aria-label="Play animation"]').first().click({ timeout: 20_000 });
            await page.waitForFunction(() => window.__swap !== null, null, { timeout: 20_000 });
            const { end, frames, types } = await page.evaluate(() => window.__swap);
            expect(types).toEqual(["kf-page"]);
            // A fade, never a cut: 100 to 200 ms, through the strengths between.
            expect(end).toBeGreaterThanOrEqual(100);
            expect(end).toBeLessThanOrEqual(200);
            expect(frames[0].now).toBeLessThan(0.05);
            expect(frames.at(-1).now).toBeGreaterThan(0.95);
            expect(frames.filter((f) => f.now > 0.1 && f.now < 0.9).length).toBeGreaterThanOrEqual(5);
            for (const f of frames) expect(Math.abs(f.shared - 128), JSON.stringify(f)).toBeLessThanOrEqual(3);
        });
    });
}
