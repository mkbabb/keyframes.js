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
    const inPage = async <T, A>(body: (arg: A) => Promise<T>, arg?: A): Promise<T> => {
        const page = await browser.newPage();
        const faults: string[] = [];
        page.on("pageerror", (error: unknown) => faults.push(String(error)));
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
            const seen = await page.evaluate(body, arg);
            expect(faults).toEqual([]);
            return seen;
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

    for (const direction of ["normal", "reverse", "alternate", "alternate-reverse"]) {
        it(`direction ${direction}: endless, the engine keeps the compositor's iteration and side`, async () => {
            const seen = await inPage(async (direction) => {
                const w = window as any;
                const { anim, box } = w.make({ duration: 200, iterationCount: Infinity, direction, timingFunction: "linear" });
                const played = anim.play();
                const at: object[] = [];
                // Read in the middle of an iteration, away from its boundaries.
                for (let k = 0; k < 4; k++) {
                    const [handle] = box.getAnimations();
                    do await w.wait(15);
                    while (Math.abs((handle.currentTime % 200) - 100) > 50 || (at.at(-1) as any)?.compositor === handle.effect.getComputedTiming().currentIteration);
                    const { currentIteration } = handle.effect.getComputedTiming();
                    at.push({
                        engine: anim.iteration,
                        reversed: anim.reversed,
                        compositor: currentIteration,
                        // 0 at the first keyframe, 1 at the last.
                        shown: (Number.parseFloat(getComputedStyle(box).opacity) - 0.2) / 0.8,
                        faced: anim.effectiveT / 200,
                    });
                }
                anim.stop();
                await played;
                return { at, events: w.events, left: box.getAnimations().length };
            }, direction);
            for (const { engine, reversed, compositor, shown, faced } of seen.at as any[]) {
                expect(engine).toBe(compositor);
                expect(shown).toBeCloseTo(faced, 1);
                expect(reversed).toBe(
                    direction === "reverse" ||
                        (direction === "alternate" && engine % 2 === 1) ||
                        (direction === "alternate-reverse" && engine % 2 === 0),
                );
            }
            expect(seen.events.filter((e: string) => e === "iteration").length).toBeGreaterThanOrEqual(3);
            expect(seen.left).toBe(0);
        });

        for (const fillMode of ["none", "forwards"]) {
            it(`direction ${direction}, fill ${fillMode}: three iterations end once, at rest, with no handle left`, async () => {
                const seen = await inPage(async ([direction, fillMode]) => {
                    const w = window as any;
                    const { anim, box } = w.make({ duration: 100, iterationCount: 3, direction, fillMode });
                    await anim.play();
                    return {
                        events: w.events,
                        inline: Number.parseFloat(box.style.opacity),
                        shown: Number.parseFloat(getComputedStyle(box).opacity),
                        left: box.getAnimations().length,
                    };
                }, [direction, fillMode] as const);
                expect(seen.events).toEqual(["start", "iteration", "start", "iteration", "start", "end"]);
                expect(seen.left).toBe(0);
                // The third iteration faces forwards or back; it rests at the end
                // it played to, or, with no fill, at the end it opened from.
                const forward = direction === "normal" || direction === "alternate";
                expect(seen.inline).toBeCloseTo(forward === (fillMode === "forwards") ? 1 : 0.2, 5);
                expect(seen.shown).toBeCloseTo(seen.inline, 5);
            });
        }
    }

    it("an endless play given a count ends with the iteration that is running", async () => {
        const seen = await inPage(async () => {
            const w = window as any;
            const { anim, box } = w.make({ duration: 300, iterationCount: Infinity });
            const played = anim.play();
            await w.wait(450);
            const running = anim.iteration;
            anim.setIterationCount(1);
            await played;
            return { running, events: w.events, left: box.getAnimations().length };
        });
        expect(seen.events.at(-1)).toBe("end");
        expect(seen.events.filter((e: string) => e === "end")).toHaveLength(1);
        expect(seen.events.filter((e: string) => e === "iteration")).toHaveLength(seen.running);
        expect(seen.left).toBe(0);
    });

    it("one target's handle paused from outside holds every target", async () => {
        const seen = await inPage(async () => {
            const w = window as any;
            const { anim, box } = w.make({ duration: 2000, iterationCount: Infinity });
            const boxes = [box, box.cloneNode(), box.cloneNode()];
            for (const extra of boxes.slice(1)) document.body.append(extra);
            anim.setTargets(...boxes);
            const played = anim.play();
            await w.wait(200);
            const handles = boxes.map((b) => b.getAnimations()[0]);
            handles[1].pause();
            const paused = anim.paused;
            const held = handles.map((h) => h.playState);
            handles[2].play();
            const resumed = !anim.paused;
            const running = handles.map((h) => h.playState);
            anim.stop();
            await played;
            return { paused, held, resumed, running };
        });
        expect(seen).toEqual({
            paused: true,
            held: ["paused", "paused", "paused"],
            resumed: true,
            running: ["running", "running", "running"],
        });
    });
});
