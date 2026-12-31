<template>
    <!-- On the HOME landing (hideLoader === the start screen is up) below lg
         the cube is centred in the STAGE (X.KF.W13V.s, OA-39; KF-M1: the stage
         cell's content box is the visible stage V, between the top dock band
         and the transport band) and `cube-stage--hero-recede` steps it down
         one sizing rung; the
         headline and deck stack above and below it (EditorStartScreen reads
         the same layout.css tokens), so text and cube never share pixels.
         Desktop and the cube scene proper are byte-identical. -->
    <div
        class="relative grid h-full w-full max-w-full items-center justify-items-center overflow-visible"
        :class="{ 'cube-stage--hero-recede': props.hideLoader }"
    >
        <!-- `faces=pips` marks the die with pips; `dice=2` sets the pair on
             the stage in its place (DicePair, loaded only then). The scene
             takes both by URL. -->
        <CubeTarget
            v-show="dice === 1"
            ref="cubeTargetRef"
            :is-playing="isPlaying"
            :skin="cubeSkin"
            :faces="faces"
            v-model:transform="transformSliderValues"
            @hold="(on: boolean) => (held = on)"
        />
        <DicePair v-if="dice === 2" :skin="cubeSkin" />
    </div>
</template>

<script setup lang="ts">
import { computed, defineAsyncComponent, h, markRaw, onBeforeUnmount, onMounted, ref, shallowRef, useTemplateRef, watch } from "vue";

const props = defineProps<{
    hideLoader?: boolean;
}>();

// No reka `<Tabs>` import here, and none is owed (CubeScene D-20, KF.W6 — the
// former header argued this against a superseded glass-ui major and a strip
// component in a file that does not exist; the pin and the installed copy are
// 7.0.0 and the
// channel host renders no tab strip at all). The cube's `matrix-controls`
// surface is projected AS DATA by the DFA (`surfacesFor` in
// `state/controlSurfaces.ts`, surfaced through `machine.extraControlTabs()` to
// the dock's controls `<Select>`), and its body is a plain gated panel
// (`matrixControlsPanel` below) keyed on the active surface, mirroring the
// channel host's built-in panels. No scene-injected trigger or content node
// exists, so there is no root context for one to miss.

import { controlsPane } from "@components/instrument/pane/controlsPane";
import CubeTarget from "./CubeTarget.vue";
// The pair loads only when asked for (`dice=2`).
const DicePair = defineAsyncComponent(() => import("./dice/DicePair.vue"));

import { getStoredAnimationGroupControlOptions, useSceneMachine } from "@state";
import type { CubeSkin } from "@state";
import { useSceneTransport } from "@composables/scene-runtime/useSceneTransport";
import { facilityFromGroup } from "@composables/scene-facility";
import { useTransformState } from "./matrix-editor/useTransformState";
import { useCubeDemo } from "./useCubeDemo";
import { CUBE_SCENE_ID } from "./cubeKeys";
import { CUBE_ANIMATION_NAMES } from "./cubeMotion";
import { useCubeTransform } from "./cubeTransformStore";
import { num, nums, oneOf, useUrlState, type UrlKey } from "@app/scene/urlState";
import type { OrbitPose } from "./orbital-drag/types";
import type { Quat } from "./orbital-drag/arcball";
import { eulerDegreesToQuaternion, quaternionToEulerDegrees } from "./orbital-drag/quaternionEuler";
import { AUTHORED_MATRIX_END, matrixValues } from "./matrix-editor/transformMath";

const superKey = CUBE_SCENE_ID;

const storedControls = getStoredAnimationGroupControlOptions(superKey);
// The cube's skin: one reader here (handed to CubeTarget and to the Hover
// channel's sway), one writer (MbabbMenu's radio group). Absent = crayon.
const cubeSkin = computed<CubeSkin>(() => storedControls.cubeSkin ?? "crayon");
// The die's faces and one die or two: the URL's (the keys below), until the
// scene has its own seats for them.
const faces = ref<"numerals" | "pips">("numerals");
const dice = ref<1 | 2>(1);

// KFA-1 (X.KF.W13V.k; kf-CubeScene L-2/C-5 + kf-CubeTarget #34/#42) — ONE
// PLAYING-STATE AUTHORITY. `isPlaying` had no writer and `isStarted` was written
// only from a transport click, so the autoplay PLAY left both false: the orbit
// container was never composed and every drag frame was re-routed into the
// Matrix channel. Both are now READ-ONLY projections of `machine.status` — the
// house projection Square/Easing/Spring/Sequence already ride
// (`useSceneTransport`) — so the autoplay PLAY, a transport click, a restore and
// a pause all land through the one authority. Neither is exposed: nothing
// outside this scene reads them, and an exposed value would invite the shell
// binding's `isStarted` write-back (a second writer).
const machine = useSceneMachine();
const { isPlaying } = useSceneTransport(machine);
const isStarted = computed(
    () => machine.status.value === "playing" || machine.status.value === "paused",
);

const cubeTargetRef = useTemplateRef<InstanceType<typeof CubeTarget>>("cubeTargetRef");
const poseElRef = ref<HTMLElement | undefined>();

const {
    matrix3dStart,
    matrix3dEnd,
    transformSliderValues,
    matrixCellMeta,
    updateMatrixCell,
    resetMatrix,
} = useTransformState(isStarted, poseElRef, useCubeTransform().value);

// A hand holding the die (CubeTarget's `hold`; never a tap, a press beside it or the wheel): the
// group yields while it holds (useCubeDemo).
const held = ref(false);
const { animationGroup, setTargets } = useCubeDemo(
    matrix3dStart,
    matrix3dEnd,
    cubeSkin,
    { held, playing: isPlaying },
);

// ── KF-URL — the cube's view in the URL (urlState.ts) ────────────────────────
//   skin  the die's skin (default crayon)                         push
//   turn  the turn a hand gave the die, x,y,z in whole degrees
//         (the orbit readout's Y·X·Z order; FORTY-SIXTH F)        replace
//   z     the zoom (default 1)                                    replace
//   pan   the pan in px, x,y (default 0,0)                        replace
//   m     the Matrix editor's edited cells, cell:value,…          replace
//   faces the die's marks: numerals or pips (default numerals)    push
//   dice  one die or the pair: 1 or 2 (default 1)                 push
// The orbit keys are written when the die rests (a drag or a coast is one
// write, after it), and a link's or Back's pose is reached on Home's spring.
const orbit = () => transformSliderValues.value;
const orbitPose = (patch: Partial<OrbitPose>): OrbitPose => ({
    q: [...(orbit().quaternion ?? [0, 0, 0, 1])] as Quat,
    t: { x: orbit().translate.x, y: orbit().translate.y },
    s: orbit().scale.x,
    ...patch,
});
// The orbit keys of one URL change (turn, z, pan) make ONE target: the spring
// is retargeted once, with all of them, after the keys of that change apply.
let orbitTarget: OrbitPose | null = null;
const goToOrbit = (patch: Partial<OrbitPose>) => {
    if (!orbitTarget) {
        orbitTarget = orbitPose({});
        queueMicrotask(() => {
            const to = orbitTarget;
            orbitTarget = null;
            if (to) cubeTargetRef.value?.goToOrbit(to);
        });
    }
    Object.assign(orbitTarget, patch);
};
const SKINS = ["crayon", "ppmycota", "daraksha"] as const;
const turnCodec = nums(0, 3);
const editedCells = (values: readonly number[]) =>
    values.flatMap((v, i) => (Math.abs(v - AUTHORED_MATRIX_END[i]!) > 5e-4 ? [`${i}:${Number(v.toFixed(3))}`] : []));
useUrlState(
    [
        {
            key: "skin",
            get: () => cubeSkin.value,
            set: (v: CubeSkin) => {
                storedControls.cubeSkin = v;
            },
            fallback: () => "crayon",
            ...oneOf(() => SKINS),
            history: "push",
        } satisfies UrlKey<CubeSkin>,
        {
            // The die's attitude as the turn a hand gave it (FORTY-SIXTH F:
            // "what is the q?"). The orbit's truth is a quaternion; the link
            // spells it as the readout's Y·X·Z triple in whole degrees, which
            // reads as what it is and costs at most 0.6° of attitude. At the
            // pole (x = ±90) only y ∓ z is defined, and the decode builds the
            // same quaternion. Written only after a turn (home pose = no key).
            key: "turn",
            get: () => {
                const e = quaternionToEulerDegrees(orbit().quaternion ?? [0, 0, 0, 1]);
                return [Math.round(e.x), Math.round(e.y), Math.round(e.z)];
            },
            set: ([x, y, z]: number[]) => goToOrbit({ q: eulerDegreesToQuaternion(x!, y!, z!) }),
            fallback: () => [0, 0, 0],
            ...turnCodec,
            history: "replace",
        } satisfies UrlKey<number[]>,
        {
            key: "z",
            get: () => orbit().scale.x,
            set: (z: number) => goToOrbit({ s: z }),
            fallback: () => 1,
            ...num(2),
            decode: (raw: string) => {
                const z = num(2).decode(raw);
                return z !== undefined && z > 0 ? z : undefined;
            },
            history: "replace",
        } satisfies UrlKey<number>,
        {
            key: "pan",
            get: () => [orbit().translate.x, orbit().translate.y],
            set: ([x, y]: number[]) => goToOrbit({ t: { x: x!, y: y! } }),
            fallback: () => [0, 0],
            ...nums(0, 2),
            history: "replace",
        } satisfies UrlKey<number[]>,
        {
            key: "m",
            get: () => matrixValues(matrix3dEnd.value),
            set: (values: number[]) => {
                const now = matrixValues(matrix3dEnd.value);
                values.forEach((v, i) => {
                    if (Math.abs(v - now[i]!) > 5e-4) updateMatrixCell(v, i);
                });
            },
            fallback: () => [...AUTHORED_MATRIX_END],
            encode: (values: readonly number[]) => editedCells(values).join(","),
            decode: (raw: string) => {
                const values = [...AUTHORED_MATRIX_END];
                for (const cell of raw.split(",")) {
                    const [i, v] = cell.split(":").map(Number);
                    if (!Number.isInteger(i) || i! < 0 || i! > 15 || !Number.isFinite(v)) return undefined;
                    values[i!] = v!;
                }
                return values;
            },
            history: "replace",
        } satisfies UrlKey<number[]>,
        {
            key: "faces",
            get: () => faces.value,
            set: (v: "numerals" | "pips") => {
                faces.value = v;
            },
            fallback: () => "numerals",
            ...oneOf(() => ["numerals", "pips"] as const),
            history: "push",
        } satisfies UrlKey<"numerals" | "pips">,
        {
            key: "dice",
            get: () => dice.value,
            set: (v: 1 | 2) => {
                dice.value = v;
            },
            fallback: () => 1,
            encode: (v: 1 | 2) => String(v),
            decode: (raw: string) => (raw === "1" ? 1 : raw === "2" ? 2 : undefined),
            history: "push",
        } satisfies UrlKey<1 | 2>,
    ],
    { scene: () => CUBE_SCENE_ID, ready: () => cubeTargetRef.value != null },
);

// J.W2 S2 (DS-1) — the former scene-side watch that wrote
// `storedControls.selectedControl = "controls"` when the Matrix animation
// deselected is DELETED (the one remaining rogue writer outside the DFA
// authority). The matrix-controls fallback is now a function OF the DFA:
// `selectedControlSurfaceFor(scene, pick, activeConditionals)` stops honoring
// the conditional surface the moment its condition lapses, and the ONE writer
// (the AnimationControls derivation-sync) re-projects `"controls"` — the same
// result, computed at the authority.

// --- Slot sub-components exposed via defineExpose ---

// The matrix-controls TRIGGER is not a scene-injected node at all. There is no
// in-panel strip and no `tabs-trigger` slot: the cube's conditional
// `matrix-controls` surface rides the DFA's `extraControlTabs` projection AS
// DATA (a conditional facet on the Matrix CHANNEL descriptor, T.B2 — the
// hand-maintained `CONDITIONAL_SURFACES` table the earlier note named is
// deleted; labelled "Matrix Controls" in `SCENE_SURFACE_TABS`), which the
// dock's controls `<Select>` renders. That projection is gated on the SAME condition the former
// `tabsTrigger` function guarded — `matrix-controls` is an active conditional
// iff the cube's Matrix animation is selected — so the entry still appears only
// while the Matrix animation is selected. The former `tabsTrigger` function (and
// its `defineExpose` entry) are DELETED.

// The matrix-controls BODY. X.KF.W13X.r4pane (UIA-KF-161, hosting) — the scene
// hands the editor alone: the named, gated surface panel around it is the
// controls host's (ChannelControls renders every facet surface's panel, named
// by its `SURFACE_META` label, beside the built-in three), and the pane gates
// the slot to the facet surface (ControlsPaneWrapper). The former scene-side
// `role=tabpanel` wrapper and its own store gate (the FOURTH orphan panel site)
// are gone.
//
// The editor stands in the controls pane, so it comes with the pane's chunk and
// not with the die (Home's first load carried its fields and glass's
// configurator for a facet two presses away).
const matrixEditor = shallowRef<typeof import("./matrix-editor/MatrixEditor.vue").default | null>(null);
watch(
    controlsPane,
    (pane) => {
        if (pane && !matrixEditor.value) void import("./matrix-editor/MatrixEditor.vue").then((m) => (matrixEditor.value = markRaw(m.default)));
    },
    { immediate: true },
);
const tabsContent = () =>
    matrixEditor.value &&
    h(matrixEditor.value, {
        matrix3dEnd: matrix3dEnd.value,
        matrixCellMeta: matrixCellMeta.value,
        superKey,
        onUpdateMatrixCell: updateMatrixCell,
        onResetMatrix: resetMatrix,
    });

// X.KF.W13X.sections (KF-W13 addendum (c)) — the cube hands the ribbon NOTHING:
// its one ribbon verb was the matrix Reset, alone on a second card under the
// editor. It now rides the "Transform matrix" section header (`#actions`,
// MatrixEditor), bound above to the composable's own `resetMatrix`.

onMounted(() => {
    const target = cubeTargetRef.value;
    const cubeEl = target?.cubeEl;
    const bobEl = target?.bobEl;
    const poseEl = target?.poseEl;

    if (cubeEl && bobEl && poseEl) {
        poseElRef.value = poseEl;
        setTargets({ cubeEl, bobEl, poseEl });
    }
});

onBeforeUnmount(() => {
    animationGroup.value.stop();

    // Persist transform state so it carries over on next mount (home ↔ cube)
    const t = transformSliderValues.value;
    useCubeTransform().value = {
        rotate: { ...t.rotate },
        ...(t.quaternion ? { quaternion: [...t.quaternion] as [number, number, number, number] } : {}),
        translate: { ...t.translate },
        scale: { ...t.scale },
        matrix: t.matrix,
    };
});

const facility = facilityFromGroup(() => animationGroup.value, {
    channelFacets: {
        [CUBE_ANIMATION_NAMES.Matrix]: [
            {
                surface: "matrix-controls",
                label: "Matrix Controls",
                icon: "Grid3X3",
            },
        ],
    },
});

defineExpose({
    // T.B1 STAGE 1 — the additive SceneFacility: cube's REAL group members are the
    // painting channels; the legacy `animationGroup` stays for the shell binding's
    // panel group. The facility's playback is the standard group adapter.
    // T.B2 — the Matrix channel carries `matrix-controls` as a CONDITIONAL facet:
    // the derived surface set gains it only while the Matrix channel is selected
    // (selection-gating IS "which channel is selected"; the old
    // CONDITIONAL_SURFACES + activeControlConditionals threading DIED).
    facility,
    superKey,
    // KF.W13U.w (OA-27, KF-W13.md addendum 2026-09-23 `.w`: "the cube … must
    // animate on load and on play") — the cube is the demo's hero subject and
    // plays on EVERY entry to its scene; the shell binding dispatches PLAY on
    // SCENE_READY for an `autoPlays` scene (home is excluded there — the
    // landing stays still until its own Play gesture).
    autoPlays: true,
    tabsContent,
});
</script>

<style scoped>
/* X.KF.W13V.s (OA-39) — the landing's phone column (mobile only). The scene
   host spans the stage cell's symmetric padding box; the stage the owner sees
   ends at the TRANSPORT band; KF-M1 made the stage cell's content box that
   region (V), so the cube centres in it with no lift of its own. The receded
   cube steps down one sizing
   rung (--home-cube-side, shared with the start screen's text rows). Desktop
   (≥lg) is untouched. */
/* UIA-KF-259 — the home hero keeps the desktop rung its headline is composed
   over; only the cube scene proper takes CubeTarget.css's raised hero rung. */
@media (min-width: 1024px) {
    .cube-stage--hero-recede :deep(.cube) {
        --side-size: min(25vh, 25vw, 15rem);
    }
}
@media (max-width: 1023px) {
    /* KF-M1 — the lift that stood here (padding-block-end: bottom inset − top
       inset) is DELETED: the stage cell's content box is now the visible
       stage V itself, so the cube centres in it with no offset of its own,
       and the lift counted the band twice. */
    .cube-stage--hero-recede :deep(.cube) {
        --side-size: var(--home-cube-side);
    }
}
</style>
