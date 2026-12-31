/**
 * CSS text is read by value.js's grammar, never by a prefix or a leading
 * number: each case here was accepted, linked or compared wrongly when it was.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { cssTwinFor } from "../../src/animation/compile/easing/registry";
import { CSSKeyframesAnimation } from "../../src/animation/engine";
import { resolveLiveKeyframes } from "../../src/animation/ingest";
import { convertToPixels } from "../../src/animation/resolve/browser";
import { resolveRange } from "../../src/animation/scroll/range";
import { canDensifyWAAPISlots } from "../../src/animation/waapi/densify";

afterEach(() => {
    document.head.innerHTML = "";
    document.body.innerHTML = "";
    vi.restoreAllMocks();
});

describe("easing text", () => {
    it.each(["linear(garbage", "steps(x", "cubic-bezier(1, 2)", "step-start2"])(
        "%s is no CSS twin",
        (text) => expect(cssTwinFor(text)).toBeUndefined(),
    );

    it.each(["EASE-IN", "linear(0, 0.5 20%, 1)", " steps(4, jump-none) "])(
        "%s is one",
        (text) => expect(cssTwinFor(text)).toBe(text.trim()),
    );

    it("a step easing is one in any case, so it is never baked into ramps", () => {
        const anim = new CSSKeyframesAnimation({ duration: 100, timingFunction: "STEPS(3, end)" as never });
        anim.setTargets(document.createElement("div"));
        anim.fromString("0% { opacity: 0 } 50% { opacity: 0.5 } 100% { opacity: 1 }");
        expect(canDensifyWAAPISlots(anim)).toBe(false);
    });
});

describe("numbers", () => {
    it.each(["3abc", "2s", "4%"])("iterationCount %s is refused", (count) => {
        expect(() => new CSSKeyframesAnimation({ iterationCount: count as never })).toThrow(
            /iterationCount/,
        );
    });

    it("iterationCount takes a CSS number", () => {
        expect(new CSSKeyframesAnimation({ iterationCount: " 2.5 " as never }).options.iterationCount).toBe(2.5);
    });

    it("a range offset that is no percentage takes the phase's default", () => {
        const entry = resolveRange({ start: { phase: "entry" } });
        expect(resolveRange({ start: { phase: "entry", offset: "4x%" } })).toEqual(entry);
        expect(resolveRange({ start: { phase: "entry", offset: "50%" } }).start).toBeGreaterThan(entry.start);
    });

    it("a percentage of a keyword basis never reads as NaN", () => {
        const parent = document.body.appendChild(document.createElement("div"));
        const child = parent.appendChild(document.createElement("div"));
        parent.style.left = "auto";
        expect(convertToPixels(50, "%", child, "left")).toBe(50);
        parent.style.left = "80px";
        expect(convertToPixels(50, "%", child, "left")).toBe(40);
    });
});

describe("the names a live rule's `animation` declares", () => {
    const optionsOf = (rule: string, name: string) => {
        const style = document.head.appendChild(document.createElement("style"));
        style.textContent = `.a { ${rule} } @keyframes ${name} { from { opacity: 0 } to { opacity: 1 } }`;
        return resolveLiveKeyframes([style.sheet!]).animations.get(name)!.animation.options;
    };

    it("a word inside a quoted name, or inside a function, names nothing", () => {
        expect(optionsOf('animation: "to end now" 7s', "end").duration).not.toBe(7000);
        expect(optionsOf("animation: other 7s steps(4, end)", "end").duration).not.toBe(7000);
    });

    it("a quoted name links", () => {
        expect(optionsOf('animation: "pulse" 7s', "pulse").duration).toBe(7000);
    });

    it("the name itself still links", () => {
        expect(optionsOf("animation: pulse 7s steps(4, end)", "pulse").duration).toBe(7000);
    });
});
