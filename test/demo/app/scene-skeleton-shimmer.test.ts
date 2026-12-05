/**
 * C3-KF-01 (OD19 repair 3, OD19-V6 "skeleton shimmer", all apps) — the scene
 * fallback wears glass's owner-ruled Skeleton `shimmer` (glass 10.1.1,
 * O-102b(3)): the producer's travelling sheen, not a local animation and not
 * the breathe. The prop shipped in 10.1.1 (with the dock collapse closing its
 * seats' overlays). The pin is now exactly 11.1.4 with the registry's integrity
 * (value.js X §0hz.glass11; 10.1.3 was the dock-anchor cure, COHESION §0hb.2;
 * 11.0.0 moved DockTrigger to its own subpath and needs reka-ui >= 2.10;
 * 11.0.1 rounds the dock's end in every state and makes the labelled control's
 * hover plate a capsule; 11.0.2 makes the slider lens opt-in, waits 6 s to
 * fold the dock and needs reka-ui >= 2.10.1; 11.1.0 holds a slider under the
 * hand while a clock drives it, makes the stadium the dock's default corner and
 * lets the `.dark` class alone decide the theme; 11.1.1 has every surface leave
 * on one visible curve and say so with `leave-finished`, fades it under reduced
 * motion, and stills only its own motion there; 11.1.2 and 11.1.3 run the dock's
 * springs and glass's exits on a clock bounded to one 30 Hz frame and grow each
 * spring's clock to its end; 11.1.4 makes a leaving list, menu, popover, dialog
 * or sheet inert, lets presses through it, returns focus to its trigger once the
 * close has painted, sends `leave-finished` after the last painted frame, and
 * lets a consumer fade the detent sheet whole through `--sheet-fade`).
 */
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { mount } from "@vue/test-utils";
import SceneSkeleton from "../../../demo/app/SceneSkeleton.vue";

const ROOT = join(__dirname, "../../..");
const GLASS_11_1_4_INTEGRITY =
    "sha512-UkmVJRnenUcpFbKw1Z4Ra8BOFVk3ZIrY/wVQwym99hS5HX7U2UNWgiXwsthiwQhJ0SzEJAeJmj885LN5SzTN/g==";

describe("SceneSkeleton — glass's shimmer", () => {
    it("pins @mkbabb/glass-ui to exactly 11.1.4, lockfile integrity equal to the registry's", () => {
        const pkg = JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8"));
        expect(pkg.devDependencies["@mkbabb/glass-ui"]).toBe("11.1.4");
        const lock = JSON.parse(readFileSync(join(ROOT, "package-lock.json"), "utf8"));
        const entry = lock.packages["node_modules/@mkbabb/glass-ui"];
        expect(entry.version).toBe("11.1.4");
        expect(entry.integrity).toBe(GLASS_11_1_4_INTEGRITY);
    });

    it("the stage placeholder's Skeleton carries the producer's shimmer", () => {
        const wrapper = mount(SceneSkeleton);
        const sheen = wrapper.find(".scene-skeleton__sheen");
        expect(sheen.exists()).toBe(true);
        expect(sheen.attributes("data-shimmer")).toBeDefined();
        wrapper.unmount();
    });
});
