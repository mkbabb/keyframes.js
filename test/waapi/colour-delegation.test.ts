/**
 * Which colours the browser may interpolate. In the default `oklab` space its
 * own mix is the engine's, so a colour longhand delegates; anything it would
 * mix differently stays on the frame loop, with the reason.
 */
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { CSSKeyframesAnimation } from "../../src/animation/engine";
import { AnimationGroup, isGroupWAAPIEligible } from "../../src/animation/group";
import { isWAAPIEligible, toWAAPIKeyframes, toWAAPIOptions } from "../../src/animation/waapi";
import { reachesWAAPI } from "../support/waapi-stub";

const make = (css: string, options: object = {}) =>
    new CSSKeyframesAnimation<any>(
        { duration: 1000, timingFunction: "ease-in-out", ...options },
        document.createElement("div"),
    ).fromString(css);
const verdict = (css: string, options?: object) => isWAAPIEligible(make(css, options));

const REFUSED = { eligible: false, reason: "color interpolation requires perceptual lerp" };

reachesWAAPI(beforeEach, afterEach);

describe("a colour in the browser's hands", () => {
    it.each(["color", "background-color", "border-top-color", "fill", "stroke", "caret-color"])(
        "%s delegates in oklab",
        (property) => {
            expect(verdict(`from { ${property}: red } to { ${property}: blue }`)).toEqual({ eligible: true });
        },
    );

    it("is sent as its two ends, in oklab, under the easing itself", () => {
        const animation = make("from { color: red } to { color: rgb(0 0 255 / 0) }");
        const keyframes = toWAAPIKeyframes(animation);
        expect(keyframes.map((k) => k.offset)).toEqual([0, 1]);
        for (const { offset, color } of keyframes) {
            expect(color).toMatch(/^oklab\(/);
            expect(color).toBe(animation.at(offset as number).color);
        }
        expect(toWAAPIOptions(animation).easing).toBe("ease-in-out");
    });

    it("is baked along the curve over several segments, like a number", () => {
        const colour = toWAAPIKeyframes(make("0% { color: red } 50% { color: lime } 100% { color: blue }"));
        const number = toWAAPIKeyframes(make("0% { opacity: 0 } 50% { opacity: 1 } 100% { opacity: 0 }"));
        expect(colour.map((k) => k.offset)).toEqual(number.map((k) => k.offset));
    });

    it("names properties as Element.animate() does", () => {
        const [first] = toWAAPIKeyframes(make("from { background-color: red; --Ink-a: 1 } to { background-color: blue; --Ink-a: 2 }"));
        expect(Object.keys(first!).sort()).toEqual(["--Ink-a", "backgroundColor", "offset"]);
    });

    it("still refuses a curve the browser does not have", () => {
        expect(verdict("from { color: red } to { color: blue }", { timingFunction: "easeInOutCubic" }).eligible).toBe(false);
    });

    it.each([
        ["another space", "from { color: red } to { color: blue }", { colorSpace: "oklch" }],
        ["sRGB, which the engine writes and the browser mixes apart", "from { color: red } to { color: blue }", { colorSpace: "rgb" }],
        ["a custom property", "from { --ink: red } to { --ink: blue }", {}],
        ["a colour in a shadow", "from { box-shadow: 0px 0px 2px red } to { box-shadow: 0px 0px 9px blue }", {}],
        ["a composited colour", "from { color: red } to { color: blue; animation-composition: add }", {}],
    ])("stays on the frame loop: %s", (_, css, options) => {
        expect(verdict(css, options)).toEqual(REFUSED);
    });

    it("delegates a group that replaces, not one that adds", () => {
        const group = (op: "add" | "replace") => {
            const animation = make("from { color: red } to { color: blue }");
            const made = new AnimationGroup(animation);
            made.getEntries()[0]!.layer.op = op;
            made.singleTarget = true;
            return isGroupWAAPIEligible(made).eligible;
        };
        expect(group("replace")).toBe(true);
        expect(group("add")).toBe(false);
    });
});
