<template>
    <!-- THE TIMELINE IS THE CHANNEL (owner, FIFTY-FOURTH C). No copy of the
         subject and no keyframes of its own: the track is the channel's stops
         where keyframes.js placed them and its clock, a press seeks the
         channel, so the element the scene paints (any skin, any scene) is the
         one that moves; the frame under it is the CSS of the moment. The pane
         host draws the one frame; this is its body. -->
    <div class="flex flex-col gap-3" data-timeline>
        <div class="relative">
            <ConfiguratorLayer label="Timeline" default-open class="timeline-layer" body-class="flex grow flex-col gap-3 space-y-0 pb-4">
                <LaneTrack
                    ref="trackRef"
                    :class="[
                        'focus-ring timeline-track relative h-12 rounded-[var(--radius-field)] border border-border bg-muted cursor-pointer select-none overflow-x-clip overflow-y-visible touch-pan-y',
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
                        <!-- A stop comes and goes by fading where it stands (Add,
                             Remove, Undo), never in one frame: one born after
                             the pane opened fades in; one that leaves is drawn
                             for a moment as an inert ghost, fading out. -->
                        <div
                            v-for="stop in stops"
                            :key="stop.id"
                            class="focus-ring timeline-stop absolute top-1/2 z-controls cursor-grab"
                            :data-born="bornIds.has(stop.id) ? '' : undefined"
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
                        <div
                            v-for="gone in leaving"
                            :key="`gone-${gone.id}`"
                            class="timeline-stop-gone absolute top-1/2 z-controls"
                            :data-state="gone.current ? 'current' : undefined"
                            :style="{ left: `${gone.percent}%` }"
                            aria-hidden="true"
                        ></div>
                    </template>
                </LaneTrack>

                <!-- The frame: the CSS of the moment at the playhead. Resting on
                     a stop it is that stop's rule as value.js parsed it; between
                     stops it is what keyframes.js computes. -->
                <TimelineFrame v-if="frame.lines.length > 0" :words="frameWords" :reserve="reserveWords" />
                <p v-else-if="stops.length === 0" class="text-caption text-muted-foreground">No keyframes.</p>
            </ConfiguratorLayer>
        </div>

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
import { computed, h, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, toRef, useTemplateRef, watch } from "vue";
import { useDebounceFn } from "@vueuse/core";
import { Copy, DiamondMinus, DiamondPlus } from "@lucide/vue";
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
import TimelineFrame from "./components/TimelineFrame.vue";
import { tokenizeCSS, type CodeToken } from "../keyframes/utils/codeTokens";
import { useKeyframesState } from "../keyframes/composables/useKeyframesState";
import { useKeyframesParsing } from "../keyframes/composables/useKeyframesParsing";
import { useAnimationSync } from "../pane/channel-controls/composables/useAnimationSync";
import { useClockGlide } from "./composables/useClockGlide";
import { prefersReducedMotion, useFadeThrough } from "./composables/useFadeThrough";
import { usePaneShown } from "../pane/composables/usePaneShown";
import {
    frameCSS,
    frameReserve,
    useChannelTimeline,
    valueWords,
    type ChannelStop,
} from "./composables/useChannelTimeline";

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
        refreshReserveSoon();
    },
    // each blend frame re-poses the element at the playhead the blend holds,
    // or, once a hand has the clock, wherever the clock stands
    onBlendFrame: (at) => {
        if (!props.playing) seekTo(at ?? clockNow());
    },
    clock: () => clockNow(),
    clockRests: () => !props.playing && glide.target.value === null && !scrubbing && dragAt.value === null,
    swapUnseen: (swap) => prefersReducedMotion() && fade.fadeThrough(swap),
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
/** A recompile changes the pose at a held playhead: seek it in place. The
 *  clock is read exactly: its frame-late mirror would pull a walk back a
 *  frame, and the walk would take that for another hand. */
const repaint = () => {
    if (!props.playing) seekTo(clockNow());
};
/** The held playhead an edit blends its pose at; none while playing. */
const heldAt = (): number | null => (props.playing ? null : Math.min(END, clockNow()));

// ── The walk to a stop ──────────────────────────────────────────────────────
// The clock exactly as it stands (the walk reads it each frame), and how fast
// it was moving at the press (the walk leaves at that speed).
const clockNow = () => {
    const d = duration();
    return d > 0 ? Math.min(1, Math.max(0, props.animation.effectiveT / d)) : 0;
};
const glide = useClockGlide({ read: clockNow, seek: seekTo });
// Under reduced motion the element travels nowhere: it fades out, takes the
// new pose unseen, and fades back in.
const fade = useFadeThrough(() => props.animation.targets ?? []);
/** The playing clock's speed (progress per ms): one loop per duration, run
 *  backwards on a reversed iteration. */
const loopSpeed = () => {
    const d = duration();
    return d > 0 ? (props.animation.reversed ? -1 : 1) / d : 0;
};
// Play takes the clock back: a walk ends where it stands; a blend in flight
// runs on where the clock goes (it eases out, it never ends in one frame).
watch(
    () => props.playing,
    (playing) => {
        if (!playing) return;
        glide.cancel();
        fade.drop();
        timeline.yieldClock();
    },
);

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
/** The frame's CSS text: the rows below follow it only when it changes. */
const frameText = computed(() => frameCSS(frame.value));
/** The frame's CSS in the editor's inks, one row per line; a declaration's
 *  own indent is the row's (a long value wraps under its value, never under
 *  the property). */
const frameLines = computed<CodeToken[][]>(() => {
    const lines: CodeToken[][] = [[]];
    for (const token of tokenizeCSS(frameText.value)) {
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
/** Each row in words: the tokens between the spaces outside parentheses (the
 *  reserve's words, `valueWords`, split the same text the same way). */
const frameWords = computed<CodeToken[][][]>(() =>
    frameLines.value.map((line) => {
        const words: CodeToken[][] = [];
        let word: CodeToken[] = [];
        let depth = 0;
        for (const token of line) {
            if (token.ink === null && depth === 0) {
                if (word.length) words.push(word);
                word = [];
                continue;
            }
            word.push(token);
            for (const ch of token.text) depth = Math.max(0, depth + (ch === "(" ? 1 : ch === ")" ? -1 : 0));
        }
        if (word.length) words.push(word);
        return words;
    }),
);

// The reserve: read at mount, then once per recompile, never per frame of a
// drag or a blend (the end of either is a commit). After an edit it is read
// when the page is idle, off the press's own frame: the old reserve holds
// meanwhile, and a new height eases in.
const reserveWords = shallowRef<string[][][]>([]);
const refreshReserve = () => {
    reserveSoon = 0;
    reserveWords.value = frameReserve(props.animation, stops.value).map((layer) =>
        frameCSS(layer)
            .split("\n")
            .map((line) => valueWords(line)),
    );
};
let reserveSoon = 0;
const refreshReserveSoon = () => {
    if (reserveSoon) return;
    reserveSoon =
        typeof requestIdleCallback === "function"
            ? requestIdleCallback(refreshReserve, { timeout: 250 })
            : window.setTimeout(refreshReserve, 50);
};
onBeforeUnmount(() => {
    if (!reserveSoon) return;
    if (typeof cancelIdleCallback === "function") cancelIdleCallback(reserveSoon);
    else window.clearTimeout(reserveSoon);
});
const trackRef = useTemplateRef<{ hostEl: HTMLElement | null }>("trackRef");

// ── A stop's coming and going ───────────────────────────────────────────────
/** The stops there when the pane opened: they are simply there; any later one
 *  fades in. */
const openedWith = new Set(stops.value.map((s) => s.id));
const bornIds = computed(() => new Set(stops.value.filter((s) => !openedWith.has(s.id)).map((s) => s.id)));
/** Stops that just left, drawn where they stood while they fade out. */
const leaving = shallowRef<Array<{ id: number; percent: number; current: boolean }>>([]);
const GONE_MS = 160;
const goneTimers = new Set<number>();
watch(stops, (next, prev) => {
    const kept = new Set(next.map((s) => s.id));
    const gone = prev.filter((s) => !kept.has(s.id));
    if (gone.length === 0) return;
    const ids = new Set(gone.map((s) => s.id));
    leaving.value = [
        ...leaving.value.filter((g) => !ids.has(g.id)),
        ...gone.map((s) => ({ id: s.id, percent: s.percent, current: restingId.value === s.id })),
    ];
    const timer = window.setTimeout(() => {
        goneTimers.delete(timer);
        leaving.value = leaving.value.filter((g) => !ids.has(g.id));
    }, GONE_MS);
    goneTimers.add(timer);
});
onBeforeUnmount(() => goneTimers.forEach((t) => window.clearTimeout(t)));

/** The stop the playhead rests on (paused there), if any; while the clock
 *  walks to a stop, that stop (it answers the press at once). */
const goingTo = ref<number | null>(null);
const restingId = computed(() =>
    props.playing ? null : (goingTo.value ?? timeline.restingStop(progress.value)?.id ?? null),
);

// ── The track ───────────────────────────────────────────────────────────────
const TICKS: LaneTrackTick[] = [0, 25, 50, 75, 100].map((t) => ({ key: t, at: t, label: `${t}%` }));

/** Any hand on the clock ends a walk where it stands; a blend in flight runs
 *  on where the hand takes the clock. */
const takeClock = () => {
    glide.cancel();
    fade.drop();
    goingTo.value = null;
    timeline.yieldClock();
};
/** A scrub is under way (the band's press, or its key, until it lifts). */
let scrubbing = false;
const onScrubStart = () => {
    takeClock();
    scrubbing = true;
    emit("scrubStart");
};
const onScrub = (percent: number) => seekTo(percent / 100);
const onScrubEnd = () => {
    scrubbing = false;
    emit("scrubEnd");
};

/** Go to a stop: the scene holds there, and the clock walks to it (leaving at
 *  the speed it had), so the element turns into the stop's pose. Under
 *  reduced motion it fades out, and back in on the stop. */
const goTo = (stop: ChannelStop) => {
    const v0 = props.playing ? loopSpeed() : 0;
    if (props.playing) machine.dispatch({ type: "PAUSE" });
    // a blend in flight runs on while the clock walks; an earlier seat still
    // owed to a fade gives way to this one
    timeline.yieldClock();
    glide.cancel();
    fade.drop();
    goingTo.value = stop.id;
    const to = Math.min(END, stop.percent / 100);
    const arrived = () => (goingTo.value = null);
    if (prefersReducedMotion()) {
        // already there: nothing to hide
        if (!props.playing && Math.abs(clockNow() - to) < 1e-6) return arrived();
        // a fade already going out takes this seat with what it owes, unseen
        if (fade.fadeThrough(() => (seekTo(to), arrived()), true)) return;
    }
    glide.glideTo(to, v0, arrived);
};
watch(glide.target, (to) => {
    if (to === null) goingTo.value = null;
});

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
                takeClock();
                session = timeline.beginMove();
            }
            const at = session.to(stop.id, value - grab);
            dragAt.value = { id: stop.id, percent: at };
            repaint();
        },
        end: (cancelled) => {
            dragAt.value = null;
            if (session) session.end();
            // a swipe across the band that began on a stop is the page's scroll
            else if (!cancelled) goTo(stop);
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
        timeline.move(stop.id, stop.percent + by, heldAt());
    } else if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        event.stopPropagation();
        goTo(stop);
    } else if (event.key === "Delete" || event.key === "Backspace") {
        event.preventDefault();
        event.stopPropagation();
        // focus stays on the track: the next stop, else the one before, else the band
        const list = stops.value;
        const i = list.findIndex((s) => s.id === stop.id);
        const neighbour = list[i + 1] ?? list[i - 1];
        if (!removeStop(stop.id)) return;
        void nextTick(() => {
            const root = trackHost();
            const next = neighbour && root?.querySelector<HTMLElement>(`[data-stop-id="${neighbour.id}"]`);
            (next || root)?.focus();
        });
    }
};
/** The track's scrub host (the band). */
const trackHost = () => trackRef.value?.hostEl ?? null;

// ── The verbs ───────────────────────────────────────────────────────────────
const canAdd = computed(() => {
    void timeline.revision.value;
    return timeline.canAddAt(progress.value);
});
const canRemoveHere = computed(() => restingId.value !== null && timeline.canRemove.value);

const addAtPlayhead = () => {
    const id = timeline.add(progress.value, heldAt());
    if (id === null) return;
    // Rest the playhead on the new stop (it sits on the whole percent).
    const stop = stops.value.find((s) => s.id === id);
    if (stop && !props.playing) seekTo(stop.percent / 100);
};

/** Remove a stop; its toast's Undo brings back that stop, whatever edit came
 *  after it. Reports whether it went. */
const removeStop = (id: number): boolean => {
    const stop = stops.value.find((s) => s.id === id);
    const removal = stop ? timeline.remove(id, heldAt()) : null;
    if (!stop || !removal) return false;
    // The stop leaving answers the press; the toast mounts two frames on, so
    // its mount and the recompile never share one frame (a phone's budget).
    requestAnimationFrame(() =>
        requestAnimationFrame(() =>
            toast({
                title: `Removed keyframe ${stop.selector}`,
                action: h(
                    ToastAction,
                    { altText: "Undo remove", onClick: () => void timeline.restore(removal, heldAt()) },
                    () => "Undo",
                ),
            }),
        ),
    );
    return true;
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

// The reserve follows the channel: at mount, and on a recompile made elsewhere
// (the Keyframes sheet's buffer).
refreshReserve();
watch(() => channel.keyframesText, refreshReserveSoon);

// The channel commands the keyboard binds (Delete, Mod+Z, Mod+Shift+Z).
defineExpose({
    removeSelectedKeyframe,
    undo: () => void timeline.undo(heldAt()),
    redo: () => void timeline.redo(heldAt()),
});
</script>

<style scoped>
/* On a desk the layer fills its card to the hairline, so its corner follows the
   card's from 1px in, not from the card's padding. */
@media (min-width: 1024px) {
    .timeline-layer {
        --radius-inset: 1px;
    }
}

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
/* A stop born after the pane opened comes in from four fifths of its size; one
   that left fades out where it stood, in six tenths of the time, inert. */
.timeline-stop[data-born] {
    animation: timeline-stop-in var(--duration-fast) var(--ease-standard) backwards;
}
.timeline-stop-gone {
    width: var(--timeline-diamond);
    height: var(--timeline-diamond);
    translate: -50% -50%;
    rotate: 45deg;
    border-radius: 0.2rem;
    border: 2px solid color-mix(in oklab, var(--foreground) 50%, transparent);
    background: var(--background);
    pointer-events: none;
    animation: timeline-stop-out calc(var(--duration-fast) * 0.6) var(--ease-standard) forwards;
}
.timeline-stop-gone[data-state="current"] {
    background: var(--primary);
    border-color: var(--primary);
    scale: 1.25;
}
@keyframes timeline-stop-in {
    from {
        opacity: 0;
        scale: 0.8;
    }
}
@keyframes timeline-stop-out {
    to {
        opacity: 0;
    }
}
@media (prefers-reduced-motion: reduce) {
    .timeline-stop-gone[data-state="current"] {
        scale: 1;
    }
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
/* Reduced motion: the current stop is told by its fill and does not grow (the
   fill's change rides glass's reduced-motion clock). */
@media (prefers-reduced-motion: reduce) {
    .timeline-stop[data-state="current"] {
        scale: 1;
    }
    /* A stop born after the pane opened fades in at its size (glass does
       not still this rule's scale under reduced motion). */
    .timeline-stop[data-born] {
        animation-name: timeline-stop-fade-in;
    }
}
@keyframes timeline-stop-fade-in {
    from {
        opacity: 0;
    }
}
</style>
