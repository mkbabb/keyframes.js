<template>
    <!-- The frame: the CSS of the moment at the playhead, in the editor's inks.
         Its height holds: under the live rule lie, unseen, the widest forms
         each line takes (every stop's rule and the moment across the loop), and
         the box is as tall as the tallest; should that change (an edit), the
         box eases to it. A line breaks only between words, never inside a
         function. This component is the frame's render boundary: a clock tick
         that leaves the rule's text as it was renders nothing here. -->
    <div
        class="timeline-frame text-mono-small tabular-nums w-full"
        data-register="code"
        :style="boxHeight > 0 ? { height: `${boxHeight}px` } : undefined"
    >
        <div ref="stack" class="timeline-frame-stack">
            <div
                class="timeline-frame-text"
                data-timeline-frame
                role="region"
                tabindex="0"
                aria-label="The frame at the playhead"
            >
                <div
                    v-for="(line, i) in words"
                    :key="i"
                    :class="{ 'timeline-frame-decl': i > 0 && i < words.length - 1 }"
                ><template v-for="(word, j) in line" :key="j"
                    ><span class="timeline-frame-word"
                        ><span
                            v-for="(token, k) in word"
                            :key="k"
                            :style="token.ink ? { color: CODE_INK[token.ink] } : undefined"
                            >{{ token.text }}</span
                        ></span
                    >{{ j < line.length - 1 ? " " : "" }}</template
                ></div>
            </div>
            <div
                v-for="(layer, r) in reserve"
                :key="`reserve-${r}`"
                class="timeline-frame-text timeline-frame-reserve"
                aria-hidden="true"
                data-timeline-frame-reserve
            >
                <div
                    v-for="(line, i) in layer"
                    :key="i"
                    :class="{ 'timeline-frame-decl': i > 0 && i < layer.length - 1 }"
                ><template v-for="(word, j) in line" :key="j"
                    ><span class="timeline-frame-word">{{ word }}</span
                    >{{ j < line.length - 1 ? " " : "" }}</template
                ></div>
            </div>
        </div>
    </div>
</template>

<script setup lang="ts">
import { computed, useTemplateRef } from "vue";
import { useElementSize } from "@vueuse/core";
import { CODE_INK, type CodeToken } from "../../keyframes/utils/codeTokens";

defineProps<{
    /** The live rule: rows of words, each word its inked tokens. */
    words: CodeToken[][][];
    /** The reserve: layers of rows of words, drawn unseen. */
    reserve: string[][][];
}>();

const stack = useTemplateRef<HTMLElement>("stack");
const { height } = useElementSize(stack, undefined, { box: "border-box" });
const boxHeight = computed(() => height.value);
</script>

<style scoped>
/* The box: as tall as its stack, easing to a new height (an edit can change
   the reserve); nothing scrolls sideways out of it. */
.timeline-frame {
    border-radius: var(--radius-field);
    background: color-mix(in oklab, var(--muted) 60%, transparent);
    overflow: hidden;
    transition: height var(--duration-fast) var(--ease-standard);
}
/* Reduced motion: the box takes its new height at once, with no travel (glass
   11.1.1 on no longer stills this rule there). */
@media (prefers-reduced-motion: reduce) {
    .timeline-frame {
        transition-duration: 0s;
    }
}
/* The live rule and its reserve share one cell: the cell is as tall as the
   tallest of them. */
.timeline-frame-stack {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    padding: 0.75rem;
}
.timeline-frame-text {
    grid-area: 1 / 1;
    min-width: 0;
    white-space: pre-wrap;
}
.timeline-frame-reserve {
    visibility: hidden;
    pointer-events: none;
}
/* A declaration sits two characters in; its wrapped value hangs two more. */
.timeline-frame-decl {
    padding-inline-start: 4ch;
    text-indent: -2ch;
}
/* A word (a number, a function, a colour) keeps its line whole; only one
   wider than the whole block breaks, as a last resort. */
.timeline-frame-word {
    display: inline-block;
    max-width: 100%;
    text-indent: 0;
    overflow-wrap: anywhere;
}
</style>
