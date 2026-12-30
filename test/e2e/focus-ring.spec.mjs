/**
 * Every bespoke host that takes keyboard focus wears glass's own ring: a solid
 * 2 px outline in the ring colour. The square's hairline is the box's edge at
 * rest (it touches the fill) and gives way to the ring on focus.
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

test.use({ viewport: { width: 1440, height: 900 } });

const at = (hash) => (REMOTE ? `${base}/#${hash}` : `${base}/index.html#${hash}`);

/** The host's outline as drawn, and the ring colour resolved on the host. */
const outline = (host) =>
    host.evaluate((el) => {
        const cs = getComputedStyle(el);
        const probe = document.createElement("span");
        probe.style.color = "var(--focus-ring-color)";
        el.parentElement.appendChild(probe);
        const ring = getComputedStyle(probe).color;
        probe.remove();
        return {
            style: cs.outlineStyle,
            width: cs.outlineWidth,
            offset: cs.outlineOffset,
            isRing: cs.outlineColor === ring,
        };
    });

for (const [hash, selector] of [
    ["/", ".hero-press"],
    ["/square", ".demo-box"],
    ["/amiga", ".amiga-canvas"],
    ["/spring", ".spring-rail"],
    ["/spring", ".param-term"],
    ["/spring?pane=timeline", ".timeline-stop"],
]) {
    test(`${hash} ${selector}: keyboard focus draws glass's ring`, async ({ page }) => {
        await page.goto(at(hash), { waitUntil: "load" });
        const host = page.locator(selector).first();
        await host.waitFor({ state: "visible" });
        // A key first, so the focus that follows is the keyboard's.
        await page.keyboard.press("Tab");
        await host.focus();
        await expect
            .poll(() => outline(host))
            .toEqual({ style: "solid", width: "2px", offset: "2px", isRing: true });
    });
}

test("the square's hairline at rest touches its fill", async ({ page }) => {
    await page.goto(at("/square"), { waitUntil: "load" });
    const box = page.locator(".demo-box");
    await box.waitFor({ state: "visible" });
    expect(await outline(box)).toMatchObject({ style: "solid", width: "1px", offset: "0px" });
});
