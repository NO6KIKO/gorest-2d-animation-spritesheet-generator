// Colour in Oklab. Ramps are built by lightness, not by picking list entries,
// so a ramp of any length keeps even perceptual steps, shadows lean cool,
// highlights lean warm, and a character's own palette can be snapped onto it.

import { clamp, lerp } from "./math.ts";

export type RGB = [number, number, number]; // 0..255
export type Lab = [number, number, number]; // Oklab L a b

export function hexToRgb(h: string): RGB {
  let s = h.trim().replace(/^#/, "");
  if (s.length === 3) s = s.split("").map((c) => c + c).join("");
  const v = parseInt(s.slice(0, 6), 16);
  if (!Number.isFinite(v)) throw new Error(`bad colour "${h}"`);
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255];
}
export const rgbToHex = (c: RGB) => "#" + c.map((v) => Math.round(clamp(v, 0, 255)).toString(16).padStart(2, "0")).join("");

const toLin = (v: number) => { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
const toGam = (v: number) => 255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - 0.055);

export function rgbToLab(c: RGB): Lab {
  const r = toLin(c[0]), g = toLin(c[1]), b = toLin(c[2]);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
}
/** Oklab → linear sRGB (may be out of gamut). */
function labToLin(c: Lab): RGB {
  const l = Math.pow(c[0] + 0.3963377774 * c[1] + 0.2158037573 * c[2], 3);
  const m = Math.pow(c[0] - 0.1055613458 * c[1] - 0.0638541728 * c[2], 3);
  const s = Math.pow(c[0] - 0.0894841775 * c[1] - 1.291485548 * c[2], 3);
  return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s];
}
export function labToRgb(c: Lab): RGB {
  const v = labToLin(c);
  return [toGam(clamp(v[0])), toGam(clamp(v[1])), toGam(clamp(v[2]))];
}
/** OKLCH (h in degrees) → sRGB, reducing chroma until it fits the gamut. */
export function lchToRgb(L: number, C: number, h: number): RGB {
  const hr = (h * Math.PI) / 180;
  for (let k = 0; k < 24; k++) {
    const v = labToLin([L, C * Math.cos(hr), C * Math.sin(hr)]);
    if (v.every((x) => x >= -0.0005 && x <= 1.0005)) break;
    C *= 0.88;
  }
  return labToRgb([L, C * Math.cos(hr), C * Math.sin(hr)]);
}
export const labDist = (a: Lab, b: Lab) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

/** Shortest-path hue interpolation in degrees. */
function hueTo(a: number, b: number, t: number) {
  const d = ((((b - a) % 360) + 540) % 360) - 180;
  return a + d * t;
}

export interface RampSpec {
  /** Base hue in degrees (OKLCH). */
  hue: number;
  /** Peak chroma, ~0.02 (greys) .. 0.2 (saturated). */
  chroma: number;
  /** Lightness of the darkest and brightest step. */
  lo?: number;
  hi?: number;
  /** Hue the shadows lean to, and the highlights lean to (degrees). */
  shadowHue?: number;
  lightHue?: number;
  /** How far toward those hues (0..1). */
  shift?: number;
  /** Chroma kept at the bright end (0 = white-hot tip). */
  tipChroma?: number;
}

/**
 * A luminance ramp dark → bright with hue shifting (cool shadows, warm lights)
 * and chroma peaking in the middle, like a pixel artist's hand-made ramp.
 */
export function makeRamp(spec: RampSpec, n: number): RGB[] {
  const lo = spec.lo ?? 0.2, hi = spec.hi ?? 0.97, shift = spec.shift ?? 0.35;
  const sh = spec.shadowHue ?? 285, lh = spec.lightHue ?? 95, tip = spec.tipChroma ?? 0.25;
  const out: RGB[] = [];
  for (let i = 0; i < n; i++) {
    const t = n === 1 ? 1 : i / (n - 1);
    const L = lerp(lo, hi, Math.pow(t, 0.9));
    const peak = Math.sin(Math.PI * Math.min(1, t * 1.15)) * (1 - tip) + tip * t;
    const C = spec.chroma * clamp(0.35 + 0.75 * peak, 0, 1.1);
    const h = t < 0.5 ? hueTo(spec.hue, sh, (0.5 - t) * 2 * shift) : hueTo(spec.hue, lh, (t - 0.5) * 2 * shift);
    out.push(lchToRgb(L, C, h));
  }
  return out;
}

/**
 * Resample a hand-written ramp to n steps by interpolating in Oklab along
 * its lightness, so 5 colours make an even 8-step ramp instead of repeats.
 */
export function resampleRamp(list: RGB[], n: number): RGB[] {
  if (list.length === n) return list.slice();
  const labs = list.map(rgbToLab).sort((a, b) => a[0] - b[0]);
  if (labs.length === 1) return Array.from({ length: n }, () => labToRgb(labs[0]));
  return Array.from({ length: n }, (_, i) => {
    const x = (i / Math.max(1, n - 1)) * (labs.length - 1), k = Math.min(labs.length - 2, Math.floor(x)), f = x - k;
    const a = labs[k], b = labs[k + 1];
    return labToRgb([lerp(a[0], b[0], f), lerp(a[1], b[1], f), lerp(a[2], b[2], f)]);
  });
}

/**
 * Match a ramp to a character's palette: each step snaps to the nearest
 * palette colour when it is within `tol` (Oklab distance), and the darkest
 * step adopts the palette's darkest colour (shared outline / shadow), so an
 * effect reads as drawn by the same hand as the sprite next to it.
 */
export function matchRamp(ramp: RGB[], palette: RGB[], tol = 0.075): RGB[] {
  if (!palette.length) return ramp;
  const pal = palette.map((c) => ({ c, l: rgbToLab(c) }));
  const darkest = pal.reduce((a, b) => (b.l[0] < a.l[0] ? b : a));
  const out = ramp.map((c) => {
    const l = rgbToLab(c);
    let best = pal[0], bd = Infinity;
    for (const p of pal) { const d = labDist(l, p.l); if (d < bd) { bd = d; best = p; } }
    return bd <= tol ? best.c : c;
  });
  if (darkest.l[0] < rgbToLab(out[0])[0] + 0.08) out[0] = darkest.c;
  // keep the ramp monotonic in lightness after snapping
  for (let i = 1; i < out.length; i++) if (rgbToLab(out[i])[0] < rgbToLab(out[i - 1])[0]) out[i] = out[i - 1];
  return out;
}

/** Most-used opaque colours of an RGBA image, merged within `tol` in Oklab. */
export function extractPalette(rgba: Uint8Array | Uint8ClampedArray, max = 24, tol = 0.03): RGB[] {
  const counts = new Map<number, number>();
  for (let i = 0; i < rgba.length; i += 4) {
    if (rgba[i + 3] < 128) continue;
    const k = (rgba[i] << 16) | (rgba[i + 1] << 8) | rgba[i + 2];
    counts.set(k, (counts.get(k) ?? 0) + 1);
  }
  const sorted = [...counts.entries()].sort((a, b) => b[1] - a[1]);
  const picked: { c: RGB; l: Lab }[] = [];
  for (const [k] of sorted) {
    const c: RGB = [(k >> 16) & 255, (k >> 8) & 255, k & 255], l = rgbToLab(c);
    if (picked.some((p) => labDist(p.l, l) < tol)) continue;
    picked.push({ c, l });
    if (picked.length >= max) break;
  }
  return picked.map((p) => p.c);
}

export const mixRgb = (a: RGB, b: RGB, t: number): RGB => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
export const luma = (c: RGB) => (0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2]) / 255;
