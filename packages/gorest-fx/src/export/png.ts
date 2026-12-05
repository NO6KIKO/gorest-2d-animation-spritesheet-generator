// PNG encoder. Writes an indexed PNG (palette + tRNS) when the image has at
// most 256 colours — which every pixel-style sheet does — and RGBA otherwise.
// The deflate function is injected so this file runs in Node and browsers.

export type Deflate = (data: Uint8Array) => Uint8Array;

const CRC = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; }
  return t;
})();
function crc32(buf: Uint8Array, start: number, end: number): number {
  let c = 0xffffffff;
  for (let i = start; i < end; i++) c = CRC[(c ^ buf[i]) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + data.length), dv = new DataView(out.buffer);
  dv.setUint32(0, data.length);
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
  out.set(data, 8);
  dv.setUint32(8 + data.length, crc32(out, 4, 8 + data.length));
  return out;
}
const concat = (parts: Uint8Array[]) => { const n = parts.reduce((s, p) => s + p.length, 0), o = new Uint8Array(n); let k = 0; for (const p of parts) { o.set(p, k); k += p.length; } return o; };

/** Collect the distinct RGBA colours (fully transparent pixels collapse to one). */
export function paletteOf(rgba: Uint8ClampedArray, limit = 256): number[] | null {
  const set = new Map<number, number>();
  for (let i = 0; i < rgba.length; i += 4) {
    const a = rgba[i + 3], k = a === 0 ? 0 : ((rgba[i] << 24) | (rgba[i + 1] << 16) | (rgba[i + 2] << 8) | a) >>> 0;
    if (!set.has(k)) { if (set.size >= limit) return null; set.set(k, set.size); }
  }
  return [...set.keys()];
}

export function encodePng(w: number, h: number, rgba: Uint8ClampedArray, deflate: Deflate): Uint8Array {
  const sig = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
  const pal = paletteOf(rgba);
  const ihdr = new Uint8Array(13), dv = new DataView(ihdr.buffer);
  dv.setUint32(0, w); dv.setUint32(4, h);
  if (pal) {
    ihdr[8] = 8; ihdr[9] = 3;
    const index = new Map(pal.map((c, i) => [c, i]));
    const raw = new Uint8Array((w + 1) * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4, a = rgba[i + 3];
      const k = a === 0 ? 0 : ((rgba[i] << 24) | (rgba[i + 1] << 16) | (rgba[i + 2] << 8) | a) >>> 0;
      raw[y * (w + 1) + 1 + x] = index.get(k)!;
    }
    const plte = new Uint8Array(pal.length * 3), trns = new Uint8Array(pal.length);
    pal.forEach((c, i) => { plte[i * 3] = (c >>> 24) & 255; plte[i * 3 + 1] = (c >>> 16) & 255; plte[i * 3 + 2] = (c >>> 8) & 255; trns[i] = c & 255; });
    return concat([sig, chunk("IHDR", ihdr), chunk("PLTE", plte), chunk("tRNS", trns), chunk("IDAT", deflate(raw)), chunk("IEND", new Uint8Array(0))]);
  }
  ihdr[8] = 8; ihdr[9] = 6;
  const raw = new Uint8Array((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) raw.set(rgba.subarray(y * w * 4, (y + 1) * w * 4), y * (w * 4 + 1) + 1);
  return concat([sig, chunk("IHDR", ihdr), chunk("IDAT", deflate(raw)), chunk("IEND", new Uint8Array(0))]);
}

/** Minimal PNG decoder (8-bit RGB/RGBA/indexed/grey, non-interlaced) for reading a character's palette. */
export function decodePng(buf: Uint8Array, inflate: Deflate): { w: number; h: number; rgba: Uint8ClampedArray } {
  const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  let p = 8, w = 0, h = 0, depth = 0, type = 0;
  const idat: Uint8Array[] = [];
  let plte: Uint8Array | null = null, trns: Uint8Array | null = null;
  while (p < buf.length) {
    const len = dv.getUint32(p), tp = String.fromCharCode(...buf.subarray(p + 4, p + 8)), data = buf.subarray(p + 8, p + 8 + len);
    if (tp === "IHDR") { w = dv.getUint32(p + 8); h = dv.getUint32(p + 12); depth = data[8]; type = data[9]; if (data[12]) throw new Error("interlaced PNG not supported"); }
    else if (tp === "PLTE") plte = data; else if (tp === "tRNS") trns = data; else if (tp === "IDAT") idat.push(data);
    p += 12 + len;
  }
  if (depth !== 8) throw new Error("only 8-bit PNGs are supported for palette matching");
  const ch = type === 6 ? 4 : type === 2 ? 3 : type === 4 ? 2 : 1, bpr = w * ch, raw = inflate(concat(idat)), out = new Uint8ClampedArray(w * h * 4);
  const cur = new Uint8Array(bpr), prev = new Uint8Array(bpr);
  for (let y = 0; y < h; y++) {
    const f = raw[y * (bpr + 1)], line = raw.subarray(y * (bpr + 1) + 1, (y + 1) * (bpr + 1));
    for (let i = 0; i < bpr; i++) {
      const a = i >= ch ? cur[i - ch] : 0, b = prev[i], c = i >= ch ? prev[i - ch] : 0;
      let v = line[i];
      if (f === 1) v += a; else if (f === 2) v += b; else if (f === 3) v += (a + b) >> 1;
      else if (f === 4) { const pp = a + b - c, pa = Math.abs(pp - a), pb = Math.abs(pp - b), pc = Math.abs(pp - c); v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c; }
      cur[i] = v & 255;
    }
    for (let x = 0; x < w; x++) {
      const o = (y * w + x) * 4;
      if (type === 6) { out[o] = cur[x * 4]; out[o + 1] = cur[x * 4 + 1]; out[o + 2] = cur[x * 4 + 2]; out[o + 3] = cur[x * 4 + 3]; }
      else if (type === 2) { out[o] = cur[x * 3]; out[o + 1] = cur[x * 3 + 1]; out[o + 2] = cur[x * 3 + 2]; out[o + 3] = 255; }
      else if (type === 3 && plte) { const k = cur[x]; out[o] = plte[k * 3]; out[o + 1] = plte[k * 3 + 1]; out[o + 2] = plte[k * 3 + 2]; out[o + 3] = trns && k < trns.length ? trns[k] : 255; }
      else { const g = cur[x * ch]; out[o] = out[o + 1] = out[o + 2] = g; out[o + 3] = type === 4 ? cur[x * 2 + 1] : 255; }
    }
    prev.set(cur);
  }
  return { w, h, rgba: out };
}
