/**
 * A delegated play in a real browser: the compositor draws it and the page's
 * main thread is left alone. jsdom has no WAAPI, so `delegated-clock.test.ts`
 * covers the state machine on a stub and this covers the platform.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { browserType, bundleSource, ENGINE } from "../support/browser-oracle";

const launcher = browserType();

describe.skipIf(!launcher)(`a delegated play in ${ENGINE}`, () => {
    let browser: any;
    let script = "";
    beforeAll(async () => {
        script = await bundleSource("src/animation/engine/index.ts");
        browser = await launcher.launch();
    }, 60_000);
    afterAll(async () => {
        await browser?.close();
    });

    /** Run `body` in a fresh page that carries the engine and a frame counter. */
    const inPage = async <T>(body: () => Promise<T>): Promise<T> => {
        const page = await browser.newPage();
        try {
            await page.setContent("<!doctype html><body><div id=box style='width:40px;height:40px'></div>");
            await page.addScriptTag({ content: script });
            await page.evaluate(() => {
                const w = window as any;
                const native = requestAnimationFrame.bind(window);
                w.frames = 0;
                w.requestAnimationFrame = (cb: FrameRequestCallback) => {
                    w.frames++;
                    return native(cb);
                };
                w.wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
                w.make = (options: object) => {
                    const box = document.getElementById("box")!;
                    const anim = new w.kf.CSSKeyframesAnimation(
                        { timingFunction: "ease-in-out", ...options },
                        box,
                    ).fromString("from { opacity: 0.2 } to { opacity: 1 }");
                    w.events = [];
                    for (const type of ["animationstart", "animationiteration", "animationend"]) {
                        box.addEventListener(type, () => w.events.push(type.slice(9)));
                    }
                    return { anim, box };
                };
            });
            return await page.evaluate(body);
        } finally {
            await page.close();
        }
    };

    it("asks for one frame however long it runs, and stays on the compositor's clock", async () => {
        const seen = await inPage(async () => {
            const w = window as any;
            const { anim, box } = w.make({ duration: 300, iterationCount: Infinity });
            const played = anim.play();
            await w.wait(1100);
            const [handle] = box.getAnimations();
            const { progress, currentIteration } = handle.effect.getComputedTiming();
            const at = { t: anim.t / 300, iteration: anim.iteration };
            const linear = (handle.currentTime % 300) / 300;
            const frames = w.frames;
            anim.stop();
            await played;
            return { frames, at, linear, currentIteration, progress, events: w.events, left: box.getAnimations().length };
        });
        expect(seen.frames).toBe(1);
        expect(seen.at.iteration).toBe(seen.currentIteration);
        expect(seen.at.t).toBeCloseTo(seen.linear, 1);
        expect(seen.events.filter((e: string) => e === "iteration")).toHaveLength(seen.currentIteration);
        expect(seen.left).toBe(0);
    });

    it("a pause holds the picture and the clock; a resume goes on from there", async () => {
        const seen = await inPage(async () => {
            const w = window as any;
            const { anim, box } = w.make({ duration: 2000, iterationCount: Infinity });
            const played = anim.play();
            await w.wait(300);
            anim.pause();
            await w.wait(100);
            const held = { t: anim.t, opacity: getComputedStyle(box).opacity };
            await w.wait(300);
            const still = { t: anim.t, opacity: getComputedStyle(box).opacity };
            anim.resume();
            await w.wait(200);
            const moved = anim.t - still.t;
            anim.stop();
            await played;
            return { held, still, moved };
        });
        expect(seen.still).toEqual(seen.held);
        expect(seen.moved).toBeGreaterThan(50);
        expect(seen.moved).toBeLessThan(400);
    });

    it("a finished play fires its end once, rests by its fill, and leaves no handle", async () => {
        const seen = await inPage(async () => {
            const w = window as any;
            const { anim, box } = w.make({ duration: 120, iterationCount: 2, fillMode: "none" });
            await anim.play();
            return { events: w.events, opacity: box.style.opacity, left: box.getAnimations().length };
        });
        expect(seen.events).toEqual(["start", "iteration", "start", "end"]);
        expect(Number.parseFloat(seen.opacity)).toBeCloseTo(0.2, 5);
        expect(seen.left).toBe(0);
    });
});
