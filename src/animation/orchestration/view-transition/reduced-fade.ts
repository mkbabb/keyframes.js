/**
 * The reduced-motion half of {@link import("./view-transition").viewTransition}:
 * a change is a fade, with nothing travelling. Value.js-free, like its caller.
 */

/** A surface's fade under reduced motion, in ms. */
const REDUCED_FADE_MS = 160;

const FADE: KeyframeAnimationOptions = {
    duration: REDUCED_FADE_MS,
    easing: "ease-out",
    fill: "both",
};

/**
 * The page as one image. A named element is its own group, which the platform
 * moves and resizes from the old box to the new, so for this transition only
 * the root has a name. The page's own `::view-transition-*` animations (a
 * slide, a zoom) are off: {@link fadePage} runs the one fade. The two images
 * add (`plus-lighter`) at strengths that sum to 1, so whatever both pages share
 * holds still through the fade.
 */
const HOLD_CSS = `
*, *::before, *::after { view-transition-name: none !important; }
:root { view-transition-name: root !important; }
::view-transition-group(root), ::view-transition-image-pair(root) { animation: none !important; }
::view-transition-old(root), ::view-transition-new(root) {
    animation: none !important;
    mix-blend-mode: plus-lighter !important;
}
`;

/** Adopt {@link HOLD_CSS} for one transition; returns its release. */
export function holdPage(): () => void {
    // Every engine with View Transitions has constructable stylesheets, which a
    // `style-src` policy does not block.
    if (typeof CSSStyleSheet !== "function" || !document.adoptedStyleSheets) {
        return () => {};
    }
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(HOLD_CSS);
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
    return () => {
        document.adoptedStyleSheets = document.adoptedStyleSheets.filter(
            (adopted) => adopted !== sheet,
        );
    };
}

/** Cross-fade the captured page. Call once the transition is ready, before its
 *  first frame: a transition with no running animation ends at once. */
export function fadePage(): void {
    const fade = (image: "old" | "new", from: number, to: number): void => {
        try {
            document.documentElement.animate([{ opacity: from }, { opacity: to }], {
                ...FADE,
                pseudoElement: `::view-transition-${image}(root)`,
            });
        } catch {
            /* KEEP: a skipped transition has no images left to fade. */
        }
    };
    fade("old", 1, 0);
    fade("new", 0, 1);
}

/** Fade elements in from nothing; settles when the last fade does. */
export function fadeInElements(elements: readonly HTMLElement[]): Promise<unknown> {
    return Promise.all(
        elements.map(
            (element) =>
                element.animate([{ opacity: 0 }, {}], { ...FADE, fill: "none" }).finished,
        ),
    );
}
