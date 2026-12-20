// The forest survey as 16 m cells of the national grid, one squeezed sheet a region: kind, crown cover in twentieths, mean height in half metres.
import { FOREST, HALO } from "../facts.ts"; import { REGION } from "../packs.ts";
const first = (r: number) => Math.floor((r * REGION * 1000 - HALO) / FOREST), WIDE = Math.ceil((REGION * 1000 + 2 * HALO) / FOREST) + 2;
export class Sheet { readonly i0: number; readonly j0: number; readonly b = new Uint8Array(WIDE * WIDE * 3); any = false; constructor(readonly i: number, readonly j: number) { this.i0 = first(i); this.j0 = first(j); }
  put(i: number, j: number, kind: number, cover: number, height: number) { const a = i - this.i0, b = j - this.j0; if (a < 0 || b < 0 || a >= WIDE || b >= WIDE) return; const k = (b * WIDE + a) * 3; this.b[k] = kind; this.b[k + 1] = cover; this.b[k + 2] = height; this.any = true; }
  has(i: number, j: number) { return this.b[((j - this.j0) * WIDE + i - this.i0) * 3]! > 0; }
  save(dir: string) { return Bun.write(`${dir}/forest/${this.i}_${this.j}.gz`, Bun.gzipSync(this.b, { level: 6 })); } }
export const reach = { first, WIDE };
export async function forest(dir: string, i: number, j: number): Promise<((ci: number, cj: number) => [number, number, number] | undefined) | undefined> { const f = Bun.file(`${dir}/forest/${i}_${j}.gz`); if (!(await f.exists())) return undefined; const b = Bun.gunzipSync(new Uint8Array(await f.arrayBuffer())), i0 = first(i), j0 = first(j); return (ci, cj) => { const a = ci - i0, c = cj - j0, k = (c * WIDE + a) * 3; return a >= 0 && c >= 0 && a < WIDE && c < WIDE && b[k] ? [b[k]!, b[k + 1]!, b[k + 2]!] : undefined; }; }
