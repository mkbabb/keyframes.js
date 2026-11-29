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
/** A sample of the channel: its flat keys and their values. */
type Pose = Record<string, unknown>;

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

/** Below this a value is engine dust (a sample a hair from a stop) and reads 0. */
const DUST = 5e-5;

/** Long engine decimals read as four significant figures (133.9184 → 133.9),
 *  and dust as 0 (-3.9e-8 → 0). Only a number with a decimal point is read, so
 *  a hex colour (`#52e898`) is never one. */
export const tidyNumbers = (css: string): string =>
    css.replace(/-?\d*\.\d+e-?\d+|-?\d*\.\d{4,}/g, (m) => {
        const n = Number(m);
        return Math.abs(n) < DUST ? "0" : String(Number(n.toPrecision(4)));
    });

/** A sampled value as the timeline holds it: text tidied, a number tidied and
 *  kept a number (an object channel's renderer reads numbers). */
const held = (value: unknown): unknown =>
    typeof value === "number"
        ? Number(tidyNumbers(String(value)))
        : typeof value === "string"
          ? tidyNumbers(value)
          : value;

/** A frame's value at a flat key. A CSS channel's vars are flat (`transform`);
 *  an object channel's nest, and keyframes.js flattens their paths
 *  (`rotation.y`). */
const atPath = (vars: unknown, key: string): unknown => {
    if (vars === null || typeof vars !== "object") return undefined;
    if (key in vars) return (vars as Record<string, unknown>)[key];
    return key
        .split(".")
        .reduce<unknown>((o, k) => (o !== null && typeof o === "object" ? (o as Record<string, unknown>)[k] : undefined), vars);
};

/** Set a flat key's value in the channel's own shape (nested for `rotation.y`). */
const setPath = (into: Record<string, unknown>, key: string, value: unknown): void => {
    const parts = key.split(".");
    let o = into;
    for (const part of parts.slice(0, -1)) {
        const next = o[part];
        o = (next !== null && typeof next === "object" ? next : (o[part] = {})) as Record<string, unknown>;
    }
    o[parts[parts.length - 1]!] = value;
};

const formatPercent = (percent: number): string => `${Number(percent.toFixed(1))}%`;

export const stopsOf = (animation: KeyframesAnimation<any>): ChannelStop[] =>
    animation.templateFrames.flatMap((frame) =>
        frame.start.kind === "percent"
            ? [{ id: frame.id, percent: frame.start.value * 100, selector: serializeSelector(frame.start) }]
            : [],
    );

/** keyframes.js's sample of the channel at `progress` (0–1), copied: `at()`
 *  hands back a borrowed buffer. `null` when the channel cannot be sampled. */
const sample = (animation: KeyframesAnimation<any>, progress: number): Record<string, unknown> | null => {
    try {
        const out: Record<string, unknown> = {};
        for (const [key, value] of Object.entries(animation.at(progress))) {
            if (value !== undefined) out[key] = value;
        }
        return out;
    } catch {
        return null;
    }
};

/** A stop's declared value as text: value.js serializes what it parsed; a value
 *  this timeline added, or an object channel's own, is already text or a number. */
const declaredText = (declared: unknown): string | undefined => {
    if (typeof declared === "string") return declared;
    if (typeof declared === "number") return String(declared);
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
        const moment = computed[property];
        const value = declaredText(atPath(frame?.vars, property)) ?? (moment === undefined ? undefined : String(moment));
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

/** A value's words: split at the spaces outside any parentheses, so a
 *  function (`rotateX(133.2deg)`, `var(--rotationX)`, `oklch(66% 0.2 294deg)`)
 *  is one word. The frame never breaks a line inside one. */
export const valueWords = (value: string): string[] => {
    const words: string[] = [];
    let depth = 0;
    let word = "";
    for (const ch of value) {
        if (ch === "(") depth += 1;
        else if (ch === ")") depth = Math.max(0, depth - 1);
        if (depth === 0 && /\s/.test(ch)) {
            if (word) words.push(word);
            word = "";
        } else word += ch;
    }
    if (word) words.push(word);
    return words;
};

/** How finely the loop is read for the frame's widest moment. */
const RESERVE_SAMPLES = 101;
/** The most reserve layers drawn (one per distinct shape a line takes). */
const RESERVE_LAYERS = 3;

/**
 * The frame block's reserve: frames, drawn unseen under the live one, as wide
 * as anything the block will show, so the block holds one height whatever the
 * playhead rests on. Every stop's own rule and the moment read across the loop
 * are the candidates. In the block's monospace each line breaks only between
 * words, and a line of longer words never needs fewer rows, so each line
 * reserves its longest word in each place; a line that takes two shapes (a
 * declared `var()` against the computed degrees) reserves both, in two layers.
 */
export function frameReserve(animation: KeyframesAnimation<any>, stops: readonly ChannelStop[]): ChannelFrame[] {
    const candidates: ChannelFrame[] = stops.map((stop) => frameAt(animation, stop.percent / 100, stop));
    for (let i = 0; i < RESERVE_SAMPLES; i++) candidates.push(frameAt(animation, i / (RESERVE_SAMPLES - 1), null));

    let selector = "";
    const shapes = new Map<string, Map<number, string[]>>();
    for (const frame of candidates) {
        if (frame.selector.length > selector.length) selector = frame.selector;
        for (const { property, value } of frame.lines) {
            const words = valueWords(value);
            let byCount = shapes.get(property);
            if (!byCount) shapes.set(property, (byCount = new Map()));
            const widest = byCount.get(words.length);
            if (!widest) byCount.set(words.length, words);
            else words.forEach((w, i) => (w.length > widest[i]!.length ? (widest[i] = w) : undefined));
        }
    }
    const layers = Math.min(RESERVE_LAYERS, Math.max(0, ...[...shapes.values()].map((m) => m.size)));
    return Array.from({ length: layers }, (_, layer) => ({
        selector,
        stopId: null,
        lines: [...shapes].map(([property, byCount]) => {
            const options = [...byCount.values()];
            return { property, value: (options[layer] ?? options[0]!).join(" ") };
        }),
    }));
}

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
    /** Runs after each frame of a pose blend's recompile, with the playhead
     *  the blend holds (it re-poses the element in place there). */
    onBlendFrame?: (at: number) => void;
    /** Under reduced motion: hides the element while `swap` lands (a fade
     *  out and in), in place of the blend. False when it cannot (the blend
     *  runs instead). */
    swapUnseen?: (swap: () => void) => boolean;
} = {}) {
    /** Bumped on every recompile, so the reads below re-evaluate. */
    const revision = ref(0);
    const history = shallowRef<History>(historyFor(getAnimation()));
    const historyLength = ref({ past: 0, future: 0 });
    const syncHistory = () => {
        const h = (history.value = historyFor(getAnimation()));
        historyLength.value = { past: h.past.length, future: h.future.length };
    };

    /** The blend's own stop while one runs (never drawn, never a target). */
    const hidden = ref<number | null>(null);
    const stops = computed<ChannelStop[]>(() => {
        void revision.value;
        void opts.source?.value;
        return stopsOf(getAnimation()).filter((s) => s.id !== hidden.value);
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

    // ── The pose blend ──────────────────────────────────────────────────────
    // Removing the stop the playhead rests on, or bringing one back, changes
    // the pose at that instant: written at once, the element turned up to 135°
    // in one frame. The new frames are written, then a stop at the playhead
    // (the restored stop itself, or one of the blend's own, never drawn) walks
    // from the pose that was there to the pose the new frames paint, mixed by
    // keyframes.js itself; then that stop takes its own values, or leaves.
    // Under reduced motion the element fades out, and back in on the new pose.
    //
    // An edit pressed while a blend runs takes over from the pose on screen
    // (owner's motion law: a motion is interrupted, and turned back, mid-way).
    // The blend in flight lets go where it stands: its frames are put back
    // clean and its end is never painted, and the edit's own blend leaves
    // from that pose. Ending it on its last frame first turned the element 88°
    // in one frame for Remove then Mod+Z 90 ms later, and 93° for two quick
    // undos.
    let blend: { finish: () => void; drop: () => Pose } | null = null;
    /** End a blend in flight on its last frame (a hand on the clock does). */
    const settle = () => blend?.finish();
    /** Let a blend in flight go where it stands, its frames clean and nothing
     *  painted: the pose on screen, for the next blend to leave from (null
     *  when none runs). */
    const takeOver = (): Pose | null => blend?.drop() ?? null;

    const write = (next: Frames, at: number | null, done: () => void, shown: Pose | null = null) => {
        settle();
        const animation = getAnimation();
        const from = at === null ? null : (shown ?? sample(animation, at));
        apply(next);
        const to = at === null ? null : sample(animation, at);
        const mixer = from && to && !samePose(from, to) ? mixerOf(animation, from, to) : null;
        if (at === null || !from || !mixer) return done();

        const resting = next.find(
            (f) => f.start.kind === "percent" && Math.abs(f.start.value - at) * 100 <= STOP_REST_EPSILON,
        );
        const own = resting ? null : bridgeAt(animation, at, from);
        const carrier = resting ?? own;
        if (!carrier) return done();
        const declared = carrier.vars;
        if (own) hidden.value = own.id;
        carrier.vars = shaped(from) as typeof carrier.vars;
        apply(frames());

        let frame = 0;
        let walked = 0;
        let last: number | null = null;
        let finished = false;
        /** The pose this blend last painted. */
        let current = from;
        /** Put the frames back clean: the carrier takes its own values, or leaves. */
        const end = (): boolean => {
            if (finished) return false;
            finished = true;
            if (frame) cancelAnimationFrame(frame);
            blend = null;
            if (own) {
                apply(frames().filter((f) => f !== own));
                hidden.value = null;
            } else {
                carrier.vars = declared;
                apply(frames());
            }
            return true;
        };
        const finish = () => {
            if (end()) done();
        };
        const drop = (): Pose => {
            end();
            return current;
        };
        const step = (now: number) => {
            frame = 0;
            // the first frame drawn already moves: it covers one frame; a
            // stalled frame covers at most two, so a stall never eats the blend
            walked += last === null ? ONE_FRAME_MS : Math.min(2 * ONE_FRAME_MS, now - last);
            last = now;
            const u = Math.min(1, walked / BLEND_MS);
            if (u >= 1) return finish();
            const mixed = sample(mixer, u * u * (3 - 2 * u));
            if (!mixed) return finish();
            current = mixed;
            carrier.vars = shaped(mixed) as typeof carrier.vars;
            apply(frames());
            opts.onBlendFrame?.(at);
            frame = requestAnimationFrame(step);
        };
        blend = { finish, drop };
        opts.onBlendFrame?.(at);
        // reduced motion: the old pose holds until the element is unseen, and
        // the new one is there when it fades back in
        if (opts.swapUnseen?.(finish)) return;
        frame = requestAnimationFrame(step);
    };

    /** The band a stop may move in: between its neighbours, never onto them. */
    const boundsOf = (id: number): [number, number] => {
        const list = stops.value;
        const i = list.findIndex((s) => s.id === id);
        const lo = i > 0 ? list[i - 1]!.percent + STOP_MIN_GAP : 0;
        const hi = i >= 0 && i < list.length - 1 ? list[i + 1]!.percent - STOP_MIN_GAP : 100;
        return [lo, hi];
    };
    /** Where a move to `percent` lands: whole percents (a stop is written as
     *  CSS writes it, `60%`), inside its band. */
    const landing = (id: number, percent: number): number => {
        const [lo, hi] = boundsOf(id);
        return Math.round(Math.min(hi, Math.max(lo, percent)));
    };

    /** Move a stop (one recompile; no history, no commit: a drag's frame). */
    const place = (id: number, percent: number): number => {
        settle();
        const at = landing(id, percent);
        const current = stops.value.find((s) => s.id === id);
        if (!current || Math.abs(current.percent - at) < 1e-9) return current?.percent ?? at;
        apply(
            frames().map((f) =>
                f.id === id ? { ...f, start: { kind: "percent" as const, value: at / 100 } } : f,
            ),
        );
        return at;
    };

    /** A whole move (a key's): one history entry, one commit. `at` is the
     *  held playhead (null while playing): a move pressed inside a blend
     *  blends on from the pose on screen. */
    const move = (id: number, percent: number, at: number | null = null): void => {
        const current = stops.value.find((s) => s.id === id);
        if (!current || Math.abs(current.percent - landing(id, percent)) < 1e-9) return;
        const shown = at === null ? null : takeOver();
        record();
        place(id, percent);
        if (shown) write(frames(), at, commit, shown);
        else commit();
    };

    /** A drag: one history entry at its start, a recompile per frame, one commit at its end. */
    const beginMove = () => {
        settle();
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

    // Each edit below is checked before it touches a blend in flight, so a
    // press that changes nothing leaves the blend running.

    /** Remove a stop (never below two). `at` is the held playhead, whose pose
     *  blends (null while playing). Returns the removal, for its own undo, or
     *  null when nothing went. */
    const remove = (id: number, at: number | null = null): Removal | null => {
        if (!canRemove.value || !stops.value.some((s) => s.id === id)) return null;
        const shown = takeOver();
        // read after the take-over: a blend's carrier holds its own values again
        const removed = getAnimation().templateFrames.find((f) => f.id === id)!;
        record();
        const entry = historyFor(getAnimation()).past.at(-1)!;
        write(
            frames().filter((f) => f.id !== id),
            at,
            commit,
            shown,
        );
        return { frame: removed, entry };
    };

    /** Bring back what `removal` took: the top of the trail when it still is
     *  (an ordinary undo, which keeps redo), else the stop itself, unless it is
     *  back already or another now sits where it stood. */
    const restore = (removal: Removal, at: number | null = null): boolean => {
        const h = historyFor(getAnimation());
        if (h.past.at(-1) === removal.entry) return undo(at);
        if (frames().some((f) => f.id === removal.frame.id)) return false;
        const start = removal.frame.start;
        if (start.kind !== "percent") return false;
        if (stops.value.some((s) => Math.abs(s.percent - start.value * 100) < STOP_MIN_GAP)) return false;
        const shown = takeOver();
        const list = frames();
        record();
        write([...list, removal.frame], at, commit, shown);
        return true;
    };

    /** Whether a stop can be added at `progress`: nothing sits there. */
    const canAddAt = (progress: number): boolean => {
        const percent = Math.round(progress * 100);
        return stops.value.length > 0 && !stops.value.some((s) => Math.abs(s.percent - percent) < STOP_MIN_GAP);
    };

    /** Add a stop at the playhead holding the channel's own values there, so
     *  the motion is unchanged until the stop is moved. It is written in the
     *  channel's own shape: flat CSS declarations, or an object channel's
     *  nested values. Pressed inside a blend, the new stop holds the pose the
     *  blend was going to, and the element blends on there from the pose on
     *  screen. */
    const add = (progress: number): number | null => {
        if (!canAddAt(progress)) return null;
        const animation = getAnimation();
        const percent = Math.round(progress * 100);
        const shown = takeOver();
        const values = sample(animation, percent / 100);
        if (!values) {
            if (shown) commit();
            return null;
        }
        const vars: Record<string, unknown> = {};
        for (const [k, v] of Object.entries(values)) setPath(vars, k, held(v));
        record();
        const before = new Set(animation.templateFrames.map((f) => f.id));
        const renderer = animation.templateFrames[0]?.transform;
        animation.addFrame(`${percent}%`, vars, renderer);
        const id = animation.templateFrames.find((f) => !before.has(f.id))?.id ?? null;
        if (shown) {
            write(frames(), percent / 100, commit, shown);
            return id;
        }
        animation.parse();
        revision.value += 1;
        commit();
        return id;
    };

    /** Step back along the trail; `at` is the held playhead, whose pose
     *  blends (null while playing). */
    const undo = (at: number | null = null): boolean => {
        const h = historyFor(getAnimation());
        if (h.past.length === 0) return false;
        const shown = takeOver();
        const prev = h.past.pop()!;
        h.future.push(frames());
        syncHistory();
        write(prev, at, commit, shown);
        return true;
    };
    const redo = (at: number | null = null): boolean => {
        const h = historyFor(getAnimation());
        if (h.future.length === 0) return false;
        const shown = takeOver();
        const next = h.future.pop()!;
        h.past.push(frames());
        syncHistory();
        write(next, at, commit, shown);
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
        restore,
        canRemove,
        add,
        canAddAt,
        undo,
        redo,
        /** End a pose blend in flight on its last frame. */
        settle,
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

/** What a removal took, and the trail entry it made: its toast's Undo
 *  brings back that stop, whatever came after it. */
export interface Removal {
    frame: Frames[number];
    entry: Frames;
}

/** How long a pose takes to blend into the new frames' pose (ms). */
export const BLEND_MS = 240;
const ONE_FRAME_MS = 1000 / 60;

/** A sample's flat keys written in the channel's own shape (nested for an
 *  object channel's `rotation.y`), its values as sampled. */
const shaped = (flat: Record<string, unknown>): Record<string, unknown> => {
    const vars: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(flat)) setPath(vars, k, v);
    return vars;
};

/** Two samples paint the same pose (as the frame would read them). */
const samePose = (a: Record<string, unknown>, b: Record<string, unknown>): boolean =>
    Object.keys(a).length === Object.keys(b).length &&
    Object.keys(a).every((k) => tidyNumbers(String(a[k])) === tidyNumbers(String(b[k])));

/** keyframes.js mixing one pose into another: a two-stop animation of the
 *  channel's own kind, sampled 0 → 1. `null` when the two do not mix. */
const mixerOf = (
    animation: KeyframesAnimation<any>,
    from: Record<string, unknown>,
    to: Record<string, unknown>,
): KeyframesAnimation<any> | null => {
    try {
        const Kind = animation.constructor as new (options: object) => KeyframesAnimation<any>;
        const renderer = animation.templateFrames[0]?.transform;
        const mixer = new Kind({ duration: 1000, iterationCount: 1, timingFunction: "linear", useWAAPI: false });
        mixer.addFrame("0%", shaped(from), renderer).addFrame("100%", shaped(to), renderer).parse();
        return sample(mixer, 0.5) ? mixer : null;
    } catch {
        return null;
    }
};

/** A stop of the blend's own at `at`, holding `pose`. */
const bridgeAt = (
    animation: KeyframesAnimation<any>,
    at: number,
    pose: Record<string, unknown>,
): Frames[number] | null => {
    const before = new Set(animation.templateFrames.map((f) => f.id));
    animation.addFrame(`${at * 100}%`, shaped(pose), animation.templateFrames[0]?.transform);
    return animation.templateFrames.find((f) => !before.has(f.id)) ?? null;
};

export type ChannelTimeline = ReturnType<typeof useChannelTimeline>;
