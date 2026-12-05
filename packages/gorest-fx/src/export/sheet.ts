// Sprite sheets and engine metadata. The timeline's phases become frame tags
// and each frame keeps its own hold, so an engine can fire the hit on the
// "impact" tag and play the effect with the same rhythm as the preview.

import type { Rendered } from "../render.ts";
import type { RGB } from "../color.ts";
import { drawText } from "../font.ts";

export interface Sheet { w: number; h: number; rgba: Uint8ClampedArray; cols: number; rows: number }

export function packSheet(frames: Uint8ClampedArray[], fw: number, fh: number, cols?: number): Sheet {
  const n = frames.length, c = cols ?? Math.min(n, Math.ceil(Math.sqrt(n * (fh / Math.max(1, fw)))) || 1), r = Math.ceil(n / c);
  const W = c * fw, H = r * fh, rgba = new Uint8ClampedArray(W * H * 4);
  frames.forEach((f, i) => {
    const ox = (i % c) * fw, oy = Math.floor(i / c) * fh;
    for (let y = 0; y < fh; y++) rgba.set(f.subarray(y * fw * 4, (y + 1) * fw * 4), ((oy + y) * W + ox) * 4);
  });
  return { w: W, h: H, rgba, cols: c, rows: r };
}

/** Sprite-sheet JSON in Aseprite's "hash" layout, the de facto exchange format for frame atlases. */
export function asepriteJson(r: Rendered, image: string, sheet: Sheet, extra: Record<string, unknown> = {}) {
  const frames: Record<string, unknown> = {};
  r.frames.forEach((_, i) => {
    frames[`${r.id.replace("/", "_")}_${i}`] = {
      frame: { x: (i % sheet.cols) * r.w, y: Math.floor(i / sheet.cols) * r.h, w: r.w, h: r.h },
      rotated: false, trimmed: false,
      spriteSourceSize: { x: 0, y: 0, w: r.w, h: r.h }, sourceSize: { w: r.w, h: r.h },
      duration: r.durations[i],
    };
  });
  return {
    frames,
    meta: {
      app: "gorest-fx", version: "1", image, format: "RGBA8888", size: { w: sheet.w, h: sheet.h }, scale: "1",
      frameTags: [
        { name: r.id.split("/").pop(), from: 0, to: r.frames.length - 1, direction: "forward" },
        ...r.tags.map((t) => ({ name: t.name, from: t.from, to: t.to, direction: "forward" })),
      ],
      gorestFx: {
        id: r.id, name: r.name, style: r.style, element: r.element, loop: r.loop, frameSize: [r.w, r.h], pivot: r.pivot,
        columns: sheet.cols, durations: r.durations, totalMs: r.durations.reduce((a, b) => a + b, 0), phases: r.tags, ramps: r.ramps, ...extra,
      },
    },
  };
}

/** Godot 4 SpriteFrames resource with per-frame relative durations. */
export function godotTres(r: Rendered, imagePath: string, sheet: Sheet): string {
  const base = Math.min(...r.durations), fps = Math.round(1000 / base * 100) / 100, name = r.id.split("/").pop()!;
  const lines = [`[gd_resource type="SpriteFrames" load_steps=${r.frames.length + 2} format=3]`, "", `[ext_resource type="Texture2D" path="${imagePath}" id="1"]`, ""];
  r.frames.forEach((_, i) => {
    lines.push(`[sub_resource type="AtlasTexture" id="f${i}"]`, `atlas = ExtResource("1")`, `region = Rect2(${(i % sheet.cols) * r.w}, ${Math.floor(i / sheet.cols) * r.h}, ${r.w}, ${r.h})`, "");
  });
  const fr = r.frames.map((_, i) => `{\n"duration": ${(r.durations[i] / base).toFixed(3)},\n"texture": SubResource("f${i}")\n}`).join(", ");
  lines.push("[resource]", `animations = [{\n"frames": [${fr}],\n"loop": ${r.loop},\n"name": &"${name}",\n"speed": ${fps}\n}]`, "");
  return lines.join("\n");
}

/** Frame over a background, with the additive glow layer applied (what a game shows). */
export function composite(frame: Uint8ClampedArray, glow: Uint8ClampedArray | undefined, bg: RGB | null, w: number, h: number): Uint8ClampedArray {
  const out = new Uint8ClampedArray(w * h * 4);
  for (let k = 0; k < w * h; k++) {
    const i = k * 4, a = frame[i + 3] / 255;
    let r = bg ? bg[0] : 0, g = bg ? bg[1] : 0, b = bg ? bg[2] : 0, al = bg ? 1 : a;
    r = r * (1 - a) + frame[i] * a; g = g * (1 - a) + frame[i + 1] * a; b = b * (1 - a) + frame[i + 2] * a;
    if (!bg && a > 0) { r = frame[i]; g = frame[i + 1]; b = frame[i + 2]; }
    if (glow && glow[i + 3]) {
      const ga = glow[i + 3] / 255;
      r += glow[i] * ga; g += glow[i + 1] * ga; b += glow[i + 2] * ga;
      if (!bg) al = Math.max(al, ga);
    }
    out[i] = r; out[i + 1] = g; out[i + 2] = b; out[i + 3] = al * 255;
  }
  return out;
}

/** Nearest-neighbour upscale. */
export function upscale(src: Uint8ClampedArray, w: number, h: number, k: number): Uint8ClampedArray {
  if (k === 1) return src;
  const W = w * k, out = new Uint8ClampedArray(W * h * k * 4);
  for (let y = 0; y < h * k; y++) for (let x = 0; x < W; x++) {
    const s = (((y / k) | 0) * w + ((x / k) | 0)) * 4, d = (y * W + x) * 4;
    out[d] = src[s]; out[d + 1] = src[s + 1]; out[d + 2] = src[s + 2]; out[d + 3] = src[s + 3];
  }
  return out;
}

/** Preview frames: composited on the style's background, upscaled, with a floor line at the pivot. */
export function previewFrames(r: Rendered, zoom: number, opts: { floor?: boolean; bg?: RGB } = {}): { w: number; h: number; frames: Uint8ClampedArray[] } {
  const bg = opts.bg ?? r.bg;
  const frames = r.frames.map((f) => {
    const c = composite(f.rgba, f.glow, bg, r.w, r.h);
    if (opts.floor !== false) {
      const y = Math.min(r.h - 1, r.pivot[1]);
      for (let x = 0; x < r.w; x++) {
        const i = (y * r.w + x) * 4;
        if (f.rgba[i + 3]) continue;
        c[i] = Math.min(255, bg[0] + 14); c[i + 1] = Math.min(255, bg[1] + 14); c[i + 2] = Math.min(255, bg[2] + 18);
      }
    }
    return upscale(c, r.w, r.h, zoom);
  });
  return { w: r.w * zoom, h: r.h * zoom, frames };
}

/** Contact sheet: every frame in a row-wrapped grid with its index, phase and hold. */
export function contactSheet(r: Rendered, zoom = 3): { w: number; h: number; rgba: Uint8ClampedArray } {
  const pv = previewFrames(r, zoom), n = pv.frames.length, cols = Math.min(n, Math.max(1, Math.floor(1400 / (pv.w + 6)))), rows = Math.ceil(n / cols);
  const lab = 12, pad = 6, W = cols * (pv.w + pad) + pad, H = 18 + rows * (pv.h + lab + pad) + pad;
  const out = new Uint8ClampedArray(W * H * 4);
  for (let i = 0; i < W * H; i++) { out[i * 4] = 12; out[i * 4 + 1] = 12; out[i * 4 + 2] = 16; out[i * 4 + 3] = 255; }
  const total = r.durations.reduce((a, b) => a + b, 0);
  drawText(out, W, H, pad, 5, `${r.id.toUpperCase()}  ${r.style.toUpperCase()}  ${r.w}X${r.h}  ${n}F  ${total}MS  ${r.loop ? "LOOP" : "ONE-SHOT"}`, [210, 210, 220]);
  pv.frames.forEach((f, i) => {
    const cx = pad + (i % cols) * (pv.w + pad), cy = 18 + Math.floor(i / cols) * (pv.h + lab + pad);
    const tag = r.tags.find((t) => i >= t.from && i <= t.to)?.name ?? "";
    drawText(out, W, H, cx, cy + 2, `${i} ${tag.toUpperCase()} ${r.durations[i]}`, [140, 140, 160]);
    for (let y = 0; y < pv.h; y++) out.set(f.subarray(y * pv.w * 4, (y + 1) * pv.w * 4), ((cy + lab + y) * W + cx) * 4);
  });
  return { w: W, h: H, rgba: out };
}
