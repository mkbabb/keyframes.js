/**
 * The slider is glass's, and the site paints nothing on it but its colour: the
 * elapsed fill is the motion violet at the band's full height, and the fill's
 * round end is the handle (glass draws no knob on a single value). Owner
 * 2026-11-12: "the glass-ui slider thumb should be more filled to the slider,
 * taking up the full height".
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

/** Every visible slider: its fill against its own band, and what stands at the
 *  fill's end. */
const sliders = (page) =>
    page.$$eval(".glass-slider", (els) =>
        els
            .map((s) => {
                const thumb = s.querySelector(".slider-thumb");
                const track = s.querySelector(".slider-track");
                const range = s.querySelector(".slider-range");
                if (!thumb || !track || !range) return null;
                const t = thumb.getBoundingClientRect();
                const k = track.getBoundingClientRect();
                const f = range.getBoundingClientRect();
                if (t.width === 0 || k.height === 0) return null;
                const cs = getComputedStyle(thumb);
                const probe = document.createElement("span");
                probe.style.backgroundColor = "var(--color-progress)";
                s.appendChild(probe);
                const progress = getComputedStyle(probe).backgroundColor;
                probe.style.backgroundColor = "var(--muted-medium)";
                const well = getComputedStyle(probe).backgroundColor;
                probe.remove();
                return {
                    name: thumb.getAttribute("aria-label"),
                    knob: s.querySelector(".slider-knob") !== null,
                    image: cs.backgroundImage,
                    thumbBg: cs.backgroundColor,
                    thumb: t.height,
                    track: k.height,
                    fill: f.height,
                    fillBg: getComputedStyle(range).backgroundColor,
                    progress,
                    trackBg: getComputedStyle(track).backgroundColor,
                    well,
                    // The fill's end against the end the hand takes.
                    end: Math.abs(f.right - t.right),
                };
            })
            .filter(Boolean),
    );

for (const cell of [
    { name: "desk 1440", use: { viewport: { width: 1440, height: 900 } } },
    { name: "phone 390", use: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, colorScheme: "dark" } },
]) {
    test.describe(cell.name, () => {
        test.use(cell.use);
        for (const scene of ["/easing", "/spring"]) {
            test(`${scene}: each slider's fill is the violet, the band's full height, and its round end is the handle`, async ({ page }) => {
                await page.goto(at(scene));
                await page.waitForSelector(".glass-slider .slider-thumb", { state: "attached", timeout: 20_000 });
                await page.waitForTimeout(800);
                const all = await sliders(page);
                expect(all.length).toBeGreaterThan(0);
                for (const s of all) {
                    // Nothing is drawn at the fill's end: no knob, no disc of the site's.
                    expect(s.knob, s.name).toBe(false);
                    expect(s.image, s.name).toBe("none");
                    expect(s.thumbBg, s.name).toBe("rgba(0, 0, 0, 0)");
                    // The end the hand takes and the fill stand the band's full height...
                    expect(Math.abs(s.thumb - s.track), s.name).toBeLessThan(0.75);
                    expect(Math.abs(s.fill - s.track), s.name).toBeLessThan(0.75);
                    // ...at one place, in the motion colour.
                    expect(s.end, s.name).toBeLessThan(1);
                    expect(s.progress).not.toBe("rgba(0, 0, 0, 0)");
                    expect(s.fillBg, s.name).toBe(s.progress);
                    // The empty band is the pale well, not a grey bar.
                    expect(s.trackBg, s.name).toBe(s.well);
                }
            });
        }
    });
}

test.describe("phone 390: the scrub's touch band", () => {
    test.use({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
    // On an upright phone the scrub is the bottom dock's (the pane draws none).
    test("the time scrub answers a finger over a 44 px band", async ({ page }) => {
        const scrub = '[data-dock-tether="bottom"] [role="slider"][aria-label="Time"]';
        await page.goto(at("/cube"));
        await page.waitForSelector(scrub, { state: "attached", timeout: 20_000 });
        await page.waitForTimeout(800);
        const band = await page.$eval(scrub, (el) => el.closest(".glass-slider")?.getBoundingClientRect().height ?? 0);
        expect(band).toBeGreaterThanOrEqual(44);
    });
});

/** Tap the scrub at a fraction of its band, by a real touch. */
async function tapAt(page, sel, fraction) {
    const b = await page.$eval(sel, (el) => {
        const r = el.closest(".glass-slider").getBoundingClientRect();
        return { x: r.x, y: r.y, w: r.width, h: r.height };
    });
    await page.touchscreen.tap(b.x + b.w * fraction, b.y + b.h / 2);
}

/** Pull the side sheet to its widest by its grip, as a thumb does: at its
 *  narrow rest the scrub stands under the sheet's foot. */
async function widenSheet(page) {
    const b = await page.locator(".controls-drawer-content").first().boundingBox();
    const cdp = await page.context().newCDPSession(page);
    const y = b.y + 42;
    const at = (x) => [{ x, y, id: 1 }];
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: at(b.x + 152) });
    for (let i = 1; i <= 16; i++) {
        await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: at(b.x + 152 - i * 22) });
        await page.waitForTimeout(16);
    }
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await page.waitForTimeout(900);
}

test.describe("phone: a tap seats each scrub", () => {
    for (const cell of [
        // An upright phone's scrub is the bottom dock's; a sideways one's is the pane's.
        { name: "390, the dock's", viewport: { width: 390, height: 844 }, sel: '[data-dock-tether="bottom"] [role="slider"][aria-label="Time"]' },
        { name: "844x390, the pane's", viewport: { width: 844, height: 390 }, sel: '[role="slider"][aria-label="Scrub animation timeline"]', sheet: true },
    ]) {
        test.describe(cell.name, () => {
            test.use({ viewport: cell.viewport, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
            test("a tap moves the playhead to the finger, and the fill's end goes with it", async ({ page }) => {
                await page.goto(at("/easing"));
                await page.waitForSelector(cell.sel, { state: "attached", timeout: 20_000 });
                await page.waitForTimeout(800);
                if (cell.sheet) await widenSheet(page);
                await page.$eval(cell.sel, (el) => el.scrollIntoView({ block: "center" }));
                await page.waitForTimeout(400);
                for (const fraction of [0.7, 0.3]) {
                    await tapAt(page, cell.sel, fraction);
                    await expect
                        .poll(() => page.$eval(cell.sel, (el) => Math.abs(Number(el.getAttribute("aria-valuenow")) / Number(el.getAttribute("aria-valuemax")))))
                        .toBeCloseTo(fraction, 1);
                    await expect
                        .poll(() =>
                            page.$eval(cell.sel, (el, at) => {
                                const s = el.closest(".glass-slider");
                                const b = s.querySelector(".slider-track").getBoundingClientRect();
                                const t = s.querySelector(".slider-thumb").getBoundingClientRect();
                                return Math.abs(t.x + t.width / 2 - (b.x + b.width * at));
                            }, fraction),
                        )
                        .toBeLessThan(14);
                }
            });
        });
    }
});
