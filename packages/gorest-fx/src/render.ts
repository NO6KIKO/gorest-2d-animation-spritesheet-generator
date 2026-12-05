// Recipe → frames. Resolve the archetype, element and palette, walk the
// timeline's frame budget, collect each frame's primitives, fit one shared
// canvas around all of them, and hand the frames to a style.

import { ARCHETYPES } from "./archetypes/index.ts";
import { ELEMENTS, type Element } from "./elements.ts";
import { makeRamp, matchRamp, resampleRamp, hexToRgb, rgbToHex, type RGB } from "./color.ts";
import { unionBox } from "./field.ts";
import { STYLES } from "./styles/index.ts";
import type { StyleOut } from "./styles/common.ts";
import type { Mat, Prim } from "./prims.ts";
import type { Archetype, FrameCtx, Params, Phase, Recipe } from "./types.ts";

export interface RenderOptions {
  style?: string;
  /** Pixel density: 1 = effects sized for a 32 px character; 0.5 for 16 px games, 2 for 64 px. */
  scale?: number;
  seed?: number;
  /** Override the main (core) ramp with your own colours, any count, dark → bright. */
  palette?: string[];
  /** A character's palette to snap the effect's ramps to. */
  match?: RGB[];
  /** Swap the element (e.g. render a fire recipe as ice). */
  element?: string;
  /** Extra archetype parameters. */
  params?: Params;
  /** Style options (colors, dither, outline, glow, palette1, jag, accent, ink). */
  styleOpts?: Params;
  /** Flip horizontally (effects face right by default). */
  flip?: boolean;
}

export interface FrameTime { t: number; phase: string; u: number; ms: number }
export interface Tag { name: string; from: number; to: number }

export interface Rendered {
  id: string;
  name: string;
  style: string;
  element: string;
  loop: boolean;
  w: number;
  h: number;
  /** Anchor point inside each frame (feet / impact point), in output pixels. */
  pivot: [number, number];
  frames: StyleOut[];
  durations: number[];
  /** One tag per timeline phase (e.g. charge / impact / burst / fade). */
  tags: Tag[];
  ramps: Record<Mat, string[]>;
  bg: RGB;
  pixelPerfect: boolean;
}

export function getArchetype(id: string): Archetype {
  const a = ARCHETYPES[id];
  if (!a) throw new Error(`unknown archetype "${id}" (have: ${Object.keys(ARCHETYPES).join(", ")})`);
  return a;
}
export function getElement(id: string): Element {
  const e = ELEMENTS[id];
  if (!e) throw new Error(`unknown element "${id}" (have: ${Object.keys(ELEMENTS).join(", ")})`);
  return e;
}

export function timelineOf(recipe: Recipe, params: Params): Phase[] {
  return recipe.timeline ?? getArchetype(recipe.archetype).timeline(params);
}

/** Walk a timeline's frame budget: each frame's normalised time, phase, and hold. */
export function frameTimes(phases: Phase[], loop: boolean): FrameTime[] {
  const total = phases.reduce((s, p) => s + p.span, 0) || 1, out: FrameTime[] = [];
  let start = 0;
  for (const ph of phases) {
    const span = ph.span / total;
    for (let j = 0; j < ph.frames; j++) {
      const u = loop ? j / ph.frames : (j + 0.5) / ph.frames;
      out.push({ t: start + span * u, phase: ph.name, u, ms: ph.ms });
    }
    start += span;
  }
  return out;
}

function tagsOf(times: FrameTime[]): Tag[] {
  const tags: Tag[] = [];
  times.forEach((f, i) => {
    const last = tags[tags.length - 1];
    if (last && last.name === f.phase) last.to = i; else tags.push({ name: f.phase, from: i, to: i });
  });
  return tags;
}

/** All primitives of one frame of a recipe (main archetype + layers). */
export function framePrims(recipe: Recipe, ft: FrameTime, i: number, n: number, seed: number, opts: RenderOptions = {}): Prim[] {
  const arch = getArchetype(recipe.archetype), el = getElement(opts.element ?? recipe.element);
  const params: Params = { ...arch.defaults, ...(recipe.params ?? {}), ...(opts.params ?? {}) };
  const out: Prim[] = [];
  const c: FrameCtx = { t: ft.t, i, n, phase: ft.phase, u: ft.u, seed, el, p: params, loop: arch.loop };
  arch.draw(c, out);
  for (const [li, L] of (recipe.layers ?? []).entries()) {
    const la = getArchetype(L.archetype), lel = L.element ? getElement(L.element) : el;
    const from = L.from ?? 0, to = L.to ?? 1;
    let lt = (ft.t - from) / Math.max(1e-6, to - from);
    // A looping layer repeats inside its window; in a one-shot recipe it still stops at `to`.
    if (!arch.loop && (lt < 0 || lt > 1)) continue;
    if (la.loop) lt = ((lt % 1) + 1) % 1; else if (lt < 0 || lt > 1) continue;
    const lc: FrameCtx = { t: lt, i, n, phase: ft.phase, u: ft.u, seed: seed * 7 + li + 1, el: lel, p: { ...la.defaults, ...(L.params ?? {}) }, loop: la.loop };
    const sub: Prim[] = [];
    la.draw(lc, sub);
    for (const p of sub) out.push(shift(p, L.dx ?? 0, L.dy ?? 0));
  }
  return opts.flip ? out.map(mirror) : out;
}

function shift(p: Prim, dx: number, dy: number): Prim {
  if (!dx && !dy) return p;
  switch (p.k) {
    case "line": return { ...p, x0: p.x0 + dx, y0: p.y0 + dy, x1: p.x1 + dx, y1: p.y1 + dy };
    case "poly": return { ...p, pts: p.pts.map((v, i) => v + (i % 2 ? dy : dx)) };
    default: return { ...p, x: p.x + dx, y: p.y + dy };
  }
}
function mirror(p: Prim): Prim {
  switch (p.k) {
    case "line": return { ...p, x0: -p.x0, x1: -p.x1 };
    case "poly": return { ...p, pts: p.pts.map((v, i) => (i % 2 ? v : -v)) };
    case "ring": return p.a0 !== undefined && p.a1 !== undefined ? { ...p, x: -p.x, a0: Math.PI - p.a1, a1: Math.PI - p.a0 } : { ...p, x: -p.x };
    case "star": return { ...p, x: -p.x, rot: -(p.rot ?? 0) };
    default: return { ...p, x: -p.x };
  }
}

export function rampFn(el: Element, opts: RenderOptions) {
  const cache = new Map<string, RGB[]>();
  return (m: Mat, n: number): RGB[] => {
    const key = m + n;
    let r = cache.get(key);
    if (r) return r;
    r = m === "core" && opts.palette?.length ? resampleRamp(opts.palette.map(hexToRgb), n) : makeRamp(el[m], n);
    if (opts.match?.length) r = matchRamp(r, opts.match);
    cache.set(key, r);
    return r;
  };
}

export function renderRecipe(recipe: Recipe, opts: RenderOptions = {}): Rendered {
  const style = STYLES[opts.style ?? "pixel"];
  if (!style) throw new Error(`unknown style "${opts.style}" (have: ${Object.keys(STYLES).join(", ")})`);
  const arch = getArchetype(recipe.archetype), el = getElement(opts.element ?? recipe.element);
  const params: Params = { ...arch.defaults, ...(recipe.params ?? {}), ...(opts.params ?? {}) };
  const seed = opts.seed ?? 1, scale = opts.scale ?? 1;
  const times = frameTimes(timelineOf(recipe, params), arch.loop);
  const prims = times.map((ft, i) => framePrims(recipe, ft, i, times.length, seed, opts));
  const box = unionBox(prims, style.margin);
  const ramp = rampFn(el, opts);
  const frames = prims.map((ps, i) => style.render(ps, box, { scale, ramp, seed, frame: i, el, opts: opts.styleOpts ?? {} }));
  const k = style.outRes * scale;
  const ramps = { core: ramp("core", 6).map(rgbToHex), smoke: ramp("smoke", 6).map(rgbToHex), solid: ramp("solid", 6).map(rgbToHex), accent: ramp("accent", 6).map(rgbToHex) };
  return {
    id: recipe.id, name: recipe.name, style: style.id, element: el.id, loop: arch.loop,
    w: frames[0].w, h: frames[0].h, pivot: [Math.round(-box.x0 * k), Math.round(-box.y0 * k)],
    frames, durations: times.map((f) => f.ms), tags: tagsOf(times), ramps, bg: style.bg, pixelPerfect: style.pixelPerfect,
  };
}
