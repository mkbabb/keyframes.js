import type { Plugin } from "vite";

/** Vue's write of an element's one text, as `@vue/runtime-dom` 3.5 ships it. */
const WRITE = /setElementText: \(el, text\) => \{\s*el\.textContent = text;\s*\}/;

const IN_PLACE = `setElementText: (el, text) => {
    const only = el.firstChild;
    if (only && only.nodeType === 3 && !only.nextSibling && text !== "") only.data = text;
    else el.textContent = text;
  }`;

/** Vue's runtime with a changed text written into the text node that is there. */
export function textInPlace(code: string): string | null {
    return WRITE.test(code) ? code.replace(WRITE, IN_PLACE) : null;
}

/**
 * Vue changes an element's text through `textContent`, which removes its text
 * node and inserts another. Wherever a stylesheet uses `:has()`, an inserted
 * node makes the browser re-check every ancestor up to the root, so each live
 * number on a page (a slider's value, a spring's position) restyled the page's
 * whole spine: a slider dragged on a phone spent more of each frame there than
 * on anything it drew. The same text written into the node that is there
 * restyles nothing. The rendered document is the same.
 *
 * The build fails once Vue no longer ships the write: read it again then.
 */
export function textInPlacePlugin(): Plugin {
    let found = false;
    return {
        name: "text-in-place",
        apply: "build",
        transform(code, id) {
            if (!/@vue[\\/]runtime-dom[\\/]dist[\\/][^?]*\.js$/.test(id.split("?")[0]!)) return null;
            const next = textInPlace(code);
            if (next === null) return null;
            found = true;
            return { code: next, map: null };
        },
        buildEnd(error) {
            if (!error && !found) this.error("@vue/runtime-dom no longer writes an element's text as textInPlacePlugin expects");
        },
    };
}
