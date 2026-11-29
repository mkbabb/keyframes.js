import { viewTransitionRunning } from "@utils/viewTransition";

/**
 * FORTY-SIXTH A (K-1) — which way each dock's width goes across a page change,
 * for the dock-swap look (@styles/dock-swap.css).
 *
 * A dock that changes width across the swap draws ONE of its two plate images,
 * the wider, at its own size and cut to the group's gliding capsule: the cut of
 * a uniform plate is the plate at every width between. Cross-faded at their own
 * sizes, the narrower plate stood inside the wider as a second, darker capsule;
 * stretched to the group's box, Home's round Play plate became an ellipse on
 * its way to the bar. A dock whose width holds keeps the cross-fade.
 *
 * A dock glass is opening or folding at either reading is marked
 * `data-dock-live`. The page holds its last frame while the swap's update runs
 * and glass's morph runs on behind it, so drawn as it then stands the dock
 * came out of the hold already open or already folded. So one that opens
 * (`data-dock-opens`: glass's fold lifted between the readings, or its painted
 * width grown) draws its live image, and one that folds (`data-dock-folds`)
 * its old one, each cut to a capsule that glides from the width it was
 * painted at before the hold (the glass dock's
 * painted width: its morph scales the plate) to the group's box.
 *
 * A folding dock's capsule glides to the circle glass folds it to (the dock's
 * height), not to its box: glass's morph keeps the
 * open box under the folding plate, so a glide to the box widened the old,
 * open dock for the whole clock and the folded circle then stood in its
 * place between two frames.
 *
 * A seat whose face changes across the swap (the scene seat's "Cube" to
 * "Home", Play to Pause, the transport's channel seat) is marked
 * `data-dock-trade`: its old face goes out, then its new one comes in, never
 * the two over each other (motion canon P0a, in against out, 4).
 *
 * THE GLIDE IS THE COMPOSITOR'S (K-1, O48 judge). The capsule's width was the
 * group's box, then an image-pair `clip-path` inset: both are animated by the
 * main thread in Chromium (measured, O60: a 500 ms task froze both, while a
 * transform ran on), so any long frame inside the glide held the plate at its
 * old width while the seats (transforms) moved on, and the width then landed
 * in one painted frame. Each gliding dock (`data-dock-glides`) is now cut by
 * two nested clips that only translate: the group (its left end) and its
 * image-pair (its right end), each `overflow: clip` with the stadium's radius,
 * while the plate's image counter-translates and stands still. The window
 * they leave is a capsule of width c(t), centred on the dock, gliding from
 * the width painted before the hold to the width after it. `glideGeometry`
 * gives the translations; the halo is a drop-shadow of that window.
 *
 * THE GLIDE STANDS WHERE IT BEGAN. The legs are written against the group's
 * box as the update left it, and the platform lays the group at that box's
 * left edge, frame by frame. A dock glass folds keeps its open box under the
 * folding plate until its morph ends; where the morph ends inside the swap (a
 * slow phone: 390 at 4x CPU, Play with the dock open), the box narrowed to the
 * circle and the platform moved the group to the circle's left edge, so the
 * window, its legs unchanged, stood 163 px to the right, cut by the screen's
 * edge, until the swap ended and the live dock stood back in the middle
 * (O60 judge). So once the swap's pseudo-elements stand, each gliding group's
 * place is read and held for the swap (`pinDockGlides`): the window's centre
 * is the dock's from the first frame to the last, whatever glass does to the
 * box beneath it.
 *
 * Read before the swap (`dockWidths`) and after its DOM update (`markDockSwap`),
 * the marks stand on the root while the transition runs (`clearDockSwap`).
 * Each dock's group element carries `data-dock-swap="<its group name>"`.
 */
export type DockWidths = Map<
    string,
    {
        width: number;
        height: number;
        /** The painted plate's centre, across. */
        centre: number;
        /** The group's own box (the `[data-dock-swap]` element): its width and centre, across. */
        box: number;
        boxCentre: number;
        morphing: boolean;
        folded: boolean;
        faces: Map<Element, string>;
    }
>;

const MARKS = ["dockGrows", "dockShrinks", "dockLive", "dockOpens", "dockFolds", "dockGlides"] as const;

/** The custom properties a gliding dock's geometry is written to, each `--kf-dock-<key>-<name>`. */
const GLIDE_KEYS = ["span", "plate", "g0", "g1", "p0", "p1", "i0", "i1"] as const;

/** The spring's overshoot room: the group is this share of the travel wider
 *  than the widest capsule, so a capsule that overshoots its end (the dock
 *  spring's 5 %) is never wider than the clips that cut it. */
const OVERSHOOT_ROOM = 0.15;

/**
 * A capsule gliding from width `c0`, centred `dx` from its end, to width `c1`,
 * cut from a group whose box is `box` wide and whose plate is `plate` tall.
 * The group is `span` wide, centred on the box; it moves by `g` (its left end
 * is the capsule's), its image-pair by `p` (the pair's right end is the
 * capsule's), and the plate's image by `i`, so the image stands still (but for
 * the dock's own move, `dx` to 0) while the window between the two clips is
 * c(t) wide: span - |p|. Each from -> to pair is linear in the capsule's
 * width, so all three ride one timing function.
 */
export function glideGeometry(c0: number, c1: number, dx: number, box: number) {
    const span = Math.max(c0, c1, box) + OVERSHOOT_ROOM * Math.abs(c1 - c0);
    const centreOnBox = (box - span) / 2;
    const half = (c: number) => (span - c) / 2;
    return {
        span,
        g0: centreOnBox + dx + half(c0),
        g1: centreOnBox + half(c1),
        p0: -(span - c0),
        p1: -(span - c1),
        i0: half(c0),
        i1: half(c1),
    };
}

/** A dock's seats, as the docks name them while a swap runs (ChromeDock, TransportDock). */
const SEATS = ".glass-dock .dock-layer.is-active > *, .glass-dock .dock-persistent > *, .glass-dock .dock-layer.is-active > .transport-row > *";

/** What a seat shows: its name and its words. */
const face = (el: Element): string => `${el.getAttribute("aria-label") ?? ""}|${el.textContent?.trim() ?? ""}`;

/** Each dock, by its group name: its painted width and height now, whether glass morphs or folds it, and its seats' faces. */
export function dockWidths(): DockWidths {
    const out: DockWidths = new Map();
    for (const el of document.querySelectorAll<HTMLElement>("[data-dock-swap]")) {
        const dock = el.querySelector<HTMLElement>(".glass-dock");
        const box = (dock ?? el).getBoundingClientRect();
        if (box.width <= 0) continue;
        const group = el.getBoundingClientRect();
        out.set(el.dataset.dockSwap!, {
            width: box.width,
            // Its layout height: glass's morph scales the plate, never the box's block size.
            height: dock?.offsetHeight ?? box.height,
            centre: box.left + box.width / 2,
            box: group.width,
            boxCentre: group.left + group.width / 2,
            morphing: dock?.hasAttribute("data-morphing") ?? false,
            folded: dock?.classList.contains("collapsed") ?? false,
            faces: new Map([...el.querySelectorAll(SEATS)].map((seat) => [seat, face(seat)])),
        });
    }
    return out;
}

/** Mark on the root how each dock's width goes since `before`. */
export function markDockSwap(before: DockWidths): void {
    const after = dockWidths();
    const marks: Record<(typeof MARKS)[number], string[]> = { dockGrows: [], dockShrinks: [], dockLive: [], dockOpens: [], dockFolds: [], dockGlides: [] };
    const glide = (name: string, c0: number, c1: number, centre0: number, to: { box: number; boxCentre: number; height: number }) => {
        marks.dockGlides.push(name);
        const g = glideGeometry(c0, c1, centre0 - to.boxCentre, to.box);
        const values: Record<(typeof GLIDE_KEYS)[number], number> = { ...g, plate: to.height };
        for (const key of GLIDE_KEYS) root.style.setProperty(`--kf-dock-${key}-${name}`, `${values[key].toFixed(2)}px`);
    };
    const root = document.documentElement;
    // A swap this one superseded may have held its groups: this one holds its own once it stands.
    delete root.dataset.dockPinned;
    for (const [name, from] of before) {
        const to = after.get(name);
        if (!to) continue;
        for (const [seat, was] of from.faces) {
            if (seat.isConnected && to.faces.has(seat) && to.faces.get(seat) !== was) seat.setAttribute("data-dock-trade", "");
        }
        if (from.morphing || to.morphing) {
            marks.dockLive.push(name);
            // Glass's fold says which way: a dock folded after the update
            // folds (its fold may have begun at the press, before the first
            // reading, while glass's morph keeps its box open); one unfolded
            // opens if it was folded, or if it stands narrower than its box
            // (a tap on the folded transport began glass's open before the
            // first reading: painted at the circle, laid out as the bar, its
            // fold already lifted, 844 x 390), or its painted width grows.
            const folds = to.folded;
            const opens = !folds && (from.folded || to.box - from.width >= 1 || to.width - from.width >= 1);
            const way = opens ? marks.dockOpens : folds ? marks.dockFolds : null;
            if (way) {
                way.push(name);
                // From the width painted before the hold to the box, or,
                // folded, to the circle its height across.
                glide(name, from.width, folds ? to.height : to.box, from.centre, to);
            }
        } else if (Math.abs(to.width - from.width) >= 1) {
            (to.width > from.width ? marks.dockGrows : marks.dockShrinks).push(name);
            glide(name, from.width, to.width, from.centre, to);
        }
    }
    for (const key of MARKS) {
        if (marks[key].length) root.dataset[key] = marks[key].join(" ");
        else delete root.dataset[key];
    }
}

/**
 * Hold each gliding dock's group where the platform laid it as the swap's
 * pseudo-elements came to stand (its `transform`, the box's place), so a box
 * that changes beneath it mid-swap moves nothing painted. Called once the
 * transition is ready; a group the platform has not laid (no pseudo-element,
 * an engine that does not report it) keeps the platform's place.
 */
export function pinDockGlides(): void {
    const root = document.documentElement;
    if (!viewTransitionRunning()) return;
    const pinned: string[] = [];
    for (const name of root.dataset.dockGlides?.split(" ") ?? []) {
        const at = getComputedStyle(root, `::view-transition-group(${name})`).transform;
        if (!at || !at.startsWith("matrix")) continue;
        root.style.setProperty(`--kf-dock-at-${name}`, at);
        pinned.push(name);
    }
    if (pinned.length) root.dataset.dockPinned = pinned.join(" ");
}

export function clearDockSwap(): void {
    const root = document.documentElement;
    for (const key of MARKS) delete root.dataset[key];
    delete root.dataset.dockPinned;
    for (const name of ["chrome-dock", "transport-dock"]) {
        for (const key of GLIDE_KEYS) root.style.removeProperty(`--kf-dock-${key}-${name}`);
        root.style.removeProperty(`--kf-dock-at-${name}`);
    }
    for (const seat of document.querySelectorAll("[data-dock-trade]")) seat.removeAttribute("data-dock-trade");
}
