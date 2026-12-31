/**
 * The Keyframes surface has its text before the formatter is asked.
 *
 * The buffer waited on the formatter, 240 KB evaluated on first use, in the
 * frames that open the surface. The engine's own text is what the formatter
 * writes, but for a selector list, so it is shown at once and the formatter
 * comes after the surface has settled.
 */
import { beforeAll, describe, expect, it, vi } from "vitest";
import { ref } from "vue";

const format = vi.hoisted(() => ({ asked: 0 }));
vi.mock("@utils/formatEditorCSS", async (original) => {
    const real = await original<typeof import("@utils/formatEditorCSS")>();
    return {
        formatEditorCSS: (css: string, width?: number) => {
            format.asked++;
            return real.formatEditorCSS(css, width);
        },
    };
});

const { loadAnimationEngine } = await import("@mkbabb/keyframes.js");
const { useKeyframesParsing } = await import("@components/instrument/keyframes/composables/useKeyframesParsing");

let engine: Awaited<ReturnType<typeof loadAnimationEngine>>;
beforeAll(async () => {
    engine = await loadAnimationEngine();
});

/** The bob's keyframes: a selector list, `0%, 100%`. */
function setUp() {
    const animation = engine.presets.hover({ duration: 2000 });
    const cssKeyframesString = ref("");
    const { updateCSSAnimationKeyframesStringFromAnimation } = useKeyframesParsing(
        animation as never,
        {
            cssKeyframesString,
            sheetCSSString: ref(""),
            keyframesStyleId: "sheet",
            displayName: "Hover",
            getFormatWidth: () => undefined,
        } as never,
        () => {},
    );
    let settle = (): void => {};
    const settled = new Promise<void>((resolve) => (settle = resolve));
    format.asked = 0;
    return { text: cssKeyframesString, done: updateCSSAnimationKeyframesStringFromAnimation(() => settled), settle: () => settle() };
}

describe("the Keyframes surface's text", () => {
    it("stands before the formatter is asked, and is the text the formatter leaves", async () => {
        const { text, done, settle } = setUp();
        await vi.waitFor(() => expect(text.value).toContain("@keyframes Hover"));
        const first = text.value;
        expect(first).toContain("  0%,\n  100% {");
        expect(format.asked).toBe(0);
        settle();
        await done;
        expect(format.asked).toBe(1);
        expect(text.value.trimEnd()).toBe(first.trimEnd());
    });

    it("typed over before the formatter is done, the text is the hand's", async () => {
        const { text, done, settle } = setUp();
        await vi.waitFor(() => expect(text.value).not.toBe(""));
        text.value = "/* mine */";
        settle();
        await done;
        expect(text.value).toBe("/* mine */");
    });
});
