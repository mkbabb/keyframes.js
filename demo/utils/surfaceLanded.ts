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
