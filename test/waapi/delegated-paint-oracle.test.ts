/**
 * What a delegated play paints, against what the engine's own frame loop would
 * paint at the same instant, read off a real browser.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { browserType, bundleSource, ENGINE } from "../support/browser-oracle";

const launcher = browserType();

const CASES: readonly (readonly [string, string, string, string, number])[] = [
    ["a colour", "background-color", "from { background-color: #e63946 } to { background-color: #1d3557 }", "ease-in-out", 0.002],
    ["a colour that fades", "background-color", "from { background-color: rgb(255 0 0 / 1) } to { background-color: rgb(0 90 255 / 0.1) }", "ease-in-out", 0.002],
    ["a colour the eye sees outside sRGB", "color", "from { color: oklch(0.7 0.35 140) } to { color: oklch(0.6 0.3 330) }", "ease", 0.002],
    ["a colour over several segments", "color", "0% { color: red } 30% { color: lime } 100% { color: blue }", "ease-in-out", 0.01],
    ["a hyphenated property", "border-top-left-radius", "from { border-top-left-radius: 0px } to { border-top-left-radius: 100px }", "ease-in", 0.05],
    ["a stroke drawn in", "stroke-dashoffset", "from { stroke-dashoffset: 300px } to { stroke-dashoffset: 0px }", "ease-out", 0.1],
];

describe.skipIf(!launcher)(`a delegated play's paint in ${ENGINE}`, () => {
    let browser: any;
    let page: any;
    beforeAll(async () => {
        const script = await bundleSource("src/animation/engine/index.ts");
        browser = await launcher.launch();
        page = await browser.newPage();
        await page.setContent("<!doctype html><body><div id=native></div><div id=loop></div>");
        await page.addScriptTag({ content: script });
    }, 60_000);
    afterAll(async () => {
        await browser?.close();
    }, 60_000);

    it.each(CASES)("%s", async (_, property, css, timingFunction, tolerance) => {
        const pairs = await page.evaluate(
            ({ property, css, timingFunction }: Record<string, string>) => {
                const kf = (window as any).kf;
                const read = (id: string) =>
                    getComputedStyle(document.getElementById(id)!).getPropertyValue(property!);
                const make = (id: string) =>
                    new kf.CSSKeyframesAnimation(
                        { duration: 1000, iterationCount: Infinity, timingFunction },
                        document.getElementById(id),
                    ).fromString(css);
                const native = make("native");
                const loop = make("loop");
                void native.play();
                const [handle] = document.getElementById("native")!.getAnimations();
                if (!handle) throw new Error(`not delegated: ${native.waapiIneligibleReason}`);
                handle.pause();
                const pairs: [string, string][] = [];
                for (const t of [0, 90, 250, 420, 500, 710, 930, 999]) {
                    handle.currentTime = t;
                    loop.interpFrames(t, true);
                    pairs.push([read("native"), read("loop")]);
                }
                native.stop();
                return pairs;
            },
            { property, css, timingFunction },
        );
        const numbers = (text: string) => (text.match(/-?\d*\.?\d+(?:e-?\d+)?/g) ?? []).map(Number);
        for (const [native, loop] of pairs as [string, string][]) {
            const [a, b] = [numbers(native), numbers(loop)];
            // An opaque colour may be written without its alpha.
            if (a.length < b.length) a.push(1);
            if (b.length < a.length) b.push(1);
            expect(a.length, `${native} against ${loop}`).toBe(b.length);
            a.forEach((value, i) => {
                expect(Math.abs(value - b[i]!), `${native} against ${loop}`).toBeLessThanOrEqual(tolerance);
            });
        }
        // It moved: a dropped property would agree with nothing but itself.
        expect(new Set((pairs as [string, string][]).map(([native]) => native)).size).toBeGreaterThan(5);
    });
});
