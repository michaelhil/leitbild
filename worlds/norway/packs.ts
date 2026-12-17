// The country's facts as one file a region (50 x 50 km): 2,500 lengths, then the squares one after another, each squeezed by itself.
// A page reads the lengths once and then exactly the bytes of the squares it wants; a region nothing changed in stays the same file.
import { unpack, type Facts } from "./facts.ts";
// Files are numbered from 1,000 km west of the national grid's nought, so that no number is ever negative (Bergen lies west of nought).
export const REGION = 50, WEST = 20; const HEAD = REGION * REGION * 4;
export const regionOf = (i: number, j: number) => ({ name: `${Math.floor(i / REGION) + WEST}_${Math.floor(j / REGION)}`, at: (Math.floor(j) - Math.floor(j / REGION) * REGION) * REGION + Math.floor(i) - Math.floor(i / REGION) * REGION });
/** Bytes `from` up to (not with) `to` of a region's file; undefined if there is no such file. */
export type Read = (name: string, from: number, to: number) => Promise<Uint8Array | undefined>;
export const overNet = (base: string): Read => async (name, from, to) => { const a = await fetch(`${base}/${name}.facts`, { headers: { range: `bytes=${from}-${to - 1}` } }); if (a.status === 404) { await a.body?.cancel(); return undefined; } if (a.status !== 206) throw new Error(`facts ${name}: ${a.status} where a part was asked for`); return new Uint8Array(await a.arrayBuffer()); };
const squeeze = (b: Uint8Array, how: CompressionStream | DecompressionStream) => new Response(new Blob([b as BlobPart]).stream().pipeThrough(how as ReadableWritablePair<Uint8Array, Uint8Array>)).arrayBuffer().then((a) => new Uint8Array(a));
export async function bind(squares: Map<number, Uint8Array>): Promise<Uint8Array> { const all = new Array<Uint8Array>(REGION * REGION).fill(new Uint8Array(0)); for (const [k, b] of squares) all[k] = await squeeze(b, new CompressionStream("deflate-raw")); const out = new Uint8Array(HEAD + all.reduce((s, b) => s + b.length, 0)), head = new DataView(out.buffer); let at = HEAD; all.forEach((b, k) => { head.setUint32(k * 4, b.length, true); out.set(b, at); at += b.length; }); return out; }
/** The facts of any square of the country, or undefined where the maps know nothing (open sea, another country). */
export class Packs {
  private readonly heads = new Map<string, Promise<Float64Array | undefined>>(); constructor(private readonly read: Read) {}
  private head(name: string) { let h = this.heads.get(name); if (!h) { h = this.read(name, 0, HEAD).then((b) => { if (!b) return undefined; const v = new DataView(b.buffer, b.byteOffset), o = new Float64Array(REGION * REGION + 1); o[0] = HEAD; for (let k = 0; k < REGION * REGION; k++) o[k + 1] = o[k]! + v.getUint32(k * 4, true); return o; }); h.catch(() => this.heads.delete(name)); this.heads.set(name, h); } return h; }
  async get(i: number, j: number): Promise<Facts | undefined> { const { name, at } = regionOf(i, j), h = await this.head(name); if (!h || h[at] === h[at + 1]) return undefined; const b = await this.read(name, h[at]!, h[at + 1]!); if (!b) throw new Error(`facts ${name}: gone`); const f = unpack(await squeeze(b, new DecompressionStream("deflate-raw"))); if (f.i !== i || f.j !== j) throw new Error(`facts ${name}: square ${i}/${j} holds ${f.i}/${f.j}`); return f; }
}
