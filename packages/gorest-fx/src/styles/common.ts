import type { RGB } from "../color.ts";
import type { Element } from "../elements.ts";
import type { Box, Mat, Prim } from "../prims.ts";
import type { Params } from "../types.ts";

export interface StyleEnv {
  scale: number;
  /** n-step ramp for a material (already palette-matched if the caller asked). */
  ramp(m: Mat, n: number): RGB[];
  seed: number;
  /** Frame index (styles that "boil" change their jitter every few frames). */
  frame: number;
  el: Element;
  opts: Params;
}

export interface Image { w: number; h: number; rgba: Uint8ClampedArray }

export interface StyleOut extends Image {
  /** Optional additive light layer, same size. */
  glow?: Uint8ClampedArray;
}

export interface Style {
  id: string;
  name: string;
  desc: string;
  /** Output pixels per world unit at scale 1. */
  outRes: number;
  /** Extra room around shapes (units) for outlines, glow, shadows. */
  margin: number;
  /** Background for previews and GIFs. */
  bg: RGB;
  /** True when every output pixel is a palette colour with 1-bit alpha. */
  pixelPerfect: boolean;
  render(prims: Prim[], box: Box, env: StyleEnv): StyleOut;
}

export const optNum = (o: Params, k: string, d: number) => (typeof o[k] === "number" ? (o[k] as number) : d);
export const optStr = (o: Params, k: string, d: string) => (typeof o[k] === "string" ? (o[k] as string) : d);

/** Average k×k blocks (premultiplied), for supersampled styles. */
export function downsample(src: Float32Array, w: number, h: number, k: number): { rgba: Uint8ClampedArray; w: number; h: number } {
  const W = Math.floor(w / k), H = Math.floor(h / k), out = new Uint8ClampedArray(W * H * 4), n = k * k;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    let r = 0, g = 0, b = 0, a = 0;
    for (let dy = 0; dy < k; dy++) for (let dx = 0; dx < k; dx++) {
      const i = ((y * k + dy) * w + x * k + dx) * 4, al = src[i + 3];
      r += src[i] * al; g += src[i + 1] * al; b += src[i + 2] * al; a += al;
    }
    const o = (y * W + x) * 4;
    if (a > 0) { out[o] = r / a; out[o + 1] = g / a; out[o + 2] = b / a; out[o + 3] = (a / n) * 255; }
  }
  return { rgba: out, w: W, h: H };
}

/** Separable box blur of a single channel, `passes` times (≈ gaussian). */
export function blur(ch: Float32Array, w: number, h: number, r: number, passes = 2): Float32Array {
  let a = ch, b = new Float32Array(ch.length);
  const R = Math.max(1, Math.round(r));
  for (let p = 0; p < passes; p++) {
    for (let y = 0; y < h; y++) {
      let s = 0;
      for (let x = -R; x <= R; x++) s += a[y * w + Math.min(w - 1, Math.max(0, x))];
      for (let x = 0; x < w; x++) {
        b[y * w + x] = s / (2 * R + 1);
        s += a[y * w + Math.min(w - 1, x + R + 1)] - a[y * w + Math.max(0, x - R)];
      }
    }
    [a, b] = [b, a];
    for (let x = 0; x < w; x++) {
      let s = 0;
      for (let y = -R; y <= R; y++) s += a[Math.min(h - 1, Math.max(0, y)) * w + x];
      for (let y = 0; y < h; y++) {
        b[y * w + x] = s / (2 * R + 1);
        s += a[Math.min(h - 1, y + R + 1) * w + x] - a[Math.max(0, y - R) * w + x];
      }
    }
    [a, b] = [b, a];
  }
  return a;
}
