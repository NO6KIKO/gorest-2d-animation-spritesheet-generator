// Animated GIF encoder with per-frame delays (the timeline's holds survive)
// and a shared palette: exact when the frames use ≤255 colours, median-cut
// otherwise. No dependencies.

interface Frame { rgba: Uint8ClampedArray; ms: number }

function medianCut(colors: number[][], k: number): number[][] {
  let boxes = [colors];
  while (boxes.length < k) {
    let bi = -1, br = -1, bc = 0;
    boxes.forEach((b, i) => {
      if (b.length < 2) return;
      for (let c = 0; c < 3; c++) {
        let lo = 255, hi = 0;
        for (const p of b) { if (p[c] < lo) lo = p[c]; if (p[c] > hi) hi = p[c]; }
        if (hi - lo > br) { br = hi - lo; bi = i; bc = c; }
      }
    });
    if (bi < 0) break;
    const b = boxes[bi].sort((p, q) => p[bc] - q[bc]), m = b.length >> 1;
    boxes.splice(bi, 1, b.slice(0, m), b.slice(m));
  }
  return boxes.map((b) => [0, 1, 2].map((c) => Math.round(b.reduce((s, p) => s + p[c], 0) / b.length)));
}

function lzw(indices: Uint8Array, minCode: number): number[] {
  const out: number[] = [];
  let cur = 0, bits = 0;
  const put = (code: number, size: number) => { cur |= code << bits; bits += size; while (bits >= 8) { out.push(cur & 255); cur >>>= 8; bits -= 8; } };
  const clear = 1 << minCode, eoi = clear + 1;
  let size = minCode + 1, next = eoi + 1, dict = new Map<number, number>();
  put(clear, size);
  let prefix = indices[0];
  for (let i = 1; i < indices.length; i++) {
    const c = indices[i], key = (prefix << 8) | c, hit = dict.get(key);
    if (hit !== undefined) { prefix = hit; continue; }
    put(prefix, size);
    if (next < 4096) { dict.set(key, next++); if (next > (1 << size) && size < 12) size++; }
    else { put(clear, size); dict = new Map(); size = minCode + 1; next = eoi + 1; }
    prefix = c;
  }
  put(prefix, size);
  put(eoi, size);
  if (bits > 0) out.push(cur & 255);
  return out;
}

/**
 * Encode frames (all w×h). Pixels with alpha < 128 become transparent when
 * `transparent` is set; otherwise frames should already be composited.
 */
export function encodeGif(w: number, h: number, frames: Frame[], transparent = false): Uint8Array {
  const seen = new Map<number, number>(), samples: number[][] = [];
  for (const f of frames) for (let i = 0; i < f.rgba.length; i += 4) {
    if (transparent && f.rgba[i + 3] < 128) continue;
    const k = (f.rgba[i] << 16) | (f.rgba[i + 1] << 8) | f.rgba[i + 2];
    if (!seen.has(k)) { seen.set(k, seen.size); samples.push([f.rgba[i], f.rgba[i + 1], f.rgba[i + 2]]); }
  }
  const max = transparent ? 255 : 256;
  const pal = samples.length <= max ? samples : medianCut(samples, max);
  const exact = samples.length <= max;
  const off = transparent ? 1 : 0;
  const cache = new Map<number, number>();
  const nearest = (r: number, g: number, b: number) => {
    const k = (r << 16) | (g << 8) | b;
    let v = cache.get(k);
    if (v !== undefined) return v;
    if (exact) v = seen.get(k)! + off;
    else {
      let bd = Infinity; v = off;
      pal.forEach((p, i) => { const d = (p[0] - r) ** 2 * 2 + (p[1] - g) ** 2 * 4 + (p[2] - b) ** 2 * 3; if (d < bd) { bd = d; v = i + off; } });
    }
    cache.set(k, v);
    return v;
  };
  const n = pal.length + off;
  let bitsz = 1;
  while (1 << bitsz < n) bitsz++;
  const tsize = 1 << bitsz;
  const bytes: number[] = [];
  const push16 = (v: number) => bytes.push(v & 255, (v >> 8) & 255);
  bytes.push(...[..."GIF89a"].map((c) => c.charCodeAt(0)));
  push16(w); push16(h);
  bytes.push(0x80 | (bitsz - 1), 0, 0);
  for (let i = 0; i < tsize; i++) {
    const p = i - off >= 0 && i - off < pal.length ? pal[i - off] : [0, 0, 0];
    bytes.push(p[0], p[1], p[2]);
  }
  bytes.push(0x21, 0xff, 11, ...[..."NETSCAPE2.0"].map((c) => c.charCodeAt(0)), 3, 1, 0, 0, 0);
  for (const f of frames) {
    bytes.push(0x21, 0xf9, 4, transparent ? 0x09 : 0x04);
    push16(Math.max(2, Math.round(f.ms / 10)));
    bytes.push(0, 0);
    bytes.push(0x2c); push16(0); push16(0); push16(w); push16(h); bytes.push(0);
    const idx = new Uint8Array(w * h);
    for (let i = 0, p = 0; p < idx.length; i += 4, p++) idx[p] = transparent && f.rgba[i + 3] < 128 ? 0 : nearest(f.rgba[i], f.rgba[i + 1], f.rgba[i + 2]);
    const minCode = Math.max(2, bitsz);
    bytes.push(minCode);
    const data = lzw(idx, minCode);
    for (let i = 0; i < data.length; i += 255) { const blk = data.slice(i, i + 255); bytes.push(blk.length, ...blk); }
    bytes.push(0);
  }
  bytes.push(0x3b);
  return new Uint8Array(bytes);
}
