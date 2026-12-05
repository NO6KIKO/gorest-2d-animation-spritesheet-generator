// Lint a rendered effect against the rules a game artist would check by eye.

import type { Rendered } from "./render.ts";
import { framePrims, timelineOf, getArchetype } from "./render.ts";
import type { Recipe } from "./types.ts";
import { rasterize, unionBox } from "./field.ts";

export function checkRendered(r: Rendered): string[] {
  const issues: string[] = [];
  const n = r.frames.length;
  if (n < 2) issues.push("fewer than 2 frames");
  if (n > 24) issues.push(`${n} frames: over the 24-frame budget`);
  const counts = r.frames.map((f) => { let c = 0; for (let i = 3; i < f.rgba.length; i += 4) if (f.rgba[i] >= (r.pixelPerfect ? 64 : 32)) c++; return c; });
  const peak = Math.max(...counts);
  if (peak < 12) issues.push("peak frame has under 12 visible pixels (unreadable)");
  counts.forEach((c, i) => { if (c === 0 && i > 0 && i < n - 1) issues.push(`frame ${i} is empty mid-effect`); });
  if (!r.loop && counts[n - 1] > peak * (r.pixelPerfect ? 0.22 : 0.45)) issues.push(`one-shot does not clear: last frame is ${Math.round((counts[n - 1] / peak) * 100)}% of peak`);
  if (r.pixelPerfect) {
    const colors = new Set<number>();
    for (const f of r.frames) for (let i = 0; i < f.rgba.length; i += 4) {
      const a = f.rgba[i + 3];
      if (a !== 0 && a !== 255) { issues.push("soft alpha in a pixel style"); break; }
      if (a) colors.add((f.rgba[i] << 16) | (f.rgba[i + 1] << 8) | f.rgba[i + 2]);
    }
    if (colors.size > 32) issues.push(`${colors.size} colours (a pixel effect should stay under 32)`);
  }
  if (r.w * r.h > 320 * 320 * (r.pixelPerfect ? 1 : 4)) issues.push(`frame ${r.w}x${r.h} is very large`);
  return issues;
}

/** For loops: the primitives at t = 0 and t = 1 must match (no seam). */
export function checkSeam(rec: Recipe, seed = 1): string | null {
  const arch = getArchetype(rec.archetype);
  if (!arch.loop) return null;
  const ph = timelineOf(rec, { ...arch.defaults, ...(rec.params ?? {}) });
  const n = ph.reduce((s, p) => s + p.frames, 0);
  const p0 = framePrims(rec, { t: 0, phase: "loop", u: 0, ms: 0 }, 0, n, seed), p1 = framePrims(rec, { t: 1, phase: "loop", u: 0, ms: 0 }, n, n, seed);
  // compare what they draw, not their numbers (an angle of a and a + 2π is the same ring)
  const box = unionBox([p0, p1], 2), a = rasterize(p0, box, 2), b = rasterize(p1, box, 2);
  let diff = 0, on = 0;
  for (let k = 0; k < a.mat.length; k++) { if (a.mat[k] >= 0 || b.mat[k] >= 0) on++; if (a.mat[k] !== b.mat[k] || Math.abs(a.heat[k] - b.heat[k]) > 0.05) diff++; }
  return diff <= Math.max(2, on * 0.01) ? null : `loop seam: t=0 and t=1 differ on ${diff} px`;
}
