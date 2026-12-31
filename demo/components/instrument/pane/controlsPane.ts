import { markRaw, shallowRef } from "vue";

/**
 * The controls pane as a chunk of its own.
 *
 * The pane is the largest part of the app's script (the sheet, the sliders, the
 * fields, the easing catalogue, the ribbon) and the first paint shows none of
 * it: Home has no controls, and an upright phone keeps them behind a shut
 * sheet. So it is not in the first load. A scene page asks for it once its
 * scene has been painted; a move from Home to a scene has it before the page
 * changes where the scene shows it at rest, and after elsewhere
 * (`prepareScene`, useSceneTransition). `controlsPane` is the pane once it is here, read
 * synchronously, so a mount after that is a plain one.
 */
export const controlsPane = shallowRef<typeof import("./ControlsPaneWrapper.vue").default | null>(null);

export const loadControlsPane = async (): Promise<void> => {
    if (controlsPane.value) return;
    controlsPane.value = markRaw((await import("./ControlsPaneWrapper.vue")).default);
};
