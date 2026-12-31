/**
 * Resolves in a task of its own once the frame being built has been painted,
 * so what follows starts a new task and what came before is on the screen. A
 * hidden page paints nothing and waits for nothing.
 */
export const nextPaint = (): Promise<void> =>
    new Promise((resolve) => {
        if (document.hidden) resolve();
        else requestAnimationFrame(() => setTimeout(resolve));
    });
