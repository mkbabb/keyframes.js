import { surfacesLeft } from "./surfacesLeft";
import { idle } from "./whenIdle";

/**
 * Resolves once `el` has finished arriving: the animations and transitions it
 * runs in the frame after this call have ended or been cancelled. A loop has no
 * end and is not waited on. The counterpart of `surfacesLeft`.
 */
export async function surfaceLanded(el: Element | null | undefined): Promise<void> {
    await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
    const arriving = (el?.getAnimations?.() ?? []).filter(
        (a) => a.effect?.getComputedTiming().endTime !== Infinity,
    );
    await Promise.allSettled(arriving.map((a) => a.finished));
}

/**
 * Resolves in the first idle period after the control surface holding `el` has
 * opened: the list or menu it was picked from has left, and its panel has
 * arrived. Long tasks a surface needs, but does not need to show itself, go here.
 */
export async function surfaceSettled(el: Element | null | undefined): Promise<void> {
    await Promise.all([
        surfacesLeft('[role="menu"], [role="listbox"]'),
        surfaceLanded(el?.closest("[data-surface-panel]")),
    ]);
    await idle();
}
