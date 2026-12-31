/**
 * The page's head names what its first page waits for (firstLoadPlugin): the
 * faces of the first paint, the engine, and by the address the scene and, where
 * it stands at rest, the controls pane. A name the build does not hold stops
 * the build.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { firstLoadPlugin } from "../../../scripts/build/vite/first-load";

const LISTED = {
    public: ["assets/public-1.js", "assets/selector-1.js"],
    ControlsPaneWrapper: ["assets/ControlsPaneWrapper-1.js", "assets/ControlsPaneWrapper-1.css"],
    SpringScene: ["assets/SpringScene-1.js", "assets/SpringScene-1.css"],
};
const PAGE = `<html><head><script type="module" src="./assets/index-1.js"></script><script type="application/json" id="kf-scene-chunks">${JSON.stringify(LISTED)}</script></head></html>`;
const BUNDLE = { "assets/plus-jakarta-sans-latin-1.woff2": {}, "assets/plus-jakarta-sans-latin-ext-1.woff2": {}, "assets/fira-code-latin-1.woff2": {} };
const OPTIONS = { fonts: ["fira-code-latin"], engine: "public", pane: "ControlsPaneWrapper", paneAtRest: "(min-width: 1024px)" };

const build = (options = OPTIONS): string => {
    const hook = firstLoadPlugin(options).transformIndexHtml as { handler: (html: string, ctx: unknown) => string };
    return hook.handler(PAGE, { bundle: BUNDLE });
};

describe("the head of the first page", () => {
    afterEach(() => {
        document.head.innerHTML = "";
        location.hash = "";
        vi.unstubAllGlobals();
    });

    it("preloads the first paint's face and the engine's files, before the entry", () => {
        const html = build();
        const entry = html.indexOf('<script type="module"');
        for (const link of [
            '<link rel="preload" as="font" type="font/woff2" href="./assets/fira-code-latin-1.woff2" crossorigin>',
            '<link rel="modulepreload" crossorigin href="./assets/public-1.js">',
            '<link rel="modulepreload" crossorigin href="./assets/selector-1.js">',
        ]) {
            expect(html).toContain(link);
            expect(html.indexOf(link)).toBeLessThan(entry);
        }
    });

    it("stops the build on a face or a chunk that is not in it", () => {
        expect(() => build({ ...OPTIONS, fonts: ["no-such-face"] })).toThrow(/no face named no-such-face/);
        expect(() => build({ ...OPTIONS, engine: "gone" })).toThrow(/no chunk named gone/);
        expect(() => build({ ...OPTIONS, pane: "gone" })).toThrow(/no chunk named gone/);
    });

    /** Runs the head's script at an address and returns the files it asks for. */
    const asked = (hash: string, desk: boolean): string[] => {
        const html = build();
        document.head.innerHTML = `<script type="application/json" id="kf-scene-chunks">${JSON.stringify(LISTED)}</script>`;
        location.hash = hash;
        vi.stubGlobal("matchMedia", () => ({ matches: desk }));
        new Function(/<script>([\s\S]*?)<\/script>/.exec(html)![1]!)();
        return [...document.head.querySelectorAll("link")].map((l) => `${l.rel} ${l.getAttribute("href")!.split("/").pop()}`);
    };

    it("asks for the address's scene, and for the pane only where it shows", () => {
        const scene = ["modulepreload SpringScene-1.js", "preload SpringScene-1.css"];
        const pane = ["modulepreload ControlsPaneWrapper-1.js", "preload ControlsPaneWrapper-1.css"];
        expect(asked("#/spring", false)).toEqual(scene);
        expect(asked("#/spring?play=0&sheet=1", false)).toEqual([...scene, ...pane]);
        expect(asked("#/spring", true)).toEqual([...scene, ...pane]);
    });

    it("asks for nothing more on Home", () => {
        expect(asked("", true)).toEqual([]);
        expect(asked("#/", true)).toEqual([]);
    });
});
