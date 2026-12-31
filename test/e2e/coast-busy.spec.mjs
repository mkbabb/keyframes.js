/**
 * A thrown thing keeps moving while the page is busy: the cube's coast and the
 * dice's throw are the browser's own animations once let go, so frames that
 * show them moving still reach the screen while the page's thread is held.
 * Counted from the frames the screen was given (a screencast), as the page
 * itself can see nothing while it is held. And a hand that catches the coast
 * holds it: no later frame shows the die anywhere it was before.
 *
 * Local: serves dist/gh-pages (build it first: npm run gh-pages), or KF_DIST.
 */
import { test, expect, chromium } from "@playwright/test";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { PNG } from "pngjs";
import { serveDist } from "../../scripts/lib/demo-driver.mjs";
import { HOST_SLICE, SEQUENCE, geometry, replay, sleep } from "./cube-hand.mjs";

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const DIST = process.env.KF_DIST ?? path.join(REPO, "dist", "gh-pages");
const GPU = ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"];
/** The page's thread is held this long (ms), this long after the hand lets go. */
const HELD = 600;
const AFTER = 120;

let server = null;
let browser = null;
test.beforeAll(async () => {
    server = await serveDist(DIST);
    browser = await chromium.launch({ args: GPU });
});
test.afterAll(async () => {
    await browser?.close();
    await server?.close();
});

const open = async (extra, ready) => {
    const ctx = await browser.newContext({ viewport: { width: 500, height: 500 }, hasTouch: true });
    const page = await ctx.newPage();
    await page.goto(`${server.url}/embed/index.html#/cube?${HOST_SLICE}&transport=host${extra}`);
    await page.waitForFunction(ready, null, { timeout: 20_000 });
    await sleep(2000);
    const cdp = await ctx.newCDPSession(page);
    return { ctx, page, cdp };
};

/** Every frame the screen was given while `act` ran, with its time. */
const film = async (cdp, act) => {
    const shots = [];
    const keep = (f) => {
        shots.push({ t: f.metadata.timestamp * 1000, data: f.data });
        cdp.send("Page.screencastFrameAck", { sessionId: f.sessionId }).catch(() => {});
    };
    cdp.on("Page.screencastFrame", keep);
    await cdp.send("Page.startScreencast", { format: "png", everyNthFrame: 1 });
    try {
        await sleep(200);
        await act();
    } finally {
        await cdp.send("Page.stopScreencast");
        cdp.off("Page.screencastFrame", keep);
    }
    return shots;
};

/** How far apart two frames are: the pixels that differ. */
const apart = (a, b) => {
    const [p, q] = [a, b].map((s) => (s.px ??= PNG.sync.read(Buffer.from(s.data, "base64")).data));
    let n = 0;
    for (let i = 0; i < p.length; i += 4) if (Math.abs(p[i] - q[i]) + Math.abs(p[i + 1] - q[i + 1]) + Math.abs(p[i + 2] - q[i + 2]) > 24) n++;
    return n;
};

/** Hold the page's thread once, AFTER ms past the next pointerup. */
const holdAfterUp = (page) =>
    page.evaluate(
        ([held, after]) =>
            addEventListener(
                "pointerup",
                () =>
                    setTimeout(() => {
                        const from = Date.now();
                        while (Date.now() - from < held);
                        window.__held = [from, Date.now()];
                    }, after),
                { capture: true, once: true },
            ),
        [HELD, AFTER],
    );

/** Frames shown moving while the page was held. */
const movedWhileHeld = async (page, shots) => {
    const [from, to] = await page.evaluate(() => window.__held);
    // A frame made just before the hold may be shown a little after it began.
    const during = shots.filter((s) => s.t > from + 50 && s.t < to);
    let moved = 0;
    for (let i = 1; i < during.length; i++) if (apart(during[i - 1], during[i]) > 20) moved++;
    return moved;
};

const cubeReady = () => /rotate3d/.test(document.querySelector(".graph > div")?.style.transform ?? "");
const diceReady = () => /matrix3d/.test(document.querySelector(".dice-stage .die")?.style.transform ?? "");
const note = (type, description) => test.info().annotations.push({ type, description }) && console.log(`${type}: ${description}`);

test("the cube's coast moves on while the page is held", async () => {
    const { ctx, page, cdp } = await open("", cubeReady);
    try {
        const geom = await geometry(page);
        await holdAfterUp(page);
        const shots = await film(cdp, async () => {
            await replay(cdp, { x: 0, y: 0 }, geom, SEQUENCE.flick);
            await sleep(1500);
        });
        const moved = await movedWhileHeld(page, shots);
        note("cube", `${moved} frames moved in ${HELD} ms held`);
        expect(moved).toBeGreaterThan(15);
    } finally {
        await ctx.close();
    }
});

test("the dice's throw moves on while the page is held", async () => {
    const { ctx, page, cdp } = await open("&dice=2&faces=pips", diceReady);
    try {
        await holdAfterUp(page);
        const shots = await film(cdp, async () => {
            await page.mouse.click(20, 20);
            await sleep(1500);
        });
        const moved = await movedWhileHeld(page, shots);
        note("dice", `${moved} frames moved in ${HELD} ms held`);
        expect(moved).toBeGreaterThan(15);
    } finally {
        await ctx.close();
    }
});

test("a hand that catches the coast holds the die: no frame after the catch steps back", async () => {
    const { ctx, page, cdp } = await open("", cubeReady);
    try {
        const geom = await geometry(page);
        const hand = [...SEQUENCE.flick.slice(0, -1), { type: "touchEnd", pts: [], wait: 250 }, { type: "touchStart", pts: [{ u: { x: 0.1, y: 0.2 }, id: 9 }], wait: 500 }];
        await page.evaluate(() => {
            window.__downs = [];
            addEventListener("pointerdown", () => window.__downs.push(Date.now()), true);
        });
        const shots = await film(cdp, () => replay(cdp, { x: 0, y: 0 }, geom, hand));
        const caught = await page.evaluate(() => window.__downs[1]);
        const still = shots.at(-1);
        // How far each of the last coasting frames is from the held one: a
        // frame that overran the catch is as far as the one before it, or more.
        const off = shots.filter((s) => s.t > caught - 80 && s.t < caught + 120).map((s) => ({ ms: Math.round(s.t - caught), px: apart(s, still) }));
        note("catch", off.map((o) => `${o.ms}:${o.px}`).join(" "));
        const last = off.findLastIndex((o) => o.px > 20);
        expect(off.at(-1).px).toBeLessThanOrEqual(20);
        if (last > 0) expect(off[last].px).toBeLessThan(off[last - 1].px);
    } finally {
        await ctx.close();
    }
});
