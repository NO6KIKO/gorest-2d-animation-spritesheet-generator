// Non-pixel styles. All read the same matter field as the pixel style, so an
// effect keeps its timing and silhouette in every look:
//   ascii  — glyph cells, stroke direction picks / | \ -
//   neon   — glowing tubes on the shapes' contours, additive bloom
//   paper  — stacked cut-paper layers, cast shadows, lit cut edges, fibre grain, boiling on twos
//   ink    — sumi brush: wash for smoke, dry-brush streaks, a vermilion hot core
//   cel    — anime FX: three flat bands and a dark contour

import { rasterize, MATS, type Field } from "../field.ts";
import { clamp, fbm2, hash, noise1 } from "../math.ts";
import { glyph } from "../font.ts";
import type { RGB } from "../color.ts";
import type { Style, StyleEnv, StyleOut } from "./common.ts";
import { blur, downsample, optNum, optStr } from "./common.ts";
import type { Box, Prim } from "../prims.ts";

const SS = 2; // supersampling factor for smooth styles

function rampsOf(env: StyleEnv, n: number): RGB[][] { return MATS.map((m) => env.ramp(m, n)); }
const bandOf = (f: Field, k: number, n: number) => (f.mat[k] < 0 ? -1 : Math.max(0, Math.min(n - 1, Math.floor(clamp(f.heat[k]) * n))));

// ---------------------------------------------------------------------------

const ASCII_RAMP = " .:-=+*#%@";

export const ascii: Style = {
  id: "ascii",
  name: "ASCII",
  desc: "Matter becomes glyph cells: density picks the character, strokes pick / | \\ - by direction, colour comes from the element ramp.",
  outRes: 2,
  margin: 3,
  bg: [10, 14, 12],
  pixelPerfect: true,
  render(prims, box, env): StyleOut {
    const s = Math.max(1, Math.round(env.scale)), f = rasterize(prims, box, s);
    const cw = 3 * s, ch = 4 * s, cols = Math.ceil(f.w / cw), rows = Math.ceil(f.h / ch);
    const gw = 2 * s * 3, gh = 2 * s * 4; // output px per cell (2 px per unit)
    const W = Math.round(f.w * 2), H = Math.round(f.h * 2), rgba = new Uint8ClampedArray(W * H * 4);
    const ramps = rampsOf(env, 6), mono = optStr(env.opts, "ink", "");
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      let cnt = 0, hs = 0, ops = 0, lines = 0, ax = 0, ay = 0, tot = 0;
      const mc = [0, 0, 0, 0];
      for (let j = r * ch; j < Math.min(f.h, (r + 1) * ch); j++) for (let i = c * cw; i < Math.min(f.w, (c + 1) * cw); i++) {
        tot++;
        const k = j * f.w + i;
        if (f.mat[k] < 0) continue;
        cnt++; hs += f.heat[k] * f.op[k]; ops += f.op[k]; mc[f.mat[k]]++;
        if (!Number.isNaN(f.ang[k])) { lines++; ax += Math.cos(2 * f.ang[k]); ay += Math.sin(2 * f.ang[k]); }
      }
      const cov = ops / Math.max(1, tot);
      if (cov < 0.12) continue;
      const heat = hs / Math.max(1e-6, ops), m = mc.indexOf(Math.max(...mc));
      const v = clamp(heat * 0.75 + cov * 0.35);
      let chr = ASCII_RAMP[Math.max(1, Math.min(ASCII_RAMP.length - 1, Math.floor(v * ASCII_RAMP.length)))];
      if (lines > cnt * 0.5 && cov < 0.7) {
        const a = Math.atan2(ay, ax) / 2; // doubled-angle mean = undirected stroke angle
        const q = ((Math.round(a / (Math.PI / 4)) % 4) + 4) % 4;
        chr = ["-", "\\", "|", "/"][q];
      }
      const col = mono ? ([0, 1, 2].map((i) => parseInt(mono.replace("#", "").slice(i * 2, i * 2 + 2), 16)) as RGB) : ramps[m][Math.min(5, Math.floor(clamp(heat) * 6))];
      const g = glyph(chr), px = c * gw, py = r * gh, u = s; // glyph pixel = s output px
      for (let y = 0; y < 7; y++) for (let x = 0; x < 5; x++) {
        if (!((g[y] >> (4 - x)) & 1)) continue;
        for (let dy = 0; dy < u; dy++) for (let dx = 0; dx < u; dx++) {
          const X = px + (x + 0.5) * u + dx, Y = py + (y + 0.5) * u + dy;
          if (X >= W || Y >= H) continue;
          const o = (Math.floor(Y) * W + Math.floor(X)) * 4;
          rgba[o] = col[0]; rgba[o + 1] = col[1]; rgba[o + 2] = col[2]; rgba[o + 3] = 255;
        }
      }
    }
    return { w: W, h: H, rgba };
  },
};

// ---------------------------------------------------------------------------

export const neon: Style = {
  id: "neon",
  name: "Neon",
  desc: "Contours become glowing tubes with a white-hot core line and wide additive bloom; interiors stay dark glass.",
  outRes: 2,
  margin: 8,
  bg: [8, 6, 16],
  pixelPerfect: false,
  render(prims, box, env): StyleOut {
    const hi = 2 * SS * env.scale, f = rasterize(prims, box, hi), { w, h } = f, N = w * h;
    const ramps = rampsOf(env, 6), nb = 3;
    const L = [new Float32Array(N), new Float32Array(N), new Float32Array(N)];
    const E = [new Float32Array(N), new Float32Array(N), new Float32Array(N)];
    const th = Math.max(2, Math.round(0.5 * hi));
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const k = j * w + i, m = f.mat[k];
      if (m < 0) continue;
      const b = bandOf(f, k, nb), op = f.op[k];
      // distance (in px, up to th) to the contour of this material, or to a band change
      let dEdge = 99, inner = false;
      for (let d = 1; d <= th && dEdge === 99; d++) for (const [dx, dy] of [[d, 0], [-d, 0], [0, d], [0, -d]]) {
        const x = i + dx, y = j + dy, nk = x < 0 || y < 0 || x >= w || y >= h ? -1 : y * w + x;
        if (nk < 0 || f.mat[nk] !== m) { dEdge = d; break; }
        if (bandOf(f, nk, nb) > b) { dEdge = d; inner = true; break; }
      }
      const tube = m === 1 ? ramps[1][4] : ramps[m][2 + Math.min(1, b)], fill = (m === 1 ? 0.03 : 0.05) * op;
      for (let c = 0; c < 3; c++) L[c][k] += (tube[c] / 255) * fill;
      if (dEdge === 99) continue;
      const wgt = (inner ? 0.55 : 1) * op * (m === 1 ? 0.75 : 1), core = dEdge === 1 && !inner && b > 0 ? 0.55 : 0;
      for (let c = 0; c < 3; c++) E[c][k] += ((tube[c] / 255) * (1 - core) + core) * wgt;
    }
    const gr = hi * (0.55 + 0.5 * optNum(env.opts, "glow", env.el.glow));
    const out = new Float32Array(N * 4);
    const G = E.map((e) => blur(e, w, h, gr, 2));
    for (let k = 0; k < N; k++) {
      let mx = 0;
      const rgb = [0, 0, 0];
      for (let c = 0; c < 3; c++) { const v = 1 - Math.exp(-(L[c][k] + E[c][k] * 2.2 + G[c][k] * 1.1) * 1.4); rgb[c] = v; mx = Math.max(mx, v); }
      if (mx < 0.02) continue;
      out[k * 4] = (rgb[0] / mx) * 255; out[k * 4 + 1] = (rgb[1] / mx) * 255; out[k * 4 + 2] = (rgb[2] / mx) * 255; out[k * 4 + 3] = mx;
    }
    return downsample(out, w, h, SS);
  },
};

// ---------------------------------------------------------------------------

export const paper: Style = {
  id: "paper",
  name: "Papercraft",
  desc: "Each heat band is a sheet of cut paper stacked on the last: ragged scissor edges that boil on twos, cast shadows down-right, lit cut edges, fibre grain; smoke is tissue paper.",
  outRes: 2,
  margin: 4,
  bg: [52, 70, 120],
  pixelPerfect: false,
  render(prims, box, env): StyleOut {
    const hi = 2 * SS * env.scale, boil = Math.floor(env.frame / 2);
    const f = rasterize(prims, box, hi, { warp: optNum(env.opts, "jag", 0.75), warpFreq: 0.45, warpSeed: env.seed * 13 + boil * 7 });
    const { w, h } = f, N = w * h, nb = 3, ramps = rampsOf(env, 5);
    const H = new Int8Array(N);
    for (let k = 0; k < N; k++) H[k] = f.mat[k] < 0 || f.op[k] < 0.25 ? 0 : bandOf(f, k, nb) + 1;
    const sd = Math.max(1, Math.round(0.9 * hi)), ed = Math.max(1, Math.round(0.35 * hi));
    const at = (i: number, j: number) => (i < 0 || j < 0 || i >= w || j >= h ? 0 : H[j * w + i]);
    const out = new Float32Array(N * 4);
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const k = j * w + i, hp = H[k], hs = at(i - sd, j - sd);
      if (hp === 0) {
        if (hs > 0) { out[k * 4 + 3] = 0.38; } // cast shadow on whatever is behind
        continue;
      }
      const m = f.mat[k], col = ramps[m][hp];
      let r = col[0], g = col[1], b = col[2];
      if (hs > hp) { r *= 0.7; g *= 0.7; b *= 0.74; } // shadow of the sheet above
      if (at(i - ed, j - ed) < hp) { r += (255 - r) * 0.32; g += (255 - g) * 0.32; b += (255 - b) * 0.3; } // lit cut edge
      else if (at(i + ed, j + ed) < hp) { r *= 0.82; g *= 0.82; b *= 0.85; } // edge turning away
      const grain = 0.93 + 0.1 * fbm2(i * 0.18, j * 0.18, 5, 3) + 0.05 * (hash(i, j, 3) - 0.5);
      out[k * 4] = clamp(r * grain, 0, 255); out[k * 4 + 1] = clamp(g * grain, 0, 255); out[k * 4 + 2] = clamp(b * grain, 0, 255);
      out[k * 4 + 3] = m === 1 ? 0.82 : 1;
    }
    return downsample(out, w, h, SS);
  },
};

// ---------------------------------------------------------------------------

export const ink: Style = {
  id: "ink",
  name: "Ink",
  desc: "Sumi brush on rice paper: smoke is a pale wash with a wet edge, bodies are solid ink with dry-brush gaps along the stroke, the hottest core is vermilion.",
  outRes: 2,
  margin: 4,
  bg: [238, 229, 208],
  pixelPerfect: false,
  render(prims, box, env): StyleOut {
    const hi = 2 * SS * env.scale, boil = Math.floor(env.frame / 2);
    const f = rasterize(prims, box, hi, { warp: optNum(env.opts, "jag", 0.9), warpFreq: 0.6, warpSeed: env.seed * 5 + boil * 11 });
    const { w, h } = f, N = w * h, out = new Float32Array(N * 4);
    const inkC: RGB = [22, 19, 16], red: RGB = [196, 52, 32];
    const useRed = optStr(env.opts, "accent", "on") !== "off";
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const k = j * w + i, m = f.mat[k];
      if (m < 0) continue;
      const hv = clamp(f.heat[k]), op = f.op[k];
      let a: number, col = inkC;
      if (m === 1 || hv < 0.3) {
        // wash, darker at the wet edge
        let edge = false;
        for (const [dx, dy] of [[2, 0], [-2, 0], [0, 2], [0, -2]]) { const x = i + dx, y = j + dy; if (x < 0 || y < 0 || x >= w || y >= h || f.mat[y * w + x] !== m) edge = true; }
        a = (0.22 + 0.22 * fbm2(i * 0.08, j * 0.08, 9, 3)) * op + (edge ? 0.25 : 0);
      } else {
        a = op;
        const ang = f.ang[k];
        const across = Number.isNaN(ang) ? fbm2(i * 0.3, j * 0.07, 4, 2) : noise1((-(i) * Math.sin(ang) + j * Math.cos(ang)) * 0.55, 21);
        if (hv < 0.8 && across > 0.7) a *= 0.15; // dry-brush gap
        if (useRed && hv > 0.86 && (m === 0 || m === 3)) col = red;
      }
      out[k * 4] = col[0]; out[k * 4 + 1] = col[1]; out[k * 4 + 2] = col[2]; out[k * 4 + 3] = clamp(a);
    }
    return downsample(out, w, h, SS);
  },
};

// ---------------------------------------------------------------------------

export const cel: Style = {
  id: "cel",
  name: "Cel (anime FX)",
  desc: "Three flat bands per material with a hard white-hot centre and a thick dark contour, like hand-drawn anime effects.",
  outRes: 2,
  margin: 4,
  bg: [38, 48, 74],
  pixelPerfect: false,
  render(prims, box, env): StyleOut {
    const hi = 2 * SS * env.scale, f = rasterize(prims, box, hi), { w, h } = f, N = w * h, out = new Float32Array(N * 4);
    const ramps = rampsOf(env, 6), nb = 3, ow = Math.max(1, Math.round(0.6 * hi));
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const k = j * w + i, m = f.mat[k];
      if (m >= 0 && f.op[k] >= 0.35) {
        const b = bandOf(f, k, nb), col = ramps[m][m === 1 ? 2 + b : 3 + b - (b === 2 ? 0 : 0)];
        out[k * 4] = col[0]; out[k * 4 + 1] = col[1]; out[k * 4 + 2] = col[2]; out[k * 4 + 3] = 1;
        continue;
      }
      // contour: any opaque matter within ow px
      let near = -1;
      for (let dy = -ow; dy <= ow && near < 0; dy++) for (let dx = -ow; dx <= ow; dx++) {
        if (dx * dx + dy * dy > ow * ow) continue;
        const x = i + dx, y = j + dy;
        if (x < 0 || y < 0 || x >= w || y >= h) continue;
        const nk = y * w + x;
        if (f.mat[nk] >= 0 && f.op[nk] >= 0.35) { near = f.mat[nk]; break; }
      }
      if (near < 0) continue;
      const c = ramps[near][0];
      out[k * 4] = c[0] * 0.3 + 8; out[k * 4 + 1] = c[1] * 0.3 + 6; out[k * 4 + 2] = c[2] * 0.3 + 14; out[k * 4 + 3] = 1;
    }
    return downsample(out, w, h, SS);
  },
};

export type { Box, Prim };
