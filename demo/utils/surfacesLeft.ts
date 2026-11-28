/**
 * Waits for glass surfaces to finish leaving.
 *
 * glass (11.1.1) dispatches `leave-finished` from a surface's content element
 * once its exit's last frame has run: a dialog, sheet, popover, menu, select,
 * tooltip or toast. Those content elements carry `data-leave-key`, and one
 * that is leaving reads `data-state="closed"`. A leave turned back by a reopen
 * announces nothing, so a surface that opens again is let go as well.
 */

/** The content elements of the glass surfaces leaving now. */
const LEAVING = '[data-leave-key][data-state="closed"]';

/**
 * Resolves once every glass surface leaving now has finished its leave (at
 * once when none is leaving).
 *
 * @param within where to look for leaving surfaces; the whole page by default.
 */
export function surfacesLeft(within: ParentNode = document): Promise<void> {
    const leaving = [...within.querySelectorAll<HTMLElement>(LEAVING)];
    return Promise.all(leaving.map(left)).then(() => undefined);
}

function left(el: HTMLElement): Promise<void> {
    return new Promise((resolve) => {
        const reopened = new MutationObserver(() => {
            if (el.dataset.state !== "closed") done();
        });
        function done(): void {
            reopened.disconnect();
            el.removeEventListener("leave-finished", done);
            resolve();
        }
        el.addEventListener("leave-finished", done);
        reopened.observe(el, { attributeFilter: ["data-state"] });
    });
}
