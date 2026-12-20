// The positions of all points of the extract, on disk and looked up by id: ids in runs of 1,024 (a whole number and 1,024 small steps), positions beside them.
// The system keeps in memory only the pages that are being used, so this costs little memory however large the extract is.
import { closeSync, openSync, writeSync } from "node:fs"; import type { Extract } from "./pbf.ts";
const RUN = 1024;
export async function store(x: Extract, dir: string): Promise<number> {
  const ids = openSync(dir + "/point-ids.bin", "w"), at = openSync(dir + "/points.bin", "w"), bases: number[] = []; let base = 0, n = 0, k = 0, last = -1; const offs = new Uint32Array(RUN * 256), pos = new Int32Array(RUN * 512);
  const flush = () => { writeSync(ids, new Uint8Array(offs.buffer, 0, k * 4)); writeSync(at, new Uint8Array(pos.buffer, 0, k * 8)); k = 0; };
  x.read({ points: (id, lon, lat, m) => { for (let i = 0; i < m; i++) { const v = id[i]!; if (v <= last) throw new Error("the extract's points are not in order"); last = v; if (n % RUN === 0) bases.push(base = v); offs[k] = v - base; if (v - base > 4294967295) throw new Error("ids too far apart for one run"); pos[k * 2] = lon[i]!; pos[k * 2 + 1] = lat[i]!; n++; if (++k === offs.length) flush(); } } });
  flush(); closeSync(ids); closeSync(at); await Bun.write(dir + "/point-runs.bin", new Float64Array(bases)); return n;
}
export class Points {
  private hit = -1; private constructor(private readonly bases: Float64Array, private readonly offs: Uint32Array, private readonly pos: Int32Array) {}
  static async open(dir: string) { const ids = Bun.mmap(dir + "/point-ids.bin"), at = Bun.mmap(dir + "/points.bin"); return new Points(new Float64Array(await Bun.file(dir + "/point-runs.bin").arrayBuffer()), new Uint32Array(ids.buffer, ids.byteOffset, ids.length / 4), new Int32Array(at.buffer, at.byteOffset, at.length / 4)); }
  /** Where a point lies in the store, or -1. Neighbours on a way often have the next id, so that is tried first. */
  find(id: number): number {
    const { bases, offs } = this, guess = this.hit + 1; if (guess > 0 && guess < offs.length && bases[Math.floor(guess / RUN)]! + offs[guess]! === id) return this.hit = guess;
    let lo = 0, hi = bases.length - 1; if (id < bases[0]!) return -1; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (bases[m]! <= id) lo = m; else hi = m - 1; }
    const off = id - bases[lo]!; let a = lo * RUN, b = Math.min(offs.length, a + RUN) - 1; while (a <= b) { const m = (a + b) >> 1, v = offs[m]!; if (v === off) return this.hit = m; if (v < off) a = m + 1; else b = m - 1; } return -1;
  }
  get size() { return this.offs.length; }
  lon(k: number) { return this.pos[k * 2]! / 1e7; } lat(k: number) { return this.pos[k * 2 + 1]! / 1e7; }
}
