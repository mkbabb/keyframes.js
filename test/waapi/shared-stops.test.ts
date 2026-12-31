/**
 * Where a baked curve puts its keyframes depends on the easing alone, so it is
 * worked out once per curve. The stops must not depend on who asked first, on
 * the values moved, or on how many properties move.
 */
import { describe, expect, it, vi } from "vitest";
import { CSSKeyframesAnimation } from "../../src/animation/engine";
import { toWAAPIKeyframes } from "../../src/animation/waapi";
import { sharedWAAPIKeyframes } from "../../src/animation/waapi/emission";

const DURATION = 1000;
const make = (css: string, timingFunction: any = "ease-in-out", duration = DURATION) =>
    new CSSKeyframesAnimation<any>({ duration, timingFunction }).fromString(css);
const offsets = (animation: CSSKeyframesAnimation<any>) =>
    toWAAPIKeyframes(animation).map((k) => k.offset as number);

const FADE = "0% { opacity: 0 } 50% { opacity: 1 } 100% { opacity: 0.2 }";
const MOVE = "0% { transform: translateX(3px) rotate(9deg) } 50% { transform: translateX(-900px) rotate(1turn) } 100% { transform: translateX(0px) rotate(0deg) }";
/** `opacity` skips the middle stop, so half its curve lies in each stretch. */
const OVERLAP = "0% { opacity: 0; left: 0px } 40% { left: 80px } 100% { opacity: 1; left: 0px }";

describe("the stops of a baked curve", () => {
    it("are the same for any values, properties and duration", () => {
        const fade = offsets(make(FADE));
        expect(fade.length).toBeGreaterThan(3);
        expect(offsets(make(MOVE))).toEqual(fade);
        const slow = offsets(make(FADE, "ease-in-out", 4000));
        expect(slow).toHaveLength(fade.length);
        slow.forEach((offset, i) => expect(offset).toBeCloseTo(fade[i]!, 12));
    });

    it("are worked out once: a second animation reads the easing only at its keyframes", () => {
        const fn = vi.fn((t: number) => t * t * (3 - 2 * t));
        const easing = { fn, css: "ease-in-out" };
        const first = make(FADE, easing);
        const keyframes = toWAAPIKeyframes(first);
        const second = make(MOVE, easing);
        fn.mockClear();
        expect(toWAAPIKeyframes(second)).toHaveLength(keyframes.length);
        // One reading per active segment per keyframe: two where segments meet.
        expect(fn.mock.calls.length).toBeLessThanOrEqual(keyframes.length + 1);
    });

    it.each([
        ["segments that share their stops", FADE],
        ["segments that overlap", OVERLAP],
    ])("keep the fill within the tolerance: %s", (_, css) => {
        const animation = make(css);
        const keyframes = toWAAPIKeyframes(animation);
        for (const key of Object.keys(animation.interpFrames(0, false))) {
            const read = (value: unknown) => Number.parseFloat(String(value));
            let i = 0;
            for (let step = 0; step <= 2000; step++) {
                const offset = step / 2000;
                while (i < keyframes.length - 2 && (keyframes[i + 1]!.offset as number) <= offset) i++;
                const [a, b] = [keyframes[i]!, keyframes[i + 1]!];
                const share = (offset - (a.offset as number)) / ((b.offset as number) - (a.offset as number));
                const filled = read(a[key]) + (read(b[key]) - read(a[key])) * share;
                const range = key === "opacity" ? 1 : 80;
                // 0.5 % of a segment is the tolerance at the probes; between
                // them the chord may stray a little further.
                expect(Math.abs(filled - read(animation.interpFrames(offset * DURATION, false)[key]))).toBeLessThan(range * 0.0075);
            }
        }
    });

    it("cost nothing where nothing moves", () => {
        expect(offsets(make("0% { opacity: 1 } 50% { opacity: 1 } 100% { opacity: 1 }"))).toEqual([0, 0.5, 1]);
    });
});

describe("the keyframes handed to a play", () => {
    it("are one list for animations that move alike, and equal to their own", () => {
        const [a, b] = [make(MOVE), make(MOVE)];
        expect(sharedWAAPIKeyframes(a)).toBe(sharedWAAPIKeyframes(b));
        expect(sharedWAAPIKeyframes(b)).toEqual(toWAAPIKeyframes(b));
    });

    it.each([
        ["a value", () => make(MOVE.replace("-900px", "-901px"))],
        ["a unit", () => make(MOVE.replaceAll("px", "cm"))],
        ["a colour", () => make("0% { color: red } 50% { color: lime } 100% { color: red }")],
        ["the easing", () => make(MOVE, "ease-in")],
        ["a stop", () => make(MOVE.replace("50%", "51%"))],
        ["the order of the functions", () => make("0% { transform: rotate(9deg) translateX(3px) } 50% { transform: rotate(1turn) translateX(-900px) } 100% { transform: rotate(0deg) translateX(0px) }")],
    ])("are its own when %s differs", (_, other) => {
        const animation = other();
        sharedWAAPIKeyframes(make(MOVE));
        sharedWAAPIKeyframes(make("0% { color: red } 50% { color: blue } 100% { color: red }"));
        expect(sharedWAAPIKeyframes(animation)).toEqual(toWAAPIKeyframes(animation));
    });

    it("follow a change made to one animation after another played", () => {
        const [a, b] = [make(FADE), make(FADE)];
        const before = sharedWAAPIKeyframes(a);
        b.addFrame("75%", { opacity: 0.9 } as never, undefined, "ease-in-out").parse();
        expect(sharedWAAPIKeyframes(b)).toEqual(toWAAPIKeyframes(b));
        expect(sharedWAAPIKeyframes(a)).toBe(before);
    });
});
