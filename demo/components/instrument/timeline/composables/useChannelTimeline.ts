import { computed, ref, shallowRef, type Ref } from "vue";
import type { KeyframesAnimation } from "@mkbabb/keyframes.js";
import { serializeSelector } from "@mkbabb/keyframes.js";
import { serializeCssValue } from "@mkbabb/value.js/css";
import type { CssValue } from "@mkbabb/value.js/value";

/**
 * THE TIMELINE IS THE CHANNEL (owner, FIFTY-FOURTH C: "actually show the
 * current element ... generalized facilities. A true demo of value.js, our CSS
 * compiler, and keyframes.js").
 *
 * The timeline keeps no keyframes and no engine of its own. It reads the
 * channel's compiled template frames (where keyframes.js placed each stop),
 * samples the channel at the playhead (what keyframes.js computes for that
 * moment), and writes the channel's template frames back and recompiles them
 * in place. So the element the scene paints, in whatever skin or scene, is the
 * one the timeline shows and moves.
 */

type Frames = KeyframesAnimation<any>["templateFrames"];

/** A stop on the track: a percent-placed template frame. */
export interface ChannelStop {
    /** The template frame's own id (stable across a move). */
    id: number;
    /** Where the compiler placed it, 0–100. */
    percent: number;
    /** Its selector as keyframes.js writes it (`50%`). */
    selector: string;
}

/** One declaration of the frame at the playhead. */
export interface FrameLine {
    property: string;
    value: string;
}

/** The frame at the playhead: a stop's own rule, or the computed moment. */
export interface ChannelFrame {
    selector: string;
    lines: FrameLine[];
    /** The stop the playhead rests on, when it does. */
    stopId: number | null;
}

/** The playhead rests on a stop within this many percent. */
export const STOP_REST_EPSILON = 0.05;
/** The closest two stops may sit (percent): a move never crosses a neighbour. */
export const STOP_MIN_GAP = 1;
/** An animation needs two stops. */
export const MIN_STOPS = 2;
const HISTORY_CAPACITY = 50;

/** Long engine decimals read as four significant figures (133.9184 → 133.9). */
export const tidyNumbers = (css: string): string =>
    css.replace(/-?\d*\.\d{4,}(?:e-?\d+)?/g, (m) => String(Number(Number(m).toPrecision(4))));

const formatPercent = (percent: number): string => `${Number(percent.toFixed(1))}%`;

export const stopsOf = (animation: KeyframesAnimation<any>): ChannelStop[] =>
    animation.templateFrames.flatMap((frame) =>
        frame.start.kind === "percent"
            ? [{ id: frame.id, percent: frame.start.value * 100, selector: serializeSelector(frame.start) }]
            : [],
    );

/** keyframes.js's sample of the channel at `progress` (0–1), copied: `at()`
 *  hands back a borrowed buffer. `null` when the channel cannot be sampled. */
const sample = (animation: KeyframesAnimation<any>, progress: number): Record<string, string> | null => {
    try {
        const out: Record<string, string> = {};
        for (const [key, value] of Object.entries(animation.at(progress))) {
            if (value !== undefined) out[key] = String(value);
        }
        return out;
    } catch {
        return null;
    }
};

/** A stop's declared value as text: value.js serializes what it parsed; a value
 *  this timeline added is already text. */
const declaredText = (declared: unknown): string | undefined => {
    if (typeof declared === "string") return declared;
    if (declared === null || typeof declared !== "object") return undefined;
    try {
        const out = serializeCssValue(declared as CssValue);
        return out.ok ? out.value : undefined;
    } catch {
        return undefined;
    }
};

/**
 * The frame at `progress`. Resting on a stop it is that stop's rule as value.js
 * parsed it (its declared values re-serialized); anywhere else it is the moment
 * keyframes.js interpolates. One line per animated property either way, so the
 * block never changes height between the two.
 */
export function frameAt(
    animation: KeyframesAnimation<any>,
    progress: number,
    restingOn: ChannelStop | null,
): ChannelFrame {
    const keys = animation.flatKeys;
    const computed = sample(animation, progress) ?? {};
    const frame = restingOn ? animation.templateFrames.find((f) => f.id === restingOn.id) : undefined;
    const lines: FrameLine[] = [];
    for (const property of keys) {
        const value = declaredText(frame?.vars?.[property]) ?? computed[property];
        if (value !== undefined) lines.push({ property, value: tidyNumbers(value) });
    }
    return {
        selector: restingOn ? restingOn.selector : formatPercent(progress * 100),
        lines,
        stopId: restingOn?.id ?? null,
    };
}

/** The frame block's CSS text: what is rendered is what would be copied. */
export const frameCSS = (frame: ChannelFrame): string =>
    `${frame.selector} {\n${frame.lines.map((l) => `  ${l.property}: ${l.value};`).join("\n")}\n}`;

interface History {
    past: Frames[];
    future: Frames[];
}

/** The undo trail belongs to the channel, so it outlives the pane's mount. */
const histories = new WeakMap<object, History>();
const historyFor = (animation: object): History => {
    let h = histories.get(animation);
    if (!h) histories.set(animation, (h = { past: [], future: [] }));
    return h;
};

export function useChannelTimeline(getAnimation: () => KeyframesAnimation<any>, opts: {
    /** A reactive read that changes when the channel is recompiled elsewhere
     *  (the Keyframes sheet's buffer). */
    source?: Ref<unknown>;
    /** Runs after every recompile this timeline makes (the sheet's buffer and
     *  the group's composite take it from here). */
    onCommit?: (animation: KeyframesAnimation<any>) => void;
} = {}) {
    /** Bumped on every recompile, so the reads below re-evaluate. */
    const revision = ref(0);
    const history = shallowRef<History>(historyFor(getAnimation()));
    const historyLength = ref({ past: 0, future: 0 });
    const syncHistory = () => {
        const h = (history.value = historyFor(getAnimation()));
        historyLength.value = { past: h.past.length, future: h.future.length };
    };

    const stops = computed<ChannelStop[]>(() => {
        void revision.value;
        void opts.source?.value;
        return stopsOf(getAnimation());
    });

    const restingStop = (progress: number): ChannelStop | null =>
        stops.value.find((s) => Math.abs(s.percent - progress * 100) <= STOP_REST_EPSILON) ?? null;

    const frames = (): Frames => [...getAnimation().templateFrames];

    /** Write the channel's template frames and recompile them in place. */
    const apply = (next: Frames) => {
        const animation = getAnimation();
        animation.templateFrames = next;
        animation.parse();
        revision.value += 1;
    };
    const commit = () => opts.onCommit?.(getAnimation());

    const record = () => {
        const h = historyFor(getAnimation());
        h.past.push(frames());
        if (h.past.length > HISTORY_CAPACITY) h.past.shift();
        h.future.length = 0;
        syncHistory();
    };

    /** The band a stop may move in: between its neighbours, never onto them. */
    const boundsOf = (id: number): [number, number] => {
        const list = stops.value;
        const i = list.findIndex((s) => s.id === id);
        const lo = i > 0 ? list[i - 1]!.percent + STOP_MIN_GAP : 0;
        const hi = i >= 0 && i < list.length - 1 ? list[i + 1]!.percent - STOP_MIN_GAP : 100;
        return [lo, hi];
    };

    /** Move a stop (one recompile; no history, no commit: a drag's frame). */
    const place = (id: number, percent: number): number => {
        const [lo, hi] = boundsOf(id);
        // whole percents: a stop is written as CSS writes it (`60%`)
        const at = Math.round(Math.min(hi, Math.max(lo, percent)));
        const current = stops.value.find((s) => s.id === id);
        if (!current || Math.abs(current.percent - at) < 1e-9) return current?.percent ?? at;
        apply(
            frames().map((f) =>
                f.id === id ? { ...f, start: { kind: "percent" as const, value: at / 100 } } : f,
            ),
        );
        return at;
    };

    /** A whole move: one history entry, one commit. */
    const move = (id: number, percent: number): void => {
        const before = stops.value.find((s) => s.id === id)?.percent;
        record();
        const after = place(id, percent);
        if (before !== after) return commit();
        historyFor(getAnimation()).past.pop();
        syncHistory();
    };

    /** A drag: one history entry at its start, a recompile per frame, one commit at its end. */
    const beginMove = () => {
        record();
        const startFrames = historyFor(getAnimation()).past.at(-1);
        return {
            to: (id: number, percent: number) => place(id, percent),
            end: () => {
                const h = historyFor(getAnimation());
                const moved = !sameStarts(startFrames, frames());
                if (!moved && h.past.at(-1) === startFrames) h.past.pop();
                syncHistory();
                if (moved) commit();
            },
        };
    };

    const canRemove = computed(() => stops.value.length > MIN_STOPS);

    /** Remove a stop (never below two). Reports whether it went. */
    const remove = (id: number): boolean => {
        if (!canRemove.value || !stops.value.some((s) => s.id === id)) return false;
        record();
        apply(frames().filter((f) => f.id !== id));
        commit();
        return true;
    };

    /** Whether a stop can be added at `progress`: nothing sits there, and the
     *  channel's values are CSS declarations a stop can hold. */
    const canAddAt = (progress: number): boolean => {
        const percent = Math.round(progress * 100);
        const animation = getAnimation();
        return (
            stops.value.length > 0 &&
            !stops.value.some((s) => Math.abs(s.percent - percent) < STOP_MIN_GAP) &&
            animation.flatKeys.every((k) => !k.includes("."))
        );
    };

    /** Add a stop at the playhead holding the channel's own values there, so
     *  the motion is unchanged until the stop is moved. */
    const add = (progress: number): number | null => {
        if (!canAddAt(progress)) return null;
        const animation = getAnimation();
        const percent = Math.round(progress * 100);
        const values = sample(animation, percent / 100);
        if (!values) return null;
        const vars: Record<string, string> = {};
        for (const [k, v] of Object.entries(values)) vars[k] = tidyNumbers(v);
        record();
        const before = new Set(animation.templateFrames.map((f) => f.id));
        const renderer = animation.templateFrames[0]?.transform;
        animation.addFrame(`${percent}%`, vars, renderer);
        animation.parse();
        revision.value += 1;
        commit();
        return animation.templateFrames.find((f) => !before.has(f.id))?.id ?? null;
    };

    const undo = (): boolean => {
        const h = historyFor(getAnimation());
        const prev = h.past.pop();
        if (!prev) return false;
        h.future.push(frames());
        apply(prev);
        syncHistory();
        commit();
        return true;
    };
    const redo = (): boolean => {
        const h = historyFor(getAnimation());
        const next = h.future.pop();
        if (!next) return false;
        h.past.push(frames());
        apply(next);
        syncHistory();
        commit();
        return true;
    };

    syncHistory();

    return {
        revision,
        stops,
        restingStop,
        /** The frame at `progress`; `rest` says whether the playhead is held
         *  (only a held playhead rests on a stop and shows its rule). */
        frameAt: (progress: number, rest = true) => {
            void revision.value;
            return frameAt(getAnimation(), progress, rest ? restingStop(progress) : null);
        },
        boundsOf,
        move,
        beginMove,
        remove,
        canRemove,
        add,
        canAddAt,
        undo,
        redo,
        canUndo: computed(() => historyLength.value.past > 0),
        canRedo: computed(() => historyLength.value.future > 0),
    };
}

const sameStarts = (a: Frames | undefined, b: Frames): boolean =>
    !!a &&
    a.length === b.length &&
    a.every((f, i) => {
        const g = b[i]!;
        return f.id === g.id && f.start.kind === g.start.kind && (f.start as { value?: number }).value === (g.start as { value?: number }).value;
    });

export type ChannelTimeline = ReturnType<typeof useChannelTimeline>;
