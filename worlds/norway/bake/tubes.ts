// bun worlds/norway/bake/tubes.ts <work folder> <folder of the road register's tunnel tubes, pages of JSON, gzipped>
// The road register's tunnel tubes (NVDB type 67), each a line with its height above the sea at every point, sorted into regions. The last
// step gives a tunnel road of the map the height of the tube under each of its points (`heightsAlong`).
import { readdirSync } from "node:fs"; import { Sorter } from "./sort.ts";
export const TUBE = 10, NEAR = 1000;   // cm: how far from a tube's line a road's point may lie and still take its height
export interface Tube { line: Int32Array /* east, north, height, cm */ }
/** Every line of a WKT LINESTRING Z or MULTILINESTRING Z, as east, north, height in whole centimetres. */
export const lines = (wkt: string) => { if (!/^(MULTI)?LINESTRING Z\b/.test(wkt)) return []; return [...wkt.matchAll(/\(([^()]+)\)/g)].map((m) => Int32Array.from(m[1]!.split(",").flatMap((p) => p.trim().split(/\s+/).slice(0, 3).map((v) => Math.round(Number(v) * 100))))).filter((l) => l.length >= 6 && l.every(Number.isFinite)); };
/** Heights under a road's points, cm above the sea, from the nearest tube within reach; `undefined` where none is. */
export function heightsAlong(line: ArrayLike<number>, tubes: Tube[]): (number | undefined)[] {
  const out: (number | undefined)[] = []; for (let k = 0; k < line.length; k += 2) { const x = line[k]!, y = line[k + 1]!; let best = NEAR, h: number | undefined; for (const t of tubes) { const l = t.line; for (let m = 3; m < l.length; m += 3) { const ax = l[m - 3]!, ay = l[m - 2]!, dx = l[m]! - ax, dy = l[m + 1]! - ay, u = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1))), d = Math.hypot(ax + dx * u - x, ay + dy * u - y); if (d <= best) { best = d; h = Math.round(l[m - 1]! + (l[m + 2]! - l[m - 1]!) * u); } } } out.push(h); } return out;
}
if (import.meta.main) {
  const [dir, from] = process.argv.slice(2) as [string, string], out = new Sorter(dir + "/regions", "tubes"); let n = 0, skipped = 0;
  for (const f of readdirSync(from).filter((f) => f.endsWith(".json.gz")).sort()) for (const o of JSON.parse(new TextDecoder().decode(Bun.gunzipSync(new Uint8Array(await Bun.file(`${from}/${f}`).arrayBuffer())))).objekter) { const ls = lines(o.geometri?.wkt ?? ""); if (!ls.length || o.geometri?.srid !== 5973) { skipped++; continue; } for (const l of ls) { let w = Infinity, s = Infinity, e = -Infinity, nn = -Infinity; for (let k = 0; k < l.length; k += 3) { w = Math.min(w, l[k]!); e = Math.max(e, l[k]!); s = Math.min(s, l[k + 1]!); nn = Math.max(nn, l[k + 1]!); } out.over(w, s, e, nn, TUBE, l); n++; } }
  out.close(); console.log(`${n} tunnel tubes with heights; ${skipped} left out (no line in three dimensions, or another grid)`);
}
