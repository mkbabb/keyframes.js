/**
 * The chevron of a disclosure row (the Spring page's "Peak overshoot" row,
 * `.disclosure-chevron`), opened and closed by a press.
 *
 * - Normal motion: the chevron turns its quarter through the angles between,
 *   and its turned face stays out.
 * - Reduced motion: it does not turn. Its rest face (right) and its turned
 *   face (down) cross-fade, as glass's own disclosure chevrons do: no 60th of
 *   a second carries more than two fifths of either face's light, and neither
 *   changes between two frames.
 *
 * Each press is read from the moment it lands: the chevron's running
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

const TRIGGER = "[data-figure-title]";

/**
 * Press the row's trigger and read the chevron over the next 300 ms, in 4 ms
 * steps, by pausing its transitions the moment the press lands and seeking
 * them: each face's opacity and the chevron's turn (degrees).
 */
const press = (page) =>
    page.evaluate(async (sel) => {
        const btn = document.querySelector(sel);
        const chevron = btn.querySelector(".disclosure-chevron");
        const rest = chevron.querySelector('[data-face="rest"]');
        const turned = chevron.querySelector('[data-face="turned"]');
        const o = (e) => +getComputedStyle(e).opacity;
        const turn = () => {
            const m = getComputedStyle(chevron).transform;
            if (!m || m === "none") return 0;
            const [a, b] = m.slice(m.indexOf("(") + 1, -1).split(",").map(Number);
            return +((Math.atan2(b, a) * 180) / Math.PI).toFixed(2);
        };
        const state = () => btn.getAttribute("data-state");
        const was = state();
        btn.click();
        for (let i = 0; i < 50 && state() === was; i++) await Promise.resolve();
        if (state() === was) throw new Error("the press did not land before the next frame");
        const anims = chevron.getAnimations({ subtree: true });
        for (const a of anims) a.pause();
        const start = anims.map((a) => a.currentTime ?? 0);
        const rows = [];
        for (let t = 0; t <= 300; t += 4) {
            anims.forEach((a, i) => (a.currentTime = start[i] + t));
            rows.push({ t, rest: o(rest), turned: o(turned), turn: turn() });
        }
        for (const a of chevron.getAnimations({ subtree: true })) a.finish();
        return { rows, state: state() };
    }, TRIGGER);

/** The Spring page at a desk, the Peak overshoot row closed and in view. */
async function openRow(page, reduced) {
    await page.goto(springUrl());
    const trigger = page.locator(TRIGGER).first();
    await trigger.waitFor({ state: "visible", timeout: 20_000 });
    expect(await page.evaluate(() => matchMedia("(prefers-reduced-motion: reduce)").matches)).toBe(reduced);
    await page.waitForTimeout(800);
    // The fit rule may open the figure on a tall rail: start from closed.
    if ((await trigger.getAttribute("data-state")) === "open") {
        await trigger.click();
        await page.waitForTimeout(600);
    }
    await trigger.scrollIntoViewIfNeeded();
}

/** The largest change of either face over 16 ms (four steps), a 60 Hz frame. */
const steepest = (rows) => {
    let s = 0;
    for (let i = 0; i + 4 < rows.length; i++) {
        for (const k of ["rest", "turned"]) s = Math.max(s, Math.abs(rows[i + 4][k] - rows[i][k]));
    }
    return s;
};

test.use({ viewport: { width: 1440, height: 900 } });

test.describe("reduced motion", () => {
    // `reducedMotion` is a context option, not a test option of its own.
    test.use({ contextOptions: { reducedMotion: "reduce" } });

    test("the chevron's faces cross-fade and it does not turn", async ({ page }) => {
        await openRow(page, true);
        for (const want of ["open", "closed"]) {
            const { rows, state } = await press(page);
            expect(state).toBe(want);
            const leaving = want === "open" ? "rest" : "turned";
            const arriving = want === "open" ? "turned" : "rest";
            expect(rows[0][leaving]).toBeGreaterThan(0.95);
            expect(rows[0][arriving]).toBeLessThan(0.05);
            expect(rows.at(-1)[leaving]).toBe(0);
            expect(rows.at(-1)[arriving]).toBe(1);
            // A fade: the arriving face passes through the strengths between.
            expect(rows.filter((r) => r[arriving] > 0.05 && r[arriving] < 0.95).length).toBeGreaterThanOrEqual(8);
            expect(steepest(rows)).toBeLessThanOrEqual(0.4);
            expect(rows.every((r) => Math.abs(r.turn) < 0.5)).toBe(true);
        }
    });
});

test.describe("normal motion", () => {
    test.use({ contextOptions: { reducedMotion: "no-preference" } });

    test("the chevron turns its quarter through the angles between", async ({ page }) => {
        await openRow(page, false);
        for (const want of ["open", "closed"]) {
            const { rows, state } = await press(page);
            expect(state).toBe(want);
            const [from, to] = want === "open" ? [0, 90] : [90, 0];
            expect(Math.abs(rows[0].turn - from)).toBeLessThan(1);
            expect(Math.abs(rows.at(-1).turn - to)).toBeLessThan(0.5);
            expect(rows.filter((r) => r.turn > 5 && r.turn < 85).length).toBeGreaterThanOrEqual(8);
            expect(rows.every((r) => r.rest === 1 && r.turned === 0)).toBe(true);
        }
    });
});
