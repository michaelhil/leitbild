// The whole country does not fit in memory, so what the sources tell is first sorted into regions on disk (each with everything that reaches
// it), and then one region after the other is finished. A record is a run of whole numbers: kind, length, then its own.
import { closeSync, mkdirSync, openSync, readdirSync, rmSync, writeSync } from "node:fs";
export const REGION = 50;   // km, a region's side
export const MARGIN = 400;   // m round a region that its records reach: the halo, and what the class rule looks round a cell
export class Sorter {
  private readonly open = new Map<number, { a: Int32Array; n: number }>();
  /** `name` is the source's own; its earlier files go. */
  constructor(readonly dir: string, readonly name: string, private readonly room = 1 << 15) { mkdirSync(dir, { recursive: true }); for (const f of readdirSync(dir)) if (f.endsWith("." + name)) rmSync(dir + "/" + f); }
  put(i: number, j: number, kind: number, own: ArrayLike<number>) { const key = j * 1000 + i; let b = this.open.get(key); if (!b) this.open.set(key, b = { a: new Int32Array(this.room), n: 0 }); if (own.length + 2 > b.a.length - b.n) { this.flush(key, b); if (own.length + 2 > b.a.length) b.a = new Int32Array(own.length + 2); } b.a[b.n++] = kind; b.a[b.n++] = own.length; b.a.set(own, b.n); b.n += own.length; }
  /** To every region a box (centimetres) reaches. */
  over(w: number, s: number, e: number, n: number, kind: number, own: ArrayLike<number>) { const R = REGION * 1e5, M = MARGIN * 100; for (let j = Math.floor((s - M) / R); j <= Math.floor((n + M) / R); j++) for (let i = Math.floor((w - M) / R); i <= Math.floor((e + M) / R); i++) this.put(i + 100, j, kind, own); }
  private flush(key: number, b: { a: Int32Array; n: number }) { if (!b.n) return; const f = openSync(`${this.dir}/${key}.${this.name}`, "a"); writeSync(f, new Uint8Array(b.a.buffer, 0, b.n * 4)); closeSync(f); b.n = 0; }
  close() { for (const [k, b] of this.open) this.flush(k, b); this.open.clear(); }
}
export const regions = (dir: string) => [...new Set(readdirSync(dir).map((f) => Number(f.split(".")[0])))].filter(Number.isFinite).sort((a, b) => a - b).map((key) => ({ key, i: key % 1000 - 100, j: Math.floor(key / 1000) }));
/** All records of a region from one source. */
export async function records(dir: string, key: number, name: string, f: (kind: number, own: Int32Array) => void) { const file = Bun.file(`${dir}/${key}.${name}`); if (!(await file.exists())) return; const a = new Int32Array(await file.arrayBuffer()); for (let k = 0; k < a.length;) { const n = a[k + 1]!; f(a[k]!, a.subarray(k + 2, k + 2 + n)); k += 2 + n; } }
