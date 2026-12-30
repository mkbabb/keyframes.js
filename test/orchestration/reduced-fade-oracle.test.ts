/**
 * `viewTransition` under `prefers-reduced-motion: reduce`, read off the frames a
 * real browser draws: a named element that moves is not flown across the page,
 * and the change is not a cut.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { browserType, bundleSource, ENGINE } from "../support/browser-oracle";

const launcher = browserType();

const PAGE = `<!doctype html><html><head><style>
    html, body { margin: 0; background: white; }
    #box { view-transition-name: scene; position: absolute; left: 20px; top: 20px; width: 60px; height: 60px; background: black; }
    #box.moved { left: 220px; }
    @keyframes slide { from { translate: 100px 0; } }
    ::view-transition-new(root) { animation: slide 900ms; }
</style></head><body><div id="box"></div></body></html>`;

describe.skipIf(!launcher)(`a reduced-motion view transition in ${ENGINE}`, () => {
    let browser: any;
    let script = "";
    beforeAll(async () => {
        script = await bundleSource("src/animation/orchestration/view-transition/index.ts");
        browser = await launcher.launch();
    }, 60_000);
    afterAll(async () => {
        await browser?.close();
    });

    it("cross-fades the page as one image, with nothing moving, and gives the names back", async () => {
        const context = await browser.newContext({ reducedMotion: "reduce" });
        try {
            const page = await context.newPage();
            await page.setContent(PAGE);
            await page.addScriptTag({ content: script });
            const seen = await page.evaluate(async () => {
                const box = document.getElementById("box")!;
                const root = document.documentElement;
                const vt = (window as any).kf.viewTransition(() => box.classList.add("moved"));
                await vt.ready;
                await new Promise((r) => requestAnimationFrame(r));
                const running = document.getAnimations().map((a) => ({
                    pseudo: (a.effect as KeyframeEffect).pseudoElement,
                    moves: (a.effect as KeyframeEffect)
                        .getKeyframes()
                        .some((k) => "transform" in k || "translate" in k || "width" in k),
                }));
                const strengths: number[] = [];
                let open = true;
                void vt.finished.then(() => (open = false));
                while (open) {
                    const [older, newer] = ["old", "new"].map((side) =>
                        Number(getComputedStyle(root, `::view-transition-${side}(root)`).opacity),
                    );
                    strengths.push(newer!);
                    if (Math.abs(older! + newer! - 1) > 0.02) strengths.push(NaN);
                    await new Promise((r) => requestAnimationFrame(r));
                }
                return {
                    backend: vt.backend,
                    running,
                    strengths,
                    name: getComputedStyle(box).getPropertyValue("view-transition-name"),
                    sheets: document.adoptedStyleSheets.length,
                };
            });
            expect(seen.backend).toBe("view-transition");
            expect(seen.running.map((a: any) => a.pseudo).sort()).toEqual([
                "::view-transition-new(root)",
                "::view-transition-old(root)",
            ]);
            expect(seen.running.some((a: any) => a.moves)).toBe(false);
            const between = seen.strengths.filter((s: number) => s > 0.02 && s < 0.98);
            expect(between.length).toBeGreaterThanOrEqual(2);
            expect(seen.strengths.some(Number.isNaN)).toBe(false);
            expect(seen.name).toBe("scene");
            expect(seen.sheets).toBe(0);
        } finally {
            await context.close();
        }
    });
});
