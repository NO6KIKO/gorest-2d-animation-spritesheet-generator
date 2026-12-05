// Spell-shaped one-shots: things that come from the sky, rise from the floor,
// gather and release, or are drawn as a circle.

import { clamp, ease, env, hash, lerp, TAU, win } from "../math.ts";
import type { Prim } from "../prims.ts";
import type { Archetype, FrameCtx, Phase } from "../types.ts";
import { R, RR, flash, flick, fly, grain, num } from "../kit.ts";

const tl = (...p: [string, number, number, number][]): Phase[] => p.map(([name, span, frames, ms]) => ({ name, span, frames, ms }));
const S = (c: FrameCtx) => num(c, "size", 1);

/** Jagged path from (x0, y0) to (x1, y1): midpoint displacement, new shape per `key`. */
export function jag(x0: number, y0: number, x1: number, y1: number, rough: number, depth: number, key: number[]): number[] {
  let pts = [x0, y0, x1, y1];
  for (let d = 0; d < depth; d++) {
    const nx: number[] = [];
    for (let i = 0; i < pts.length - 2; i += 2) {
      const ax = pts[i], ay = pts[i + 1], bx = pts[i + 2], by = pts[i + 3], L = Math.hypot(bx - ax, by - ay);
      const off = (hash(...key, d, i) - 0.5) * L * rough;
      nx.push(ax, ay, (ax + bx) / 2 + (-(by - ay) / (L || 1)) * off, (ay + by) / 2 + ((bx - ax) / (L || 1)) * off);
    }
    nx.push(pts[pts.length - 2], pts[pts.length - 1]);
    pts = nx;
  }
  return pts;
}
export function polyline(out: Prim[], pts: number[], w0: number, w1: number, h: number, h1 = h, m: Prim["m"] = "core", a = 1) {
  const n = pts.length / 2 - 1;
  for (let i = 0; i < n; i++) {
    const f0 = i / n, f1 = (i + 1) / n;
    out.push({ k: "line", x0: pts[i * 2], y0: pts[i * 2 + 1], x1: pts[i * 2 + 2], y1: pts[i * 2 + 3], w0: lerp(w0, w1, f0), w1: lerp(w0, w1, f1), h: lerp(h, h1, f0), h1: lerp(h, h1, f1), m, a });
  }
}

export const strike: Archetype = {
  id: "strike", name: "Sky strike", desc: "A forked bolt cracks down from the sky, strobes twice, lights the floor and throws grains.",
  loop: false, anchor: "ground", tags: ["lightning", "spell"],
  defaults: { size: 1, height: 72, lean: 14 },
  timeline: () => tl(["warn", 0.12, 1, 80], ["strike", 0.18, 2, 40], ["strobe", 0.25, 3, 40], ["after", 0.45, 3, 80]),
  draw(c, out) {
    const s = S(c), t = c.t, H = num(c, "height", 72) * s, lean = num(c, "lean", 14) * s;
    if (t < 0.12) out.push({ k: "star", x: lean, y: -H, r: 6 * s, h: 0.8 });
    const on = t > 0.12 && t < 0.58 && !(t > 0.3 && t < 0.36);
    if (on) {
      const key = [c.seed, Math.floor(t * 14)];
      const main = jag(lean, -H, 0, 0, 0.55, 5, key);
      const w = 1.7 * s * (1 - win(t, 0.12, 0.58) * 0.5);
      polyline(out, main, w * 0.6, w, 0.85, 1);
      for (let f = 0; f < 2; f++) {
        const k = (6 + f * 9) * 2, bx = main[k], by = main[k + 1], dir = f ? 1 : -1;
        polyline(out, jag(bx, by, bx + dir * 16 * s, by + 18 * s, 0.6, 3, [...key, f]), 0.45, 0.6, 0.7, 0.5);
      }
      out.push({ k: "disc", x: 0, y: 0, r: 13 * s, sy: 0.3, h: 0.95 * flick(c, 3) });
      flash(out, 0, -3 * s, 6 * s, t < 0.25 ? 1 : 0.6);
    }
    const g = win(t, 0.15, 0.9);
    if (g > 0 && g < 1) out.push({ k: "ring", x: 0, y: 0, r: 26 * s * ease.outCubic(g), w: 0.8 * s, sy: 0.28, h: 0.8 * (1 - g) });
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI * RR(c, 0.1, 0.9, i, 1), sp = RR(c, 80, 170, i, 2) * s, tau = (t - 0.14) * 1.1;
      if (tau <= 0 || tau > 0.6) continue;
      const p = fly(0, 0, Math.cos(a) * sp, Math.sin(a) * sp, 400 * s, tau, true);
      grain(c, out, { x: p.x, y: p.y, s: 0.8 * s, h: 1 - tau * 1.4, vx: p.vx, vy: p.vy, id: i });
    }
  },
};

export const beam: Archetype = {
  id: "beam", name: "Beam", desc: "Charge at the hand, a beam punches out with a boiling core and a splash at its end, then pinches off.",
  loop: false, anchor: "hand", tags: ["spell", "laser"],
  defaults: { size: 1, length: 84, width: 4 },
  timeline: () => tl(["charge", 0.22, 3, 60], ["fire", 0.5, 6, 40], ["pinch", 0.28, 3, 50]),
  draw(c, out) {
    const s = S(c), t = c.t, L = num(c, "length", 84) * s, W = num(c, "width", 4) * s;
    const ch = win(t, 0, 0.22);
    if (t < 0.3) {
      out.push({ k: "disc", x: 0, y: 0, r: (1.5 + 4 * ch) * s, h: 0.7 + 0.3 * ch });
      for (let i = 0; i < 6; i++) {
        const a = R(c, i, 1) * TAU, d = 16 * s * (1 - ch) + 3 * s;
        if (ch > 0.95) continue;
        out.push({ k: "line", x0: Math.cos(a) * d, y0: Math.sin(a) * d, x1: Math.cos(a) * (d + 4 * s), y1: Math.sin(a) * (d + 4 * s), w0: 0.5, w1: 0.4, h: 0.8 });
      }
    }
    const f = win(t, 0.22, 0.3), p = 1 - win(t, 0.72, 0.98);
    if (f > 0 && p > 0) {
      const len = L * ease.outExpo(f), ww = W * p * (1 + 0.15 * Math.sin(c.i * 2.3)), x0 = len * ease.inQuad(1 - p);
      const seg = 14;
      for (let i = 0; i <= seg; i++) {
        const x = x0 + (i / seg) * (len - x0), bulge = 0.75 + 0.5 * hash(c.seed, i, c.i);
        out.push({ k: "disc", x, y: 0, r: ww * bulge, h: 0.5 });
      }
      out.push({ k: "line", x0, y0: 0, x1: len, y1: 0, w0: ww * 0.75, w1: ww * 0.55, h: 0.8 });
      out.push({ k: "line", x0, y0: 0, x1: len, y1: 0, w0: ww * 0.35, w1: ww * 0.25, h: 1 });
      if (p > 0.5) out.push({ k: "disc", x: 0, y: 0, r: ww * 1.6, h: 0.95 });
      if (f >= 1 && p > 0.4) {
        out.push({ k: "star", x: len, y: 0, r: ww * 3, h: 1 * flick(c, 1) });
        for (let i = 0; i < 5; i++) {
          const a = Math.PI + (R(c, i, c.i) - 0.5) * 2.4, d = R(c, i, c.i + 9) * 10 * s;
          grain(c, out, { x: len + Math.cos(a) * d, y: Math.sin(a) * d, s: 0.8 * s, h: 0.9, vx: Math.cos(a), vy: Math.sin(a), id: i });
        }
      }
    }
  },
};

export const pillar: Archetype = {
  id: "pillar", name: "Pillar", desc: "A column of matter shoots up from the floor, holds roaring, then narrows away; grains spiral up its sides.",
  loop: false, anchor: "ground", tags: ["spell", "aoe"],
  defaults: { size: 1, height: 64, width: 9 },
  timeline: () => tl(["burst", 0.15, 2, 40], ["roar", 0.5, 5, 60], ["narrow", 0.35, 4, 60]),
  draw(c, out) {
    const s = S(c), t = c.t, H = num(c, "height", 64) * s, W = num(c, "width", 9) * s;
    const up = ease.outExpo(win(t, 0, 0.2)), nar = 1 - ease.inQuad(win(t, 0.6, 0.97));
    if (nar <= 0) return;
    out.push({ k: "disc", x: 0, y: 0, r: W * 2 * nar, sy: 0.3, h: 0.6 });
    const segs = 10;
    for (let i = 0; i < segs; i++) {
      const f = i / segs, y = -H * up * f, wob = Math.sin(f * 9 + c.i * 1.7) * W * 0.18;
      out.push({ k: "disc", x: wob, y, r: W * nar * (1 - 0.45 * f) * (0.85 + 0.3 * hash(c.seed, i, c.i)), h: 0.55 * flick(c, i) });
    }
    for (let i = 0; i < segs; i++) {
      const f = i / segs, y = -H * up * f, wob = Math.sin(f * 9 + c.i * 1.7) * W * 0.18 + (hash(c.seed, i, c.i, 5) - 0.5) * W * 0.25;
      out.push({ k: "disc", x: wob, y, r: W * nar * 0.42 * (1 - 0.55 * f) * (0.8 + 0.4 * hash(c.seed, i, c.i, 6)), h: 0.97 - 0.15 * f });
    }
    for (let i = 0; i < 12; i++) {
      const ph = (t * 1.6 + R(c, i, 1)) % 1, a = R(c, i, 2) * TAU + ph * 6;
      grain(c, out, { x: Math.cos(a) * W * 1.4, y: -H * ph * up, s: 0.8 * s, h: (1 - ph) * nar, vx: 0, vy: -1, id: i, a: nar });
    }
  },
};

export const geyser: Archetype = {
  id: "geyser", name: "Geyser", desc: "A fountain erupts from the floor: grains thrown up in arcs fall back around a bubbling base.",
  loop: false, anchor: "ground", tags: ["eruption", "liquid"],
  defaults: { size: 1, count: 34, power: 1 },
  timeline: () => tl(["erupt", 0.2, 2, 50], ["spout", 0.5, 6, 50], ["drain", 0.3, 3, 70]),
  draw(c, out) {
    const s = S(c), t = c.t, N = num(c, "count", 34), pw = num(c, "power", 1);
    const base = env(t, 0.08, 0.7);
    if (base > 0) out.push({ k: "disc", x: 0, y: 0, r: 9 * s * base, sy: 0.32, h: 0.6 });
    for (let i = 0; i < N; i++) {
      const born = R(c, i, 1) * 0.42, tau = (t - born) * 1.4;
      if (tau <= 0) continue;
      const vx = RR(c, -35, 35, i, 2) * s, vy = -RR(c, 150, 230, i, 3) * s * pw;
      const p = fly(RR(c, -2, 2, i, 4) * s, 0, vx, vy, 520 * s, tau);
      if (p.y > 0) continue;
      grain(c, out, { x: p.x, y: p.y, s: RR(c, 1, 1.9, i, 5) * s * (1 - tau * 0.4), h: clamp(1 - tau * 0.9) * flick(c, i), vx: p.vx, vy: p.vy, id: i }, c.el.grain === "blob" || c.el.grain === "wisp" ? "blob" : c.el.grain);
    }
  },
};

export const spikes: Archetype = {
  id: "spikes", name: "Spikes", desc: "A row of spikes erupts from the floor one after another in front of the caster, holds, then sinks.",
  loop: false, anchor: "ground", tags: ["spell", "earth", "line"],
  defaults: { size: 1, count: 5, spacing: 12 },
  timeline: () => tl(["erupt", 0.4, 5, 45], ["hold", 0.25, 2, 90], ["sink", 0.35, 3, 60]),
  draw(c, out) {
    const s = S(c), t = c.t, K = num(c, "count", 5), sp = num(c, "spacing", 12) * s;
    for (let k = 0; k < K; k++) {
      const x = 10 * s + k * sp, tk = k * 0.065, g = ease.outBack(win(t, tk, tk + 0.16)), sink = ease.inQuad(win(t, 0.62 + k * 0.04, 0.95));
      const H = (14 + 4 * k) * s * RR(c, 0.85, 1.15, k, 1) * g * (1 - sink), W = (4 + k * 0.6) * s;
      if (H <= 0.5) continue;
      const lean = (R(c, k, 2) - 0.5) * 4 * s, m = c.el.grain === "chunk" ? "solid" : "core";
      out.push({ k: "poly", pts: [x - W, 0, x + W, 0, x + lean, -H], h: 0.45, m });
      out.push({ k: "poly", pts: [x - W * 0.15, 0, x + W * 0.55, 0, x + lean, -H], h: 0.95, m });
      if (g < 0.95 || t < tk + 0.2) for (let i = 0; i < 3; i++) {
        const a = -Math.PI * RR(c, 0.15, 0.85, k * 7 + i, 3), tau = (t - tk) * 1.3;
        if (tau <= 0 || tau > 0.35) continue;
        const p = fly(x, 0, Math.cos(a) * 70 * s, Math.sin(a) * 90 * s, 500 * s, tau);
        grain(c, out, { x: p.x, y: Math.min(0, p.y), s: 0.9 * s, h: 0.6, vx: p.vx, vy: p.vy, id: k * 7 + i, m: "solid" }, "chunk");
      }
    }
  },
};

export const charge: Archetype = {
  id: "charge", name: "Charge up", desc: "Grains spiral in from all around into a growing core, then it releases in a flash and ring.",
  loop: false, anchor: "center", tags: ["spell", "charge"],
  defaults: { size: 1, count: 16 },
  timeline: () => tl(["gather", 0.65, 7, 55], ["release", 0.1, 1, 90], ["ring", 0.25, 3, 50]),
  draw(c, out) {
    const s = S(c), t = c.t, N = num(c, "count", 16), Rr = 30 * s;
    if (t < 0.65) {
      out.push({ k: "disc", x: 0, y: 0, r: (1.5 + 5.5 * ease.inQuad(t / 0.65)) * s, h: 0.75 + 0.25 * (t / 0.65) * flick(c, 1) });
      for (let i = 0; i < N; i++) {
        const st = R(c, i, 1) * 0.35, tt = win(t, st, st + 0.3);
        if (tt <= 0 || tt >= 1) continue;
        const a = R(c, i, 2) * TAU + tt * 1.8, r = Rr * (1 - ease.inCubic(tt)) + 3 * s;
        grain(c, out, { x: Math.cos(a) * r, y: Math.sin(a) * r, s: 0.9 * s, h: 0.5 + 0.5 * tt, vx: -Math.cos(a) * 100, vy: -Math.sin(a) * 100, id: i });
      }
    } else {
      const r = win(t, 0.65, 1);
      if (t < 0.76) flash(out, 0, 0, 12 * s, 1);
      out.push({ k: "ring", x: 0, y: 0, r: 30 * s * ease.outExpo(r), w: (2 - 1.6 * r) * s, h: 1 - r * 0.7, a: 1 - r * r });
      if (r < 0.6) out.push({ k: "star", x: 0, y: 0, r: 16 * s * (1 - r / 0.6), h: 1 });
    }
  },
};

export const rain: Archetype = {
  id: "rain", name: "Rain of", desc: "Several projectiles fall from the sky one after another, each landing with its own small burst — meteor shower, arrow volley.",
  loop: false, anchor: "ground", tags: ["aoe", "barrage"],
  defaults: { size: 1, count: 5, spread: 56 },
  timeline: () => tl(["volley", 0.75, 9, 50], ["after", 0.25, 3, 70]),
  draw(c, out) {
    const s = S(c), t = c.t, K = num(c, "count", 5), W = num(c, "spread", 56) * s;
    for (let k = 0; k < K; k++) {
      const x = -W / 2 + W * (k + 0.5) / K + (R(c, k, 1) - 0.5) * 8 * s, t0 = (K > 1 ? (k / (K - 1)) * 0.5 : 0) + R(c, k, 2) * 0.04, fall = 0.14;
      const f = win(t, t0, t0 + fall);
      if (f > 0 && f < 1) {
        const sx = x - 22 * s, sy = -76 * s, px = lerp(sx, x, ease.inQuad(f)), py = lerp(sy, 0, ease.inQuad(f));
        out.push({ k: "line", x0: px, y0: py, x1: px - 9 * s, y1: py - 26 * s, w0: 2 * s, w1: 0.4, h: 0.85, h1: 0.3 });
        grain(c, out, { x: px, y: py, s: 1.8 * s, h: 1, vx: 22, vy: 76, id: k }, c.el.grain === "streak" || c.el.grain === "spark" ? c.el.grain : "blob");
      }
      const b = win(t, t0 + fall, t0 + fall + 0.3);
      if (b > 0 && b < 1) {
        if (b < 0.2) flash(out, x, -2 * s, 5 * s, 1);
        for (let i = 0; i < 5; i++) {
          const a = -Math.PI * (0.1 + 0.8 * R(c, k * 9 + i, 3)), d = 9 * s * ease.outCubic(b);
          out.push({ k: "disc", x: x + Math.cos(a) * d, y: Math.sin(a) * d * 0.8 - 2 * s, r: 3.2 * s * (1 - b), h: 1 - b, m: b > 0.5 && c.el.smokes ? "smoke" : "core" });
        }
        out.push({ k: "ring", x, y: 0, r: 10 * s * ease.outCubic(b), w: 0.6, sy: 0.3, h: 0.8 * (1 - b) });
      }
    }
  },
};

export const circle: Archetype = {
  id: "circle", name: "Magic circle", desc: "A circle is drawn on the floor stroke by stroke, runes light up on it, a column of light rises, and it all fades.",
  loop: false, anchor: "ground", tags: ["spell", "summon"],
  defaults: { size: 1, runes: 6, radius: 22 },
  timeline: () => tl(["draw", 0.35, 5, 50], ["runes", 0.15, 2, 60], ["rise", 0.2, 3, 50], ["fade", 0.3, 3, 70]),
  draw(c, out) {
    const s = S(c), t = c.t, Rr = num(c, "radius", 22) * s, sy = 0.34, fade = 1 - win(t, 0.72, 1);
    if (fade <= 0) return;
    const d = ease.outCubic(win(t, 0, 0.35));
    if (d > 0) {
      const a0 = -Math.PI / 2;
      out.push({ k: "ring", x: 0, y: 0, r: Rr, w: 0.7 * s, sy, h: 0.85, a: fade, a0, a1: a0 + TAU * d * 0.999 });
      out.push({ k: "ring", x: 0, y: 0, r: Rr * 0.72, w: 0.55 * s, sy, h: 0.7, a: fade, a0: a0 - TAU * d * 0.999 + TAU, a1: a0 + TAU });
      // star polygon inside
      const K = 5;
      for (let k = 0; k < K; k++) {
        const pk = win(d, k / K, (k + 1) / K);
        if (pk <= 0) continue;
        const aA = a0 + (k * 2 / K) * TAU, aB = a0 + ((k + 1) * 2 / K) * TAU;
        const xA = Math.cos(aA) * Rr * 0.72, yA = Math.sin(aA) * Rr * 0.72 * sy, xB = Math.cos(aB) * Rr * 0.72, yB = Math.sin(aB) * Rr * 0.72 * sy;
        out.push({ k: "line", x0: xA, y0: yA, x1: lerp(xA, xB, pk), y1: lerp(yA, yB, pk), w0: 0.45, w1: 0.45, h: 0.75, a: fade });
      }
    }
    const rn = num(c, "runes", 6);
    for (let k = 0; k < rn; k++) {
      const on = win(t, 0.35 + k * 0.02, 0.42 + k * 0.02);
      if (on <= 0) continue;
      const a = -Math.PI / 2 + (k / rn) * TAU;
      grain(c, out, { x: Math.cos(a) * Rr * 0.86, y: Math.sin(a) * Rr * 0.86 * sy, s: 1.2 * s * (0.5 + 0.5 * fade), h: 0.6 + 0.4 * on, a: fade, rot: 0, id: k }, "rune");
    }
    const col = env(win(t, 0.5, 0.85), 0.2, 0.5);
    if (col > 0) {
      out.push({ k: "line", x0: 0, y0: 0, x1: 0, y1: -60 * s * ease.outExpo(win(t, 0.5, 0.62)), w0: Rr * 0.55 * col, w1: Rr * 0.25 * col, h: 0.55 * fade });
      out.push({ k: "line", x0: 0, y0: 0, x1: 0, y1: -60 * s * ease.outExpo(win(t, 0.5, 0.62)), w0: Rr * 0.22 * col, w1: Rr * 0.08 * col, h: 1 });
    }
  },
};

export const teleport: Archetype = {
  id: "teleport", name: "Teleport", desc: "Vertical streaks gather on the body, pinch to a line and vanish with a glint; reversed by the 'in' option.",
  loop: false, anchor: "ground", tags: ["spawn", "blink"],
  defaults: { size: 1, lines: 7, in: false },
  timeline: () => tl(["streak", 0.4, 4, 50], ["pinch", 0.25, 3, 40], ["glint", 0.35, 3, 60]),
  draw(c, out) {
    const s = S(c), t = c.p.in === true ? 1 - c.t : c.t, K = num(c, "lines", 7), H = 34 * s;
    const pinch = ease.inCubic(win(t, 0.3, 0.62));
    for (let k = 0; k < K; k++) {
      const x0 = ((k / (K - 1)) - 0.5) * 18 * s, len = H * RR(c, 0.6, 1.1, k, 1), y0 = -RR(c, 0, 6, k, 2) * s;
      const g = ease.outCubic(win(t, k * 0.03, 0.25 + k * 0.03));
      if (g <= 0 || pinch >= 1) continue;
      const x = x0 * (1 - pinch), y1 = y0 - len * g - 14 * s * pinch;
      out.push({ k: "line", x0: x, y0, x1: x, y1, w0: 0.9 * s * (1 - pinch * 0.5), w1: 0.4, h: 0.7 + 0.3 * pinch });
    }
    const gl = env(win(t, 0.55, 0.95), 0.25, 0.4);
    if (gl > 0) out.push({ k: "star", x: 0, y: -H * 0.6, r: 12 * s * gl, h: 1 });
    for (let i = 0; i < 8; i++) {
      const tt = win(t, 0.45 + R(c, i, 3) * 0.2, 0.95);
      if (tt <= 0 || tt >= 1) continue;
      grain(c, out, { x: RR(c, -10, 10, i, 4) * s, y: -H * 0.6 - 18 * s * tt * RR(c, -0.8, 1, i, 5), s: 0.8 * s, h: 1 - tt, vx: 0, vy: -1, id: i });
    }
  },
};

export const rise: Archetype = {
  id: "rise", name: "Rise", desc: "Grains well up around the body from a ring at the feet and float away — heal, buff, level-up.",
  loop: false, anchor: "ground", tags: ["buff", "heal"],
  defaults: { size: 1, count: 22 },
  timeline: () => tl(["ring", 0.2, 2, 60], ["rise", 0.6, 6, 60], ["fade", 0.2, 2, 70]),
  draw(c, out) {
    const s = S(c), t = c.t, N = num(c, "count", 22);
    const rg = env(win(t, 0, 0.82), 0.15, 0.55);
    if (rg > 0) {
      out.push({ k: "ring", x: 0, y: 0, r: 13 * s * (0.6 + 0.4 * ease.outCubic(Math.min(1, t * 4))), w: 0.9 * s, sy: 0.32, h: 0.85 * rg });
      out.push({ k: "disc", x: 0, y: 0, r: 11 * s * rg, sy: 0.3, h: 0.35, a: 0.5 });
    }
    for (let i = 0; i < N; i++) {
      const st = R(c, i, 1) * 0.45, tt = win(t, st, st + 0.47);
      if (tt <= 0 || tt >= 1) continue;
      const a = R(c, i, 2) * TAU, x = Math.cos(a) * 11 * s * RR(c, 0.4, 1, i, 3) + Math.sin(tt * 6 + i) * 1.5 * s;
      const y = Math.sin(a) * 3.5 * s - 38 * s * ease.inQuad(tt) - 4 * s * tt;
      grain(c, out, { x, y, s: s * RR(c, 0.8, 1.4, i, 4) * (1 - tt * 0.4), h: 1 - tt * 0.6, vx: 0, vy: -1, id: i, rot: 0 }, c.el.grain === "drop" ? "bubble" : c.el.grain === "chunk" ? "pixel" : c.el.grain);
    }
  },
};
