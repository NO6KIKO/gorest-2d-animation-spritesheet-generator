// The style-free description of one frame of an effect.
//
// An archetype never touches pixels. It says "a disc of heat 0.9 here, a
// tapered streak there, a ring on the floor" in world units (1 unit = 1 px of
// a 32 px tall character at scale 1, y down, (0, 0) = the effect's anchor).
// A style then decides what heat looks like: palette steps, cut paper, glyphs,
// neon tubes or ink. That split is what lets one effect render in any style
// and at any scale without being redrawn.

/** What a shape is made of. Each material has its own colour ramp. */
export type Mat = "core" | "smoke" | "solid" | "accent";

interface Base {
  /** Heat 0..1: 0 is the darkest ramp step, 1 the white-hot tip. */
  h: number;
  m?: Mat;
  /** Opacity 0..1. Pixel styles dither it; smooth styles blend it. */
  a?: number;
}
/** Filled circle (optionally squashed: sy < 1 lies on the floor). Hotter in the middle. */
export interface Disc extends Base { k: "disc"; x: number; y: number; r: number; sy?: number; fall?: number }
/** Tapered capsule from (x0, y0) radius w0 to (x1, y1) radius w1; heat runs h → h1. */
export interface Line extends Base { k: "line"; x0: number; y0: number; x1: number; y1: number; w0: number; w1: number; h1?: number }
/** Ring band of half-thickness w on an ellipse (sy squash), optionally only angles a0..a1 (radians). */
export interface Ring extends Base { k: "ring"; x: number; y: number; r: number; w: number; sy?: number; a0?: number; a1?: number }
/** Closed polygon, points as [x0, y0, x1, y1, ...]. */
export interface Poly extends Base { k: "poly"; pts: number[] }
/** Four-pointed glint of arm length r. */
export interface Star extends Base { k: "star"; x: number; y: number; r: number; rot?: number }

export type Prim = Disc | Line | Ring | Poly | Star;

export interface Box { x0: number; y0: number; x1: number; y1: number }

export function primBox(p: Prim): Box {
  switch (p.k) {
    case "disc": { const ry = p.r * (p.sy ?? 1); return { x0: p.x - p.r, y0: p.y - ry, x1: p.x + p.r, y1: p.y + ry }; }
    case "line": { const w = Math.max(p.w0, p.w1); return { x0: Math.min(p.x0, p.x1) - w, y0: Math.min(p.y0, p.y1) - w, x1: Math.max(p.x0, p.x1) + w, y1: Math.max(p.y0, p.y1) + w }; }
    case "ring": { const R = p.r + p.w, ry = R * (p.sy ?? 1) + p.w; return { x0: p.x - R, y0: p.y - ry, x1: p.x + R, y1: p.y + ry }; }
    case "poly": {
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      for (let i = 0; i < p.pts.length; i += 2) { x0 = Math.min(x0, p.pts[i]); x1 = Math.max(x1, p.pts[i]); y0 = Math.min(y0, p.pts[i + 1]); y1 = Math.max(y1, p.pts[i + 1]); }
      return { x0, y0, x1, y1 };
    }
    case "star": return { x0: p.x - p.r, y0: p.y - p.r, x1: p.x + p.r, y1: p.y + p.r };
  }
}

/** Distance from (x, y) to a primitive's edge (negative inside), plus the local heat and stroke angle. */
export interface Sample { d: number; h: number; ang: number }

const segDist = (px: number, py: number, ax: number, ay: number, bx: number, by: number) => {
  const vx = bx - ax, vy = by - ay, L2 = vx * vx + vy * vy;
  const t = L2 > 0 ? Math.max(0, Math.min(1, ((px - ax) * vx + (py - ay) * vy) / L2)) : 0;
  return { d: Math.hypot(px - (ax + vx * t), py - (ay + vy * t)), t };
};

export function sample(p: Prim, x: number, y: number, out: Sample): void {
  out.ang = NaN;
  switch (p.k) {
    case "disc": {
      const sy = p.sy ?? 1, dx = x - p.x, dy = (y - p.y) / sy, q = Math.hypot(dx, dy);
      const ks = q > 1e-6 ? Math.hypot(dx / q, (sy * dy) / q) : 1; // local scale of the squashed normal
      out.d = (q - p.r) * ks;
      const f = p.fall ?? 0.35, n = p.r > 0 ? q / p.r : 1;
      out.h = p.h * (1 - f * n * n) + f * 0.15 * p.h;
      return;
    }
    case "line": {
      const s = segDist(x, y, p.x0, p.y0, p.x1, p.y1), w = p.w0 + (p.w1 - p.w0) * s.t;
      out.d = s.d - w;
      out.h = p.h + ((p.h1 ?? p.h) - p.h) * s.t;
      out.ang = Math.atan2(p.y1 - p.y0, p.x1 - p.x0);
      return;
    }
    case "ring": {
      const sy = p.sy ?? 1, dx = x - p.x, dy = (y - p.y) / sy, q = Math.hypot(dx, dy);
      const ks = q > 1e-6 ? Math.hypot(dx / q, (sy * dy) / q) : 1;
      let d = Math.abs(q - p.r) * ks - p.w;
      if (p.a0 !== undefined && p.a1 !== undefined) {
        let a = Math.atan2(dy, dx);
        const lo = p.a0, hi = p.a1;
        while (a < lo) a += Math.PI * 2;
        while (a > lo + Math.PI * 2) a -= Math.PI * 2;
        if (a > hi) d = Math.max(d, Math.min(a - hi, lo + Math.PI * 2 - a) * p.r);
      }
      out.d = d;
      out.h = p.h;
      out.ang = Math.atan2(dx, -dy);
      return;
    }
    case "poly": {
      const P = p.pts, n = P.length / 2;
      let inside = false, best = Infinity;
      for (let i = 0, j = n - 1; i < n; j = i++) {
        const xi = P[i * 2], yi = P[i * 2 + 1], xj = P[j * 2], yj = P[j * 2 + 1];
        if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
        best = Math.min(best, segDist(x, y, xi, yi, xj, yj).d);
      }
      out.d = inside ? -best : best;
      out.h = p.h;
      return;
    }
    case "star": {
      const c = Math.cos(-(p.rot ?? 0)), s = Math.sin(-(p.rot ?? 0));
      const dx = (x - p.x) * c - (y - p.y) * s, dy = (x - p.x) * s + (y - p.y) * c;
      const ax = Math.abs(dx), ay = Math.abs(dy), r = p.r;
      // two thin diamonds crossing: |x|/r + |y|/(r*0.22) <= 1
      const k = 0.2 + 0.25 / Math.max(1, r);
      const d1 = (ax / r + ay / (r * k) - 1) * r * k, d2 = (ay / r + ax / (r * k) - 1) * r * k;
      out.d = Math.min(d1, d2, Math.hypot(dx, dy) - r * 0.18);
      out.h = p.h * (1 - 0.3 * Math.min(1, Math.hypot(dx, dy) / r));
      return;
    }
  }
}

// ---- shape helpers archetypes share ---------------------------------------

/** A crescent (sword arc) between angles a0..a1 around (cx, cy), thickest in the middle. */
export function crescent(cx: number, cy: number, r: number, a0: number, a1: number, thick: number, sy = 1, steps = 18): number[] {
  const w = (t: number) => thick * Math.pow(Math.sin(Math.PI * Math.min(1, t * 0.85 + 0.15)), 0.8) * (0.35 + 0.65 * t);
  const outer: number[] = [], inn: number[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps, a = a0 + (a1 - a0) * t, c = Math.cos(a), s = Math.sin(a), k = w(t) * 0.5;
    outer.push(cx + c * (r + k), cy + s * (r + k) * sy);
  }
  for (let i = steps; i >= 0; i--) {
    const t = i / steps, a = a0 + (a1 - a0) * t, c = Math.cos(a), s = Math.sin(a), k = w(t) * 0.5;
    inn.push(cx + c * (r - k), cy + s * (r - k) * sy);
  }
  return outer.concat(inn);
}

/** A diamond/shard pointing along angle `a`, length L, width W. */
export function shard(x: number, y: number, a: number, L: number, W: number): number[] {
  const c = Math.cos(a), s = Math.sin(a), px = -s, py = c;
  return [x + c * L * 0.65, y + s * L * 0.65, x + px * W * 0.5, y + py * W * 0.5, x - c * L * 0.35, y - s * L * 0.35, x - px * W * 0.5, y - py * W * 0.5];
}

/** Regular polygon (k sides) of radius r, rotated by rot. */
export function ngon(x: number, y: number, r: number, k: number, rot = 0, sy = 1): number[] {
  const pts: number[] = [];
  for (let i = 0; i < k; i++) { const a = rot + (i / k) * Math.PI * 2; pts.push(x + Math.cos(a) * r, y + Math.sin(a) * r * sy); }
  return pts;
}
