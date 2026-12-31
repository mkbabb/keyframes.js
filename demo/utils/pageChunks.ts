/**
 * The page's list of chunks it may fetch ahead (`#kf-scene-chunks`, written by
 * the build, scripts/build/vite/scene-chunk-map.ts): a chunk's name and the
 * files it needs. Absent on the dev server, where nothing is fetched ahead.
 */
const chunkFiles = (): Record<string, string[]> => {
    try {
        return JSON.parse(document.getElementById("kf-scene-chunks")?.textContent ?? "{}");
    } catch {
        return {};
    }
};

/**
 * Fetches the named chunks and evaluates none: a script is linked as a
 * `modulepreload`, a stylesheet as a style `preload`. An import evaluates its
 * module, and an idle period has no deadline over an evaluation. A file already
 * linked is left alone.
 */
export function fetchChunks(names: Iterable<string>): void {
    const listed = chunkFiles();
    for (const name of names) {
        for (const file of listed[name] ?? []) {
            const href = new URL(file, document.baseURI).href;
            if (document.querySelector(`link[href="${href}"]`)) continue;
            const link = document.createElement("link");
            if (file.endsWith(".css")) {
                link.rel = "preload";
                link.setAttribute("as", "style");
            } else {
                link.rel = "modulepreload";
            }
            link.href = href;
            document.head.appendChild(link);
        }
    }
}
