/**
 * Above critical damping the closed form keeps full precision.
 *
 * The overdamped solution was evaluated as `A e1 + B e2`, with
 * `A = (v0 − r2 x0) / (r1 − r2)` and `B = x0 − A`. Near ζ = 1 the two roots
 * nearly coincide: `|A|` and `|B|` grow like `1 / √(ζ² − 1)` while their sum
 * stays near `x0`, and `r1 − r2` loses digits too, so the cancellation threw
 * away about half the digits. At ζ = 1 + 2^-52 `springKeyframes(...).at(t)`
 * sat about 1e-9 of the motion's scale off the true curve, and `settleTime`
 * about 1e-9 s off the critical spring's.
 *
 * The reference here is independent of the library: the same trajectory in
 * hyperbolic form, `x = e^{−ζωt} (x0 cosh μt + C sinh μt / μ)` with
 * `μ² = ω² (ζ² − 1)` and `C = v0 + ζω x0`, summed as power series in exact
 * binary fixed point (BigInt, 1024 fractional bits) from the exact values of
 * the double inputs. Only `μ²` enters, so nothing cancels near ζ = 1.
 */
import { describe, expect, it } from "vitest";
import { settleTime, springKeyframes } from "../../src/animation/physics/spring";

// ── Fixed-point reference (a real r is the bigint ⌊r · 2^P⌋) ───────────────
// e^{−ζωt} takes up to about 310 of the bits late in the slowest leg, so
// 1024 leave far more than a double needs.
const P = 1024n;
const ONE = 1n << P;

/** The exact value of a double, in fixed point (doubles are dyadic). */
function fixed(x: number): bigint {
    let k = 0n;
    let y = x;
    while (!Number.isInteger(y)) {
        y *= 2;
        k++;
    }
    return BigInt(y) << (P - k);
}

/** The nearest double (Number(bigint) rounds to nearest; the scaling is exact). */
function double(a: bigint): number {
    return Number(a >> (P - 600n)) / 2 ** 600;
}

const mul = (a: bigint, b: bigint): bigint => (a * b) >> P;

/** e^y: reduce by halving until |y| < 2^-16, sum the series, square back. */
function exp(y: bigint): bigint {
    let r = y;
    let halvings = 0;
    const small = ONE >> 16n;
    while ((r < 0n ? -r : r) > small) {
        r /= 2n;
        halvings++;
    }
    let sum = ONE;
    let term = ONE;
    for (let i = 1n; term !== 0n; i++) {
        term = mul(term, r) / i;
        sum += term;
    }
    for (let i = 0; i < halvings; i++) sum = mul(sum, sum);
    return sum;
}

/**
 * Position and velocity relative to the rest at `t`, for the double inputs
 * taken exactly. `v = e^{−ζωt} (v0 cosh μt − (ω² x0 + ζω v0) sinh μt / μ)`.
 */
function reference(x0: number, v0: number, omega: number, zeta: number, t: number) {
    const X0 = fixed(x0);
    const V0 = fixed(v0);
    const W = fixed(omega);
    const Z = fixed(zeta);
    const T = fixed(t);
    const a = mul(Z, W);
    const mu2 = mul(mul(W, W), mul(Z, Z) - ONE);
    const u = mul(mu2, mul(T, T));
    // cosh μt and sinh μt / μ as series in u = μ²t².
    let ch = ONE;
    let shm = T;
    let tc = ONE;
    let ts = T;
    for (let k = 1n; tc !== 0n || ts !== 0n; k++) {
        tc = mul(tc, u) / ((2n * k - 1n) * (2n * k));
        ts = mul(ts, u) / ((2n * k) * (2n * k + 1n));
        ch += tc;
        shm += ts;
    }
    const d = exp(-mul(a, T));
    const C = V0 + mul(a, X0);
    const x = mul(d, mul(X0, ch) + mul(C, shm));
    const v = mul(d, mul(V0, ch) - mul(mul(mul(W, W), X0) + mul(a, V0), shm));
    return { x: double(x), v: double(v) };
}

// ── The sweep ───────────────────────────────────────────────────────────────
/** ζ from one rounding error above 1 to plainly overdamped. */
const ZETAS = [
    1,
    1.0000000000000002, // 1 + 2^-52
    1.0000000000000009, // 1 + 2^-50
    1 + 1e-13,
    1 + 1e-11,
    1 + 1e-9,
    1 + 1e-7,
    1 + 1e-5,
    1 + 1e-3,
    1.1,
    1.6,
    2,
    4,
];

const LEGS = [
    { response: 0.4, initial: 0, initialVelocity: 900, target: 240 },
    { response: 0.5, initial: 0, initialVelocity: 1500, target: 500 },
    { response: 0.5, initial: 40, initialVelocity: 700, target: -60 },
    { response: 0.3, initial: 12, initialVelocity: -900, target: 12 },
    { response: 1, initial: 1, initialVelocity: 0, target: 0 },
];

/** Allowed error, as a share of the motion's scale: a few dozen rounding errors. */
const ULPS = 64 * 2 ** -52;

describe("overdamped springs keep full precision", () => {
    it("springKeyframes' at(t) agrees with an exact reference from ζ = 1 + 2^-52 to ζ = 4", () => {
        const misses: string[] = [];
        for (const leg of LEGS) {
            const omega = (2 * Math.PI) / leg.response;
            const x0 = leg.initial - leg.target;
            const v0 = leg.initialVelocity;
            const scale = Math.abs(x0) + Math.abs(v0) / omega;
            for (const zeta of ZETAS) {
                const kf = springKeyframes({ ...leg, dampingFraction: zeta, tolerance: 1e-3 });
                for (let i = 1; i < 200; i++) {
                    const t = (kf.duration * i) / 200;
                    const got = kf.at(t);
                    const ref = reference(x0, v0, omega, zeta, t);
                    const ex = Math.abs(got.value - leg.target - ref.x) / scale;
                    const ev = Math.abs(got.velocity - ref.v) / (scale * omega);
                    if (!(ex <= ULPS && ev <= ULPS)) {
                        misses.push(
                            `ζ ${zeta}, ${leg.initial} → ${leg.target} at ${v0}/s, t ${t.toFixed(4)}: ` +
                                `position off by ${ex.toExponential(2)}, velocity by ${ev.toExponential(2)} of scale`,
                        );
                    }
                }
            }
        }
        expect(misses.slice(0, 8)).toEqual([]);
    });

    it("settleTime one rounding error above ζ = 1 matches the critical spring's", () => {
        for (const initialVelocity of [0, -3, 8]) {
            for (const velocitySettleThreshold of [1e-3, Infinity]) {
                const opts = { response: 0.5, initialVelocity, velocitySettleThreshold };
                const critical = settleTime({ ...opts, dampingFraction: 1 });
                const above = settleTime({ ...opts, dampingFraction: 1.0000000000000002 });
                expect(Math.abs(above - critical), `v0 ${initialVelocity}, εv ${velocitySettleThreshold}`).toBeLessThan(1e-13);
            }
        }
    });
});
