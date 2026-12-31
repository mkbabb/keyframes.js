import type { Plugin } from "vite";

/** Glass 11.4.1's follow loop: each animation frame places the floating body. */
const FOLLOW =
    /let (\w+) = \(\) => \{\s*(\w+)\(\), (\w+) = requestAnimationFrame\(\1\);\s*\};\s*\3 = requestAnimationFrame\(\1\);(?=\s*\}\s*function \w+\(\) \{\s*let \w+ = (\w+)\.value, \w+ = \w+\(\);\s*if \(!\w+ \|\| !\w+\?\.showPopover)/;

/** Glass's Slider with its held body placed after a frame is drawn, not at its start. */
export function sliderFollow(code: string): string | null {
    if (!FOLLOW.test(code)) return null;
    return code.replace(
        FOLLOW,
        (_all, frame: string, place: string, handle: string, body: string) => `let ${frame} = () => {
				${body}.value?.hasAttribute("data-placed") ? ${place}() : setTimeout(() => ${handle} && ${place}()), ${handle} = requestAnimationFrame(${frame});
			};
			${handle} = requestAnimationFrame(${frame});`,
    );
}

/**
 * While a Slider is held, its floating body reads the slider's box and its
 * ancestors' styles in every frame. It read them first thing in the frame,
 * before the value under the finger had been written, so the browser styled and
 * laid out the page there and then again for the value: two passes a frame, on
 * a phone the difference between a smooth drag and a rough one. Read once the
 * frame is drawn, the same boxes cost nothing. The engine itself keeps the body
 * on the slider (its anchor), so nothing is seen later than before; a body that
 * the script places (`data-placed`: no anchor, or an ancestor moving) is still
 * placed in the frame.
 *
 * The build fails once glass's loop changes: delete this plugin then.
 */
export function sliderFollowPlugin(): Plugin {
    let found = false;
    return {
        name: "slider-follow",
        apply: "build",
        transform(code, id) {
            if (!/@mkbabb[\\/]glass-ui[\\/]dist[\\/]slider-[^\\/]*\.js$/.test(id)) return null;
            const next = sliderFollow(code);
            if (next === null) return null;
            found = true;
            return { code: next, map: null };
        },
        buildEnd(error) {
            if (!error && !found) this.error("glass-ui's Slider no longer follows its root as sliderFollowPlugin expects: delete the plugin");
        },
    };
}
