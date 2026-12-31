import type { Plugin } from "vite";

interface FirstLoadOptions {
    /** The faces the first paint is set in, by file name (less hash and extension). */
    fonts: readonly string[];
    /** A dynamic chunk every page waits for before it mounts. */
    engine: string;
    /** Home's chunk name is never fetched ahead; a scene's is `<Scene>Scene`. The
     *  controls pane's chunk, which a scene page shows at rest on these screens. */
    pane: string;
    /** The screens on which a scene page shows the pane at rest. */
    paneAtRest: string;
}

/**
 * The page's head names every file the page it is about to show waits for, so
 * they are asked for together and not one discovery after another:
 *
 *  · the faces the first paint is set in. They were written into the stylesheet
 *    (base64, three fifths of its compressed weight), so nothing could be
 *    painted before all of them had arrived;
 *  · the engine's chunk: the app mounts on it, and it was found only once the
 *    entry had been fetched and run, one more round trip;
 *  · the chunks of the scene the address asks for, and of the controls pane
 *    where that scene shows it at rest. The address is a hash, so a short
 *    script reads it, against the list the build writes (`#kf-scene-chunks`,
 *    sceneChunkMapPlugin, which runs first).
 *
 * The build fails when a file named here is not in it.
 */
export function firstLoadPlugin({ fonts, engine, pane, paneAtRest }: FirstLoadOptions): Plugin {
    return {
        name: "kf-first-load",
        enforce: "post",
        transformIndexHtml: {
            order: "post",
            handler(html, ctx) {
                const { bundle } = ctx;
                if (!bundle) return html;
                const files = Object.keys(bundle);
                const links = fonts.map((face) => {
                    const file = files.find((f) => f.endsWith(".woff2") && f.includes(`/${face}-`));
                    if (!file) throw new Error(`kf-first-load: the build has no face named ${face}`);
                    return `<link rel="preload" as="font" type="font/woff2" href="./${file}" crossorigin>`;
                });
                const listed = JSON.parse(/id="kf-scene-chunks">([^<]*)</.exec(html)?.[1] ?? "{}") as Record<string, string[]>;
                for (const name of [engine, pane]) {
                    if (!listed[name]?.length) throw new Error(`kf-first-load: the build has no chunk named ${name}`);
                }
                for (const file of listed[engine]!) links.push(`<link rel="modulepreload" crossorigin href="./${file}">`);
                const script = `(function () {
                var scene = /^#\\/([a-z]+)/.exec(location.hash);
                if (!scene) return;
                var chunks = JSON.parse(document.getElementById("kf-scene-chunks").textContent);
                var names = [scene[1].charAt(0).toUpperCase() + scene[1].slice(1) + "Scene"];
                if (matchMedia(${JSON.stringify(paneAtRest)}).matches || /[?&]sheet=1\\b/.test(location.hash)) names.push(${JSON.stringify(pane)});
                names.forEach(function (name) {
                    (chunks[name] || []).forEach(function (file) {
                        var href = new URL(file, document.baseURI).href;
                        if (document.querySelector('link[href="' + href + '"]')) return;
                        var link = document.createElement("link");
                        if (/\\.css$/.test(file)) { link.rel = "preload"; link.setAttribute("as", "style"); }
                        else link.rel = "modulepreload";
                        link.crossOrigin = "";
                        link.href = href;
                        document.head.appendChild(link);
                    });
                });
            })();`;
                // The faces come before the scripts and the stylesheet in the
                // head: small, and wanted by the first painted text.
                return html
                    .replace(/(?=<script type="module")/, `${links.join("\n      ")}\n      `)
                    .replace("</head>", `<script>${script}</script>\n</head>`);
            },
        },
    };
}
