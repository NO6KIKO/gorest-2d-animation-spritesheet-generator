// Pixel styles. Output is pixel-honest: every pixel is one ramp colour at
// full opacity or nothing. Translucency (smoke, fading sparks) is ordered
// dithering, glow goes to a separate additive layer, so the sheet stays a
// small palette that indexes cleanly, and the light can be dropped, tinted
// or blended "add" in the engine instead of being baked in as soft alpha.

import { rasterize, MATS } from "../field.ts";
import { bayer, clamp } from "../math.ts";
import { hexToRgb, type RGB } from "../color.ts";
import type { Style, StyleEnv, StyleOut } from "./common.ts";
import { optNum, optStr } from "./common.ts";
import type { Box, Prim } from "../prims.ts";

interface PixelGrid { w: number; h: number; idx: Int16Array; mat: Int8Array }

/** Field → per-pixel (material, ramp index) with dithered opacity, rim shading and speckle cleanup. */
function quantize(prims: Prim[], box: Box, env: StyleEnv, res: number, n: number, dither: number): PixelGrid {
  const f = rasterize(prims, box, res);
  const { w, h } = f, idx = new Int16Array(w * h).fill(-1), mat = new Int8Array(w * h).fill(-1);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const k = j * w + i, m = f.mat[k];
    if (m < 0) continue;
    const th = bayer(i, j);
    if (f.op[k] < th) continue;
    const hv = clamp(f.heat[k]);
    const q = Math.floor(hv * n + (th - 0.5) * dither);
    idx[k] = Math.max(0, Math.min(n - 1, q));
    mat[k] = m;
  }
  // Rim: an edge pixel steps one shade down, which gives volume at 1x.
  const rim = new Int16Array(idx);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const k = j * w + i;
    if (idx[k] < 1 || mat[k] === 1) continue;
    let edge = false, full = 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue;
      const x = i + dx, y = j + dy, on = x >= 0 && y >= 0 && x < w && y < h && idx[y * w + x] >= 0;
      if (on) full++; else if (!dx || !dy) edge = true;
    }
    // edges of real volumes step down a shade; thin strokes and tiny grains keep their colour
    if (edge && full >= 5 && idx[k] < n - 1) rim[k] = idx[k] - 1;
  }
  // Speckle: lone smoke pixels read as noise; drop them.
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const k = j * w + i;
    if (mat[k] !== 1) continue;
    let nb = 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue;
      const x = i + dx, y = j + dy;
      if (x >= 0 && y >= 0 && x < w && y < h && idx[y * w + x] >= 0) nb++;
    }
    if (nb === 0) { rim[k] = -1; mat[k] = -1; }
  }
  return { w, h, idx: rim, mat };
}

/** Additive light around the hottest pixels: 3 stepped, dithered rings. */
function glowLayer(g: PixelGrid, n: number, color: RGB, radius: number, strength: number): Uint8ClampedArray {
  const { w, h } = g, dist = new Float32Array(w * h).fill(1e9), q: number[] = [];
  for (let k = 0; k < w * h; k++) {
    if (!((g.mat[k] === 0 || g.mat[k] === 3) && g.idx[k] >= n - 2)) continue;
    // only bodies of light glow, not every stray spark
    const x = k % w, y = (k / w) | 0;
    let full = 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const X = x + dx, Y = y + dy; if (X >= 0 && Y >= 0 && X < w && Y < h && g.idx[Y * w + X] >= 0) full++; }
    if (full >= 7) { dist[k] = 0; q.push(k); }
  }
  for (let qi = 0; qi < q.length; qi++) {
    const k = q[qi], x = k % w, y = (k / w) | 0, d = dist[k];
    if (d >= radius) continue;
    for (const [dx, dy, c] of [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.41], [-1, 1, 1.41], [1, -1, 1.41], [-1, -1, 1.41]]) {
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
      const nk = ny * w + nx;
      if (d + c < dist[nk]) { dist[nk] = d + c; q.push(nk); }
    }
  }
  const out = new Uint8ClampedArray(w * h * 4);
  for (let k = 0; k < w * h; k++) {
    const d = dist[k];
    if (d > radius) continue;
    const x = k % w, y = (k / w) | 0, f = 1 - d / (radius + 1);
    // stepped: three levels, the outer one dithered
    let a = f > 0.5 ? 0.7 : 0.28;
    void x; void y;
    a *= strength;
    if (a <= 0) continue;
    out[k * 4] = color[0]; out[k * 4 + 1] = color[1]; out[k * 4 + 2] = color[2]; out[k * 4 + 3] = Math.round(a * 255);
  }
  return out;
}

export const pixel: Style = {
  id: "pixel",
  name: "Pixel",
  desc: "Hard-stepped hue-shifted ramps, 1-bit alpha, ordered dithering for translucency, rim shading, separate additive glow layer.",
  outRes: 1,
  margin: 4,
  bg: [20, 18, 30],
  pixelPerfect: true,
  render(prims, box, env): StyleOut {
    const res = env.scale, n = Math.round(optNum(env.opts, "colors", 6)), dither = optNum(env.opts, "dither", 0.55);
    const g = quantize(prims, box, env, res, n, dither);
    const ramps = MATS.map((m) => env.ramp(m, n));
    const rgba = new Uint8ClampedArray(g.w * g.h * 4);
    const outline = optStr(env.opts, "outline", "solid");
    for (let k = 0; k < g.w * g.h; k++) {
      if (g.idx[k] < 0) continue;
      const c = ramps[g.mat[k]][g.idx[k]];
      rgba[k * 4] = c[0]; rgba[k * 4 + 1] = c[1]; rgba[k * 4 + 2] = c[2]; rgba[k * 4 + 3] = 255;
    }
    if (outline !== "none") {
      // Dark selective outline around solid matter (debris, rock) or everything.
      const src = new Int8Array(g.mat);
      for (let j = 0; j < g.h; j++) for (let i = 0; i < g.w; i++) {
        const k = j * g.w + i;
        if (g.idx[k] >= 0) continue;
        let m = -1;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const x = i + dx, y = j + dy;
          if (x < 0 || y < 0 || x >= g.w || y >= g.h) continue;
          const mm = src[y * g.w + x];
          if (mm === 2 || (outline === "all" && mm >= 0)) m = mm;
        }
        if (m < 0) continue;
        const c = ramps[m][0];
        rgba[k * 4] = c[0] * 0.6; rgba[k * 4 + 1] = c[1] * 0.6; rgba[k * 4 + 2] = c[2] * 0.6; rgba[k * 4 + 3] = 255;
      }
    }
    const strength = optNum(env.opts, "glow", env.el.glow);
    const glow = strength > 0 ? glowLayer(g, n, ramps[0][Math.max(0, n - 3)], Math.round(2 + 3 * env.scale * strength), strength) : undefined;
    return { w: g.w, h: g.h, rgba, glow };
  },
};

/** Named limited palettes for the 1-bit / handheld style (dark → light). */
export const HANDHELD: Record<string, string[]> = {
  mono: ["#000000", "#ffffff"],
  playdate: ["#312f28", "#b1afa8"],
  gameboy: ["#0f380f", "#306230", "#8bac0f", "#9bbc0f"],
  amber: ["#2b1400", "#ffb000"],
  phosphor: ["#031a0c", "#0a5c2a", "#33ff66"],
};

export const onebit: Style = {
  id: "onebit",
  name: "1-bit / handheld",
  desc: "One ink on paper (or a 4-shade handheld palette); heat becomes dither density, so the hottest core is solid and smoke is a sparse pattern.",
  outRes: 1,
  margin: 3,
  bg: [177, 175, 168],
  pixelPerfect: true,
  render(prims, box, env): StyleOut {
    const name = optStr(env.opts, "palette1", "playdate");
    const pal = (HANDHELD[name] ?? HANDHELD.playdate).map(hexToRgb);
    const res = env.scale, f = rasterize(prims, box, res);
    const rgba = new Uint8ClampedArray(f.w * f.h * 4);
    const ink = pal.slice(0, pal.length - 1); // darkest ink = hottest, on light paper
    for (let j = 0; j < f.h; j++) for (let i = 0; i < f.w; i++) {
      const k = j * f.w + i;
      if (f.mat[k] < 0) continue;
      const th = bayer(i, j), v = clamp(f.heat[k]) * f.op[k] * (f.mat[k] === 1 ? 0.55 : 1);
      if (v * 1.25 < th) continue;
      const c = pal.length > 2 ? ink[Math.min(ink.length - 1, Math.floor((1 - v) * ink.length))] : pal[0];
      rgba[k * 4] = c[0]; rgba[k * 4 + 1] = c[1]; rgba[k * 4 + 2] = c[2]; rgba[k * 4 + 3] = 255;
    }
    return { w: f.w, h: f.h, rgba };
  },
};
