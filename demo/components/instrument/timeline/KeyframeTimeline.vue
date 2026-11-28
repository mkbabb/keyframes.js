<template>
    <!-- THE TIMELINE IS THE CHANNEL (owner, FIFTY-FOURTH C). No copy of the
         subject and no keyframes of its own: the track is the channel's stops
         where keyframes.js placed them and its clock, a press seeks the
         channel, so the element the scene paints (any skin, any scene) is the
         one that moves; the frame under it is the CSS of the moment. The pane
         host draws the one frame; this is its body. -->
    <div class="flex flex-col gap-3" data-timeline>
        <CardContent class="relative p-0">
            <ConfiguratorLayer label="Timeline" default-open body-class="flex grow flex-col gap-3 space-y-0 pb-4">
                <LaneTrack
                    :class="[
                        'kf-focus-ring timeline-track relative h-12 rounded-[var(--radius-field)] border border-border bg-muted cursor-pointer select-none overflow-x-clip overflow-y-visible touch-pan-y',
                    ]"
                    :data-empty="stops.length === 0 ? 'true' : undefined"
                    scrub-label="Playhead — scrub the animation"
                    :value="progress * 100"
                    :value-text="`${Math.round(progress * 100)}%`"
                    :step="1"
                    :page-step="10"
                    :ticks="TICKS"
                    :playhead="stops.length > 0 ? progress * 100 : null"
                    @scrub-start="onScrubStart"
                    @scrub="onScrub"
                    @scrub-end="onScrubEnd"
                >
                    <template #scrub="{ beginDrag }">
                        <div
                            v-for="stop in stops"
                            :key="stop.id"
                            class="kf-focus-ring timeline-stop absolute top-1/2 z-controls cursor-grab"
                            :data-state="restingId === stop.id ? 'current' : undefined"
                            :aria-current="restingId === stop.id ? 'true' : undefined"
                            :data-stop-id="stop.id"
                            role="slider"
                            tabindex="0"
                            :aria-label="`Keyframe ${stop.selector}: drag or arrow to move, Enter to go to it`"
                            :aria-valuenow="Math.round(stop.percent)"
                            :aria-valuetext="stop.selector"
                            aria-valuemin="0"
                            aria-valuemax="100"
                            :style="{ left: `${dragAt?.id === stop.id ? dragAt.percent : stop.percent}%` }"
                            @pointerdown.stop="onStopPointerDown($event, stop, beginDrag)"
                            @keydown="onStopKeydown($event, stop)"
                        ></div>
                    </template>
                </LaneTrack>

                <!-- The frame: the CSS of the moment at the playhead, in the
                     editor's inks. Resting on a stop it is that stop's rule as
                     value.js parsed it; between stops it is what keyframes.js
                     computes. One line per animated property, so its box holds
                     its height between the two. -->
                <div
                    v-if="frame.lines.length > 0"
                    class="timeline-frame text-mono-small tabular-nums w-full"
                    data-register="code"
                    data-timeline-frame
                    role="region"
                    tabindex="0"
                    aria-label="The frame at the playhead"
                >
                    <div
                        v-for="(line, i) in frameLines"
                        :key="i"
                        :class="{ 'timeline-frame-decl': i > 0 && i < frameLines.length - 1 }"
                    ><span
                        v-for="(token, j) in line"
                        :key="j"
                        :style="token.ink ? { color: CODE_INK[token.ink] } : undefined"
                        >{{ token.text }}</span
                    ></div>
                </div>
                <p v-else-if="stops.length === 0" class="text-caption text-muted-foreground">No keyframes.</p>
            </ConfiguratorLayer>
        </CardContent>

        <!-- The verbs, in the pane's ribbon under its one hairline: a centred
             glass dock, the Keyframes sheet's idiom (owner [42]). A timeline
             with no ribbon in the document keeps them here. -->
        <Teleport to="#timeline-ribbon-target" :disabled="!ribbonHost" defer>
            <div class="ribbon-dock flex justify-center">
                <GlassDock fit-content :collapse="false">
                    <Tooltip>
                        <TooltipTrigger as-child>
                            <DockControl
                                shape="icon"
                                aria-label="Add a keyframe at the playhead"
                                :disabled="!canAdd"
                                data-timeline-verb="add"
                                @click="addAtPlayhead()"
                            >
                                <DiamondPlus class="icon-sm" aria-hidden="true" />
                            </DockControl>
                        </TooltipTrigger>
                        <TooltipContent>Add a keyframe here</TooltipContent>
                    </Tooltip>
                    <Tooltip>
                        <TooltipTrigger as-child>
                            <DockControl
                                shape="icon"
                                aria-label="Remove this keyframe"
                                :disabled="!canRemoveHere"
                                data-timeline-verb="remove"
                                @click="removeSelectedKeyframe()"
                            >
                                <DiamondMinus class="icon-sm" aria-hidden="true" />
                            </DockControl>
                        </TooltipTrigger>
                        <TooltipContent>Remove this keyframe</TooltipContent>
                    </Tooltip>
                    <DockSeparator />
                    <Tooltip>
                        <TooltipTrigger as-child>
                            <DockControl
                                shape="icon"
                                aria-label="Copy keyframes"
                                data-timeline-verb="copy"
                                :disabled="stops.length === 0"
                                @click="copyKeyframes()"
                            >
                                <Copy class="icon-sm" aria-hidden="true" />
                            </DockControl>
                        </TooltipTrigger>
                        <TooltipContent>Copy keyframes</TooltipContent>
                    </Tooltip>
                </GlassDock>
            </div>
        </Teleport>
    </div>
</template>

<script setup lang="ts">
import { computed, h, onMounted, ref, toRef, watch } from "vue";
import { useDebounceFn } from "@vueuse/core";
import { Copy, DiamondMinus, DiamondPlus } from "@lucide/vue";
import { CardContent } from "@mkbabb/glass-ui";
import { ConfiguratorLayer } from "@mkbabb/glass-ui/configurator";
import { DockControl, DockSeparator, GlassDock } from "@mkbabb/glass-ui/dock";
import { Tooltip, TooltipContent, TooltipTrigger } from "@mkbabb/glass-ui/tooltip";
import { toast, ToastAction } from "@mkbabb/glass-ui/toast";
import type { KeyframesAnimation } from "@mkbabb/keyframes.js";
import { getChannelControlsState, useSceneMachine } from "@state";
import { copyWithToast } from "@composables/copyWithToast";
import { useThrottledReadout } from "@composables/useThrottledReadout";
import { PROGRESS_READOUT_HZ } from "@utils/rafConstants";
import LaneTrack, { type LaneTrackBeginDrag, type LaneTrackTick } from "./components/LaneTrack.vue";
import { CODE_INK, tokenizeCSS, type CodeToken } from "../keyframes/utils/codeTokens";
import { useKeyframesState } from "../keyframes/composables/useKeyframesState";
import { useKeyframesParsing } from "../keyframes/composables/useKeyframesParsing";
import { useAnimationSync } from "../pane/channel-controls/composables/useAnimationSync";
import { usePaneShown } from "../pane/composables/usePaneShown";
import { frameCSS, useChannelTimeline, type ChannelStop } from "./composables/useChannelTimeline";

const props = defineProps<{
    /** The channel: its stops, its clock, and what a seek moves. */
    animation: KeyframesAnimation<any>;
    /** Whether the scene is playing (the transport's state). */
    playing?: boolean | undefined;
}>();

const emit = defineEmits<{
    (e: "scrubStart"): void;
    /** Seek the channel (and its group) to `t` ms: the transport's own seek. */
    (e: "seek", t: number): void;
    (e: "scrubEnd"): void;
    (e: "keyframesUpdate", val: { animation: KeyframesAnimation<any> }): void;
}>();

const animation = () => props.animation;
const REPROJECT_REST_MS = 150;
const channel = getChannelControlsState(props.animation);
const machine = useSceneMachine();

// The Keyframes sheet's buffer is re-projected through its own path after
// every recompile here, so the two surfaces show one @keyframes.
const { updateCSSAnimationKeyframesStringFromAnimation: reproject } = useKeyframesParsing(
    props.animation,
    useKeyframesState(props.animation),
    (_e, val) => emit("keyframesUpdate", val),
);

// A held arrow key is many commits: the sheet's buffer (a formatter pass) is
// re-projected once they rest.
const reprojectSoon = useDebounceFn(() => void reproject(), REPROJECT_REST_MS);
const timeline = useChannelTimeline(animation, {
    source: toRef(channel, "keyframesText"),
    onCommit: (anim) => {
        emit("keyframesUpdate", { animation: anim });
        void reprojectSoon();
        repaint();
    },
});
const { stops } = timeline;

// ── The clock ────────────────────────────────────────────────────────────────
// The channel's own read-back, running only while the pane can be seen (a
// parked phone sheet reads nothing per frame).
const paneShown = usePaneShown();
const { currentT, wake } = useAnimationSync(
    animation,
    toRef(() => props.playing ?? false),
    paneShown,
);
const duration = () => props.animation.options.duration;
const progress = computed(() => {
    const d = duration();
    return d > 0 ? Math.min(1, Math.max(0, currentT.value / d)) : 0;
});

/** The last instant of an iteration: a seek to the very end of a looping
 *  channel lands on the next iteration's start, so the end is held a hair
 *  short of it (the 100% stop's pose, the playhead on its stop). */
const END = 1 - 1e-4;
/** Seek the channel to `p` (0–1) through the transport's seek. */
const seekTo = (p: number) => {
    wake();
    emit("seek", Math.min(END, Math.max(0, p)) * duration());
};
/** A recompile changes the pose at a held playhead: seek it in place. */
const repaint = () => {
    if (!props.playing) seekTo(progress.value);
};

// ── The frame (a readout: live while playing, a few times a second) ─────────
const frameProgress = ref(progress.value);
const readout = useThrottledReadout(PROGRESS_READOUT_HZ);
watch(progress, (p) => {
    if (props.playing) readout.maybeFlush(performance.now(), () => (frameProgress.value = p));
    else readout.reconcile(performance.now(), () => (frameProgress.value = p));
});
watch(
    () => props.playing,
    () => readout.reconcile(performance.now(), () => (frameProgress.value = progress.value)),
);
const frame = computed(() => timeline.frameAt(frameProgress.value, !props.playing));
/** The frame's CSS in the editor's inks, one row per line; a declaration's
 *  own indent is the row's (a long value wraps under its value, never under
 *  the property). */
const frameLines = computed<CodeToken[][]>(() => {
    const lines: CodeToken[][] = [[]];
    for (const token of tokenizeCSS(frameCSS(frame.value))) {
        token.text.split("\n").forEach((part, i) => {
            if (i > 0) lines.push([]);
            const line = lines[lines.length - 1]!;
            const text = line.length === 0 ? part.trimStart() : part;
            if (text) line.push({ text, ink: token.ink });
        });
    }
    // The rule's selector is a keyframe stop: the editor's stop ink.
    for (const token of lines[0] ?? []) if (token.ink === "number") token.ink = "stop";
    return lines;
});

/** The stop the playhead rests on (paused there), if any. */
const restingId = computed(() =>
    props.playing ? null : (timeline.restingStop(progress.value)?.id ?? null),
);

// ── The track ───────────────────────────────────────────────────────────────
const TICKS: LaneTrackTick[] = [0, 25, 50, 75, 100].map((t) => ({ key: t, at: t, label: `${t}%` }));

const onScrubStart = () => emit("scrubStart");
const onScrub = (percent: number) => seekTo(percent / 100);
const onScrubEnd = () => emit("scrubEnd");

/** Go to a stop: the scene holds there and the element takes its pose. */
const goTo = (stop: ChannelStop) => {
    if (props.playing) machine.dispatch({ type: "PAUSE" });
    seekTo(stop.percent / 100);
};

/** The stop being dragged, drawn at the finger before the recompile lands. */
const dragAt = ref<{ id: number; percent: number } | null>(null);
/** A press that travels less than this (percent) is a tap. */
const TAP_SLOP = 0.75;

const onStopPointerDown = (event: PointerEvent, stop: ChannelStop, beginDrag: LaneTrackBeginDrag) => {
    let session: ReturnType<typeof timeline.beginMove> | null = null;
    let grab = 0;
    const pressed = beginDrag(event, {
        move: (value) => {
            if (!session) {
                if (Math.abs(value - (pressed ?? value)) < TAP_SLOP) return;
                session = timeline.beginMove();
            }
            const at = session.to(stop.id, value - grab);
            dragAt.value = { id: stop.id, percent: at };
            repaint();
        },
        end: () => {
            dragAt.value = null;
            if (session) session.end();
            else goTo(stop);
        },
    });
    if (pressed !== null) grab = pressed - stop.percent;
};

const onStopKeydown = (event: KeyboardEvent, stop: ChannelStop) => {
    const step = event.shiftKey ? 10 : 1;
    const by = { ArrowLeft: -step, ArrowDown: -step, ArrowRight: step, ArrowUp: step }[event.key];
    if (by !== undefined) {
        event.preventDefault();
        event.stopPropagation();
        timeline.move(stop.id, stop.percent + by);
    } else if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        event.stopPropagation();
        goTo(stop);
    } else if (event.key === "Delete" || event.key === "Backspace") {
        event.preventDefault();
        event.stopPropagation();
        removeStop(stop.id);
    }
};

// ── The verbs ───────────────────────────────────────────────────────────────
const canAdd = computed(() => {
    void timeline.revision.value;
    return timeline.canAddAt(progress.value);
});
const canRemoveHere = computed(() => restingId.value !== null && timeline.canRemove.value);

const addAtPlayhead = () => {
    const id = timeline.add(progress.value);
    if (id === null) return;
    // Rest the playhead on the new stop (it sits on the whole percent).
    const stop = stops.value.find((s) => s.id === id);
    if (stop && !props.playing) seekTo(stop.percent / 100);
};

const removeStop = (id: number) => {
    const stop = stops.value.find((s) => s.id === id);
    if (!stop || !timeline.remove(id)) return;
    toast({
        title: `Removed keyframe ${stop.selector}`,
        action: h(ToastAction, { altText: "Undo remove", onClick: () => timeline.undo() }, () => "Undo"),
    });
};

/** Remove the stop the playhead rests on (the dock's verb and Delete). */
const removeSelectedKeyframe = () => {
    if (restingId.value !== null) removeStop(restingId.value);
};

const copyKeyframes = async () => {
    const text = channel.keyframesText || (await reproject());
    if (text) await copyWithToast(text, "CSS copied to clipboard");
};

// The ribbon the verbs teleport to is a LATER sibling in the pane host, so its
// element exists only once the whole tree is in.
const ribbonHost = ref(false);
onMounted(() => {
    ribbonHost.value = document.getElementById("timeline-ribbon-target") !== null;
});

// The channel commands the keyboard binds (Delete, Mod+Z, Mod+Shift+Z).
defineExpose({
    removeSelectedKeyframe,
    undo: () => void timeline.undo(),
    redo: () => void timeline.redo(),
});
</script>

<style scoped>
/* The visible diamond; the lane is inset by half its current diagonal
   (√2⁄2 × 1.25 = 0.8839), so an end stop sits inside the band. */
:deep(.timeline-track) {
    --timeline-diamond: 1rem;
    --lane-track-inset: calc(var(--timeline-diamond) * 0.8839);
    --timeline-hit: 24px;
}
@media (pointer: coarse) {
    :deep(.timeline-track) {
        --timeline-hit: var(--touch-target, 2.75rem);
    }
}
.timeline-stop {
    width: var(--timeline-diamond);
    height: var(--timeline-diamond);
    translate: -50% -50%;
    rotate: 45deg;
    border-radius: 0.2rem;
    border: 2px solid color-mix(in oklab, var(--foreground) 50%, transparent);
    background: var(--background);
    transition:
        scale var(--duration-fast) var(--ease-standard),
        background-color var(--duration-fast) var(--ease-standard),
        border-color var(--duration-fast) var(--ease-standard);
}
.timeline-stop:hover {
    border-color: var(--primary);
}
.timeline-stop[data-state="current"] {
    background: var(--primary);
    border-color: var(--primary);
    scale: 1.25;
}
.timeline-stop:active {
    cursor: grabbing;
}
/* A pointer and touch pad centred on the diamond, axis-aligned. */
.timeline-stop::before {
    content: "";
    position: absolute;
    top: 50%;
    left: 50%;
    width: var(--timeline-hit);
    height: var(--timeline-hit);
    transform: translate(-50%, -50%) rotate(-45deg);
}
/* Reduced motion: the current stop is told by its fill, which fades; it does
   not grow. */
@media (prefers-reduced-motion: reduce) {
    .timeline-stop[data-state="current"] {
        scale: 1;
    }
}
.timeline-frame {
    /* Nothing scrolls sideways: a long value wraps at its own spaces. */
    white-space: pre-wrap;
    overflow-wrap: anywhere;
    padding: 0.75rem;
    border-radius: var(--radius-field);
    background: color-mix(in oklab, var(--muted) 60%, transparent);
}
/* A declaration sits two characters in; its wrapped value hangs two more. */
.timeline-frame-decl {
    padding-inline-start: 4ch;
    text-indent: -2ch;
}
</style>
