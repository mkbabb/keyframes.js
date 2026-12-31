import { defineComponent, inject, nextTick, onBeforeUnmount, onScopeDispose, provide, readonly, shallowRef, type InjectionKey, type Ref } from "vue";
import { whenIdle } from "@utils/whenIdle";

/**
 * A pane mounted a part at a time.
 *
 * An upright phone's controls pane is some hundreds of elements behind a sheet
 * that is shut. Mounted in one task it held a playing scene still for a fifth
 * of a second, wherever that task was put: in the press, or ahead of it. Its
 * host gives turns: each part, wrapped in a `MountTurn`, renders when its turn
 * comes, one part to an idle period while the pane waits unseen, one part to a
 * frame once somebody is waiting for it. A part may hold turns of its own;
 * `whole` is true when none is left.
 */
export interface MountTurns {
    take: () => Readonly<Ref<boolean>>;
}

const MOUNT_TURNS_KEY: InjectionKey<MountTurns> = Symbol("mount-turns");
const NOW: Readonly<Ref<boolean>> = shallowRef(true);

/**
 * The host's side.
 *
 * @param staged whether parts wait for a turn (else each mounts with its parent)
 * @param wanted whether somebody is waiting for the pane
 */
export function provideMountTurns(staged: () => boolean, wanted: () => boolean) {
    const waiting: Array<Ref<boolean>> = [];
    const whole = shallowRef(true);
    let cancel: (() => void) | null = null;

    const next = (): void => {
        cancel = null;
        const turn = waiting.shift();
        if (turn) turn.value = true;
        // The part mounts in this flush and may ask for turns of its own.
        void nextTick(() => {
            if (waiting.length > 0) arm();
            else whole.value = true;
        });
    };
    const arm = (): void => {
        if (cancel) return;
        cancel = wanted() ? onNextFrame(next) : whenIdle(next);
    };
    /** Somebody has started waiting: the turns left go by the frame. */
    const hurry = (): void => {
        if (!cancel) return;
        cancel();
        cancel = null;
        arm();
    };

    provide(MOUNT_TURNS_KEY, {
        take: () => {
            if (!staged()) return NOW;
            const turn = shallowRef(false);
            waiting.push(turn);
            whole.value = false;
            arm();
            onScopeDispose(() => {
                const i = waiting.indexOf(turn);
                if (i >= 0) waiting.splice(i, 1);
            });
            return turn;
        },
    });
    onBeforeUnmount(() => cancel?.());
    return { whole: readonly(whole), hurry };
}

/** One task past the next frame, so that frame is painted first. */
export function onNextFrame(run: () => void): () => void {
    let task: ReturnType<typeof setTimeout> | undefined;
    const frame = requestAnimationFrame(() => (task = setTimeout(run)));
    return () => {
        cancelAnimationFrame(frame);
        clearTimeout(task);
    };
}

/** A part of the pane: its slot renders when its turn comes (at once where the
 *  host gives no turns). */
export const MountTurn = defineComponent({
    name: "MountTurn",
    setup(_props, { slots }) {
        const turn = inject(MOUNT_TURNS_KEY, null)?.take() ?? NOW;
        return () => (turn.value ? slots.default?.() : null);
    },
});
