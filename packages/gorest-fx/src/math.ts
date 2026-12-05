// Deterministic numbers for effects. An effect is a pure function of
// (recipe, seed, t): nothing in this file reads the clock or Math.random, so a
// frame renders the same on its own, in any order, in Node or in a browser.

export const TAU = Math.PI * 2;
export const clamp = (v: number, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v));
export const lerp = (from: number, to: number, k: number) => from * (1 - k) + to * k;
/** Where v sits between lo and hi, clamped to 0..1. */
export const inv = (lo: number, hi: number, v: number) => (hi === lo ? (v < lo ? 0 : 1) : clamp((v - lo) / (hi - lo)));
export const fract = (v: number) => ((v % 1) + 1) % 1;
/** Progress through a time window: 0 before `start`, 1 after `end`. */
export const win = (t: number, start: number, end: number) => inv(start, end, t);
/** On-window: 1 between `start` and `end`, ramping in and out over `edge`. */
export const band = (t: number, start: number, end: number, edge = 0.05) => Math.min(inv(start - edge, start, t), inv(end + edge, end, t));

// ---- seeded randomness -------------------------------------------------------

/** Chris Wellons' "lowbias32" integer mixer. */
function mix32(x: number): number {
  x ^= x >>> 16;
  x = Math.imul(x, 0x21f0aaad);
  x ^= x >>> 15;
  x = Math.imul(x, 0x735a2d97);
  return (x ^ (x >>> 15)) >>> 0;
}
/** Keys may be fractional (seeds, params); quantise them to 1/4096 so they fold in as integers. */
const key = (v: number) => Math.round(v * 4096) | 0;

/** Seeded value in [0, 1) from any list of numbers: the same keys always give the same value. */
export function hash(...keys: number[]): number {
  let acc = 0x6a09e667 ^ keys.length;
  for (let n = 0; n < keys.length; n++) acc = mix32((acc + Math.imul(key(keys[n]), 0x2c1b3c6d) + n) | 0);
  return acc / 0x100000000;
}
/** Seeded value in [lo, hi). */
export const rnd = (lo: number, hi: number, ...keys: number[]) => lerp(lo, hi, hash(...keys));
/** Seeded -1 or +1. */
export const sgn = (...keys: number[]) => (hash(...keys, 0.5) >= 0.5 ? 1 : -1);

// ---- lattice noise ---------------------------------------------------------------

/** Quintic fade: flat at both ends, so neighbouring lattice cells join without a crease. */
const fade = (u: number) => u * u * u * (u * (u * 6 - 15) + 10);
const wrapCell = (n: number, period: number) => (period > 0 ? ((n % period) + period) % period : n);

/** Interpolated lattice values along x, in [0, 1]; with a positive `period` the lattice wraps. */
function lattice1(x: number, seed: number, period: number): number {
  const cell = Math.floor(x);
  const left = hash(seed, wrapCell(cell, period)), right = hash(seed, wrapCell(cell + 1, period));
  return lerp(left, right, fade(x - cell));
}
/** Lattice noise along one axis, in [0, 1]. */
export const noise1 = (x: number, seed = 0) => lattice1(x, seed, 0);
/** Lattice noise along one axis whose pattern wraps every `period` units, for seamless loops. */
export const periodicNoise = (x: number, period: number, seed = 0) => lattice1(x, seed, Math.max(1, Math.round(period)));

/** Lattice noise over the plane, in [0, 1]. */
export function noise2(x: number, y: number, seed = 0): number {
  const cx = Math.floor(x), cy = Math.floor(y);
  const sx = fade(x - cx), sy = fade(y - cy);
  const row = (j: number) => lerp(hash(seed, cx, cy + j, 1), hash(seed, cx + 1, cy + j, 1), sx);
  return lerp(row(0), row(1), sy);
}
/** Fractal sum of `oct` octaves of noise2, normalised to [0, 1]. */
export function fbm2(x: number, y: number, seed = 0, oct = 3): number {
  let total = 0, weight = 0;
  for (let o = 0, amp = 1, freq = 1; o < oct; o++, amp /= 2, freq *= 2) {
    total += amp * noise2(x * freq + o * 31.7, y * freq - o * 12.9, seed + o);
    weight += amp;
  }
  return total / weight;
}

// ---- easing --------------------------------------------------------------------

const pow = (t: number, n: number) => Math.pow(clamp(t), n);
const out = (f: (t: number) => number) => (t: number) => 1 - f(1 - t);

/** Easing curves (0..1 → 0..1). Effects read fast-in / slow-out, so the `out` curves do most of the work. */
export const ease = {
  linear: (t: number) => t,
  inQuad: (t: number) => pow(t, 2),
  inCubic: (t: number) => pow(t, 3),
  outQuad: out((t) => pow(t, 2)),
  outCubic: out((t) => pow(t, 3)),
  outQuart: out((t) => pow(t, 4)),
  /** Exponential settle that lands exactly on 1. */
  outExpo: (t: number) => (t >= 1 ? 1 : 1 - Math.exp(-10 * Math.LN2 * clamp(t))),
  inOutSine: (t: number) => 0.5 - 0.5 * Math.cos(Math.PI * clamp(t)),
  /** Overshoots past 1 by about 10 % and settles back. */
  outBack: out((t) => { const o = 1.9; return t * t * ((o + 1) * t - o); }),
};
export type EaseName = keyof typeof ease;

/** Up-and-down envelope: rises over [0, a], holds, falls over [b, 1]. */
export function env(t: number, a = 0.15, b = 0.7): number {
  if (t <= 0 || t >= 1) return 0;
  if (t < a) return ease.outCubic(t / a);
  if (t > b) return 1 - ease.inQuad((t - b) / (1 - b));
  return 1;
}

// ---- ordered dither --------------------------------------------------------------

/** Ordered-dither threshold in (0, 1) for pixel (x, y): a 4x4 Bayer value built from the bits of x and y. */
export function bayer(x: number, y: number): number {
  const a = y & 3, b = (x ^ y) & 3;
  const v = ((b & 1) << 3) | ((a & 1) << 2) | ((b & 2) >> 0) | ((a & 2) >> 1);
  return (v + 0.5) / 16;
}
