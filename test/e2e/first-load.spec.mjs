/**
 * What the first page costs before it can be used, held by counts: the bytes
 * its head asks for, what is written into its stylesheet, how its mount is cut,
 * and how far the stage moves once it has been painted.
 *
 * Local: serves dist/gh-pages (build it first: npm run gh-pages).
 * KF_GESTURE_BASE=https://keyframes.babb.dev runs it against a deploy.
 */
import { test, expect } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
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
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true };

test("the head asks for no more than 440 KB, compressed, and for everything the mount waits for", async ({ request }) => {
    const html = await (await request.get(at("/").split("#")[0])).text();
    const files = [...new Set([...html.matchAll(/<(?:link|script)[^>]*?(?:href|src)="\.\/(assets\/[^"]+)"/g)].map((m) => m[1]))];
    let total = 0;
    for (const file of files) {
        const body = await (await request.get(`${base}/${file}`)).body();
        total += file.endsWith(".woff2") ? body.length : zlib.brotliCompressSync(body).length;
    }
    // 511 KB with the engine's chunk, which the head did not name, before the
    // faces were files and the controls pane a chunk of its own.
    expect(total).toBeLessThan(440_000);
    expect(files.filter((f) => f.endsWith(".woff2"))).toHaveLength(3);
    // Not one discovery after another: the engine's chunk is among them.
    expect(files.some((f) => /\/public-[^/]*\.js$/.test(f))).toBe(true);
});

test.describe("a phone", () => {
    test.use(PHONE);

    test("no face is written into the stylesheet, and the first paint's faces are here", async ({ page }) => {
        await page.goto(at("/cube"));
        await page.waitForSelector(".cube");
        await page.evaluate(() => document.fonts.ready);
        const r = await page.evaluate(() => {
            const faces = [];
            const walk = (list) => {
                for (const rule of list) {
                    if (rule instanceof CSSFontFaceRule) faces.push(rule.style.getPropertyValue("src"));
                    if (rule.cssRules) walk(rule.cssRules);
                }
            };
            for (const sheet of document.styleSheets) walk(sheet.cssRules);
            return {
                inlined: faces.filter((src) => src.includes("data:")).length,
                faces: faces.length,
                body: document.fonts.check('1rem "Plus Jakarta Sans"'),
                // What the bar's labels are set in, by the browser's own account.
                loaded: [...document.fonts].filter((f) => f.status === "loaded").map((f) => f.family.replace(/"/g, "")),
            };
        });
        expect(r.faces).toBeGreaterThan(6);
        expect(r.inlined).toBe(0);
        expect(r.body).toBe(true);
        expect(r.loaded).toContain("Plus Jakarta Sans");
    });

    test("the app is never mounted ahead of its stylesheet", async ({ page }) => {
        await page.route(/\/assets\/index-[^/]*\.css$/, async (route) => {
            await new Promise((r) => setTimeout(r, 1500));
            await route.continue();
        });
        await page.addInitScript(() => {
            const watch = () => {
                const host = document.getElementById("app");
                if (!host) return requestAnimationFrame(watch);
                new MutationObserver((_, mo) => {
                    if (!host.firstElementChild) return;
                    mo.disconnect();
                    window.__position = getComputedStyle(document.querySelector("[data-dock-tether=bottom]")).position;
                }).observe(host, { childList: true });
            };
            watch();
        });
        await page.goto(at("/easing"), { waitUntil: "commit" });
        await page.waitForSelector(".tile-ball");
        expect(await page.evaluate(() => window.__position)).toBe("fixed");
    });

    test("the pane is set in the site's own face, on a first visit and on the next", async ({ page, context }) => {
        // Glass's body face is `font-display: optional`: one that is late for
        // its first use is not used on that page at all. Written into the
        // stylesheet it was late on about half the loads, and the pane was set
        // in Arial.
        for (const visit of [page, await context.newPage()]) {
            const cdp = await context.newCDPSession(visit);
            await cdp.send("DOM.enable");
            await cdp.send("CSS.enable");
            await visit.goto(at("/cube?play=0&sheet=1"));
            await visit.waitForSelector(".controls-drawer-content label");
            await visit.waitForTimeout(500);
            const { root } = await cdp.send("DOM.getDocument", { depth: -1 });
            const { nodeIds } = await cdp.send("DOM.querySelectorAll", { nodeId: root.nodeId, selector: ".controls-drawer-content label" });
            const faces = new Set();
            for (const nodeId of nodeIds) for (const f of (await cdp.send("CSS.getPlatformFontsForNode", { nodeId })).fonts) faces.add(f.familyName);
            expect([...faces]).toEqual(["Plus Jakarta Sans"]);
        }
    });

    for (const hash of ["/", "/cube", "/spring"]) {
        test(`the shell is painted before the scene is mounted: ${hash}`, async ({ page }) => {
            await page.addInitScript(() => {
                const SCENE = ".cube, .spring-rail, .scene-skeleton";
                const R = (window.__turns = { shell: null, painted: 0 });
                const watch = () => {
                    const host = document.getElementById("app");
                    if (!host) return requestAnimationFrame(watch);
                    new MutationObserver((_, mo) => {
                        if (!host.firstElementChild) return;
                        mo.disconnect();
                        R.shell = { dock: !!document.querySelector(".glass-dock"), scene: !!document.querySelector(SCENE) };
                    }).observe(host, { childList: true });
                };
                watch();
            });
            await page.goto(at(hash));
            await page.waitForSelector(hash === "/spring" ? ".spring-rail" : ".cube");
            expect(await page.evaluate(() => window.__turns.shell)).toEqual({ dock: true, scene: false });
        });
    }

    test("the controls pane is not in Home's load, and a scene has it once it is painted", async ({ page }) => {
        const asked = [];
        page.on("request", (r) => asked.push(r.url()));
        const pane = () => asked.filter((u) => /\/ControlsPaneWrapper-[^/]*\.js$/.test(u)).length;
        await page.addInitScript(() => {
            // Home fetches the scenes' chunks once it is idle; not part of its load.
            window.requestIdleCallback = () => 0;
        });
        await page.goto(at("/"));
        await page.waitForSelector(".cube");
        await page.waitForTimeout(500);
        expect(pane()).toBe(0);
        await page.goto(at("/spring"));
        await page.reload();
        await page.waitForSelector("[data-controls-seat]");
        await expect.poll(pane).toBeGreaterThan(0);
        await page.locator("[data-controls-seat]").tap();
        await expect(page.locator(".controls-drawer-content .controls-surface")).toBeVisible();
    });
});

for (const [name, hash] of [
    ["the sheet open on the cube", "/cube?sheet=1"],
    ["the sheet open on Spring", "/spring?sheet=1"],
]) {
    test.describe(name, () => {
        test.use(PHONE);
        test("nothing painted moves as the page loads", async ({ page, context }) => {
            // A phone's processor: on a fast one the late room arrived before
            // the first paint, and nothing was seen to move.
            const cdp = await context.newCDPSession(page);
            await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
            await page.addInitScript(() => {
                window.__shift = 0;
                new PerformanceObserver((list) => {
                    for (const e of list.getEntries()) if (!e.hadRecentInput) window.__shift += e.value;
                }).observe({ type: "layout-shift", buffered: true });
            });
            await page.goto(at(hash));
            await page.waitForSelector(".controls-drawer-content .controls-surface");
            await page.waitForTimeout(1500);
            // 0.62 on the cube and 0.16 on Spring while the stage made room late.
            expect(await page.evaluate(() => window.__shift)).toBeLessThan(0.01);
            // And the sheet did open where the address says so.
            expect(page.url()).toContain("sheet=1");
        });
    });
}
