import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";
import { sliderFollow } from "../../../scripts/build/vite/slider-follow";
import { textInPlace } from "../../../scripts/build/vite/text-in-place";

const require = createRequire(import.meta.url);

describe("text-in-place: Vue's runtime writes a changed text into the node that is there", () => {
    const file = require.resolve("@vue/runtime-dom/dist/runtime-dom.esm-bundler.js", {
        paths: [path.dirname(require.resolve("vue/package.json"))],
    });
    const code = textInPlace(fs.readFileSync(file, "utf8"))!;
    const write = new Function(`return { ${/setElementText: \(el, text\) => \{[\s\S]*?\n {2}\}/.exec(code)![0]} }.setElementText;`)() as (
        el: Element,
        text: string,
    ) => void;

    it("keeps the one text node through a change", () => {
        const el = document.createElement("output");
        write(el, "0.40 s");
        const node = el.firstChild;
        write(el, "0.41 s");
        expect(el.firstChild).toBe(node);
        expect(el.textContent).toBe("0.41 s");
    });

    it("empties an element, and replaces children that are not one text", () => {
        const el = document.createElement("p");
        write(el, "a");
        write(el, "");
        expect(el.childNodes).toHaveLength(0);
        el.innerHTML = "one <b>two</b>";
        write(el, "three");
        expect(el.innerHTML).toBe("three");
    });

    it("another write than the one it knows is left alone, so the build stops", () => {
        expect(textInPlace("setElementText: (el, text) => { el.innerText = text; }")).toBeNull();
    });
});

describe("slider-follow: glass's held Slider is read after the frame, not first in it", () => {
    const dist = path.resolve(import.meta.dirname, "../../../node_modules/@mkbabb/glass-ui/dist");
    const chunk = fs.readdirSync(dist).find((f) => /^slider-.*\.js$/.test(f))!;
    const code = fs.readFileSync(path.join(dist, chunk), "utf8");

    it("rewrites the one loop glass ships, and nothing else", () => {
        const next = sliderFollow(code)!;
        expect(next).not.toBeNull();
        const was = code.split("\n");
        const now = new Set(next.split("\n"));
        expect(was.filter((line) => !now.has(line)).map((line) => line.trim())).toEqual([
            expect.stringMatching(/^\w+\(\), \w+ = requestAnimationFrame\(t\);$/),
        ]);
        expect(sliderFollow(next)).toBeNull();
    });
});
