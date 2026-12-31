<template>
    <div ref="containerRef" :style="containerStyle">
        <!-- P.W5.S3 — the axis-lock-reveal egg seam: expose `pressedKeys` (the
             X/Y/Z/modifier latch this component owns) as a scoped slot prop so
             the cube can light the locked axis line. Reactive, no new rAF. -->
        <slot :pressed-keys="gesture.pressedKeys.value"></slot>
    </div>
</template>

<script setup lang="ts">
// SERVED MODEL: claude-opus-5-5
import { registerShortcut } from "@mkbabb/glass-ui/keyboard";
import { useEventListener } from "@vueuse/core";
import { computed, onMounted, onUnmounted, useTemplateRef, watch } from "vue";
import { attitudeQuat } from "../graphAttitude";
import {
    quatCanonical,
    quatDot,
    quatFromAxisAngle,
    quatMultiply,
    quatSlerp,
    quatToAxisAngle,
    panInPlane,
} from "./arcball";
import type { Quat, Vec3 } from "./arcball";
import type { TransformBounds, TransformState } from "./transform";
import type { OrbitPose, PressedKeys } from "./types";
import { defaultTransformBounds, defaultTransformState } from "./transform";
import { useOrbitalGesture } from "./composables/useOrbitalGesture";
import type { OrbitFrame, OrbitState, ScrollOwner } from "./composables/useOrbitalGesture";
import { useOrbitalInertia } from "./composables/useOrbitalInertia";
import { turnKeyframes } from "./coastFlight";
import { canFly, takeOff } from "../flight";
import type { Flight } from "../flight";
import { DEFAULT_INERTIA_FACTOR, SPRING_K } from "./composables/inertiaDecay";
import {
    eulerDegreesToQuaternion,
    foldEulerDegrees,
    quaternionToEulerDegrees,
} from "./quaternionEuler";

/**
 * THE ORBIT (KF-M2, COHESION §0hm). One reader, one state, one render.
 *
 *  · The stored truth is the container-local attitude Q (`model.quaternion`),
 *    kept unit and in the w ≥ 0 hemisphere. The rendered world attitude is
 *    G·Q, G the stage attitude `.graph` is parked at (graphAttitude.ts).
 *  · A screen-frame rotation q_s reaches Q conjugated, Q' = (G⁻¹·q_s·G)·Q₀, so
 *    a drag turns the die about the axis the hand sees (the former local-frame
 *    axis skewed it up to 30°).
 *  · The pan is in SCREEN px and renders as G⁻¹·t (panInPlane): the camera
 *    (`.graph-camera`) looks from outside G, so the pan has no depth before
 *    it and the die's centre lands exactly t (the former 1.43×, D-13).
 *  · The Euler triple is a READOUT (Y·X·Z, continuous, quaternionEuler.ts).
 *  · Gesture moves write the state; ONE frame loop (`tick`) flushes the
 *    followers, shows the hand, advances the coast or the spring home, and
 *    writes ONE thing per frame: the container's `style.transform`, straight
 *    from the state (no model write, no emit, no render). The model (the
 *    readout, the attitude, the pan and the zoom), its emits and the render
 *    tick are written once, when the die comes to rest. A consumer that needs
 *    the pose per frame (the slice's paper) takes the `frame` event. Nothing
 *    else in the orbit asks for a frame.
 *  · Once only the turn is left coasting, the loop hands it to the browser's
 *    own animation engine (coastFlight.ts) and stops: the die turns on while
 *    the page is busy. Whatever wants the die back (a hand, the wheel, Home,
 *    an outside write) calls `land` first, which puts the state where the
 *    solver has it at that instant.
 */
const props = withDefaults(
    defineProps<{
        inertiaFactor?: number;
        bounds?: TransformBounds;
        /** The subject's projected centre, layout side, live fit and the
         *  visible stage — read once per gesture anchor. */
        frame?: () => OrbitFrame;
        applyTransformToContainer?: boolean;
        /** The element the gesture is read on and captured by (the whole
         *  stage); the container itself when absent. */
        surface?: HTMLElement | null;
        /** Who a vertical scroll over the surface belongs to. */
        scrollOwner?: ScrollOwner;
        /** The subject as it is painted (a selector inside the container, the
         *  die's own element): a press on it can hold it (`hold`), a press on
         *  the stage beside it never does. */
        subject?: string;
    }>(),
    { inertiaFactor: DEFAULT_INERTIA_FACTOR, surface: null, scrollOwner: "stage" },
);

const emit = defineEmits<{
    /** Every frame the pose changes, and at rest: the pan (px) and the zoom. */
    (e: "frame", pose: { t: { x: number; y: number }; s: number }): void;
    (e: "rotate", state: TransformState["rotate"]): void;
    (e: "translate", state: TransformState["translate"]): void;
    (e: "scale", scale: TransformState["scale"]): void;
    // P.W5.S3 — the X/Y/Z/modifier latch, whenever it changes.
    (e: "pressedKeys", keys: PressedKeys): void;
    /** A hand holds the subject (true) or has let it go (false): a finger,
     *  the mouse or a pen pressed on the die itself that has moved or stayed
     *  down past a tap, until its last such pointer is up. A tap or a click
     *  on the die or beside it, a drag that starts beside it, and the wheel
     *  never hold it. */
    (e: "hold", held: boolean): void;
}>();

const model = defineModel<TransformState>({
    default: defaultTransformState,
});

if (Object.keys(model.value).length === 0) {
    Object.assign(model.value, structuredClone(defaultTransformState));
}

const containerRef = useTemplateRef<HTMLElement>("containerRef");
const bounds = props.bounds ?? defaultTransformBounds;
const G: Quat = attitudeQuat();

const seedQuaternion = (): Quat => {
    const stored = model.value.quaternion;
    if (stored && stored.length === 4) return quatCanonical(stored);
    const { x, y, z } = model.value.rotate;
    return quatCanonical(eulerDegreesToQuaternion(x, y, z));
};

const state: OrbitState = {
    q: seedQuaternion(),
    t: { x: model.value.translate.x, y: model.value.translate.y },
    s: model.value.scale.x,
};

// ── The render: one transform write, straight from the state ────────
// The container's static style is the template's; its transform is written
// here, once per frame (K4), so a frame restyles one element and Vue renders
// nothing. The pan renders as G⁻¹·t, the attitude as rotate3d, the zoom as
// scale3d.
const containerStyle = computed(() =>
    props.applyTransformToContainer ? { transformStyle: "preserve-3d" as const, willChange: "transform" as const } : {},
);
let shownTransform = "";
/** The state as CSS: the pan, then the attitude and the zoom. */
const transformCss = (): [string, string] => {
    const tl = panInPlane(G, [state.t.x, state.t.y, model.value.translate.z]);
    const { axis, angle } = quatToAxisAngle(state.q);
    return [
        `translate3d(${tl[0]}px, ${tl[1]}px, ${tl[2]}px)`,
        `rotate3d(${axis[0]}, ${axis[1]}, ${axis[2]}, ${angle * (180 / Math.PI)}deg) scale3d(${state.s}, ${state.s}, ${state.s})`,
    ];
};
const writeTransform = () => {
    const el = containerRef.value;
    if (!props.applyTransformToContainer || !el) return;
    const tf = transformCss().join(" ");
    if (tf === shownTransform) return;
    shownTransform = tf;
    el.style.transform = tf;
    emit("frame", { t: { x: state.t.x, y: state.t.y }, s: state.s });
};

// ── The commit at rest: the model, its emits, the render tick ───────
/** The model trails the state while the die moves; true once it is behind. */
let stale = false;
const writeModel = (fold = false) => {
    const m = model.value;
    const readout = quaternionToEulerDegrees(state.q, m.rotate);
    const r = fold ? foldEulerDegrees(readout) : readout;
    m.rotate.x = r.x;
    m.rotate.y = r.y;
    m.rotate.z = r.z;
    m.quaternion = [state.q[0], state.q[1], state.q[2], state.q[3]];
    if (m.translate.x !== state.t.x || m.translate.y !== state.t.y) {
        m.translate.x = state.t.x;
        m.translate.y = state.t.y;
        emit("translate", { ...m.translate });
    }
    if (m.scale.x !== state.s || m.scale.y !== state.s || m.scale.z !== state.s) {
        m.scale.x = m.scale.y = m.scale.z = state.s;
        emit("scale", { ...m.scale });
    }
    emit("rotate", { ...m.rotate });
    stale = false;
    writeTransform();
};

// ── The coast in flight ─────────────────────────────────────────────
let flight: Flight | null = null;
/** Hand the turn still to come to the browser; false when it must stay here. */
const fly = (now: number): boolean => {
    const el = containerRef.value;
    if (!props.applyTransformToContainer || !canFly(el)) return false;
    const turn = inertia.turnLeft(now);
    if (!turn) return false;
    flight = takeOff([{ el, keyframes: turnKeyframes(turn, ...transformCss()) }], now, turn.duration * 1000, () => {
        const end = now + turn.duration * 1000;
        land(end);
        // The solver rests at `end` to within its last bit.
        inertia.stop();
    });
    return true;
};
/** Take the die back where the solver has it at `now`: the state and the
 *  inline transform first, then the flight ends, all in one task. */
const land = (now = performance.now()) => {
    if (!flight) return;
    const f = flight;
    flight = null;
    inertia.advance(Math.max(f.start, Math.min(now, f.start + f.duration)));
    stale = true;
    writeTransform();
    f.land();
};
/** Stop the coast where it stands. */
const stopCoast = () => {
    land();
    inertia.stop();
};

// ── THE frame loop: one requestAnimationFrame for the whole orbit ────
// The wheel's follower, the coast, the spring home and the gesture's commit
// all run here, once a frame; the loop stops itself when nothing is live.
let frameHandle = 0;
/** The state changed since the last frame. */
let dirty = false;
const tick = (now: number) => {
    frameHandle = 0;
    land(now);
    const wheel = gesture.flushWheel(now);
    const owed = wheel === "owed";
    // The hand at the frame's own instant (K2): resampled, never ahead of
    // where a touch's predicted path allows, a mouse never ahead at all.
    const hand = gesture.handAt(now);
    const coasting = inertia.advance(now);
    const homing = stepHome(now);
    if (dirty || coasting || homing || wheel !== "idle" || hand !== "idle") {
        dirty = false;
        stale = true;
        writeTransform();
    }
    if (homing || owed || hand === "settling") requestFrame();
    else if (coasting) {
        if (!fly(now)) requestFrame();
    }
    // At rest the model catches up, once: never while a hand or a wheel stream
    // still holds the die (the loop idles between a 60 Hz hand's samples and a
    // stream's events, and each commit is the readout, every emit and whatever
    // listens to them, in the frame of the next sample). Looked at again once
    // the hold may have ended.
    else if (stale) {
        const wait = gesture.holding(now);
        clearTimeout(restTimer);
        if (wait > 0) restTimer = setTimeout(requestFrame, wait);
        else writeModel();
    }
};
let restTimer: ReturnType<typeof setTimeout> | undefined;
const requestFrame = () => {
    if (!frameHandle) frameHandle = requestAnimationFrame(tick);
};
const requestCommit = () => {
    dirty = true;
    requestFrame();
};
/** Show the state now (a release lands its pose before the coast); the
 *  model follows at rest. */
const commitNow = () => {
    dirty = false;
    stale = true;
    writeTransform();
};

// ── The frame the reader anchors on ─────────────────────────────────
const defaultFrame = (): OrbitFrame => {
    const el = containerRef.value;
    const r = el?.getBoundingClientRect();
    // The container carries the pan: its rest centre is the rect's less t.
    return {
        centre: r
            ? { x: r.left + r.width / 2 - state.t.x, y: r.top + r.height / 2 - state.t.y }
            : { x: 0, y: 0 },
        side: el?.offsetWidth ?? 0,
        fit: 1,
        stage: null,
    };
};
const readFrame = (): OrbitFrame => {
    const f = props.frame?.() ?? defaultFrame();
    return { ...f, fit: f.fit > 0 ? f.fit : 1, stage: bounds.stage?.() ?? f.stage };
};

const reducedMotion = () =>
    typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;

// ── The coast: rotation, pan and zoom (OA-17) ───────────────────────
// The pan and zoom channels move the reader's pose (declared below; read only
// once a coast runs), inside its bounds or springing back to them.
const inertia = useOrbitalInertia({
    inertiaFactor: props.inertiaFactor,
    reducedMotion,
    rotateBy: (axis: Vec3, angle: number) => {
        state.q = quatCanonical(quatMultiply(quatFromAxisAngle(axis, angle), state.q));
    },
    pose: {
        read: () => gesture.pose.read(),
        setCentre: (c) => gesture.pose.setCentre(c),
        setZoom: (ln, at) => gesture.pose.setZoom(ln, at),
    },
    requestFrame,
    onRest: () => writeModel(true),
});

// ── The reader ──────────────────────────────────────────────────────
const surfaceEl = (): HTMLElement | null => props.surface ?? containerRef.value;

const gesture = useOrbitalGesture({
    surfaceRef: surfaceEl,
    scrollOwner: () => props.scrollOwner,
    G,
    state,
    frame: readFrame,
    scaleRange: bounds.scale,
    requestCommit,
    // D1 — the state is the truth; a gesture never re-seeds from the model
    // (the external-write watch below does, the moment one lands).
    onGestureStart: () => {
        home = null;
        stopCoast();
    },
    onGestureEnd: (release) => {
        commitNow();
        // K3: the coast is clocked at the release's own time.
        if (!inertia.start(release, release.time)) writeModel(true);
    },
    // A wheel stream's end settles: a pan or zoom past a bound springs back,
    // and with nothing left moving the readout folds.
    onSettle: (at) => {
        inertia.settle(at);
        if (!inertia.coasting()) writeModel(true);
    },
    reducedMotion,
    onSubject: (event) => {
        const at = event.target;
        return !!props.subject && at instanceof Element && !!containerRef.value?.contains(at) && at.closest(props.subject) !== null;
    },
});

// ── Home: Reset returns the orbit to its load pose on the settle spring ──
// The attitude, pan and zoom travel together on p(t) = 1 − (1 + k·t)·e^(−k·t)
// (the critically damped spring, SPRING_K: zero velocity at both ends, no
// overshoot), sampled at elapsed time in the one frame loop. A gesture takes
// it over where it stands. Under reduced motion it is a fade: the die fades
// out where it is and in at home (opacity only, 120 + 160 ms), never a cut and
// never a travel.
// KF-URL — the same spring carries the die to ANY pose (a link's, or Back and
// Forward between two views), not only home: `goTo(pose)`; Home is goTo(load).
const HOME_REST = 1e-4;
const LOAD_POSE: OrbitPose = { q: [0, 0, 0, 1], t: { x: 0, y: 0 }, s: 1 };
let home: { t0: number; q: Quat; t: { x: number; y: number }; ln: number; to: OrbitPose } | null = null;
let fade: Animation | null = null;
const stepHome = (now: number): boolean => {
    if (!home) return false;
    if (home.t0 < 0) home.t0 = now;
    const k = SPRING_K;
    const tau = (now - home.t0) / 1000;
    const left = (1 + k * tau) * Math.exp(-k * tau);
    const done = left < HOME_REST;
    const p = done ? 1 : 1 - left;
    const to = home.to;
    state.q = quatCanonical(done ? [...to.q] : quatSlerp(home.q, to.q, p));
    state.t = done
        ? { ...to.t }
        : { x: home.t.x + (to.t.x - home.t.x) * p, y: home.t.y + (to.t.y - home.t.y) * p };
    state.s = done ? to.s : Math.exp(home.ln + (Math.log(to.s) - home.ln) * p);
    if (!done) return true;
    home = null;
    writeModel(true);
    return false;
};
/** The pose at rest at home (identity, no pan, scale 1). */
const atHome = () =>
    !flight &&
    Math.abs(state.q[3]) > 1 - 1e-6 && Math.hypot(state.t.x, state.t.y) < 0.5 && Math.abs(state.s - 1) < 1e-3;
const putPose = (to: OrbitPose) => {
    state.q = [...to.q];
    state.t = { ...to.t };
    state.s = to.s;
    writeModel(true);
};
const goTo = (to: OrbitPose) => {
    stopCoast();
    gesture.dropOwed();
    if (reducedMotion()) {
        const el = containerRef.value;
        fade?.cancel();
        if (!el || typeof el.animate !== "function") return putPose(to);
        const out = el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 120, easing: "ease-in" });
        fade = out;
        out.onfinish = () => {
            putPose(to);
            if (fade !== out) return;
            fade = el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 160, easing: "ease-out" });
        };
        return;
    }
    // The shorter way round: q and −q name one attitude.
    const from: Quat = [state.q[0], state.q[1], state.q[2], state.q[3]];
    const q: Quat = quatDot(from, to.q) < 0 ? [-to.q[0], -to.q[1], -to.q[2], -to.q[3]] : [...to.q];
    home = { t0: -1, q: from, t: { ...state.t }, ln: Math.log(state.s), to: { q, t: { ...to.t }, s: to.s } };
    requestFrame();
};
const goHome = () => goTo(LOAD_POSE);

// ── The keyboard: the arrows turn the die on the notch's follower ───
// With the stage focused, an arrow turns the die 15° (Shift: 45°) about the
// screen's vertical (← →) or horizontal (↑ ↓), the near face moving with the
// arrow, followed as a wheel notch is (a held key's repeats add to one
// target); Home returns it. Under reduced motion the follower is quicker,
// never cut.
const ARROW_STEP_RAD = (15 * Math.PI) / 180;
const ARROW_TURN: Record<string, Vec3> = {
    ArrowLeft: [0, -1, 0],
    ArrowRight: [0, 1, 0],
    ArrowUp: [1, 0, 0],
    ArrowDown: [-1, 0, 0],
};
const onKeydown = (event: KeyboardEvent) => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.key === "Home") {
        event.preventDefault();
        goHome();
        return;
    }
    const dir = ARROW_TURN[event.key];
    if (!dir) return;
    event.preventDefault();
    event.stopPropagation();
    home = null;
    const a = ARROW_STEP_RAD * (event.shiftKey ? 3 : 1);
    gesture.nudge([dir[0] * a, dir[1] * a, dir[2] * a], event.timeStamp);
};

// ── The axis latch — KF-AX-1 ≡ OD-3/OD-4/OD-5/OD-6/OD-25/OD-31 ──────
// THE ONE REGISTRY. Holding X, Y or Z constrains the orbit to that axis. The
// binding is SPATIAL (`event.code`), the registry skips editable targets and
// a bare combo matches only with no modifiers held (so ⌘Z never latches Z),
// and the labelled registrations teach the gesture in the shortcuts map.
const AXIS_KEYS = [
    { axis: "x", code: "KeyX" },
    { axis: "y", code: "KeyY" },
    { axis: "z", code: "KeyZ" },
] as const;

for (const { axis, code } of AXIS_KEYS) {
    const label = `Orbit on ${axis.toUpperCase()} axis (hold)`;
    registerShortcut(code, () => gesture.setAxisLatch(axis, true), {
        label,
        group: "Cube",
    });
    registerShortcut(code, () => gesture.setAxisLatch(axis, false), {
        event: "keyup",
        group: "Cube",
    });
}

// OD-5 — a blur or an app switch never delivers the latch's keyup; clear it.
useEventListener(window, "blur", () => gesture.resetPressedKeys());
useEventListener(document, "visibilitychange", () => {
    if (document.visibilityState === "hidden") gesture.resetPressedKeys();
});

onMounted(() => {
    writeTransform();
    // The surface may arrive after the container (a parent's root ref).
    const surface = computed(() => props.surface ?? containerRef.value);
    useEventListener(surface, "wheel", (event) => gesture.handleWheel(event as WheelEvent), {
        passive: false,
    });
    useEventListener(surface, "pointerdown", gesture.onPointerDown);
    // A right-button drag pans: the stage keeps the context menu off it.
    useEventListener(surface, "contextmenu", (event) => event.preventDefault());
    useEventListener(surface, "touchstart", gesture.onTouchStart, { passive: false });
    // Safari gesture*: page-zoom suppression while fingers are down, and the
    // desktop trackpad pinch when none are.
    useEventListener(surface, "gesturestart", gesture.onGestureStartEvent, { passive: false });
    useEventListener(surface, "keydown", onKeydown);
    useEventListener(window, "gesturechange", gesture.onGestureChange, { passive: false });
    useEventListener(window, "gestureend", gesture.onGestureEndEvent, { passive: false });
});

onUnmounted(() => {
    stopCoast();
    fade?.cancel();
    if (frameHandle) cancelAnimationFrame(frameHandle);
    clearTimeout(restTimer);
});

// kf-CubeTarget #1 — THE CAPTURE SURFACE, published (a consumer recognising its
// own gesture listens where the captured events are delivered), with OD-5's
// escape hatch.
defineExpose({
    containerRef,
    resetPressedKeys: gesture.resetPressedKeys,
    onArcball: gesture.onArcball,
    /** A host's relayed gesture* (babb-embed v1, in this frame's client px). */
    relayGesture: gesture.relayGesture,
    /** Return to the load pose on the settle spring (Reset). */
    home: goHome,
    /** Travel to a pose on the same spring (KF-URL: a link's view, Back/Forward). */
    goTo,
    /** Is the die at rest at its load pose? */
    atHome,
});

// The reverse path: an EXTERNAL write to the readout (Reset, a slider, a
// restored state) re-seeds the attitude. The test is by ROTATION, not by
// bytes — the readout is unwrapped and folded, so its numbers drift from any
// fresh extraction while naming the same attitude; only a write that names a
// different rotation is external.
watch(
    () => [model.value.rotate.x, model.value.rotate.y, model.value.rotate.z] as const,
    ([x, y, z]) => {
        const q = eulerDegreesToQuaternion(x, y, z);
        if (Math.abs(quatDot(q, state.q)) >= 1 - 1e-12) return;
        stopCoast();
        state.q = quatCanonical(q);
        model.value.quaternion = [state.q[0], state.q[1], state.q[2], state.q[3]];
        writeTransform();
    },
);

// The same for an external write of the attitude itself.
watch(
    () => model.value.quaternion,
    (q) => {
        if (!q || Math.abs(quatDot(q, state.q)) >= 1 - 1e-12) return;
        stopCoast();
        state.q = quatCanonical(q);
        writeTransform();
    },
);

// …and of the pan and the zoom (Reset, a slider, a restored state). Epsilon,
// not bytes: our own commit writes the state's exact numbers back.
watch(
    () => [model.value.translate.x, model.value.translate.y, model.value.scale.x] as const,
    ([x, y, s]) => {
        const eps = 1e-9;
        if (Math.abs(x - state.t.x) < eps && Math.abs(y - state.t.y) < eps && Math.abs(s - state.s) < eps)
            return;
        // A coasting turn turns on, from the pan and zoom written.
        if (flight) requestFrame();
        land();
        state.t = { x, y };
        state.s = s;
        writeTransform();
    },
);

// A hand holding the die, for the scene that plays it (it yields while held).
watch(gesture.isHeld, (held) => emit("hold", held));

// P.W5.S3 — surface the latch to the parent the moment it changes.
watch(
    () => gesture.pressedKeys.value,
    (keys) => emit("pressedKeys", { ...keys }),
    { deep: true },
);
</script>

<style scoped>
div {
    cursor: move;
    user-select: none;
}
</style>
