/**
 * Brings an element in by the app's one arrival, a short fade (`kf-app-arrive`,
 * the critical sheet's `[data-arriving]`), never whole in one frame. The mark
 * goes when the fade ends, so the element makes no stacking context at rest.
 */
export function arrive(el: HTMLElement | null): void {
    el?.setAttribute("data-arriving", "");
    el?.addEventListener("animationend", function arrived(e) {
        if (e.target !== el) return;
        el.removeAttribute("data-arriving");
        el.removeEventListener("animationend", arrived);
    });
}
