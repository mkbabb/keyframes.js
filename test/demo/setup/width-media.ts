/**
 * `matchMedia` answering from `window.innerWidth`, live, as a browser's does.
 * jsdom has none. Import it before the module under test: one that keeps its
 * query takes it as it loads.
 */
Object.defineProperty(window, "matchMedia", {
    configurable: true,
    writable: true,
    value: (media: string) => ({
        media,
        get matches() {
            return [...media.matchAll(/\((max|min)-width: (\d+)px\)/g)].every(([, kind, px]) =>
                kind === "max" ? window.innerWidth <= Number(px) : window.innerWidth >= Number(px),
            );
        },
        addEventListener: () => {},
        removeEventListener: () => {},
    }),
});
