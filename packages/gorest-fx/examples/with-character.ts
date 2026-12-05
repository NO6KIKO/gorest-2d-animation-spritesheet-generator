// Put an effect next to a character sprite, twice: with the element's own ramp
// and snapped to the sprite's palette. Writes a side-by-side GIF.
//
//   node packages/gorest-fx/examples/with-character.ts <sprite.png> <effect-id> <out.gif>
//        [--pixel 8]   the sprite's upscale factor (8 = each art pixel is 8x8)
//        [--scale 2]   effect scale (2 suits a 64 px tall character)
//        [--dx 40]     where the effect's anchor sits, px right of the character's feet
//        [--dy 0]      ... and px up from the floor
//        [--style pixel] [--zoom 3]

import { readFileSync, writeFileSync } from "node:fs";
import { inflateSync } from "node:zlib";
import { decodePng } from "../src/export/png.ts";
import { encodeGif } from "../src/export/gif.ts";
import { composite, upscale } from "../src/export/sheet.ts";
import { extractPalette, rgbToHex, type RGB } from "../src/color.ts";
import { findRecipes } from "../src/catalog.ts";
import { renderRecipe, type Rendered } from "../src/render.ts";
import { drawText } from "../src/font.ts";

const [spritePath, id, outPath] = process.argv.slice(2);
const flag = (k: string, d: number) => { const i = process.argv.indexOf("--" + k); return i > 0 ? Number(process.argv[i + 1]) : d; };
const sflag = (k: string, d: string) => { const i = process.argv.indexOf("--" + k); return i > 0 ? process.argv[i + 1] : d; };
if (!spritePath || !id || !outPath) { console.error("usage: with-character.ts <sprite.png> <effect-id> <out.gif>"); process.exit(1); }

const img = decodePng(new Uint8Array(readFileSync(spritePath)), (b) => new Uint8Array(inflateSync(b)));
const px = flag("pixel", 1), sw = Math.floor(img.w / px), sh = Math.floor(img.h / px);
const sprite = new Uint8ClampedArray(sw * sh * 4);
for (let y = 0; y < sh; y++) for (let x = 0; x < sw; x++) {
  const s = ((y * px + (px >> 1)) * img.w + x * px + (px >> 1)) * 4, d = (y * sw + x) * 4;
  sprite.set(img.rgba.subarray(s, s + 4), d);
}
let foot = sh - 1; // lowest opaque row = feet
for (let y = sh - 1; y >= 0; y--) { let any = false; for (let x = 0; x < sw; x++) if (sprite[(y * sw + x) * 4 + 3] > 127) any = true; if (any) { foot = y; break; } }
const palette = extractPalette(sprite);
const rec = findRecipes(id)[0];
if (!rec) throw new Error(`no effect ${id}`);
const style = sflag("style", "pixel"), scale = flag("scale", 2), dx = flag("dx", 40), dy = flag("dy", 0), zoom = flag("zoom", 3);
const A = renderRecipe(rec, { style, scale }), B = renderRecipe(rec, { style, scale, match: palette });

// one panel: floor, character, effect
const PW = 2 + Math.round(sw * 0.5) + dx + (A.w - A.pivot[0]) + 4, top = Math.max(foot + 1, A.pivot[1] + dy) + 4, PH = top + 16, bg: RGB = A.bg;
function panel(r: Rendered, i: number, label: string): Uint8ClampedArray {
  const p = new Uint8ClampedArray(PW * PH * 4);
  for (let k = 0; k < PW * PH; k++) { p[k * 4] = bg[0]; p[k * 4 + 1] = bg[1]; p[k * 4 + 2] = bg[2]; p[k * 4 + 3] = 255; }
  const floor = top - 4;
  for (let y = floor; y < PH; y++) for (let x = 0; x < PW; x++) { const k = (y * PW + x) * 4; p[k] = bg[0] + 10; p[k + 1] = bg[1] + 10; p[k + 2] = bg[2] + 14; }
  const blit = (src: Uint8ClampedArray, w: number, h: number, ox: number, oy: number, add?: Uint8ClampedArray) => {
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const X = ox + x, Y = oy + y;
      if (X < 0 || Y < 0 || X >= PW || Y >= PH) continue;
      const s = (y * w + x) * 4, d = (Y * PW + X) * 4, a = src[s + 3] / 255;
      for (let c = 0; c < 3; c++) p[d + c] = p[d + c] * (1 - a) + src[s + c] * a;
      if (add && add[s + 3]) for (let c = 0; c < 3; c++) p[d + c] = Math.min(255, p[d + c] + add[s + c] * (add[s + 3] / 255));
    }
  };
  blit(sprite, sw, sh, 2, floor - foot - 1);
  const f = r.frames[i];
  blit(f.rgba, r.w, r.h, 2 + Math.round(sw * 0.5) + dx - r.pivot[0], floor - dy - r.pivot[1], f.glow);
  drawText(p, PW, PH, 2, 2, label, [200, 200, 210]);
  return p;
}
const W = (PW * 2 + 4) * zoom, H = (PH + 10) * zoom, frames: { rgba: Uint8ClampedArray; ms: number }[] = [];
for (let i = 0; i < A.frames.length; i++) {
  const a = upscale(panel(A, i, "ELEMENT RAMP"), PW, PH, zoom), b = upscale(panel(B, i, "MATCHED TO SPRITE"), PW, PH, zoom);
  const out = new Uint8ClampedArray(W * H * 4);
  for (let k = 0; k < W * H; k++) out[k * 4 + 3] = 255;
  for (let y = 0; y < PH * zoom; y++) {
    out.set(a.subarray(y * PW * zoom * 4, (y + 1) * PW * zoom * 4), (y * W) * 4);
    out.set(b.subarray(y * PW * zoom * 4, (y + 1) * PW * zoom * 4), (y * W + (PW + 4) * zoom) * 4);
  }
  // palette swatches under each panel
  const sw2 = 6 * zoom;
  [A, B].forEach((r, pi) => r.ramps.core.forEach((hex, k) => {
    const c = [1, 3, 5].map((o) => parseInt(hex.slice(o, o + 2), 16));
    for (let y = PH * zoom + 2; y < PH * zoom + 2 + sw2; y++) for (let x = 0; x < sw2; x++) {
      const o = (y * W + pi * (PW + 4) * zoom + 4 + k * (sw2 + 2) + x) * 4;
      out[o] = c[0]; out[o + 1] = c[1]; out[o + 2] = c[2];
    }
  }));
  frames.push({ rgba: out, ms: A.durations[i] });
}
// hold the last frame a moment so the loop reads
frames[frames.length - 1].ms += 400;
writeFileSync(outPath, encodeGif(W, H, frames));
console.log(`${rec.id}: sprite ${sw}x${sh}, palette ${palette.map(rgbToHex).join(" ")} -> ${outPath}`);
void composite;
