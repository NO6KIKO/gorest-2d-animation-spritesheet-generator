// Shared drawing vocabulary for archetypes: element-flavoured particles,
// parameter access and a few motion helpers.

import { hash, rnd, TAU, clamp } from "./math.ts";
import { shard, ngon, type Prim, type Mat } from "./prims.ts";
import type { FrameCtx } from "./types.ts";

export const num = (c: FrameCtx, k: string, d = 0) => { const v = c.p[k]; return typeof v === "number" ? v : d; };
export const str = (c: FrameCtx, k: string, d = "") => { const v = c.p[k]; return typeof v === "string" ? v : d; };
export const bool = (c: FrameCtx, k: string, d = false) => { const v = c.p[k]; return typeof v === "boolean" ? v : d; };

/** Seeded random for particle i, channel k. */
export const R = (c: FrameCtx, i: number, k: number) => hash(c.seed, i, k);
export const RR = (c: FrameCtx, a: number, b: number, i: number, k: number) => rnd(a, b, c.seed, i, k);

/** Per-frame flicker multiplier for heat (stable for a frame, varies between frames). */
export function flick(c: FrameCtx, i: number, amt = 1): number {
  const f = c.el.flicker * amt;
  if (f <= 0) return 1;
  const fi = c.loop ? c.i % c.n : c.i;
  return 1 - f * 0.35 * hash(c.seed, i, 991, fi);
}

export interface Grain {
  x: number; y: number;
  /** Size in units (radius-ish). */
  s: number;
  h: number;
  vx?: number; vy?: number;
  /** Rotation for tumbling grains. */
  rot?: number;
  m?: Mat;
  a?: number;
  /** Particle id for per-grain randomness. */
  id?: number;
}

/** Draw one particle in the element's own grain. */
export function grain(c: FrameCtx, out: Prim[], g: Grain, kind = c.el.grain): void {
  const s = Math.max(0.35, g.s), vx = g.vx ?? 0, vy = g.vy ?? -1, sp = Math.hypot(vx, vy), id = g.id ?? 0;
  const ang = sp > 1e-6 ? Math.atan2(vy, vx) : -Math.PI / 2;
  const m = g.m ?? "core", a = g.a;
  const h = clamp(g.h);
  switch (kind) {
    case "blob":
      out.push({ k: "disc", x: g.x, y: g.y, r: s, h, m, a, fall: 0.45 });
      return;
    case "wisp": {
      out.push({ k: "line", x0: g.x, y0: g.y, x1: g.x - vx * 0.08 + Math.sin(id) * s, y1: g.y + s * 2.2, w0: s, w1: s * 0.25, h, h1: h * 0.6, m, a });
      return;
    }
    case "shard":
      out.push({ k: "poly", pts: shard(g.x, g.y, g.rot ?? ang, s * 2.8, s * 1.15), h, m, a });
      return;
    case "spark": {
      // a short zig-zag along the direction of travel
      const L = s * 2.4 + Math.min(6, sp * 0.03), n = 3, c0 = Math.cos(ang), s0 = Math.sin(ang);
      let px = g.x, py = g.y;
      for (let k = 0; k < n; k++) {
        const j = (hash(c.seed, id, 31, k, c.loop ? c.i % c.n : c.i) - 0.5) * s * 1.6;
        const nx = px - c0 * (L / n) - s0 * j, ny = py - s0 * (L / n) + c0 * j;
        out.push({ k: "line", x0: px, y0: py, x1: nx, y1: ny, w0: 0.55, w1: 0.45, h, h1: h * 0.8, m, a });
        px = nx; py = ny;
      }
      return;
    }
    case "drop": {
      const tail = Math.min(s * 4, s + sp * 0.025);
      out.push({ k: "line", x0: g.x, y0: g.y, x1: g.x - Math.cos(ang) * tail, y1: g.y - Math.sin(ang) * tail, w0: s * 0.8, w1: s * 0.3, h, h1: h * 0.85, m, a });
      return;
    }
    case "bubble":
      if (s < 1.2) { out.push({ k: "disc", x: g.x, y: g.y, r: s, h, m, a }); return; }
      out.push({ k: "ring", x: g.x, y: g.y, r: s, w: 0.5, h, m, a });
      out.push({ k: "disc", x: g.x - s * 0.35, y: g.y - s * 0.35, r: 0.5, h: 1, m: "accent", a });
      return;
    case "star":
      out.push({ k: "star", x: g.x, y: g.y, r: s * 1.8, h, m, a, rot: g.rot ?? 0 });
      return;
    case "rune":
      out.push({ k: "poly", pts: ngon(g.x, g.y, s * 1.3, 4, (g.rot ?? 0) + Math.PI / 4), h, m, a });
      if (h > 0.7) out.push({ k: "disc", x: g.x, y: g.y, r: 0.5, h: 1, m, a });
      return;
    case "chunk": {
      const pts: number[] = [];
      const k = 5, r0 = g.rot ?? 0;
      for (let i = 0; i < k; i++) {
        const aa = r0 + (i / k) * TAU, rr = s * (0.7 + 0.5 * hash(c.seed, id, 7, i));
        pts.push(g.x + Math.cos(aa) * rr, g.y + Math.sin(aa) * rr);
      }
      out.push({ k: "poly", pts, h, m: g.m ?? "solid", a });
      return;
    }
    case "leaf": {
      const r0 = (g.rot ?? 0) + Math.sin((g.rot ?? 0) * 3) * 0.6;
      out.push({ k: "poly", pts: shard(g.x, g.y, r0, s * 2.6, s * 1.4), h, m, a });
      return;
    }
    case "streak": {
      const L = s * 3 + Math.min(10, sp * 0.05);
      out.push({ k: "line", x0: g.x, y0: g.y, x1: g.x - Math.cos(ang) * L, y1: g.y - Math.sin(ang) * L, w0: 0.6, w1: 0.35, h, h1: h * 0.5, m, a });
      return;
    }
    case "pixel": {
      const q = Math.max(0.5, Math.round(s * 1.4) / 2);
      out.push({ k: "poly", pts: [g.x - q, g.y - q, g.x + q, g.y - q, g.x + q, g.y + q, g.x - q, g.y + q], h, m, a });
      return;
    }
  }
}

/** Position of a ballistic particle at age tau (seconds-ish units), stopping at the floor y = 0 if `floor`. */
export function fly(x: number, y: number, vx: number, vy: number, g: number, tau: number, floor = false, drag = 0) {
  const k = drag > 0 ? (1 - Math.exp(-drag * tau)) / drag : tau;
  let px = x + vx * k, py = y + vy * k + 0.5 * g * tau * tau;
  let pvx = vx * Math.exp(-drag * tau), pvy = vy * Math.exp(-drag * tau) + g * tau;
  if (floor && py > 0) { py = 0; pvy = 0; pvx *= 0.3; }
  return { x: px, y: py, vx: pvx, vy: pvy };
}

/** Bright single-frame "hero" flash at the start of an impact. */
export function flash(out: Prim[], x: number, y: number, r: number, k: number, m: Mat = "core") {
  if (k <= 0) return;
  out.push({ k: "disc", x, y, r: r * k, h: 1, m, fall: 0.15 });
}

/** A lit puff of smoke: a base disc and a smaller, lighter cap toward the top-left. */
export function smoke(out: Prim[], x: number, y: number, r: number, h: number, a: number, m: Mat = "smoke") {
  if (a <= 0.02 || r <= 0.3) return;
  out.push({ k: "disc", x, y, r, h: clamp(h), m, a: clamp(a), fall: 0.15 });
  out.push({ k: "disc", x: x - r * 0.22, y: y - r * 0.3, r: r * 0.62, h: clamp(h + 0.22), m, a: clamp(a), fall: 0.15 });
}

/** Rotate primitives about (0, 0). */
export function rotate(ps: Prim[], a: number): Prim[] {
  const c = Math.cos(a), s = Math.sin(a), X = (x: number, y: number) => x * c - y * s, Y = (x: number, y: number) => x * s + y * c;
  return ps.map((p): Prim => {
    switch (p.k) {
      case "line": return { ...p, x0: X(p.x0, p.y0), y0: Y(p.x0, p.y0), x1: X(p.x1, p.y1), y1: Y(p.x1, p.y1) };
      case "poly": { const pts: number[] = []; for (let i = 0; i < p.pts.length; i += 2) pts.push(X(p.pts[i], p.pts[i + 1]), Y(p.pts[i], p.pts[i + 1])); return { ...p, pts }; }
      case "ring": return { ...p, x: X(p.x, p.y), y: Y(p.x, p.y), a0: p.a0 === undefined ? undefined : p.a0 + a, a1: p.a1 === undefined ? undefined : p.a1 + a };
      case "star": return { ...p, x: X(p.x, p.y), y: Y(p.x, p.y), rot: (p.rot ?? 0) + a };
      default: return { ...p, x: X(p.x, p.y), y: Y(p.x, p.y) };
    }
  });
}
