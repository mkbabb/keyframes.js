import { clampIOSNoZoomFontSize } from "@utils/iosTextEntry";

/** The code font as Monaco takes it. */
export interface CodeFont {
    fontFamily: string;
    fontSize: number;
    lineHeight: number;
}

/**
 * The code font at `size`: the editor's options and the plain text that stands
 * in for it until it is ready read this one record, so the two set the same
 * lines.
 *
 * The family is the demo's one mono authority, `--font-mono`, read once off the
 * document (Monaco takes a font-family string, not a token). The size takes the
 * iOS no-zoom floor. The line height is Monaco's own default (1.5 on a Mac,
 * 1.35 elsewhere), written out so the plain text can read it.
 */
export function codeFont(size: number): CodeFont {
    const fontSize = clampIOSNoZoomFontSize(size);
    return {
        fontSize,
        fontFamily:
            getComputedStyle(document.documentElement).getPropertyValue("--font-mono").trim() || "monospace",
        lineHeight: Math.round((navigator.userAgent.includes("Macintosh") ? 1.5 : 1.35) * fontSize),
    };
}
