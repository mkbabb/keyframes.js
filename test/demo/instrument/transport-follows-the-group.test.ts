/**
 * One clock on the phone (review, blocker 2).
 *
 * The shell keeps one controls host for its life and hands it each scene's
 * group as the scene binds; a hard load starts on an empty placeholder group.
 * The phone dock's Time scrub mounted under that placeholder and subscribed to
 * ITS paints, so once the Timeline could seek the scene, a seek while paused
 * moved the die and the Timeline while Time kept the old time, then leapt to
 * the new one on the first frame of Play. A read-back follows the group the
 * host holds now.
 *
 * Born red: on 1f811bd6 the host provided `(l) => animationGroup.onRender(l)`,
 * read once per reader; `followGroupPaints` does not exist there.
 */
import { describe, expect, it } from "vitest";
import { createApp, defineComponent, h, provide, shallowRef } from "vue";
import { CSSKeyframesAnimation } from "../../../src/animation/engine";
import { AnimationGroup } from "../../../src/animation/group";
import {
    followGroupPaints,
    GROUP_PAINTS_KEY,
} from "../../../demo/components/instrument/transport/transportSource";
import TransportScrub from "../../../demo/components/instrument/transport/TransportScrub.vue";

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

const channel = () => {
    const anim = new CSSKeyframesAnimation<{ opacity: number }>({
        duration: 1000,
        iterationCount: "infinite",
        useWAAPI: false,
    } as never).fromString("from { opacity: 0; } to { opacity: 1; }");
    anim.setTargets(document.createElement("div"));
    return anim;
};

describe("the dock's Time follows the scene's group, not the one it mounted under", () => {
    it("a paint of the group bound after the scrub mounted moves Time while paused", async () => {
        const placeholder = new AnimationGroup<any>();
        const anim = channel();
        const scene = new AnimationGroup<any>(anim);
        const group = shallowRef<AnimationGroup<any>>(placeholder);

        const Host = defineComponent({
            setup() {
                provide(GROUP_PAINTS_KEY, followGroupPaints(() => group.value));
                return () =>
                    h(TransportScrub, {
                        getT: () => anim.t / 1000,
                        scrub: () => {},
                        isPlaying: false,
                    });
            },
        });
        const el = document.createElement("div");
        document.body.append(el);
        const app = createApp(Host);
        app.mount(el);
        const time = () => el.querySelector('[role="slider"]')?.getAttribute("aria-valuenow");

        // the read-back reads 0, then idles once the value holds
        await wait(800);
        expect(time()).toBe("0");

        // the scene binds its group; a Timeline seek while paused paints it
        group.value = scene;
        await wait(50);
        scene.setChildTime(anim, 370).render();
        await wait(150);
        expect(Number(time())).toBeCloseTo(0.37, 6);

        // and the placeholder it mounted under no longer drives it
        const before = time();
        placeholder.render();
        await wait(100);
        expect(time()).toBe(before);

        app.unmount();
        el.remove();
    });

    it("an unsubscribe ends the follow and the subscription", async () => {
        const a = new AnimationGroup<any>();
        const b = new AnimationGroup<any>();
        const group = shallowRef<AnimationGroup<any>>(a);
        let heard = 0;
        const off = followGroupPaints(() => group.value)(() => void heard++);
        a.render();
        expect(heard).toBe(1);
        group.value = b;
        // the switch itself re-reads once
        expect(heard).toBe(2);
        b.render();
        expect(heard).toBe(3);
        a.render();
        expect(heard, "the old group is no longer heard").toBe(3);
        off();
        b.render();
        group.value = a;
        a.render();
        expect(heard).toBe(3);
    });
});
