// One-shot archetypes: things that happen once and end empty.
// Each is a pure function of t, so a frame never depends on the one before.

import { clamp, ease, env, lerp, TAU, win } from "../math.ts";
import { crescent } from "../prims.ts";
import type { Prim } from "../prims.ts";
import type { Archetype, FrameCtx, Phase } from "../types.ts";
import { R, RR, flash, flick, fly, grain, num, smoke, rotate } from "../kit.ts";

/** Mirror a primitive top-to-bottom. */
function mirrorY(p: Prim): Prim {
  switch (p.k) {
    case "line": return { ...p, y0: -p.y0, y1: -p.y1 };
    case "poly": return { ...p, pts: p.pts.map((v, i) => (i % 2 ? -v : v)) };
    default: return { ...p, y: -p.y };
  }
}

const tl = (...p: [string, number, number, number][]): Phase[] => p.map(([name, span, frames, ms]) => ({ name, span, frames, ms }));
const S = (c: FrameCtx) => num(c, "size", 1);

/** Volume of hot discs flung out from a point, cooling to smoke. */
export const burst: Archetype = {
  id: "burst", name: "Burst", desc: "A ball of matter blasts outward from a point, cools down its ramp and leaves smoke and flying grains.",
  loop: false, anchor: "center", tags: ["explosion", "impact"],
  defaults: { size: 1, count: 14, grains: 10, ground: false },
  timeline: () => tl(["flash", 0.06, 1, 60], ["blast", 0.24, 3, 50], ["billow", 0.4, 4, 70], ["fade", 0.3, 3, 90]),
  draw(c, out) {
    const s = S(c), Rr = 22 * s, N = num(c, "count", 14), ground = c.p.ground === true, b = c.el.buoyancy, t = c.t;
    const oy = ground ? -Rr * 0.35 : 0;
    if (t < 0.08) flash(out, 0, oy, Rr * 0.62, 1 - t / 0.12);
    // Each puff burns for its own fire life, then turns to smoke that drifts and thins until the end.
    const puffs: { x: number; y: number; r: number; h: number; smoke: number }[] = [];
    for (let i = 0; i < N; i++) {
      let a = R(c, i, 1) * TAU;
      if (ground) a = -Math.PI * (0.08 + 0.84 * R(c, i, 1));
      const sp = RR(c, 0.2, 1, i, 2), delay = R(c, i, 3) * 0.06;
      const fireLife = (c.el.smokes ? lerp(0.62, 0.3, sp) : lerp(0.92, 0.55, sp)) * RR(c, 0.85, 1.08, i, 4);
      const tt = t - delay;
      if (tt <= 0) continue;
      const travel = ease.outCubic(Math.min(1, tt / 0.45));
      const x = Math.cos(a) * Rr * sp * travel, rise = b * Rr * 0.5 * tt * tt;
      const y = oy + Math.sin(a) * Rr * sp * travel * 0.8 - rise;
      const r0 = Rr * RR(c, 0.26, 0.4, i, 5) * (1.15 - 0.45 * sp);
      if (tt < fireLife || !c.el.smokes) {
        const f = tt / fireLife;
        const r = r0 * (tt < 0.06 ? 0.6 + tt * 7 : 1 - 0.35 * f) * (c.el.smokes ? 1 : 1 - 0.6 * f);
        if (!c.el.smokes && f >= 1) continue;
        puffs.push({ x, y, r, h: clamp((1.08 - f * 1.05) * flick(c, i)), smoke: 0 });
      } else {
        const f = clamp((tt - fireLife) / (0.97 - delay - fireLife));
        if (f >= 1) continue;
        puffs.push({ x, y: y - 4 * s * f, r: r0 * (0.75 + 0.5 * f) * (1 - 0.5 * f * f), h: 0.5 - 0.25 * f, smoke: 1 - ease.inQuad(f) });
      }
    }
    for (const p of puffs) if (p.smoke) smoke(out, p.x, p.y, p.r, p.h, p.smoke);
    for (const p of puffs) if (!p.smoke) out.push({ k: "disc", x: p.x, y: p.y, r: p.r, h: p.h, fall: 0.3 });
    const G = num(c, "grains", 10);
    for (let i = 0; i < G; i++) {
      const a = ground ? -Math.PI * (0.1 + 0.8 * R(c, i, 11)) : R(c, i, 11) * TAU, sp = RR(c, 90, 170, i, 12) * s;
      const tau = (t - 0.04) * 1.1;
      if (tau <= 0 || tau > RR(c, 0.6, 1, i, 13)) continue;
      const g = b < 0 ? 380 * s : b > 0.5 ? -40 : 120 * s;
      const p = fly(0, oy, Math.cos(a) * sp, Math.sin(a) * sp, g, tau, ground, 2.2);
      grain(c, out, { x: p.x, y: p.y, s: RR(c, 0.7, 1.4, i, 14) * s, h: 1 - tau, vx: p.vx, vy: p.vy, id: i, rot: tau * 9 * (R(c, i, 15) - 0.5) });
    }
  },
};

/** Ring expanding along the floor, throwing up grains where it passes. */
export const nova: Archetype = {
  id: "nova", name: "Nova", desc: "A ring races out across the floor from the caster's feet, erupting grains where it passes, then the floor settles.",
  loop: false, anchor: "ground", tags: ["aoe", "spell"],
  defaults: { size: 1, count: 18 },
  timeline: () => tl(["flash", 0.08, 1, 70], ["wave", 0.4, 5, 50], ["settle", 0.52, 4, 90]),
  draw(c, out) {
    const s = S(c), Rr = 40 * s, t = c.t, wave = ease.outQuart(win(t, 0.03, 0.65)), sy = 0.28;
    if (t < 0.12) { flash(out, 0, -6 * s, 11 * s, 1 - t / 0.12); out.push({ k: "disc", x: 0, y: 0, r: 14 * s * (1 - t * 5), sy, h: 0.9 }); }
    if (t < 0.95) {
      const fade = 1 - win(t, 0.45, 0.95);
      out.push({ k: "ring", x: 0, y: 0, r: Rr * wave, w: (1.8 * (1 - wave) + 0.6) * s, sy, h: (1 - 0.45 * wave) * (0.4 + 0.6 * fade), a: fade > 0.2 ? 1 : fade * 5 });
      out.push({ k: "ring", x: 0, y: 0, r: Rr * wave * 0.8, w: 0.5 * s, sy, h: 0.6 * fade, a: fade });
    }
    const N = num(c, "count", 18);
    for (let i = 0; i < N; i++) {
      const a = (i / N) * TAU + R(c, i, 1) * 0.3, rr = Rr * RR(c, 0.25, 0.95, i, 2);
      const born = ((1 - Math.pow(1 - rr / Rr, 0.25)) * 0.62) + 0.03, tt = (t - born) / RR(c, 0.45, 0.62, i, 9);
      if (tt <= 0 || tt >= 1) continue;
      const x = Math.cos(a) * rr, y = Math.sin(a) * rr * sy, rise = c.el.buoyancy >= 0 ? 1 : 0.55;
      const hgt = 14 * s * RR(c, 0.6, 1.3, i, 3) * Math.sin(Math.PI * Math.min(1, tt * 1.6)) * rise;
      if (c.el.grain === "shard" || c.el.grain === "chunk") {
        out.push({ k: "poly", pts: [x - 2.2 * s, y, x + 2.2 * s, y, x + (R(c, i, 4) - 0.5) * 3 * s, y - hgt * 1.3], h: clamp(1 - tt * 0.8), m: c.el.grain === "chunk" ? "solid" : "core" });
      } else {
        grain(c, out, { x, y: y - hgt, s: s * (1.4 - tt), h: clamp(1 - tt), vx: 0, vy: -1, id: i });
      }
    }
  },
};

/** A hit: one hero frame of white, a star, radiating streaks and a ring. */
export const impact: Archetype = {
  id: "impact", name: "Impact", desc: "A hit lands: a held white hero frame, a star, streaks radiating out and a quick ring, with grains knocked loose.",
  loop: false, anchor: "center", tags: ["hit", "impact"],
  defaults: { size: 1, rays: 8, grains: 6 },
  timeline: () => tl(["hit", 0.1, 1, 90], ["spray", 0.5, 4, 45], ["fade", 0.4, 3, 70]),
  draw(c, out) {
    const s = S(c), t = c.t, e = ease.outExpo(Math.min(1, t * 1.6));
    if (t < 0.15) { flash(out, 0, 0, 9 * s, 1); out.push({ k: "star", x: 0, y: 0, r: 16 * s, h: 1, rot: 0 }); }
    else if (t < 0.55) out.push({ k: "star", x: 0, y: 0, r: 12 * s * (1 - win(t, 0.15, 0.55)), h: 0.95, rot: Math.PI / 4 * 0.3 });
    if (t < 0.85) out.push({ k: "ring", x: 0, y: 0, r: 15 * s * e, w: 1.1 * s * (1 - t / 0.85) + 0.4, h: 0.85 * (1 - t * 0.6), a: 1 - win(t, 0.5, 0.85) });
    const K = num(c, "rays", 8);
    for (let i = 0; i < K; i++) {
      const a = (i / K) * TAU + R(c, i, 1) * 0.5, L = RR(c, 0.7, 1.2, i, 2);
      const r0 = 6 * s + 22 * s * L * e, r1 = r0 + 12 * s * L * (1 - win(t, 0.05, 0.7));
      if (r1 - r0 < 0.6 || t > 0.7) continue;
      out.push({ k: "line", x0: Math.cos(a) * r1, y0: Math.sin(a) * r1, x1: Math.cos(a) * r0, y1: Math.sin(a) * r0, w0: 0.45, w1: 0.9 * s, h: 0.55, h1: 1 - 0.4 * t });
    }
    for (let i = 0; i < num(c, "grains", 6); i++) {
      const a = R(c, i, 5) * TAU, sp = RR(c, 70, 130, i, 6) * s, tau = t * 0.8;
      if (tau > RR(c, 0.45, 0.7, i, 7)) continue;
      const p = fly(0, 0, Math.cos(a) * sp, Math.sin(a) * sp, 110 * s, tau, false, 3);
      grain(c, out, { x: p.x, y: p.y, s: 0.8 * s, h: 1 - tau * 1.2, vx: p.vx, vy: p.vy, id: i });
    }
  },
};

/** Thin pressure rings rushing out. */
export const shockwave: Archetype = {
  id: "shockwave", name: "Shockwave", desc: "Thin pressure rings rush outward and thin to nothing, with speed lines in their wake.",
  loop: false, anchor: "center", tags: ["impact", "aoe"],
  defaults: { size: 1, rings: 2, squash: 1 },
  timeline: () => tl(["pop", 0.1, 1, 60], ["rush", 0.6, 6, 45], ["fade", 0.3, 2, 70]),
  draw(c, out) {
    const s = S(c), t = c.t, sy = num(c, "squash", 1), n = num(c, "rings", 2);
    if (t < 0.1) flash(out, 0, 0, 7 * s, 1);
    for (let k = 0; k < n; k++) {
      const tt = win(t, k * 0.12, 0.85 + k * 0.05);
      if (tt <= 0 || tt >= 1) continue;
      const r = 34 * s * ease.outExpo(tt) * (1 - k * 0.22);
      out.push({ k: "ring", x: 0, y: 0, r, w: (k ? 0.6 : 1.3) * s * Math.pow(1 - tt, 2) + 0.35, sy, h: (k ? 0.75 : 1) * (1 - tt * 0.6), a: 1 - win(tt, 0.55, 1) });
    }
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * TAU + R(c, i, 1), tt = win(t, 0.05, 0.6);
      if (tt <= 0 || tt >= 1) continue;
      const r0 = 18 * s * ease.outCubic(tt) + 6 * s, r1 = r0 + 6 * s * (1 - tt);
      out.push({ k: "line", x0: Math.cos(a) * r0, y0: Math.sin(a) * r0 * sy, x1: Math.cos(a) * r1, y1: Math.sin(a) * r1 * sy, w0: 0.45, w1: 0.45, h: 0.7 * (1 - tt) });
    }
  },
};

/** A soft poof of smoke (spawn, despawn, dodge). */
export const puff: Archetype = {
  id: "puff", name: "Puff", desc: "A cartoon poof: round clouds swell out from the feet and up, then thin to nothing.",
  loop: false, anchor: "ground", tags: ["spawn", "smoke"],
  defaults: { size: 1, count: 9, tint: 0.35 },
  timeline: () => tl(["pop", 0.1, 1, 60], ["swell", 0.4, 4, 60], ["thin", 0.5, 4, 90]),
  draw(c, out) {
    const s = S(c), t = c.t, N = num(c, "count", 9), tint = num(c, "tint", 0.35);
    if (t < 0.1) out.push({ k: "disc", x: 0, y: -10 * s, r: 8 * s, h: 0.95 });
    for (let i = 0; i < N; i++) {
      const a = -Math.PI * (0.02 + 0.96 * (i / (N - 1))) + (R(c, i, 1) - 0.5) * 0.3, tt = win(t, R(c, i, 2) * 0.08, 0.95);
      if (tt <= 0 || tt >= 1) continue;
      const d = 21 * s * RR(c, 0.65, 1.1, i, 3) * ease.outCubic(tt);
      const x = Math.cos(a) * d * 1.15, y = -7 * s + Math.sin(a) * d * 0.65 - 6 * s * tt;
      const r = 5.2 * s * RR(c, 0.7, 1.2, i, 4) * (0.55 + 0.6 * ease.outQuad(tt)) * (1 - 0.55 * win(tt, 0.6, 1));
      smoke(out, x, y, r, 0.62 - 0.3 * tt, 1 - win(tt, 0.55, 1));
      if (tint > 0 && tt < 0.5) out.push({ k: "disc", x, y: y + r * 0.2, r: r * 0.45, h: tint + 0.5 * (1 - tt), a: 1 - tt * 2 });
    }
  },
};

/** Liquid thrown up in a crown, falling back as drops, a ripple on the floor. */
export const splash: Archetype = {
  id: "splash", name: "Splash", desc: "Liquid jumps up in a crown and a centre column, falls back as drops, and leaves a widening ripple.",
  loop: false, anchor: "ground", tags: ["liquid", "impact"],
  defaults: { size: 1, count: 16 },
  timeline: () => tl(["hit", 0.08, 1, 60], ["crown", 0.42, 5, 50], ["fall", 0.5, 4, 70]),
  draw(c, out) {
    const s = S(c), t = c.t, N = num(c, "count", 16);
    const col = Math.sin(Math.PI * win(t, 0, 0.45));
    if (col > 0.03) out.push({ k: "line", x0: 0, y0: 0, x1: 0, y1: -18 * s * col, w0: 2.6 * s, w1: 1.2 * s, h: 0.55, h1: 0.95 });
    const rp = win(t, 0.05, 1);
    if (rp > 0 && rp < 1) {
      out.push({ k: "ring", x: 0, y: 0, r: 26 * s * ease.outCubic(rp), w: 0.9 * s, sy: 0.25, h: 0.7 * (1 - rp), a: 1 - rp * rp });
      out.push({ k: "ring", x: 0, y: 0, r: 14 * s * ease.outCubic(rp), w: 0.7 * s, sy: 0.25, h: 0.5 * (1 - rp), a: 1 - rp });
    }
    for (let i = 0; i < N; i++) {
      const side = i % 2 ? 1 : -1, a = -Math.PI / 2 + side * RR(c, 0.15, 0.95, i, 1);
      const sp = RR(c, 110, 190, i, 2) * s, tau = (t - R(c, i, 3) * 0.1) * 0.95;
      if (tau <= 0) continue;
      const p = fly(side * 2 * s, 0, Math.cos(a) * sp, Math.sin(a) * sp, 520 * s, tau, false);
      if (p.y > 0.5) continue;
      grain(c, out, { x: p.x, y: p.y, s: RR(c, 0.8, 1.5, i, 4) * s, h: 0.95 - 0.4 * tau, vx: p.vx, vy: p.vy, id: i }, c.el.grain === "drop" || c.el.grain === "bubble" ? "drop" : c.el.grain);
    }
  },
};

/** Debris thrown out, tumbling, bouncing on the floor and settling. */
export const shatter: Archetype = {
  id: "shatter", name: "Shatter", desc: "Something breaks: pieces fly out tumbling, bounce once on the floor, settle and fade.",
  loop: false, anchor: "center", tags: ["break", "death"],
  defaults: { size: 1, count: 12, floor: 18 },
  timeline: () => tl(["break", 0.08, 1, 70], ["fly", 0.4, 5, 50], ["settle", 0.52, 4, 90]),
  draw(c, out) {
    const s = S(c), t = c.t, N = num(c, "count", 12), floor = num(c, "floor", 18) * s;
    if (t < 0.1) flash(out, 0, 0, 7 * s, 1);
    for (let i = 0; i < N; i++) {
      const a = -Math.PI * RR(c, 0.05, 0.95, i, 1), sp = RR(c, 60, 150, i, 2) * s, tau = t * 1.1;
      let p = fly(0, 0, Math.cos(a) * sp, Math.sin(a) * sp, 420 * s, tau);
      if (p.y > floor) {
        // one bounce: reflect with loss, then rest
        const tb = (-(Math.sin(a) * sp) + Math.sqrt(Math.max(0, (Math.sin(a) * sp) ** 2 + 2 * 420 * s * floor))) / (420 * s);
        const hit = fly(0, 0, Math.cos(a) * sp, Math.sin(a) * sp, 420 * s, tb);
        p = fly(hit.x, floor, hit.vx * 0.35, -hit.vy * 0.3, 420 * s, tau - tb);
        if (p.y > floor) p = { ...p, y: floor, vx: 0, vy: 0 };
      }
      const fade = 1 - win(t, 0.6, 0.95);
      if (fade <= 0) continue;
      grain(c, out, { x: p.x, y: p.y, s: RR(c, 1, 2, i, 3) * s * (0.15 + 0.85 * fade), h: 0.75 - 0.3 * t, rot: tau * RR(c, -12, 12, i, 4), vx: p.vx, vy: p.vy, id: i, a: fade, m: "solid" },
        c.el.grain === "shard" || c.el.grain === "pixel" || c.el.grain === "leaf" ? c.el.grain : "chunk");
    }
  },
};

/** A glint: one star opens and closes, smaller ones twinkle around it. */
export const sparkle: Archetype = {
  id: "sparkle", name: "Sparkle", desc: "A star glint opens and closes while smaller stars twinkle around it — pickups, shine, level-up.",
  loop: false, anchor: "center", tags: ["pickup", "ui"],
  defaults: { size: 1, count: 6 },
  timeline: () => tl(["open", 0.25, 2, 50], ["shine", 0.35, 3, 70], ["close", 0.4, 3, 60]),
  draw(c, out) {
    const s = S(c), t = c.t;
    const k = env(t, 0.22, 0.55);
    if (k > 0.05) out.push({ k: "star", x: 0, y: 0, r: 13 * s * k, h: 1, rot: t * 0.6 });
    if (t > 0.1 && t < 0.6) out.push({ k: "ring", x: 0, y: 0, r: 10 * s * ease.outCubic(win(t, 0.1, 0.6)), w: 0.5, h: 0.8, a: 1 - win(t, 0.3, 0.6) });
    for (let i = 0; i < num(c, "count", 6); i++) {
      const a = R(c, i, 1) * TAU, d = RR(c, 8, 16, i, 2) * s, ti = R(c, i, 3) * 0.5, kk = env(win(t, ti, ti + 0.45), 0.3, 0.5);
      if (kk < 0.1) continue;
      out.push({ k: "star", x: Math.cos(a) * d, y: Math.sin(a) * d, r: 4.5 * s * kk, h: 0.9, rot: 0 });
    }
  },
};

/** Gun or wand muzzle: a directional cone, a star, smoke drifting off. */
export const muzzle: Archetype = {
  id: "muzzle", name: "Muzzle flash", desc: "A directional flash out of a barrel or wand tip: a jagged cone, a star, a curl of smoke.",
  loop: false, anchor: "hand", tags: ["shoot", "projectile"],
  defaults: { size: 1 },
  timeline: () => tl(["flash", 0.15, 1, 50], ["flare", 0.2, 2, 40], ["smoke", 0.65, 4, 70]),
  draw(c, out) {
    const s = S(c), t = c.t;
    if (t < 0.36) {
      const k = 1 - win(t, 0.12, 0.36), L = 16 * s * (0.6 + 0.4 * k);
      const pts = [0, -3 * s * k, L * 0.55, -5.5 * s * k, L, 0, L * 0.55, 5.5 * s * k, 0, 3 * s * k];
      out.push({ k: "poly", pts, h: 0.75 });
      out.push({ k: "poly", pts: [0, -1.6 * s * k, L * 0.7, 0, 0, 1.6 * s * k], h: 1 });
      out.push({ k: "star", x: 3 * s, y: 0, r: 8 * s * k, h: 1 });
    }
    for (let i = 0; i < 5; i++) {
      const tt = win(t, 0.15 + i * 0.04, 1);
      if (tt <= 0 || tt >= 1) continue;
      const x = (4 + i * 3.5) * s + 8 * s * tt, y = -6 * s * tt * RR(c, 0.6, 1.4, i, 1);
      out.push({ k: "disc", x, y, r: (1.6 + 3 * tt) * s, h: 0.5 - 0.3 * tt, m: "smoke", a: 1 - tt, fall: 0.2 });
    }
  },
};

/** A body breaks into grains that drift off (death, vanish, dissolve). */
export const disperse: Archetype = {
  id: "disperse", name: "Disperse", desc: "A body-sized column breaks into grains that drift up and away — death, vanish, dissolve.",
  loop: false, anchor: "ground", tags: ["death", "despawn"],
  defaults: { size: 1, count: 36 },
  timeline: () => tl(["crack", 0.15, 2, 70], ["drift", 0.55, 5, 60], ["gone", 0.3, 3, 80]),
  draw(c, out) {
    const s = S(c), t = c.t, N = num(c, "count", 36), H = 30 * s;
    const body = 1 - win(t, 0.05, 0.55);
    if (body > 0) out.push({ k: "disc", x: 0, y: -H * 0.5, r: 7 * s * body, sy: 2.1, h: 0.35 + 0.5 * (1 - body), a: body });
    for (let i = 0; i < N; i++) {
      const y0 = -H * R(c, i, 1), x0 = RR(c, -7, 7, i, 2) * s * Math.sin(Math.PI * (y0 / -H) * 0.9 + 0.2);
      const leave = 0.05 + 0.5 * (1 - y0 / -H) * 0.6 + R(c, i, 3) * 0.25, tt = win(t, leave, leave + 0.45);
      if (tt <= 0 || tt >= 1) continue;
      const dir = c.el.buoyancy < 0 ? 1 : -1;
      const x = x0 + RR(c, 4, 16, i, 4) * s * tt, y = y0 + dir * 14 * s * ease.inQuad(tt);
      grain(c, out, { x, y, s: s * (1 - tt * 0.6), h: 0.95 - 0.7 * tt, vx: 10, vy: dir * 20, id: i, rot: tt * 5 });
    }
  },
};

// ----------------------------------------------------------------- melee

/** Undo the x/y swap that reversing a flat [x, y, x, y] list causes. */
function pairs(p: number[]): number[] { const o: number[] = []; for (let i = 0; i < p.length; i += 2) o.push(p[i + 1], p[i]); return o; }

function slashArc(c: FrameCtx, out: Prim[], t: number, flipY: number, R0: number, s: number, cx = 0, from = -2.25, to = 0.95) {
  const a0 = from * flipY, a1 = to * flipY, head = ease.outExpo(Math.min(1, t / 0.42)), tail = ease.inQuad(win(t, 0.12, 0.92));
  if (tail >= 0.98 || head <= 0.01) return;
  const h0 = lerp(a0, a1, tail), h1 = lerp(a0, a1, head), th = 8 * s * (1 - tail * 0.7);
  const [lo, hi] = flipY > 0 ? [h0, h1] : [h1, h0];
  const pa = crescent(cx, 0, R0, lo, hi, th, 1, 20), pb = crescent(cx, 0, R0 + th * 0.18, lo, hi, th * 0.42, 1, 20);
  if (flipY < 0) { pa.reverse(); pb.reverse(); }
  out.push({ k: "poly", pts: flipY < 0 ? pairs(pa) : pa, h: 0.55 * (1 - tail * 0.6) + 0.1 });
  out.push({ k: "poly", pts: flipY < 0 ? pairs(pb) : pb, h: 1 - tail * 0.5 });
  // sparks thrown off the leading tip
  for (let i = 0; i < 4; i++) {
    const tt = win(t, 0.08 + i * 0.05, 0.6 + i * 0.05);
    if (tt <= 0 || tt >= 1) continue;
    const a = lerp(a0, a1, 0.5 + i * 0.12), tx = cx + Math.cos(a) * R0, ty = Math.sin(a) * R0, ta = a + flipY * Math.PI / 2;
    const d = 12 * s * ease.outCubic(tt);
    grain(c, out, { x: tx + Math.cos(ta) * d, y: ty + Math.sin(ta) * d + 6 * s * tt * tt, s: 0.8 * s, h: 1 - tt, vx: Math.cos(ta) * 100, vy: Math.sin(ta) * 100, id: i });
  }
}

export const slash: Archetype = {
  id: "slash", name: "Slash", desc: "A weapon arc: a crescent sweeps from over the shoulder down in front, white at its leading edge, throwing sparks off the tip.",
  loop: false, anchor: "center", tags: ["melee", "weapon"],
  defaults: { size: 1, radius: 20 },
  timeline: () => tl(["swing", 0.3, 3, 35], ["hold", 0.15, 1, 80], ["trail", 0.55, 4, 50]),
  draw(c, out) { slashArc(c, out, c.t, 1, num(c, "radius", 20) * S(c), S(c)); },
};

export const xslash: Archetype = {
  id: "xslash", name: "Cross slash", desc: "Two arcs, the second mirrored and a beat later, crossing in an X.",
  loop: false, anchor: "center", tags: ["melee", "combo"],
  defaults: { size: 1, radius: 19 },
  timeline: () => tl(["first", 0.25, 3, 35], ["second", 0.3, 3, 35], ["hold", 0.1, 1, 80], ["trail", 0.35, 3, 50]),
  draw(c, out) {
    const s = S(c), R0 = num(c, "radius", 19) * s * 1.5, A: Prim[] = [], B: Prim[] = [];
    slashArc(c, A, c.t * 1.35, 1, R0, s, -R0 * 0.7, -0.95, 0.95);
    if (c.t > 0.22) slashArc(c, B, (c.t - 0.22) * 1.35, 1, R0, s, -R0 * 0.7, -0.95, 0.95);
    out.push(...rotate(A, 0.62), ...rotate(B.map((p) => mirrorY(p)), -0.62));
  },
};

export const claw: Archetype = {
  id: "claw", name: "Claw", desc: "Three parallel rakes tear diagonally across, fast in, then thin out.",
  loop: false, anchor: "center", tags: ["melee", "beast"],
  defaults: { size: 1, marks: 3 },
  timeline: () => tl(["rake", 0.3, 3, 35], ["hold", 0.15, 1, 90], ["fade", 0.55, 3, 60]),
  draw(c, out) {
    const s = S(c), t = c.t, K = num(c, "marks", 3), L = 30 * s, dx = 0.62, dy = 0.78;
    for (let k = 0; k < K; k++) {
      const off = (k - (K - 1) / 2) * 6.5 * s, sx = -L * 0.5 * dx + off * dy - 2 * s * k, sy = -L * 0.5 * dy - off * dx;
      const g = ease.outExpo(win(t, k * 0.05, 0.3 + k * 0.05)), tl2 = ease.inQuad(win(t, 0.4, 0.95));
      if (g <= 0 || tl2 >= 1) continue;
      const x0 = sx + dx * L * tl2, y0 = sy + dy * L * tl2, x1 = sx + dx * L * g, y1 = sy + dy * L * g;
      out.push({ k: "line", x0, y0, x1, y1, w0: 0.5, w1: 2.3 * s * (1 - tl2 * 0.6), h: 0.45, h1: 1 - tl2 * 0.5 });
    }
  },
};

export const thrust: Archetype = {
  id: "thrust", name: "Thrust", desc: "A stab: a spear-line punches forward with speed lines and a star at the tip.",
  loop: false, anchor: "hand", tags: ["melee", "weapon"],
  defaults: { size: 1, reach: 36 },
  timeline: () => tl(["stab", 0.2, 2, 40], ["hold", 0.15, 1, 80], ["retract", 0.65, 4, 50]),
  draw(c, out) {
    const s = S(c), t = c.t, L = num(c, "reach", 36) * s, g = ease.outExpo(win(t, 0, 0.25)), back = ease.inQuad(win(t, 0.35, 0.9));
    if (back >= 1) return;
    const x1 = L * g, x0 = L * back * 0.9;
    out.push({ k: "line", x0, y0: 0, x1, y1: 0, w0: 0.6 * s, w1: 2.8 * s * (1 - back * 0.7), h: 0.5, h1: 1 });
    if (t < 0.45) out.push({ k: "star", x: x1, y: 0, r: 8 * s * (1 - win(t, 0.2, 0.45)), h: 1 });
    for (let i = 0; i < 5; i++) {
      const y = (i - 2) * 4 * s, len = RR(c, 8, 16, i, 1) * s, x = x1 - 6 * s - R(c, i, 2) * 14 * s - back * 10 * s;
      if (t > 0.7) continue;
      out.push({ k: "line", x0: x - len, y0: y, x1: x, y1: y, w0: 0.4, w1: 0.45, h: 0.6 * (1 - t) });
    }
  },
};
