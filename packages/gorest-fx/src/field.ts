// Rasterise a frame's primitives into a "matter field": per pixel, which
// material is there, how hot, how opaque, and (for strokes) which way it runs.
// Every style starts from this field, so they all agree on shape and timing
// and differ only in how they draw it.

import { sample, primBox, type Prim, type Box, type Sample, type Mat } from "./prims.ts";
import { fbm2 } from "./math.ts";

export const MATS: Mat[] = ["core", "smoke", "solid", "accent"];
export const MAT_ID: Record<Mat, number> = { core: 0, smoke: 1, solid: 2, accent: 3 };

export interface Field {
  w: number;
  h: number;
  /** Field pixels per world unit. */
  res: number;
  /** World position of the field's top-left corner. */
  ox: number;
  oy: number;
  mat: Int8Array;
  heat: Float32Array;
  op: Float32Array;
  ang: Float32Array;
}

export interface RasterOpts {
  /** Domain warp: ragged, hand-cut edges (units). */
  warp?: number;
  /** Warp noise frequency (per unit). */
  warpFreq?: number;
  warpSeed?: number;
  /** Grow every shape by this many units (outlines, ink bleed). */
  grow?: number;
}

export function newField(box: Box, res: number): Field {
  const w = Math.max(1, Math.round((box.x1 - box.x0) * res)), h = Math.max(1, Math.round((box.y1 - box.y0) * res));
  return { w, h, res, ox: box.x0, oy: box.y0, mat: new Int8Array(w * h).fill(-1), heat: new Float32Array(w * h), op: new Float32Array(w * h), ang: new Float32Array(w * h).fill(NaN) };
}

export function rasterize(prims: Prim[], box: Box, res: number, o: RasterOpts = {}): Field {
  const f = newField(box, res);
  const warp = o.warp ?? 0, wf = o.warpFreq ?? 0.35, ws = o.warpSeed ?? 0, grow = o.grow ?? 0;
  const half = 0.5 / res;
  const s: Sample = { d: 0, h: 0, ang: NaN };
  for (const p of prims) {
    const b = primBox(p), m = MAT_ID[p.m ?? "core"], a = p.a ?? 1;
    if (a <= 0.01) continue;
    const pad = warp + grow + half;
    const i0 = Math.max(0, Math.floor((b.x0 - pad - f.ox) * res)), i1 = Math.min(f.w - 1, Math.ceil((b.x1 + pad - f.ox) * res));
    const j0 = Math.max(0, Math.floor((b.y0 - pad - f.oy) * res)), j1 = Math.min(f.h - 1, Math.ceil((b.y1 + pad - f.oy) * res));
    // Thin shapes still need to land on a pixel: tolerance of ~0.4 px at this res.
    const tol = half * 0.8 + grow;
    for (let j = j0; j <= j1; j++) {
      for (let i = i0; i <= i1; i++) {
        let x = f.ox + (i + 0.5) / res, y = f.oy + (j + 0.5) / res;
        if (warp > 0) {
          x += (fbm2(x * wf, y * wf, ws, 2) - 0.5) * 2 * warp;
          y += (fbm2(x * wf + 31.7, y * wf - 11.3, ws + 5, 2) - 0.5) * 2 * warp;
        }
        sample(p, x, y, s);
        if (s.d > tol) continue;
        const k = j * f.w + i, cur = f.mat[k];
        if (cur === -1) { f.mat[k] = m; f.heat[k] = s.h; f.op[k] = a; f.ang[k] = s.ang; continue; }
        if (cur === m) {
          if (s.h > f.heat[k]) { f.heat[k] = s.h; if (!Number.isNaN(s.ang)) f.ang[k] = s.ang; }
          if (a > f.op[k]) f.op[k] = a;
          continue;
        }
        // A translucent layer does not erase a more opaque one under it.
        if (a < 1 && f.op[k] >= a) continue;
        f.mat[k] = m; f.heat[k] = s.h; f.op[k] = a; f.ang[k] = s.ang;
      }
    }
  }
  return f;
}

/** Union box of many primitive lists, padded. */
export function unionBox(frames: Prim[][], pad: number): Box {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const ps of frames) for (const p of ps) {
    if ((p.a ?? 1) <= 0.01) continue;
    const b = primBox(p);
    x0 = Math.min(x0, b.x0); y0 = Math.min(y0, b.y0); x1 = Math.max(x1, b.x1); y1 = Math.max(y1, b.y1);
  }
  if (!Number.isFinite(x0)) return { x0: -8, y0: -8, x1: 8, y1: 8 };
  return { x0: Math.floor(x0 - pad), y0: Math.floor(y0 - pad), x1: Math.ceil(x1 + pad), y1: Math.ceil(y1 + pad) };
}
