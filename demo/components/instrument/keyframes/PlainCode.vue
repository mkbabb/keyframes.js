<template>
    <!-- The buffer's text as the editor will draw it: the same font, line
         height, gutter, wrapping and inks, with no editor behind it. -->
    <pre
        class="plain-code"
        :data-numbered="lineNumbers ? '' : undefined"
        :style="{
            fontFamily: font.fontFamily,
            fontSize: `${font.fontSize}px`,
            lineHeight: `${font.lineHeight}px`,
            paddingBlock: `${padding}px`,
        }"
    ><span v-for="(line, i) in lines" :key="i" class="plain-code__line"><span
        v-if="lineNumbers"
        class="plain-code__number"
        aria-hidden="true"
    >{{ i + 1 }}</span><code class="plain-code__text" :style="{ '--hang': `${line.hang}ch` }"><template
        v-for="(word, w) in line.words"
        :key="w"
    ><span v-if="word.length" class="plain-code__word"><span
        v-for="(token, t) in word"
        :key="t"
        :class="{ 'plain-code__stop': token.ink === 'stop' }"
        :style="token.ink ? { color: CODE_INK[token.ink] } : undefined"
    >{{ token.text }}</span></span><template v-else>{{ " " }}</template></template></code></span></pre>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { CODE_INK, tokenizeCSS, type CodeToken } from "./utils/codeTokens";
import type { CodeFont } from "./utils/codeFont";

const props = defineProps<{
    text: string;
    font: CodeFont;
    lineNumbers: boolean;
    /** The block padding, in px (the editor's `padding` option). */
    padding: number;
}>();

interface Line {
    /** Runs of tokens with no space in them; an empty run is one space. The
     *  editor breaks a line at its spaces only, and so does this. */
    words: CodeToken[][];
    /** Where a wrapped line starts, in columns: one indent under its own line. */
    hang: number;
}

const lines = computed<Line[]>(() => {
    const step = Math.min(4, ...[...props.text.matchAll(/^ +(?=\S)/gm)].map((m) => m[0].length));
    const out: Line[] = [{ words: [], hang: step }];
    let word: CodeToken[] | null = null;
    for (const token of tokenizeCSS(props.text)) {
        for (const text of token.text.split(/(\n| )/)) {
            const line = out[out.length - 1]!;
            if (text === "") continue;
            if (text === "\n") {
                out.push({ words: [], hang: step });
                word = null;
            } else if (text === " ") {
                if (line.words.every((w) => w.length === 0)) line.hang += 1;
                line.words.push([]);
                word = null;
            } else {
                if (!word) line.words.push((word = []));
                word.push({ text, ink: token.ink });
            }
        }
    }
    return out;
});
</script>

<style scoped>
.plain-code {
    margin: 0;
    /* The editor's own feature settings (`fontLigatures`). */
    font-feature-settings: "liga" on, "calt" on;
    font-weight: normal;
    letter-spacing: 0;
    color: var(--foreground);
    pointer-events: none;
    user-select: none;
}
.plain-code__line {
    display: flex;
    min-block-size: 1lh;
}
/* Two digits and the 8 px decoration lane: `lineNumbersMinChars`,
   `lineDecorationsWidth`. */
.plain-code__number {
    flex: none;
    inline-size: round(2ch, 1px);
    margin-inline-end: 8px;
    text-align: end;
    color: var(--muted-foreground);
}
.plain-code__text {
    display: block;
    flex: 1 1 0;
    min-inline-size: 0;
    max-inline-size: 80ch;
    padding-inline-start: var(--hang);
    text-indent: calc(-1 * var(--hang));
    font: inherit;
    white-space: pre-wrap;
    overflow-wrap: normal;
}
.plain-code__word {
    white-space: pre;
}
.plain-code__stop {
    font-weight: bold;
}
</style>
