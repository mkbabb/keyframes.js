/** Give jsdom's elements an inert `animate`, so eligibility reaches its own checks. */
export function reachesWAAPI(
    before: (setup: () => void) => void,
    after: (teardown: () => void) => void,
): void {
    before(() => {
        HTMLElement.prototype.animate = () => ({}) as Animation;
    });
    after(() => {
        delete (HTMLElement.prototype as Partial<HTMLElement>).animate;
    });
}
