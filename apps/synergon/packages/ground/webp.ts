// Height tiles out of their files: lossless WebP (VP8L, written from RFC 9649) holding heights in Terrarium colours. Our own
// decoder and never the browser's picture decoder, so a tile's heights are the same numbers in every browser and on the server.
// Lossy WebP and animation are refused: the height tiles are all lossless.
class Bits {
  private b: Uint8Array; pos = 0;   // pos counts bits
  constructor(src: Uint8Array) { this.b = new Uint8Array(src.length + 8); this.b.set(src); }
  peek(): number { const p = this.pos >>> 3, b = this.b; return ((b[p]! | (b[p + 1]! << 8) | (b[p + 2]! << 16) | (b[p + 3]! << 24)) >>> (this.pos & 7)) >>> 0; }
  read(n: number): number { if (n === 0) return 0; const v = n === 32 ? this.peek() : this.peek() & ((1 << n) - 1); this.pos += n; return v >>> 0; }
  get end() { return (this.pos >>> 3) >= this.b.length - 8; }
}

const ROOT = 10;
/** A canonical prefix code (deflate's bit order): one root table for codes up to ROOT bits, a slow walk for longer ones. */
class Code {
  single = -1; table = new Int32Array(1 << ROOT); count = new Uint16Array(16); sorted: Uint16Array;
  constructor(lengths: Uint8Array) {
    let used = 0, last = 0;
    for (let s = 0; s < lengths.length; s++) if (lengths[s]) { used++; last = s; this.count[lengths[s]!]!++; }
    this.sorted = new Uint16Array(used);
    if (used === 0) throw new Error("VP8L: empty prefix code");
    if (used === 1) { this.single = last; return; }   // one symbol: zero bits (libwebp does the same)
    const offs = new Uint16Array(16); for (let l = 1; l < 16; l++) offs[l] = offs[l - 1]! + this.count[l - 1]!;
    for (let s = 0; s < lengths.length; s++) if (lengths[s]) this.sorted[offs[lengths[s]!]!++] = s;
    const next = new Uint32Array(16); let code = 0; for (let l = 1; l < 16; l++) { code = (code + this.count[l - 1]!) << 1; next[l] = code; }
    this.table.fill(-1);
    for (let s = 0; s < lengths.length; s++) {
      const l = lengths[s]!; if (!l) continue; const c = next[l]!++; if (l > ROOT) continue;
      let r = 0; for (let i = 0; i < l; i++) r |= ((c >>> i) & 1) << (l - 1 - i);
      for (let k = r; k < 1 << ROOT; k += 1 << l) this.table[k] = s | (l << 16);
    }
  }
  read(br: Bits): number {
    if (this.single >= 0) return this.single;
    const v = br.peek(), e = this.table[v & ((1 << ROOT) - 1)]!;
    if (e >= 0) { br.pos += e >>> 16; return e & 0xffff; }
    let code = 0, first = 0, index = 0;   // puff's walk, one bit at a time, for the rare long codes
    for (let l = 1; l < 16; l++) {
      code |= (v >>> (l - 1)) & 1; const c = this.count[l]!;
      if (code - c < first) { br.pos += l; return this.sorted[index + (code - first)]!; }
      index += c; first += c; first <<= 1; code <<= 1;
    }
    throw new Error("VP8L: bad prefix code");
  }
}

const ORDER = [17, 18, 0, 1, 2, 3, 4, 5, 16, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15];
function readCode(br: Bits, size: number): Code {
  const len = new Uint8Array(size);
  if (br.read(1)) {   // simple code: one or two symbols
    const n = br.read(1) + 1, s0 = br.read(br.read(1) ? 8 : 1); len[s0] = 1; if (n === 2) len[br.read(8)] = 1;
    return new Code(len);
  }
  const cl = new Uint8Array(19), nc = br.read(4) + 4; for (let i = 0; i < nc; i++) cl[ORDER[i]!] = br.read(3);
  const clc = new Code(cl);
  let max = size; if (br.read(1)) { const nb = 2 + 2 * br.read(3); max = 2 + br.read(nb); if (max > size) throw new Error("VP8L: max_symbol"); }
  let s = 0, prev = 8;
  while (s < size) {
    if (max-- === 0) break;
    const c = clc.read(br);
    if (c < 16) { len[s++] = c; if (c) prev = c; }
    else { const slot = c - 16, rep = br.read([2, 3, 7][slot]!) + [3, 3, 11][slot]!, v = c === 16 ? prev : 0; if (s + rep > size) throw new Error("VP8L: repeat"); for (let i = 0; i < rep; i++) len[s++] = v; }
  }
  return new Code(len);
}

// (xi, yi) of the 120 short distance codes, RFC 9649 section 4.2.2; distance = xi + yi * width, at least 1
const PLANE = [0, 1, 1, 0, 1, 1, -1, 1, 0, 2, 2, 0, 1, 2, -1, 2, 2, 1, -2, 1, 2, 2, -2, 2, 0, 3, 3, 0, 1, 3, -1, 3, 3, 1, -3, 1, 2, 3, -2, 3, 3, 2, -3, 2, 0, 4, 4, 0, 1, 4, -1, 4, 4, 1, -4, 1, 3, 3, -3, 3, 2, 4, -2, 4, 4, 2, -4, 2, 0, 5, 3, 4, -3, 4, 4, 3, -4, 3, 5, 0, 1, 5, -1, 5, 5, 1, -5, 1, 2, 5, -2, 5, 5, 2, -5, 2, 4, 4, -4, 4, 3, 5, -3, 5, 5, 3, -5, 3, 0, 6, 6, 0, 1, 6, -1, 6, 6, 1, -6, 1, 2, 6, -2, 6, 6, 2, -6, 2, 4, 5, -4, 5, 5, 4, -5, 4, 3, 6, -3, 6, 6, 3, -6, 3, 0, 7, 7, 0, 1, 7, -1, 7, 5, 5, -5, 5, 7, 1, -7, 1, 4, 6, -4, 6, 6, 4, -6, 4, 2, 7, -2, 7, 7, 2, -7, 2, 3, 7, -3, 7, 7, 3, -7, 3, 5, 6, -5, 6, 6, 5, -6, 5, 8, 0, 4, 7, -4, 7, 7, 4, -7, 4, 8, 1, 8, 2, 6, 6, -6, 6, 8, 3, 5, 7, -5, 7, 7, 5, -7, 5, 8, 4, 6, 7, -6, 7, 7, 6, -7, 6, 8, 5, 7, 7, -7, 7, 8, 6, 8, 7];
if (PLANE.length !== 240) throw new Error("distance table has " + PLANE.length / 2 + " entries");

const prefixValue = (br: Bits, sym: number) => { if (sym < 4) return sym + 1; const eb = (sym - 2) >> 1, off = (2 + (sym & 1)) << eb; return off + br.read(eb) + 1; };
const div = (n: number, bits: number) => (n + (1 << bits) - 1) >> bits;

function decodeStream(br: Bits, w: number, h: number, main: boolean): Uint32Array {
  let cacheBits = 0; if (br.read(1)) { cacheBits = br.read(4); if (cacheBits < 1 || cacheBits > 11) throw new Error("VP8L: cache bits"); }
  let meta: Uint32Array | null = null, mBits = 0, mW = 0, groups = 1;
  if (main && br.read(1)) {
    mBits = br.read(3) + 2; mW = div(w, mBits); const img = decodeStream(br, mW, div(h, mBits), false);
    meta = new Uint32Array(img.length); for (let i = 0; i < img.length; i++) { meta[i] = (img[i]! >>> 8) & 0xffff; groups = Math.max(groups, meta[i]! + 1); }
  }
  const cacheSize = cacheBits ? 1 << cacheBits : 0, codes: Code[][] = [];
  for (let g = 0; g < groups; g++) codes.push([readCode(br, 280 + cacheSize), readCode(br, 256), readCode(br, 256), readCode(br, 256), readCode(br, 40)]);
  const out = new Uint32Array(w * h), cache = cacheSize ? new Uint32Array(cacheSize) : null, shift = 32 - cacheBits;
  let p = 0, x = 0, y = 0, cached = 0;   // pixels before `cached` are in the colour cache
  const fill = () => { if (cache) for (; cached < p; cached++) { const c = out[cached]!; cache[Math.imul(c, 0x1e35a7bd) >>> shift] = c; } };
  while (p < out.length) {
    const G = codes[meta ? meta[(y >> mBits) * mW + (x >> mBits)]! : 0]!;
    const s = G[0]!.read(br);
    if (s < 256) {
      const r = G[1]!.read(br), b = G[2]!.read(br), a = G[3]!.read(br);
      out[p++] = ((a << 24) | (r << 16) | (s << 8) | b) >>> 0; if (++x >= w) { x = 0; y++; }
    } else if (s < 280) {
      const len = prefixValue(br, s - 256), dc = prefixValue(br, G[4]!.read(br));
      let d: number; if (dc > 120) d = dc - 120; else { d = PLANE[2 * (dc - 1)]! + PLANE[2 * (dc - 1) + 1]! * w; if (d < 1) d = 1; }
      if (d > p || p + len > out.length) throw new Error("VP8L: bad copy");
      for (let i = 0; i < len; i++, p++) out[p] = out[p - d]!;
      x += len; while (x >= w) { x -= w; y++; }
    } else {
      if (!cache) throw new Error("VP8L: no cache");
      fill(); out[p++] = cache[s - 280]!; if (++x >= w) { x = 0; y++; }
    }
  }
  return out;
}

const avg2 = (a: number, b: number) => ((((a ^ b) & 0xfefefefe) >>> 1) + (a & b)) >>> 0;
const add = (a: number, b: number) => ((((a & 0xff00ff00) + (b & 0xff00ff00)) & 0xff00ff00) | (((a & 0x00ff00ff) + (b & 0x00ff00ff)) & 0x00ff00ff)) >>> 0;
const clip = (v: number) => (v < 0 ? 0 : v > 255 ? 255 : v);
const ch = (v: number, s: number) => (v >>> s) & 0xff;
const select = (L: number, T: number, TL: number) => { let d = 0; for (let s = 0; s < 32; s += 8) d += Math.abs(ch(L, s) - ch(TL, s)) - Math.abs(ch(T, s) - ch(TL, s)); return d <= 0 ? T : L; };
const full = (a: number, b: number, c: number) => { let r = 0; for (let s = 0; s < 32; s += 8) r |= clip(ch(a, s) + ch(b, s) - ch(c, s)) << s; return r >>> 0; };
const half = (a: number, b: number) => { let r = 0; for (let s = 0; s < 32; s += 8) { const x = ch(a, s), y = ch(b, s); r |= clip(x + Math.trunc((x - y) / 2)) << s; } return r >>> 0; };
function predict(mode: number, L: number, T: number, TR: number, TL: number): number {
  switch (mode) {
    case 0: return 0xff000000; case 1: return L; case 2: return T; case 3: return TR; case 4: return TL;
    case 5: return avg2(avg2(L, TR), T); case 6: return avg2(L, TL); case 7: return avg2(L, T); case 8: return avg2(TL, T);
    case 9: return avg2(T, TR); case 10: return avg2(avg2(L, TL), avg2(T, TR)); case 11: return select(L, T, TL);
    case 12: return full(L, T, TL); case 13: return half(avg2(L, T), TL); default: return 0xff000000;
  }
}

type Transform = { type: number; bits: number; w: number; data: Uint32Array };
const s8 = (v: number) => (v << 24) >> 24;

/** The picture's pixels, alpha, red, green and blue in one 32-bit number each, row by row from the top left. */
export function pixels(file: Uint8Array): { width: number; height: number; argb: Uint32Array } {
  const tag = (o: number) => String.fromCharCode(file[o]!, file[o + 1]!, file[o + 2]!, file[o + 3]!);
  if (tag(0) !== "RIFF" || tag(8) !== "WEBP") throw new Error("not a WebP file");
  if (tag(12) !== "VP8L") throw new Error("only simple lossless WebP (VP8L) is supported, found " + tag(12));
  const br = new Bits(file.subarray(20));
  if (br.read(8) !== 0x2f) throw new Error("VP8L: signature");
  const width = br.read(14) + 1, height = br.read(14) + 1; br.read(1); if (br.read(3) !== 0) throw new Error("VP8L: version");
  const ts: Transform[] = []; let w = width;
  while (br.read(1)) {
    const type = br.read(2);
    if (ts.some((t) => t.type === type)) throw new Error("VP8L: transform twice");
    if (type === 0 || type === 1) { const bits = br.read(3) + 2; ts.push({ type, bits, w, data: decodeStream(br, div(w, bits), div(height, bits), false) }); }
    else if (type === 2) ts.push({ type, bits: 0, w, data: new Uint32Array(0) });
    else {
      const n = br.read(8) + 1, bits = n > 16 ? 0 : n > 4 ? 1 : n > 2 ? 2 : 3, raw = decodeStream(br, n, 1, false), pal = new Uint32Array(1 << (8 >> bits));
      for (let i = 0; i < n; i++) pal[i] = i ? add(raw[i]!, pal[i - 1]!) : raw[i]!;
      ts.push({ type, bits, w, data: pal }); w = div(w, bits);
    }
  }
  let px = decodeStream(br, w, height, true);
  for (let k = ts.length - 1; k >= 0; k--) {
    const t = ts[k]!, W = t.w;
    if (t.type === 2) { for (let i = 0; i < px.length; i++) { const v = px[i]!, g = (v >>> 8) & 0xff; px[i] = ((v & 0xff00ff00) | (((v >>> 16) + g) & 0xff) << 16 | ((v + g) & 0xff)) >>> 0; } }
    else if (t.type === 0) {
      const bw = div(W, t.bits);
      for (let y = 0; y < height; y++) for (let x = 0; x < W; x++) {
        const i = y * W + x; let pred: number;
        if (y === 0) pred = x === 0 ? 0xff000000 : px[i - 1]!;
        else if (x === 0) pred = px[i - W]!;
        else pred = predict((t.data[(y >> t.bits) * bw + (x >> t.bits)]! >>> 8) & 0xf, px[i - 1]!, px[i - W]!, px[i - W + 1]!, px[i - W - 1]!);
        px[i] = add(px[i]!, pred);
      }
    } else if (t.type === 1) {
      const bw = div(W, t.bits);
      for (let y = 0; y < height; y++) for (let x = 0; x < W; x++) {
        const i = y * W + x, m = t.data[(y >> t.bits) * bw + (x >> t.bits)]!, v = px[i]!, g = s8(v >>> 8);
        let r = (v >>> 16) & 0xff, b = v & 0xff;
        r = (r + ((s8(m) * g) >> 5)) & 0xff;
        b = (b + ((s8(m >>> 8) * g) >> 5) + ((s8(m >>> 16) * s8(r)) >> 5)) & 0xff;
        px[i] = ((v & 0xff00ff00) | (r << 16) | b) >>> 0;
      }
    } else {
      const out = new Uint32Array(W * height), bpp = 8 >> t.bits, per = 1 << t.bits, mask = (1 << bpp) - 1, pw = div(W, t.bits);
      for (let y = 0; y < height; y++) for (let x = 0; x < W; x++) {
        const packed = (px[y * pw + (x >> t.bits)]! >>> 8) & 0xff;
        out[y * W + x] = t.data[(packed >> ((x & (per - 1)) * bpp)) & mask]!;
      }
      px = out;
    }
  }
  return { width, height, argb: px };
}

/** Points along one side of a height tile. */
export const ACROSS = 512;
/** A tile's heights, metres above the sea, row by row from the north-west corner: exact in 32 bits, as Terrarium keeps 1/256 m. */
export const heightsOf = (file: Uint8Array): Float32Array => {
  const { width, height, argb } = pixels(file); if (width !== ACROSS || height !== ACROSS) throw new Error(`a height tile of ${width} x ${height} points, not ${ACROSS} x ${ACROSS}`);
  const h = new Float32Array(argb.length); for (let i = 0; i < h.length; i++) h[i] = (argb[i]! & 0xffffff) / 256 - 32768;
  return h;
};
