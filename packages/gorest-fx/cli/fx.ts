#!/usr/bin/env node
// gorest-fx command line. Runs on Node 22+ with no install (type stripping):
//
//   node packages/gorest-fx/cli/fx.ts list [words]
//   node packages/gorest-fx/cli/fx.ts render <id|glob|all> [--style pixel] [--scale 1] [--seed 1]
//        [--element ice] [--palette "#123,#456,..."] [--match sprite.png] [--flip]
//        [--opts '{"colors":5}'] [--params '{"size":1.4}'] [--out fx-out] [--zoom 3]
//   node packages/gorest-fx/cli/fx.ts recipe <file.json> [same options]      render your own recipe
//   node packages/gorest-fx/cli/fx.ts styles <id> [--styles pixel,paper,...]  one effect in every style (GIF)
//   node packages/gorest-fx/cli/fx.ts check <id|glob|all>                    lint the frames
//   node packages/gorest-fx/cli/fx.ts gallery [glob] [--style pixel]          montage GIF + contact PNG
//   node packages/gorest-fx/cli/fx.ts view [--port 4173]                     browse every effect in the browser

import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join, dirname, resolve } from "node:path";
import { deflateSync, inflateSync } from "node:zlib";
import { CATALOG, findRecipes } from "../src/catalog.ts";
import { renderRecipe, type RenderOptions, type Rendered } from "../src/render.ts";
import { encodePng, decodePng } from "../src/export/png.ts";
import { encodeGif } from "../src/export/gif.ts";
import { packSheet, asepriteJson, godotTres, contactSheet, previewFrames, upscale } from "../src/export/sheet.ts";
import { extractPalette } from "../src/color.ts";
import { STYLES, STYLE_IDS } from "../src/styles/index.ts";
import { checkRendered, checkSeam } from "../src/check.ts";
import { drawText } from "../src/font.ts";
import type { Recipe } from "../src/types.ts";

const argv = process.argv.slice(2), cmd = argv[0] ?? "help";
const flags: Record<string, string | boolean> = {}, pos: string[] = [];
for (let i = 1; i < argv.length; i++) {
  const a = argv[i];
  if (a.startsWith("--")) { const k = a.slice(2), v = argv[i + 1]; if (v === undefined || v.startsWith("--")) flags[k] = true; else { flags[k] = v; i++; } }
  else pos.push(a);
}
const f = (k: string, d = "") => (typeof flags[k] === "string" ? (flags[k] as string) : d);
const deflate = (b: Uint8Array) => new Uint8Array(deflateSync(b, { level: 9 }));
const inflate = (b: Uint8Array) => new Uint8Array(inflateSync(b));
const save = (p: string, data: Uint8Array | string) => { mkdirSync(dirname(p), { recursive: true }); writeFileSync(p, data); };
const png = (w: number, h: number, rgba: Uint8ClampedArray) => encodePng(w, h, rgba, deflate);

function options(): RenderOptions {
  const o: RenderOptions = { style: f("style", "pixel"), scale: Number(f("scale", "1")), seed: Number(f("seed", "1")), flip: flags.flip === true };
  if (f("element")) o.element = f("element");
  if (f("palette")) o.palette = f("palette").split(/[ ,]+/).filter(Boolean);
  if (f("match")) { const img = decodePng(new Uint8Array(readFileSync(f("match"))), inflate); o.match = extractPalette(img.rgba); }
  if (f("opts")) o.styleOpts = JSON.parse(f("opts"));
  if (f("params")) o.params = JSON.parse(f("params"));
  return o;
}

function exportOne(r: Rendered, dir: string, zoom: number) {
  const name = r.id.split("/").pop()!, sheet = packSheet(r.frames.map((x) => x.rgba), r.w, r.h);
  save(join(dir, `${name}.png`), png(sheet.w, sheet.h, sheet.rgba));
  const glow = r.frames.some((x) => x.glow) ? packSheet(r.frames.map((x) => x.glow ?? new Uint8ClampedArray(r.w * r.h * 4)), r.w, r.h, sheet.cols) : null;
  if (glow) save(join(dir, `${name}_glow.png`), png(glow.w, glow.h, glow.rgba));
  save(join(dir, `${name}.json`), JSON.stringify(asepriteJson(r, `${name}.png`, sheet, glow ? { glowImage: `${name}_glow.png`, glowBlend: "add" } : {}), null, 1));
  save(join(dir, `${name}.tres`), godotTres(r, `res://${name}.png`, sheet));
  const pv = previewFrames(r, zoom);
  save(join(dir, `${name}.gif`), encodeGif(pv.w, pv.h, pv.frames.map((rgba, i) => ({ rgba, ms: r.durations[i] }))));
  const cs = contactSheet(r, Math.max(2, zoom - 1));
  save(join(dir, `contact.png`), png(cs.w, cs.h, cs.rgba));
  return { sheet, glow: !!glow };
}

function pick(): Recipe[] {
  const q = pos[0] ?? "all";
  const lim = f("limit") ? Number(f("limit")) : Infinity;
  const list = q === "all" ? CATALOG : q.split(",").flatMap((part) => findRecipes(part).slice(0, lim));
  if (!list.length) { console.error(`no recipe matches "${q}". Try: node packages/gorest-fx/cli/fx.ts list`); process.exit(1); }
  return list;
}

const out = resolve(f("out", "fx-out")), zoom = Number(f("zoom", "3"));

switch (cmd) {
  case "list": {
    const words = pos.map((w) => w.toLowerCase());
    const hits = CATALOG.filter((r) => words.every((w) => `${r.id} ${r.name} ${r.desc ?? ""} ${(r.tags ?? []).join(" ")}`.toLowerCase().includes(w)));
    for (const r of hits) console.log(`${r.id.padEnd(30)} ${r.name.padEnd(26)} ${r.archetype}/${r.element}`);
    console.log(`\n${hits.length} of ${CATALOG.length} effects · styles: ${STYLE_IDS.join(", ")}`);
    break;
  }
  case "render":
  case "recipe": {
    const list = cmd === "recipe" ? [JSON.parse(readFileSync(pos[0], "utf8")) as Recipe] : pick(), o = options();
    for (const rec of list) {
      const r = renderRecipe(rec, o), dir = join(out, rec.id, o.style!);
      const e = exportOne(r, dir, zoom), issues = checkRendered(r);
      console.log(`${rec.id.padEnd(30)} ${o.style} ${r.w}x${r.h} ${r.frames.length}f ${r.durations.reduce((a, b) => a + b, 0)}ms sheet ${e.sheet.w}x${e.sheet.h}${e.glow ? " +glow" : ""}${issues.length ? "  ! " + issues.join("; ") : ""}  -> ${dir}`);
    }
    break;
  }
  case "check": {
    let bad = 0;
    for (const rec of pick()) for (const style of (f("styles", "pixel")).split(",")) {
      const r = renderRecipe(rec, { ...options(), style }), issues = checkRendered(r), seam = checkSeam(rec);
      if (seam) issues.push(seam);
      if (issues.length) { bad++; console.log(`${rec.id} [${style}]: ${issues.join("; ")}`); }
    }
    console.log(bad ? `\n${bad} with issues` : "all clean");
    process.exitCode = bad ? 1 : 0;
    break;
  }
  case "styles": {
    const rec = pick()[0], styles = f("styles", STYLE_IDS.join(",")).split(","), o = options();
    const rs = styles.map((s) => renderRecipe(rec, { ...o, style: s }));
    // normalise every style to the same on-screen size: zoom each to the tallest
    const tgtH = Math.max(...rs.map((r) => r.h * (STYLES[r.style].outRes === 1 ? 2 : 1))) * zoom / 1.5;
    const tiles = rs.map((r) => { const z = Math.max(1, Math.round(tgtH / r.h)); return { r, pv: previewFrames(r, z) }; });
    const W = tiles.reduce((s, t) => s + t.pv.w + 8, 8), H = Math.max(...tiles.map((t) => t.pv.h)) + 26;
    const n = Math.max(...rs.map((r) => r.frames.length));
    // play every tile on a common clock so each keeps its own holds
    const total = Math.max(...rs.map((r) => r.durations.reduce((a, b) => a + b, 0))), step = 40, frames: { rgba: Uint8ClampedArray; ms: number }[] = [];
    for (let tms = 0; tms < total; tms += step) {
      const img = new Uint8ClampedArray(W * H * 4);
      for (let i = 0; i < W * H; i++) { img[i * 4] = 16; img[i * 4 + 1] = 16; img[i * 4 + 2] = 20; img[i * 4 + 3] = 255; }
      let x = 8;
      for (const t of tiles) {
        let acc = 0, fi = 0;
        const loopT = t.r.loop ? tms % t.r.durations.reduce((a, b) => a + b, 0) : tms;
        for (fi = 0; fi < t.r.durations.length - 1; fi++) { if (acc + t.r.durations[fi] > loopT) break; acc += t.r.durations[fi]; }
        const fr = t.pv.frames[fi], oy = 22 + (H - 22 - t.pv.h);
        for (let y = 0; y < t.pv.h; y++) img.set(fr.subarray(y * t.pv.w * 4, (y + 1) * t.pv.w * 4), ((oy + y - 4) * W + x) * 4);
        drawText(img, W, H, x, 6, STYLES[t.r.style].name.toUpperCase(), [200, 200, 210]);
        x += t.pv.w + 8;
      }
      frames.push({ rgba: img, ms: step });
    }
    void n;
    const p = join(out, "styles", `${rec.id.replace("/", "_")}.gif`);
    save(p, encodeGif(W, H, frames));
    console.log(`${rec.id} in ${styles.length} styles -> ${p}`);
    break;
  }
  case "gallery": {
    const list = pick(), o = options(), cell = Number(f("cell", "96")), cols = Number(f("cols", "8"));
    const rs = list.map((rec) => renderRecipe(rec, o));
    const rows = Math.ceil(rs.length / cols), lab = 10, W = cols * cell, H = rows * (cell + lab);
    const total = Number(f("ms", "1600")), step = 50, frames: { rgba: Uint8ClampedArray; ms: number }[] = [];
    const bg = STYLES[o.style!].bg;
    for (let tms = 0; tms < total; tms += step) {
      const img = new Uint8ClampedArray(W * H * 4);
      for (let i = 0; i < W * H; i++) { img[i * 4] = bg[0]; img[i * 4 + 1] = bg[1]; img[i * 4 + 2] = bg[2]; img[i * 4 + 3] = 255; }
      rs.forEach((r, k) => {
        const len = r.durations.reduce((a, b) => a + b, 0), lt = r.loop ? tms % len : tms % (len + 300);
        let acc = 0, fi = 0;
        for (fi = 0; fi < r.durations.length; fi++) { if (acc + r.durations[fi] > lt) break; acc += r.durations[fi]; }
        const cx = (k % cols) * cell, cy = Math.floor(k / cols) * (cell + lab);
        drawText(img, W, H, cx + 2, cy + 2, r.id.split("/").pop()!.toUpperCase().slice(0, 15), [120, 120, 140]);
        if (fi >= r.frames.length) return;
        const z = 1; // one scale for every cell, so sizes compare honestly
        const fr = upscale(previewFrames(r, 1, { floor: false }).frames[fi], r.w, r.h, z), fw = r.w * z, fh = r.h * z;
        const ox = cx + Math.floor((cell - fw) / 2), oy = cy + lab + Math.floor((cell - fh) / 2);
        for (let y = 0; y < fh; y++) for (let x = 0; x < fw; x++) {
          const X = ox + x, Y = oy + y;
          if (X < cx || Y < cy + lab || X >= cx + cell || Y >= cy + lab + cell) continue;
          const s = (y * fw + x) * 4, d = (Y * W + X) * 4;
          img[d] = fr[s]; img[d + 1] = fr[s + 1]; img[d + 2] = fr[s + 2];
        }
      });
      frames.push({ rgba: img, ms: step });
    }
    const name = f("name", `gallery_${o.style}`), gz = Number(f("zoom", "2"));
    const big = frames.map((fr) => ({ rgba: upscale(fr.rgba, W, H, gz), ms: fr.ms }));
    save(join(out, `${name}.gif`), encodeGif(W * gz, H * gz, big));
    save(join(out, `${name}.png`), png(W * gz, H * gz, big[Math.floor(big.length * 0.3)].rgba));
    console.log(`${rs.length} effects -> ${join(out, name + ".gif")}`);
    break;
  }
  case "review": {
    // One row per effect, every frame, labelled: the "look" step of the loop.
    const list = pick(), o = options(), z = Number(f("zoom", "2")), maxW = Number(f("width", "1500"));
    const rows = list.map((rec) => { const r = renderRecipe(rec, o); return { r, pv: previewFrames(r, z), issues: checkRendered(r) }; });
    const lab = 12, pad = 4;
    const lay = rows.map((row) => { const per = Math.max(1, Math.floor((maxW - pad) / (row.pv.w + pad))); return { ...row, per, lines: Math.ceil(row.pv.frames.length / per) }; });
    const W = maxW, H = lay.reduce((s, l) => s + lab + l.lines * (l.pv.h + pad), 0) + pad;
    const img = new Uint8ClampedArray(W * H * 4);
    for (let i = 0; i < W * H; i++) { img[i * 4] = 8; img[i * 4 + 1] = 8; img[i * 4 + 2] = 10; img[i * 4 + 3] = 255; }
    let y = pad;
    for (const l of lay) {
      drawText(img, W, H, pad, y + 2, `${l.r.id.toUpperCase()}  ${l.r.frames.length}F ${l.r.durations.reduce((a, b) => a + b, 0)}MS ${l.issues.length ? "! " + l.issues.join("; ").toUpperCase() : ""}`, l.issues.length ? [255, 120, 100] : [170, 170, 190]);
      y += lab;
      l.pv.frames.forEach((fr, i) => {
        const cx = pad + (i % l.per) * (l.pv.w + pad), cy = y + Math.floor(i / l.per) * (l.pv.h + pad);
        for (let yy = 0; yy < l.pv.h; yy++) { if (cy + yy >= H) break; img.set(fr.subarray(yy * l.pv.w * 4, yy * l.pv.w * 4 + Math.min(l.pv.w, W - cx) * 4), ((cy + yy) * W + cx) * 4); }
      });
      y += l.lines * (l.pv.h + pad);
    }
    const p = join(out, "review", `${(pos[0] ?? "all").replace(/[^a-z0-9-]+/gi, "_")}_${o.style}.png`);
    save(p, png(W, H, img));
    console.log(`${list.length} effects -> ${p}`);
    break;
  }
  case "view": {
    const { startViewer } = await import("./viewer.ts");
    startViewer(Number(f("port", "4173")));
    break;
  }
  default:
    console.log(readFileSync(new URL(import.meta.url)).toString().split("\n").slice(1, 14).map((l) => l.replace(/^\/\/ ?/, "")).join("\n"));
}
