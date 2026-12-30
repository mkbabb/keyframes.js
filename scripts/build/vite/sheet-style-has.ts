import type { Plugin } from "vite";

/** The term as glass-ui 11.4.1's sheet stylesheet ships it, minified. */
const STYLE_TERM = ',[style*="display: none"]';

/**
 * Glass 11.4.1's sheet asks `:has(… :not(…, [style*="display: none"]))` whether
 * its header is hidden inline. An inline-style term inside `:has()` makes every
 * inline style write on the page, wherever it is, re-check all of its ancestors
 * up to the root: a playing die writes some ten a frame, and each style pass
 * read 59 elements where it had read 10. No sheet of this site hides its header
 * inline, so the term is dropped from the built stylesheet.
 *
 * The build fails once glass no longer ships the term: delete this plugin then.
 */
export function sheetStyleHasPlugin(): Plugin {
    return {
        name: "sheet-style-has",
        generateBundle(_options, bundle) {
            let found = 0;
            for (const asset of Object.values(bundle)) {
                if (asset.type !== "asset" || !asset.fileName.endsWith(".css")) continue;
                const css = String(asset.source);
                const parts = css.split(STYLE_TERM);
                if (parts.length === 1) continue;
                found += parts.length - 1;
                asset.source = parts.join("");
            }
            if (found === 0) {
                this.error("glass-ui's sheet no longer carries `[style*=\"display: none\"]` in :has(): delete sheetStyleHasPlugin");
            }
        },
    };
}
