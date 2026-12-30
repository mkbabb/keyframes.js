/**
 * What a browser oracle needs: the engines an installed Playwright carries, and
 * the library's own source bundled into one script a blank page can run.
 *
 * `KF_PLAYWRIGHT_DIR` names the install; without one the suite skips, so a
 * browserless `vitest run` stays green. `KF_ENGINE` picks the engine
 * (`chromium` by default, or `webkit`), one engine per run.
 */
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { rolldown } from "rolldown";

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");

export const ENGINE = process.env.KF_ENGINE ?? "chromium";

/** The engine's launcher, or `null` where no Playwright is installed. */
export function browserType(): any {
    const requireFrom = createRequire(
        path.join(process.env.KF_PLAYWRIGHT_DIR ?? REPO, "package.json"),
    );
    for (const name of ["playwright-core", "@playwright/test"]) {
        try {
            return requireFrom(name)[ENGINE];
        } catch {
            /* try the next package */
        }
    }
    return null;
}

/** Bundle a source module's exports onto `globalThis.kf` as one script. */
export async function bundleSource(module: string): Promise<string> {
    const bundle = await rolldown({ input: path.join(REPO, module) });
    try {
        const { output } = await bundle.generate({
            format: "iife",
            name: "kf",
            codeSplitting: false,
        });
        return output[0].code;
    } finally {
        await bundle.close();
    }
}
