/**
 * Animations made from one text share what was read from it, and nothing else:
 * no change to one is seen by another, and text whose meaning depends on the
 * page is read again.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { CSSKeyframesAnimation } from "../../src/animation/engine";

const CSS = "@keyframes a { 0% { opacity: 0; animation-timing-function: ease-in } 100% { opacity: 1; color: red } }";
const make = (css = CSS) => new CSSKeyframesAnimation<any>({ duration: 1000 }).fromString(css);

afterEach(() => vi.unstubAllGlobals());

describe("animations made from one text", () => {
    it("sample alike and share no mutable state", () => {
        const [a, b] = [make(), make()];
        const before = { ...b.at(0.25) };
        expect(a.at(0.25)).toEqual(before);

        a.templateFrames[0]!.vars.opacity = 0.9;
        a.templateFrames[0]!.timingFunction!.fn = () => 1;
        a.propertyRegistry.set("--x", {} as never);
        a.diagnostics.push({ code: "PARSE_ERROR", message: "mine" });
        a.setDuration(50).setColorSpace("rgb").parse();

        expect({ ...b.at(0.25) }).toEqual(before);
        expect({ ...make().at(0.25) }).toEqual(before);
        expect(make().propertyRegistry.size).toBe(0);
        expect(make().diagnostics).toEqual([]);
        expect(b.options.duration).toBe(1000);
    });

    it("take a sibling rule's options each time, under their own", () => {
        const css = `${CSS} .x { animation: a 3s linear infinite }`;
        expect(make(css).options.iterationCount).toBe(Infinity);
        const own = new CSSKeyframesAnimation({ iterationCount: 2 }).fromString(css);
        expect(own.options.iterationCount).toBe(2);
        expect(make(css).options).toMatchObject({ iterationCount: Infinity, duration: 1000 });
    });

    it("report a stop that does not parse every time", () => {
        const bad = "@keyframes a { 0% { opacity: 0; animation-timing-function: ease } 100% { opacity: 1 } }";
        expect(() => make(bad)).not.toThrow();
        const refused = "from { opacity: 0 } to { opacity: }";
        expect(make(refused).diagnostics).toEqual(make(refused).diagnostics);
        expect(make(refused).diagnostics.length).toBeGreaterThan(0);
    });

    it("read an if(media()) again when the page's answer changes", () => {
        const css = "from { opacity: 0 } to { opacity: if(media(width >= 700px): 1; else: 0.5) }";
        const answer = (matches: boolean) =>
            vi.stubGlobal("matchMedia", (media: string) => ({ matches, media, addEventListener() {}, removeEventListener() {} }));
        answer(true);
        expect(make(css).at(1).opacity).toBe(1);
        answer(false);
        expect(make(css).at(1).opacity).toBe(0.5);
    });
});
