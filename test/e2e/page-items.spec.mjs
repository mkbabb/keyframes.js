/**
 * The page items of FIFTY-FOURTH and FIFTY-FIFTH (owner, 23 Nov 2026), held in
 * a real browser:
 *
 * - The code editor draws no light rules over and under the code while it is
 *   being edited ("remove the top and bottom white bars ehre"): the well wears
 *   no outline when its text has focus, at 1440x900 and 390x844.
 * - The easing picker is wider and searchable ("this should be wider and
 *   searchable, too. On desktop and mobile."): at the desk it holds four tiles
 *   a row at 640 px or more; a phone's spans the screen less its gutters; its
 *   search field filters the tiles; on a touch screen the opening focus is not
 *   in the field.
 * - A hover on an easing card moves its ball when the scene is not playing
 *   ("hovering, even when not playing, should move the ball").
 * - The Easing editor is larger ("larger editor"): at 1440x900 its plot is
 *   290 px or more, at 1366x768 200 px or more, at 1280x800 and 1024x768
 *   165 px or more, and the pane does not scroll.
 * - Emptying the picker's search field neither shrinks nor moves its popover
 *   (1440x900 and 844x390); after a hand scroll the list comes back to the
 *   row the reader was at and stays (1440x900 and 390x844).
 * - A family pick glides the picker's plate to its new height, never a step
 *   (1440x900 and 390x844).
 *
 * Chromium. Local: serves dist/gh-pages (build it first: npm run gh-pages).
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
const DESK = { viewport: { width: 1440, height: 900 } };
const PHONE = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true };

const load = async (page, hash, selector = ".scene-host") => {
    await page.goto(at(hash));
    await page.waitForSelector(selector, { timeout: 30_000 });
    await page.waitForTimeout(2000);
};

test.describe("the code editor: no rules over and under the code while editing", () => {
    for (const [name, opts, hash] of [
        ["1440x900", DESK, "/cube?pane=keyframes"],
        ["390x844", PHONE, "/cube?pane=keyframes&sheet=1"],
    ]) {
        test(`${name}: the well wears no outline while its text has focus`, async ({ browser }) => {
            const ctx = await browser.newContext(opts);
            try {
                const page = await ctx.newPage();
                await load(page, hash, ".code-well .view-line");
                await page.waitForTimeout(1500);
                const line = page.locator(".code-well .view-line").nth(2);
                if (opts.hasTouch) await line.tap();
                else await line.click();
                await page.waitForTimeout(400);
                const state = await page.evaluate(() => {
                    const well = document.querySelector(".code-well");
                    const cs = getComputedStyle(well);
                    return {
                        focusedInside: well.contains(document.activeElement),
                        outline: cs.outlineStyle,
                        width: parseFloat(cs.outlineWidth) || 0,
                    };
                });
                expect(state.focusedInside, "the code has focus").toBe(true);
                expect(state.outline === "none" || state.width === 0, `outline ${state.outline} ${state.width}px`).toBe(true);
            } finally {
                await ctx.close();
            }
        });
    }
});

/** Open the easing picker from the cube's Rotations card. */
const openPicker = async (page, touch) => {
    await load(page, touch ? "/cube?sheet=1" : "/cube");
    const trigger = page.getByRole("button", { name: /^easing\b/i }).first();
    await trigger.scrollIntoViewIfNeeded();
    if (touch) await trigger.tap();
    else await trigger.click();
    await page.waitForSelector('[role="dialog"][aria-label="Easing curves"] .specimen-tile', { timeout: 10_000 });
    await page.waitForTimeout(600);
    return page.locator('[role="dialog"][aria-label="Easing curves"]');
};

/** The tiles of the first row: how many share the first tile's top. */
const firstRowCount = (dialog) =>
    dialog.evaluate((el) => {
        const tops = [...el.querySelectorAll(".specimen-tile")].map((t) => Math.round(t.getBoundingClientRect().top));
        return tops.filter((t) => t === tops[0]).length;
    });

/** Every frame of the open picker for `ms`: its box, the drawer's scroll and
 *  the grid's opacity. */
const filmPicker = (page, ms) =>
    page.evaluate(
        (ms) =>
            new Promise((resolve) => {
                const d = document.querySelector('[role="dialog"][aria-label="Easing curves"]');
                const out = [];
                const t0 = performance.now();
                const tick = () => {
                    const r = d.getBoundingClientRect();
                    const drawer = d.querySelector(".specimen-drawer");
                    const group = d.querySelector(".specimen-grid-group");
                    out.push({
                        top: r.top,
                        height: r.height,
                        scroll: drawer.scrollTop,
                        ink: Number(getComputedStyle(group).opacity),
                    });
                    if (performance.now() - t0 < ms) requestAnimationFrame(tick);
                    else resolve(out);
                };
                requestAnimationFrame(tick);
            }),
        ms,
    );

/** The picker's rows: how strongly they show (1 = whole). */
const rowsInk = (dialog) =>
    dialog.locator(".specimen-grid-group").evaluate((el) => Number(getComputedStyle(el).opacity));

/** The first row of the picker's list that shows (a family heading or a
 *  curve) and how far below the list's top edge it stands. */
const firstRowShown = (dialog) =>
    dialog.evaluate((d) => {
        const drawer = d.querySelector(".specimen-drawer");
        const edge = drawer.getBoundingClientRect().top + drawer.clientTop;
        const row = [...drawer.querySelectorAll(".catalogue-family, .specimen-tile")]
            .map((el) => ({ el, r: el.getBoundingClientRect() }))
            .filter(({ r }) => r.bottom > edge + 0.5)
            .sort((a, b) => a.r.top - b.r.top)[0];
        const name = row.el.classList.contains("catalogue-family")
            ? row.el.textContent.trim()
            : row.el.querySelector(".tile-name").textContent.trim();
        return { name, at: row.r.top - edge };
    });

test.describe("the easing picker: wider and searchable", () => {
    test("1440x900: 640 px or wider, four tiles a row, and a search that filters", async ({ browser }) => {
        const ctx = await browser.newContext(DESK);
        try {
            const page = await ctx.newPage();
            const dialog = await openPicker(page, false);
            const box = await dialog.boundingBox();
            expect(box.width).toBeGreaterThanOrEqual(640);
            expect(box.x + box.width).toBeLessThanOrEqual(1440);
            expect(await firstRowCount(dialog)).toBeGreaterThanOrEqual(4);
            const search = dialog.getByRole("searchbox", { name: "Search curves" });
            await expect(search).toBeVisible();
            await search.fill("expo");
            await page.waitForTimeout(600);
            const names = await dialog.locator(".specimen-tile .tile-name").allTextContents();
            expect(names.map((n) => n.trim())).toEqual(["ease-in-expo", "ease-out-expo", "ease-in-out-expo"]);
            await search.press("Enter");
            await page.waitForTimeout(400);
            await expect(page.getByRole("button", { name: /^easing\b/i }).first()).toContainText("ease-in-expo");
        } finally {
            await ctx.close();
        }
    });

    test("390x844: the screen less its gutters; the field is there and the opening focus is not in it", async ({ browser }) => {
        const ctx = await browser.newContext(PHONE);
        try {
            const page = await ctx.newPage();
            const dialog = await openPicker(page, true);
            const box = await dialog.boundingBox();
            expect(box.width).toBeGreaterThanOrEqual(350);
            expect(box.x).toBeGreaterThanOrEqual(0);
            expect(box.x + box.width).toBeLessThanOrEqual(390);
            expect(await firstRowCount(dialog)).toBe(2);
            const search = dialog.getByRole("searchbox", { name: "Search curves" });
            await expect(search).toBeVisible();
            const focusInField = await page.evaluate(() => document.activeElement?.matches?.("input[type=search]") ?? false);
            expect(focusInField, "the keyboard does not rise on opening").toBe(false);
            const fontSize = await search.evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
            expect(fontSize).toBeGreaterThanOrEqual(16);
        } finally {
            await ctx.close();
        }
    });

    // The judge's blocker on 06449b14: emptying the field dropped the
    // popover to the old rows' height for the fade-out's length (384 → 156 px
    // at the desk; at 844x390 it fell 119 px down the screen) and jumped back
    // when the whole list landed. Every frame of the clear now keeps the box.
    for (const [name, opts] of [
        ["1440x900", DESK],
        ["844x390", { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true }],
    ]) {
        test(`${name}: emptying the search field neither shrinks nor moves the popover`, async ({ browser }) => {
            const ctx = await browser.newContext(opts);
            try {
                const page = await ctx.newPage();
                const dialog = await openPicker(page, !!opts.hasTouch);
                const search = dialog.getByRole("searchbox", { name: "Search curves" });
                if (opts.hasTouch) await search.tap();
                else await search.click();
                await search.pressSequentially("qq", { delay: 40 });
                await page.waitForTimeout(700);
                const before = await dialog.boundingBox();
                const frames = page.evaluate(
                    () =>
                        new Promise((resolve) => {
                            const d = document.querySelector('[role="dialog"][aria-label="Easing curves"]');
                            const out = [];
                            const t0 = performance.now();
                            const tick = () => {
                                const r = d.getBoundingClientRect();
                                out.push({ top: r.top, height: r.height });
                                if (performance.now() - t0 < 600) requestAnimationFrame(tick);
                                else resolve(out);
                            };
                            requestAnimationFrame(tick);
                        }),
                );
                await search.press("ControlOrMeta+A");
                await search.press("Backspace");
                const seen = await frames;
                const minHeight = Math.min(...seen.map((f) => f.height));
                const maxShift = Math.max(...seen.map((f) => Math.abs(f.top - before.y)));
                expect(minHeight, "no frame shorter than the box before the clear").toBeGreaterThanOrEqual(before.height - 1);
                expect(maxShift, "no frame moves the box").toBeLessThanOrEqual(1);
                expect(await dialog.locator(".specimen-tile").count()).toBeGreaterThan(20);
                await page.waitForTimeout(300);
                expect(await rowsInk(dialog), "the whole list shows").toBe(1);
            } finally {
                await ctx.close();
            }
        });
    }

    // The re-judge on 280f40bb: after a hand scroll, the cleared list faded
    // back in near where the reader left it, then jumped to its top in one
    // frame at 64 to 96 % opacity (the selected curve's rest, run after the
    // fade-in). On a phone the picker came back up to 104 px shorter. The
    // cleared list now returns to the row the reader was at and stays, and the
    // box keeps its height and place on every frame.
    for (const [name, opts] of [
        ["1440x900", DESK],
        ["390x844", PHONE],
    ]) {
        test(`${name}: emptying the search after a hand scroll brings the list back where it stood`, async ({ browser }) => {
            const ctx = await browser.newContext(opts);
            try {
                const page = await ctx.newPage();
                const dialog = await openPicker(page, !!opts.hasTouch);
                const list = await dialog.locator(".specimen-drawer").boundingBox();
                if (opts.hasTouch) {
                    const cdp = await ctx.newCDPSession(page);
                    await cdp.send("Input.synthesizeScrollGesture", {
                        x: Math.round(list.x + list.width / 2),
                        y: Math.round(list.y + list.height * 0.75),
                        xDistance: 0,
                        yDistance: -320,
                        speed: 800,
                        gestureSourceType: "touch",
                    });
                } else {
                    await page.mouse.move(list.x + list.width / 2, list.y + list.height / 2);
                    await page.mouse.wheel(0, 400);
                }
                await page.waitForTimeout(800);
                const scrolled = await dialog.locator(".specimen-drawer").evaluate((el) => el.scrollTop);
                expect(scrolled, "the list was scrolled by hand").toBeGreaterThan(100);
                const place = await firstRowShown(dialog);
                const box = await dialog.boundingBox();
                const search = dialog.getByRole("searchbox", { name: "Search curves" });
                if (opts.hasTouch) await search.tap();
                else await search.click();
                await search.pressSequentially("qq", { delay: 40 });
                await page.waitForTimeout(700);
                const frames = filmPicker(page, 900);
                await search.press("ControlOrMeta+A");
                await search.press("Backspace");
                const seen = await frames;
                await page.waitForTimeout(300);
                seen.forEach((f, i) => {
                    expect(Math.abs(f.height - box.height), `frame ${i}: the box keeps its height`).toBeLessThanOrEqual(1);
                    expect(Math.abs(f.top - box.y), `frame ${i}: the box keeps its place`).toBeLessThanOrEqual(1);
                    const prev = seen[i - 1];
                    if (prev && Math.min(prev.ink, f.ink) > 0.05)
                        expect(Math.abs(f.scroll - prev.scroll), `frame ${i}: the list in view does not jump`).toBeLessThanOrEqual(1);
                });
                const back = await firstRowShown(dialog);
                expect(back.name, "the row the reader was at").toBe(place.name);
                expect(Math.abs(back.at - place.at), "and where it stood").toBeLessThanOrEqual(1);
                expect(await rowsInk(dialog), "the list shows").toBe(1);
            } finally {
                await ctx.close();
            }
        });
    }

    // The re-judge on 280f40bb: a family pick at the desk dropped the plate
    // 132 to 155 px in one frame (Sine to Steps), and the way back to All grew
    // it 78 px in one, at the desk and on a phone alike. The plate now glides
    // to its new height: no frame lands more than two fifths of the travel, the
    // glide takes five frames or more, and no frame passes either rest
    // (motion canon, P0a).
    for (const [name, opts] of [
        ["1440x900", DESK],
        ["390x844", PHONE],
    ]) {
        test(`${name}: a family pick glides the plate to its new height`, async ({ browser }) => {
            const ctx = await browser.newContext(opts);
            try {
                const page = await ctx.newPage();
                const touch = !!opts.hasTouch;
                const dialog = await openPicker(page, touch);
                const filter = dialog.getByRole("combobox", { name: "Filter curves by family" });
                for (const family of ["Sine", "All", "Steps", "All"]) {
                    if (touch) await filter.tap();
                    else await filter.click();
                    const option = page.getByRole("option", { name: family, exact: true });
                    await option.waitFor();
                    await page.waitForTimeout(400);
                    const frames = filmPicker(page, 1100);
                    if (touch) await option.tap();
                    else await option.click();
                    const seen = await frames;
                    await page.waitForTimeout(300);
                    expect(await rowsInk(dialog), `${family}: its rows show`).toBe(1);
                    for (const key of ["height", "top"]) {
                        const from = seen[0][key];
                        const to = seen.at(-1)[key];
                        const travel = Math.abs(to - from);
                        const values = seen.map((f) => f[key]);
                        const steps = seen.slice(1).map((f, i) => Math.abs(f[key] - seen[i][key]));
                        const what = `${family}: the plate's ${key} ${Math.round(from)} → ${Math.round(to)}`;
                        expect(Math.min(...values), `${what}, no frame below both rests`).toBeGreaterThanOrEqual(Math.min(from, to) - 1);
                        expect(Math.max(...values), `${what}, no frame past both rests`).toBeLessThanOrEqual(Math.max(from, to) + 1);
                        if (travel <= 4) continue;
                        expect(Math.max(...steps), `${what}, no frame lands two fifths of it`).toBeLessThanOrEqual(travel * 0.4);
                        expect(steps.filter((s) => s > 0.5).length, `${what}, over five frames or more`).toBeGreaterThanOrEqual(5);
                    }
                }
            } finally {
                await ctx.close();
            }
        });
    }

    for (const [w, h] of [
        [844, 390],
        [932, 430],
    ]) {
        test(`${w}x${h}: the whole picker is on the screen beside the sheet, its field in reach, a whole row of curves shown`, async ({ browser }) => {
            const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: true, isMobile: true });
            try {
                const page = await ctx.newPage();
                const dialog = await openPicker(page, true);
                const box = await dialog.boundingBox();
                expect(box.y, "its top on the screen").toBeGreaterThanOrEqual(0);
                expect(box.y + box.height).toBeLessThanOrEqual(h);
                expect(box.x).toBeGreaterThanOrEqual(0);
                const field = await dialog.getByRole("searchbox", { name: "Search curves" }).boundingBox();
                expect(field, "a search field").not.toBeNull();
                expect(field.y).toBeGreaterThanOrEqual(0);
                // Beside the sheet, over the stage: it covers neither the
                // trigger nor the sheet's column.
                const trigger = await page.getByRole("button", { name: /^easing\b/i }).first().boundingBox();
                expect(box.x + box.width, "left of its trigger").toBeLessThanOrEqual(trigger.x);
                // At least one whole row of curves is in view inside it.
                const whole = await dialog.evaluate((el) => {
                    const scroller = el.getBoundingClientRect();
                    return [...el.querySelectorAll(".specimen-tile")].filter((t) => {
                        const r = t.getBoundingClientRect();
                        return r.top >= scroller.top - 0.5 && r.bottom <= scroller.bottom + 0.5;
                    }).length;
                });
                expect(whole, "whole tiles in view").toBeGreaterThanOrEqual(2);
            } finally {
                await ctx.close();
            }
        });
    }
});

test.describe("the easing cards: a hover moves the ball when the scene is not playing", () => {
    test("1440x900, paused at its start: hovering a card carries its ball along the curve", async ({ browser }) => {
        const ctx = await browser.newContext(DESK);
        try {
            const page = await ctx.newPage();
            await load(page, "/easing", ".specimen-tile .tile-carriage");
            const tile = page.locator('.specimen-tile:not([data-state="on"])').nth(1);
            const carriage = tile.locator(".tile-carriage");
            const x = () =>
                carriage.evaluate((el) => {
                    const m = /translate\(([-\d.]+)%/.exec(el.style.transform);
                    return m ? Number(m[1]) : 0;
                });
            const before = await x();
            await tile.hover();
            await page.waitForTimeout(350);
            const during = await x();
            await page.waitForTimeout(1200);
            const end = await x();
            expect(during, "the ball has left where it stood").toBeGreaterThan(before + 5);
            expect(end).toBeGreaterThan(95);
        } finally {
            await ctx.close();
        }
    });
});

// The judge on 06449b14: on 768 to 800 px laptops the curve gained 6 to 15 px
// while the frame stood 52 to 118 px empty under the ribbon. The plot takes
// that room there too, and the pane still does not scroll.
test.describe("the Easing editor: larger, and the pane does not scroll", () => {
    for (const [w, h, floor] of [
        [1440, 900, 290],
        [1280, 800, 165],
        [1366, 768, 200],
        [1024, 768, 165],
    ]) {
        test(`${w}x${h}`, async ({ browser }) => {
            const ctx = await browser.newContext({ viewport: { width: w, height: h } });
            try {
                const page = await ctx.newPage();
                await load(page, "/easing", '[data-slot="easing-curve"]');
                const m = await page.evaluate(() => {
                    const plot = document.querySelector('[data-slot="easing-curve"]').getBoundingClientRect();
                    const port = document.querySelector(".controls-surface");
                    return { plot: plot.width, scroll: port.scrollHeight - port.clientHeight };
                });
                expect(m.plot).toBeGreaterThanOrEqual(floor);
                expect(m.scroll, "the pane holds its rows without scrolling").toBeLessThanOrEqual(1);
            } finally {
                await ctx.close();
            }
        });
    }
});

/** Open the Spring sheet's Peak overshoot chart on a touch screen, in view. */
const openChart = async (page) => {
    await load(page, "/spring?sheet=1", ".scene-host");
    let chart = page.locator("[data-overshoot-chart]").first();
    if (!(await chart.isVisible().catch(() => false))) {
        const title = page.locator("[data-figure-title]").first();
        await title.scrollIntoViewIfNeeded();
        await title.tap();
        await page.waitForTimeout(900);
        chart = page.locator("[data-overshoot-chart]").first();
    }
    await chart.scrollIntoViewIfNeeded();
    await page.waitForTimeout(600);
    return chart;
};

// The judge on 06449b14, FIFTY-FOURTH H on a phone: the preset names crowded
// at the chart's foot ("smooth" and "gentle" 4 to 7 px apart, read as one
// phrase), and a vertical swipe over the chart wrote the damping before the
// browser took the scroll.
test.describe("the Peak overshoot chart on a touch screen", () => {
    for (const [name, viewport] of [
        ["390x844", { width: 390, height: 844 }],
        ["844x390", { width: 844, height: 390 }],
    ]) {
        test(`${name}: the names it shows stand apart`, async ({ browser }) => {
            const ctx = await browser.newContext({ viewport, hasTouch: true, isMobile: true });
            try {
                const page = await ctx.newPage();
                const chart = await openChart(page);
                const names = await chart.evaluate((el) =>
                    [...el.querySelectorAll(".spring-heatmap-pip > span")]
                        .map((s) => ({ s, b: s.getBoundingClientRect() }))
                        .filter(({ s, b }) => b.width > 0 && getComputedStyle(s).display !== "none")
                        .map(({ s, b }) => ({ t: s.textContent.trim(), l: b.left, r: b.right, top: b.top, bot: b.bottom })),
                );
                expect(names.length, "the current preset keeps its name").toBeGreaterThanOrEqual(1);
                for (const a of names)
                    for (const b of names) {
                        if (a === b || a.l > b.l) continue;
                        const sameLine = Math.min(a.bot, b.bot) - Math.max(a.top, b.top) > -4;
                        if (sameLine) expect(b.l - a.r, `${a.t} | ${b.t}`).toBeGreaterThanOrEqual(12);
                    }
            } finally {
                await ctx.close();
            }
        });
    }

    test("390x844: a vertical swipe over the chart scrolls and leaves the damping; a tap sets it", async ({ browser }) => {
        const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
        try {
            const page = await ctx.newPage();
            const chart = await openChart(page);
            await chart.evaluate((el) => el.focus());
            await page.keyboard.press("End");
            await page.waitForTimeout(400);
            const z = () => chart.evaluate((el) => Number(el.getAttribute("aria-valuenow")));
            expect(await z()).toBe(1.5);
            const box = await chart.boundingBox();
            const cdp = await ctx.newCDPSession(page);
            await cdp.send("Input.synthesizeScrollGesture", {
                x: Math.round(box.x + box.width * 0.3),
                y: Math.round(box.y + box.height * 0.6),
                xDistance: 0,
                yDistance: -120,
                speed: 600,
                gestureSourceType: "touch",
            });
            await page.waitForTimeout(500);
            expect(await z(), "the swipe leaves the damping").toBe(1.5);
            await chart.scrollIntoViewIfNeeded();
            const at = await chart.boundingBox();
            await page.touchscreen.tap(at.x + at.width * 0.3, at.y + at.height * 0.6);
            await page.waitForTimeout(400);
            expect(await z(), "a tap sets it").toBeLessThan(1);
        } finally {
            await ctx.close();
        }
    });
});
