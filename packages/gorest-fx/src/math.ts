// Small deterministic math kit. Nothing here reads the clock or Math.random:
// an effect is a pure function of (recipe, seed, t), so any frame can be
// rendered on its own, in any order, on the server or in the browser.

export const TAU = Math.PI * 2;
export const clamp = (v: number, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const inv = (a: number, b: number, v: number) => clamp((v - a) / (b - a || 1));
export const fract = (v: number) => v - Math.floor(v);
/** 0 outside [a, b], rises 0→1 over the window. */
export const win = (t: number, a: number, b: number) => inv(a, b, t);
/** 1 inside [a, b] with soft edges of width e, 0 outside. */
export const band = (t: number, a: number, b: number, e = 0.05) => Math.min(inv(a - e, a, t), 1 - inv(b, b + e, t));

/** Integer hash → [0, 1). Stable across platforms (32-bit integer math only). */
export function hash(...k: number[]): number {
  let h = 0x9e3779b1 | 0;
  for (const v of k) {
    h = Math.imul(h ^ ((v * 1000003) | 0), 0x85ebca6b);
    h ^= h >>> 13;
    h = Math.imul(h, 0xc2b2ae35);
    h ^= h >>> 16;
  }
  return (h >>> 0) / 4294967296;
}
/** Seeded value in [a, b). */
export const rnd = (a: number, b: number, ...k: number[]) => a + (b - a) * hash(...k);
/** Seeded sign. */
export const sgn = (...k: number[]) => (hash(...k) < 0.5 ? -1 : 1);

/** Smooth 1D value noise, period-free. */
export function noise1(x: number, seed = 0): number {
  const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f);
  return lerp(hash(i, seed), hash(i + 1, seed), u);
}
/** Smooth 1D value noise that repeats every `period` (for seamless loops). */
export function loopNoise(x: number, period: number, seed = 0): number {
  const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f);
  const m = (n: number) => ((n % period) + period) % period;
  return lerp(hash(m(i), seed), hash(m(i + 1), seed), u);
}
/** Smooth 2D value noise. */
export function noise2(x: number, y: number, seed = 0): number {
  const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
  const a = hash(ix, iy, seed), b = hash(ix + 1, iy, seed), c = hash(ix, iy + 1, seed), d = hash(ix + 1, iy + 1, seed);
  return lerp(lerp(a, b, ux), lerp(c, d, ux), uy);
}
export function fbm2(x: number, y: number, seed = 0, oct = 3): number {
  let s = 0, a = 0.5, f = 1, n = 0;
  for (let o = 0; o < oct; o++) { s += a * noise2(x * f, y * f, seed + o * 17); n += a; a *= 0.5; f *= 2; }
  return s / n;
}

/** Easing. Effects read fast-in / slow-out, so outs are the workhorses. */
export const ease = {
  linear: (t: number) => t,
  inQuad: (t: number) => t * t,
  outQuad: (t: number) => 1 - (1 - t) * (1 - t),
  inCubic: (t: number) => t * t * t,
  outCubic: (t: number) => 1 - Math.pow(1 - t, 3),
  outQuart: (t: number) => 1 - Math.pow(1 - t, 4),
  outExpo: (t: number) => (t >= 1 ? 1 : 1 - Math.pow(2, -10 * t)),
  inOutSine: (t: number) => -(Math.cos(Math.PI * t) - 1) / 2,
  outBack: (t: number) => { const c = 1.9; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); },
};
export type EaseName = keyof typeof ease;

/** Up-and-down envelope: rises over [0, a], holds, falls over [b, 1]. */
export function env(t: number, a = 0.15, b = 0.7): number {
  if (t <= 0 || t >= 1) return 0;
  if (t < a) return ease.outCubic(t / a);
  if (t > b) return 1 - ease.inQuad((t - b) / (1 - b));
  return 1;
}

/** 4x4 Bayer matrix, values 0..15. */
export const BAYER4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
/** Ordered-dither threshold in (0, 1) for pixel (x, y). */
export const bayer = (x: number, y: number) => (BAYER4[(y & 3) * 4 + (x & 3)] + 0.5) / 16;
