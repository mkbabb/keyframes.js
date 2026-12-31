/**
 * The scrub while the die plays, on a phone. The clock moves the fill every
 * frame at the price of the frame's own style pass, never of forced passes on
 * top of it (glass's Slider forces three or four for each value written to its
 * model); paused, the fill, the handle and the accessible value agree.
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

/** More than a playing frame of the die restyles: the die's own parts, the fill, the handle and the marks drawn in them. */
const RESTYLED = 25;

/** The scrub as drawn: where the handle's centre stands along the band (0 to 1), and the value it speaks. */
const READ = () => {
    const thumb = document.querySelector('[role="slider"][aria-label="Time"]');
    const root = thumb.closest(".glass-slider");
    const b = root.getBoundingClientRect();
    const t = thumb.getBoundingClientRect();
    return { drawn: (t.x - b.x) / (b.width - t.width), said: Number(thumb.getAttribute("aria-valuenow")) };
};

/** The die turning and its clock under way. */
async function playing(page) {
    await page.goto(at("/cube"));
    await page.waitForFunction((read) => {
        const thumb = document.querySelector('[role="slider"][aria-label="Time"]');
        return thumb && new Function(`return (${read})()`)().drawn > 0.02;
    }, READ.toString(), { timeout: 30_000 });
    await page.waitForTimeout(1000);
}

test.use({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });

test("playing, the clock costs the scrub no style pass of its own", async ({ page }) => {
    await playing(page);
    const cdp = await page.context().newCDPSession(page);
    await cdp.send("Performance.enable");
    const passes = async () => (await cdp.send("Performance.getMetrics")).metrics.find((m) => m.name === "RecalcStyleCount").value;
    const from = await passes();
    const frames = await page.evaluate(
        () =>
            new Promise((done) => {
                let n = 0;
                const tick = () => (++n < 180 ? requestAnimationFrame(tick) : done(n));
                requestAnimationFrame(tick);
            }),
    );
    // One pass a frame, and room for the second's one write to the model.
    expect(((await passes()) - from) / frames).toBeLessThan(1.25);
});

test("playing, a frame restyles what the clock moves, not all that stands inside the scrub", async ({ page }) => {
    await playing(page);
    const cdp = await page.context().newCDPSession(page);
    const seen = [];
    cdp.on("Tracing.dataCollected", ({ value }) => seen.push(...value));
    await cdp.send("Tracing.start", { traceConfig: { includedCategories: ["devtools.timeline"] }, transferMode: "ReportEvents" });
    await page.waitForTimeout(2000);
    const done = new Promise((r) => cdp.once("Tracing.tracingComplete", r));
    await cdp.send("Tracing.end");
    await done;
    const restyled = seen.filter((e) => e.name === "UpdateLayoutTree" && e.args?.elementCount > 0).map((e) => e.args.elementCount);
    restyled.sort((a, b) => a - b);
    expect(restyled.length).toBeGreaterThan(60);
    expect(restyled[restyled.length >> 1], "elements restyled in the middle frame").toBeLessThan(RESTYLED);
});

test("playing, the fill moves on; paused, the fill and the spoken value agree", async ({ page }) => {
    await playing(page);
    const seen = await page.evaluate(
        (read) =>
            new Promise((done) => {
                const fn = new Function(`return (${read})()`);
                const out = [];
                const tick = () => (out.push(fn().drawn), out.length < 60 ? requestAnimationFrame(tick) : done(out));
                requestAnimationFrame(tick);
            }),
        READ.toString(),
    );
    // Forward in nearly every frame (a loop's wrap goes back once), never in leaps.
    const steps = seen.slice(1).map((v, i) => v - seen[i]).filter((d) => d > -0.5);
    expect(steps.filter((d) => d > 0).length).toBeGreaterThanOrEqual(50);
    await page.locator('button[aria-label*="ause"]').first().tap();
    await page.waitForTimeout(600);
    const rest = await page.evaluate(READ);
    expect(Math.abs(rest.drawn - rest.said)).toBeLessThan(0.01);
});
