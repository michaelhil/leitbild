// Height tiles made from a formula, for tests: the plainest lossless WebP there is, every colour byte written out in eight bits.
import { HALF } from "./frame.ts";
import { ACROSS } from "./webp.ts";

/** A tile's file; `high`: metres at a point in Web Mercator metres, kept to 1/256 m as real tiles do. */
export const madeTile = (z: number, tx: number, ty: number, high: (x: number, y: number) => number): Uint8Array => {
  const out = new Uint8Array(60 + ACROSS * ACROSS * 3 + 200); let bit = 20 * 8;
  const put = (v: number, n: number) => { for (let i = 0; i < n; i++, bit++) if (v >>> i & 1) out[bit >>> 3]! |= 1 << (bit & 7); };
  const lengths = (zeros: number) => {   // a code in which all 256 bytes are eight bits long, and `zeros` further symbols never come
    put(0, 1); put(12 - 4, 4); for (const l of [0, 0, zeros ? 1 : 0, 0, 0, 0, 0, 0, 0, 0, 0, 1]) put(l, 3);
    put(0, 1); if (zeros) { for (let i = 0; i < 256; i++) put(1, 1); put(0, zeros); }
  };
  const turned = Uint8Array.from({ length: 256 }, (_, v) => { let r = 0; for (let i = 0; i < 8; i++) r |= (v >> i & 1) << (7 - i); return r; });
  put(0x2f, 8); put(ACROSS - 1, 14); put(ACROSS - 1, 14); put(0, 1); put(0, 3);   // size, no alpha, version 0
  put(0, 1); put(0, 1); put(0, 1);   // no transform, no colour cache, one set of codes
  lengths(24); lengths(0); lengths(0); put(1, 1); put(0, 1); put(1, 1); put(255, 8); put(1, 1); put(0, 1); put(0, 1); put(0, 1);
  const m = 2 * HALF / (ACROSS * 2 ** z);
  for (let j = 0; j < ACROSS; j++) for (let i = 0; i < ACROSS; i++) {
    const v = Math.round((high((tx * ACROSS + i + .5) * m - HALF, HALF - (ty * ACROSS + j + .5) * m) + 32768) * 256);
    put(turned[v >>> 8 & 255]!, 8); put(turned[v >>> 16 & 255]!, 8); put(turned[v & 255]!, 8);
  }
  const size = Math.ceil(bit / 8), whole = size + size % 2, view = new DataView(out.buffer), word = (o: number, s: string) => { for (let i = 0; i < 4; i++) out[o + i] = s.charCodeAt(i); };
  word(0, "RIFF"); view.setUint32(4, whole - 8, true); word(8, "WEBP"); word(12, "VP8L"); view.setUint32(16, size - 20, true);
  return out.slice(0, whole);
};
