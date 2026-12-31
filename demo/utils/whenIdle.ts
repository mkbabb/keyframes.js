/**
 * Work for the page's next idle period: where `requestIdleCallback` is not
 * shipped (Safari), one task past the next paint. It waits on the page, never
 * on a clock. Returns a cancel.
 */
export function whenIdle(run: () => void): () => void {
    if ("requestIdleCallback" in window) {
        const id = requestIdleCallback(run);
        return () => cancelIdleCallback(id);
    }
    let task: ReturnType<typeof setTimeout> | undefined;
    const frame = requestAnimationFrame(() => (task = setTimeout(run)));
    return () => {
        cancelAnimationFrame(frame);
        clearTimeout(task);
    };
}

/** {@link whenIdle} as a promise. */
export const idle = (): Promise<void> => new Promise((resolve) => whenIdle(resolve));
