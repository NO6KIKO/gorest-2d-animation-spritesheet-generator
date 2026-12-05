// Seamless loops. Every motion is periodic in t (integer cycles per loop,
// fract(t * k + phase) for particles), so frame n would equal frame 0.

import { TAU, fract, hash, periodicNoise } from "../math.ts";
import type { Archetype, FrameCtx, Phase } from "../types.ts";
import { R, RR, flick, grain, num } from "../kit.ts";
import { jag, polyline } from "./spells.ts";

const loop = (frames: number, ms: number): Phase[] => [{ name: "loop", span: 1, frames, ms }];
const S = (c: FrameCtx) => num(c, "size", 1);
/** Integer cycles per loop for particle i, 1..max. */
const cyc = (c: FrameCtx, i: number, max = 2) => 1 + Math.floor(R(c, i, 77) * max);

export const flame: Archetype = {
  id: "flame", name: "Flame", desc: "A standing flame: tongues rise from a hot base, sway, thin and break off; a few embers escape.",
  loop: true, anchor: "ground", tags: ["light", "prop"],
  defaults: { size: 1, count: 12, frames: 8 },
  timeline: (p) => loop(Number(p.frames) || 8, 90),
  draw(c, out) {
    const s = S(c), t = c.t, N = num(c, "count", 12);
    out.push({ k: "disc", x: 0, y: -3 * s, r: 4.2 * s, sy: 0.9, h: 0.95 * flick(c, 0, 0.3) });
    for (let i = 0; i < N; i++) {
      const k = cyc(c, i), l = fract(t * k + R(c, i, 1)), side = (R(c, i, 2) - 0.5) * 4 * s;
      const sway = Math.sin(TAU * (l * 0.8 + R(c, i, 3))) * 2.2 * s * l;
      const x = side * (1 - l) + sway, y = -3 * s - l * 17 * s * RR(c, 0.8, 1.2, i, 4);
      const r = (4.6 * Math.pow(1 - l, 0.85) + 0.6) * s * RR(c, 0.7, 1.1, i, 5);
      out.push({ k: "disc", x, y, r, h: Math.max(0, 1 - l * 1.05) * flick(c, i, 0.5), fall: 0.5 });
    }
    for (let i = 0; i < 3; i++) {
      const l = fract(t + i / 3 + R(c, i, 9));
      grain(c, out, { x: Math.sin(TAU * l + i) * 4 * s, y: -18 * s - l * 14 * s, s: 0.5 * s, h: 1 - l, vx: 0, vy: -1, id: i }, c.el.grain === "blob" ? "pixel" : c.el.grain);
    }
  },
};

export const aura: Archetype = {
  id: "aura", name: "Aura", desc: "A powered-up aura: tongues lick up around the body from a pulsing ring at the feet.",
  loop: true, anchor: "ground", tags: ["buff", "status"],
  defaults: { size: 1, count: 18, frames: 8 },
  timeline: (p) => loop(Number(p.frames) || 8, 80),
  draw(c, out) {
    const s = S(c), t = c.t, N = num(c, "count", 18);
    const pulse = 0.5 + 0.5 * Math.sin(TAU * t);
    out.push({ k: "ring", x: 0, y: 0, r: (12 + 1.5 * pulse) * s, w: 0.8 * s, sy: 0.3, h: 0.7 + 0.3 * pulse });
    for (let i = 0; i < N; i++) {
      const k = cyc(c, i), l = fract(t * k + R(c, i, 1)), a = (i / N) * TAU + R(c, i, 2) * 0.4;
      const x = Math.cos(a) * 11 * s, z = Math.sin(a), y = z * 3.2 * s - l * 30 * s * RR(c, 0.6, 1.1, i, 3);
      const r = 2.4 * s * (1 - l) + 0.5;
      if (c.el.grain === "blob" || c.el.grain === "wisp") out.push({ k: "disc", x: x * (1 - l * 0.3), y, r, h: (1 - l) * (z > 0 ? 1 : 0.7), fall: 0.4 });
      else grain(c, out, { x: x * (1 - l * 0.3), y, s: s * (1.2 - l * 0.6), h: (1 - l) * (z > 0 ? 1 : 0.7), vx: 0, vy: -1, id: i, rot: l * 3 });
    }
  },
};

export const orb: Archetype = {
  id: "orb", name: "Orb", desc: "A floating energy orb: a breathing core with motes orbiting on a tilted ring, front ones brighter than back ones.",
  loop: true, anchor: "center", tags: ["prop", "pickup", "projectile"],
  defaults: { size: 1, motes: 4, frames: 8 },
  timeline: (p) => loop(Number(p.frames) || 8, 80),
  draw(c, out) {
    const s = S(c), t = c.t, M = num(c, "motes", 4), br = 1 + 0.12 * Math.sin(TAU * t);
    const motes = Array.from({ length: M }, (_, i) => { const a = TAU * fract(t + i / M); return { x: Math.cos(a) * 11 * s, y: Math.sin(a) * 3.5 * s - Math.cos(a) * 2 * s, z: Math.sin(a), i }; });
    for (const m of motes) if (m.z < 0) grain(c, out, { x: m.x, y: m.y, s: 0.8 * s, h: 0.55, vx: 1, vy: 0, id: m.i });
    out.push({ k: "disc", x: 0, y: 0, r: 7 * s * br, h: 0.6 });
    out.push({ k: "disc", x: -1 * s, y: -1 * s, r: 4 * s * br, h: 0.95 * flick(c, 1, 0.4) });
    for (const m of motes) if (m.z >= 0) grain(c, out, { x: m.x, y: m.y, s: 1 * s, h: 1, vx: 1, vy: 0, id: m.i });
  },
};

export const vortex: Archetype = {
  id: "vortex", name: "Vortex", desc: "A spinning funnel: stacked ellipse bands widen upward and rotate, with grains whirling around it.",
  loop: true, anchor: "ground", tags: ["wind", "aoe"],
  defaults: { size: 1, bands: 7, frames: 8 },
  timeline: (p) => loop(Number(p.frames) || 8, 70),
  draw(c, out) {
    const s = S(c), t = c.t, B = num(c, "bands", 7);
    for (let k = 0; k < B; k++) {
      const y = -k * 6 * s, r = (3 + k * 2.6) * s, a0 = TAU * (t * 2 + k * 0.17);
      out.push({ k: "ring", x: Math.sin(TAU * t + k * 0.6) * 1.5 * s, y, r, w: (0.8 + k * 0.08) * s, sy: 0.3, h: 0.45 + 0.45 * (k / B), a0, a1: a0 + 3.6 });
    }
    for (let i = 0; i < 10; i++) {
      const l = fract(t * cyc(c, i) + R(c, i, 1)), a = TAU * (l * 2 + R(c, i, 2)), hk = l * B;
      const r = (3 + hk * 2.6) * s * 1.15;
      grain(c, out, { x: Math.cos(a) * r, y: -hk * 6 * s + Math.sin(a) * r * 0.3, s: 0.9 * s, h: 0.7 + 0.3 * Math.sin(a), vx: -Math.sin(a), vy: Math.cos(a), id: i, rot: a });
    }
  },
};

export const portal: Archetype = {
  id: "portal", name: "Portal", desc: "An upright oval gate: a bright rim, a dark swirling interior and grains spiralling into it.",
  loop: true, anchor: "ground", tags: ["prop", "spawn"],
  defaults: { size: 1, count: 14, frames: 8 },
  timeline: (p) => loop(Number(p.frames) || 8, 80),
  draw(c, out) {
    const s = S(c), t = c.t, cy = -20 * s, rx = 12 * s, sy = 1.65;
    out.push({ k: "disc", x: 0, y: cy, r: rx, sy, h: 0.12, m: "core" });
    for (let k = 0; k < 3; k++) {
      const a0 = TAU * (t + k / 3);
      out.push({ k: "ring", x: 0, y: cy, r: rx * (0.35 + 0.2 * k), w: 0.6 * s, sy, h: 0.35 + 0.1 * k, a0, a1: a0 + 2.2 });
    }
    out.push({ k: "ring", x: 0, y: cy, r: rx, w: 1.3 * s, sy, h: 0.8 + 0.2 * Math.sin(TAU * t * 2) });
    for (let i = 0; i < num(c, "count", 14); i++) {
      const l = fract(t * cyc(c, i) + R(c, i, 1)), a = R(c, i, 2) * TAU + l * 3, r = rx * 1.7 * (1 - l);
      grain(c, out, { x: Math.cos(a) * r, y: cy + Math.sin(a) * r * sy, s: 0.8 * s, h: 0.5 + 0.5 * l, vx: -Math.cos(a), vy: -Math.sin(a), id: i });
    }
  },
};

export const orbit: Archetype = {
  id: "orbit", name: "Status orbit", desc: "Small symbols circle above the head — dazed stars, sleep bubbles, charm hearts, poison skulls.",
  loop: true, anchor: "ground", tags: ["status"],
  defaults: { size: 1, count: 3, height: 36, frames: 8 },
  timeline: (p) => loop(Number(p.frames) || 8, 90),
  draw(c, out) {
    const s = S(c), t = c.t, K = num(c, "count", 3), H = num(c, "height", 36) * s;
    const items = Array.from({ length: K }, (_, i) => { const a = TAU * fract(t + i / K); return { a, x: Math.cos(a) * 9 * s, y: -H + Math.sin(a) * 2.5 * s + Math.sin(TAU * (t * 2 + i / K)) * 1.2 * s, z: Math.sin(a), i }; });
    items.sort((p, q) => p.z - q.z);
    for (const m of items) grain(c, out, { x: m.x, y: m.y, s: (m.z > 0 ? 1.4 : 1.05) * s, h: m.z > 0 ? 1 : 0.65, vx: 0, vy: -1, id: m.i, rot: m.a }, c.el.grain === "drop" ? "bubble" : c.el.grain === "wisp" || c.el.grain === "blob" ? "star" : c.el.grain);
  },
};

export const pool: Archetype = {
  id: "pool", name: "Pool", desc: "A hazard on the floor: a flat puddle with a lit rim, bubbles rising and popping in it.",
  loop: true, anchor: "ground", tags: ["hazard", "floor"],
  defaults: { size: 1, count: 6, frames: 8 },
  timeline: (p) => loop(Number(p.frames) || 8, 100),
  draw(c, out) {
    const s = S(c), t = c.t;
    out.push({ k: "disc", x: 0, y: 0, r: 18 * s, sy: 0.3, h: 0.35, fall: 0.1 });
    out.push({ k: "disc", x: -3 * s, y: -0.6 * s, r: 11 * s, sy: 0.28, h: 0.5, fall: 0.1 });
    out.push({ k: "ring", x: 0, y: 0, r: 18 * s, w: 0.5, sy: 0.3, h: 0.7 + 0.15 * Math.sin(TAU * t) });
    for (let i = 0; i < num(c, "count", 6); i++) {
      const l = fract(t * cyc(c, i) + R(c, i, 1)), x = RR(c, -13, 13, i, 2) * s, y0 = RR(c, -3, 3, i, 3) * s * 0.6;
      if (l < 0.75) {
        grain(c, out, { x, y: y0 - l * 7 * s, s: (0.6 + l * 1.4) * s, h: 0.7 + 0.3 * l, vx: 0, vy: -1, id: i }, c.el.grain === "blob" ? "blob" : c.el.grain === "wisp" ? "wisp" : "bubble");
      } else {
        const pk = (l - 0.75) / 0.25;
        out.push({ k: "ring", x, y: y0 - 5.2 * s, r: 2.2 * s * (0.6 + pk), w: 0.45, h: 0.9 * (1 - pk), a: 1 - pk });
      }
    }
  },
};

export const weather: Archetype = {
  id: "weather", name: "Weather", desc: "An area loop of falling (or rising) grains — rain, snow, embers, petals, ash — drifting with the wind.",
  loop: true, anchor: "ground", tags: ["ambient", "area"],
  defaults: { size: 1, count: 26, width: 72, height: 64, wind: 10, frames: 8 },
  timeline: (p) => loop(Number(p.frames) || 8, 80),
  draw(c, out) {
    const s = S(c), t = c.t, N = num(c, "count", 26), W = num(c, "width", 72) * s, H = num(c, "height", 64) * s, wind = num(c, "wind", 10) * s;
    const up = c.el.buoyancy > 0.3;
    for (let i = 0; i < N; i++) {
      const l = fract(t * cyc(c, i, 2) + R(c, i, 1)), x0 = RR(c, -0.5, 0.5, i, 2) * W;
      const y = up ? -l * H : -H + l * H, x = x0 + (up ? -1 : 1) * wind * l + Math.sin(TAU * (l + R(c, i, 3))) * 2 * s;
      const kind = c.el.grain === "shard" ? "blob" : c.el.grain === "drop" ? "streak" : c.el.grain;
      const fast = c.el.grain === "drop" ? 260 : 10;
      grain(c, out, { x, y, s: RR(c, 0.6, 1.2, i, 4) * s * (kind === "blob" ? 0.8 : 1), h: up ? 1 - l * 0.7 : 0.6 + 0.4 * R(c, i, 5), vx: (up ? -1 : 1) * wind * 0.4 * (fast / 10), vy: (up ? -1 : 1) * fast, id: i, rot: l * TAU * (R(c, i, 6) < 0.5 ? 1 : -1), a: up ? 1 : Math.min(1, (1 - l) * 6) }, kind);
    }
  },
};

export const shield: Archetype = {
  id: "shield", name: "Shield", desc: "A protective bubble around the body: a thin shell with shimmering arcs sliding around it and a soft fill.",
  loop: true, anchor: "ground", tags: ["buff", "defense"],
  defaults: { size: 1, frames: 8 },
  timeline: (p) => loop(Number(p.frames) || 8, 80),
  draw(c, out) {
    const s = S(c), t = c.t, cy = -17 * s, r = 17 * s, sy = 1.18;
    out.push({ k: "disc", x: 0, y: cy, r, sy, h: 0.3, a: 0.2, fall: 0 });
    out.push({ k: "ring", x: 0, y: cy, r, w: 0.55 * s, sy, h: 0.6 });
    for (let k = 0; k < 3; k++) {
      const a0 = TAU * (t * (k % 2 ? -1 : 1) + k / 3);
      out.push({ k: "ring", x: 0, y: cy, r: r - 0.6 * s, w: 0.9 * s, sy, h: 0.95, a0, a1: a0 + 0.9 });
    }
    const gl = fract(t * 2);
    out.push({ k: "star", x: -7 * s, y: cy - 10 * s, r: 4 * s * Math.sin(Math.PI * gl), h: 1 });
  },
};

export const trail: Archetype = {
  id: "trail", name: "Trail", desc: "A ribbon streaming behind something that moves right: a wavy, tapering band that keeps flowing.",
  loop: true, anchor: "center", tags: ["projectile", "motion"],
  defaults: { size: 1, length: 40, frames: 8 },
  timeline: (p) => loop(Number(p.frames) || 8, 60),
  draw(c, out) {
    const s = S(c), t = c.t, L = num(c, "length", 40) * s, seg = 16;
    for (let i = seg; i >= 0; i--) {
      const f = i / seg, x = -f * L, y = Math.sin(TAU * (t + f * 0.9)) * 4 * s * f;
      out.push({ k: "disc", x, y, r: (3.5 * (1 - f) + 0.5) * s, h: 1 - f * 0.85 });
    }
    out.push({ k: "disc", x: 0, y: 0, r: 2.2 * s, h: 1 });
  },
};

export const arc: Archetype = {
  id: "arc", name: "Arc", desc: "A crackling arc between two points that re-forks every frame, with glowing contacts at both ends.",
  loop: true, anchor: "center", tags: ["electric", "link"],
  defaults: { size: 1, span: 48, frames: 6 },
  timeline: (p) => loop(Number(p.frames) || 6, 60),
  draw(c, out) {
    const s = S(c), L = num(c, "span", 48) * s / 2, fi = c.i % c.n;
    for (const k of [0, 1]) {
      const pts = jag(-L, 0, L, 0, 0.5, 5, [c.seed, fi, k]);
      polyline(out, pts, k ? 0.5 : 1.1 * s, k ? 0.5 : 1.1 * s, k ? 0.6 : 0.95);
    }
    out.push({ k: "disc", x: -L, y: 0, r: 2.6 * s, h: 1 }, { k: "disc", x: L, y: 0, r: 2.6 * s, h: 1 });
    if (hash(c.seed, fi) < 0.5) out.push({ k: "star", x: (hash(c.seed, fi, 3) - 0.5) * L, y: 0, r: 5 * s, h: 1 });
  },
};

export const projectile: Archetype = {
  id: "projectile", name: "Projectile", desc: "A missile in flight, moving right: a bright head and a trail of grains peeling off behind it.",
  loop: true, anchor: "center", tags: ["projectile"],
  defaults: { size: 1, count: 14, frames: 6 },
  timeline: (p) => loop(Number(p.frames) || 6, 60),
  draw(c, out) {
    const s = S(c), t = c.t;
    for (let i = 0; i < num(c, "count", 14); i++) {
      const l = fract(t * cyc(c, i) + R(c, i, 1)), x = -l * 26 * s - 3 * s, y = (periodicNoise(l * 4 + i, 4, c.seed) - 0.5) * 8 * s * l;
      if (c.el.grain === "blob" || c.el.grain === "wisp")
        out.push({ k: "disc", x, y: y - c.el.buoyancy * l * 5 * s, r: 3.6 * s * (1 - l) + 0.5, h: 1 - l, m: l > 0.7 && c.el.smokes ? "smoke" : "core", a: l > 0.7 ? (1 - l) * 3 : 1 });
      else grain(c, out, { x, y, s: s * (1.2 - l * 0.7), h: 1 - l * 0.8, vx: -100, vy: 0, id: i, rot: l * 5 });
    }
    out.push({ k: "disc", x: 0, y: 0, r: 5 * s, h: 0.75 });
    out.push({ k: "disc", x: 1 * s, y: -0.5 * s, r: 2.8 * s, h: 1 * flick(c, 0, 0.3) });
  },
};
