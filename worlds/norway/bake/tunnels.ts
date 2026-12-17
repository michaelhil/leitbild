// bun worlds/norway/bake/tunnels.ts <work folder> <coarse height tiles, z/x/y.webp> [<folder of the road register's tunnel tubes>]
// Every drivable tunnel whole, from mouth to mouth, and the height of the road under each of its points (anywhere-norway/cases/TUNNELS.md,
// 1 to 4). The map step leaves the tunnel stretches in tunnels.bin; this writes tunnel-heights.bin, which the last step puts into the facts.
// The rule, the same for every tunnel: a height is known where the road register measured its tube (within 10 m, running the same way), and
// at a mouth from the coarse ground where the register says nothing. Between known heights it runs evenly along the way. The longest way
// through, from one mouth to another, is laid first; then each branch from where it leaves to its own mouth, beginning at the height of the
// fork; then what joins two laid places. What has no known height at all is left without one, and the driving engine is told it is closed.
import { readdirSync } from "node:fs"; import { Heights } from "../../../packages/ground/heights.ts"; import { lines, NEAR } from "./tubes.ts";
/** A stretch of tunnel road as the map step leaves it: way id, where on the way it starts (cm), how many drivable roads meet at each end, the line in whole cm. */
export interface Stretch { id: number; from: number; ends: [number, number]; line: Int32Array }
/** What a stretch is given: its height under each point, cm, and which of its ends are mouths (1: the first, 2: the last). */
export interface Laid { id: number; from: number; heights: number[]; mouths: number }
const PARALLEL = .9, CELL = 100_000;
/** The tubes of the road register, each a line of east, north, height in cm, looked up through a grid of 1 km. */
export class Register {
  private cells = new Map<number, [Int32Array, number][]>();
  constructor(tubes: Int32Array[]) { for (const t of tubes) for (let m = 3; m < t.length; m += 3) { const x0 = Math.floor((Math.min(t[m - 3]!, t[m]!) - NEAR) / CELL), x1 = Math.floor((Math.max(t[m - 3]!, t[m]!) + NEAR) / CELL), y0 = Math.floor((Math.min(t[m - 2]!, t[m + 1]!) - NEAR) / CELL), y1 = Math.floor((Math.max(t[m - 2]!, t[m + 1]!) + NEAR) / CELL); for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const k = y * 1e5 + x; (this.cells.get(k) ?? this.cells.set(k, []).get(k)!).push([t, m]); } } }
  /** The measured height at a point of a road running along (dx, dy), cm: from the nearest tube within 10 m whose line runs the same way. */
  at(x: number, y: number, dx: number, dy: number): number | undefined {
    let best = NEAR, h: number | undefined; const l = Math.hypot(dx, dy) || 1;
    for (const [t, m] of this.cells.get(Math.floor(y / CELL) * 1e5 + Math.floor(x / CELL)) ?? []) { const ax = t[m - 3]!, ay = t[m - 2]!, ex = t[m]! - ax, ey = t[m + 1]! - ay, el = Math.hypot(ex, ey) || 1; if (Math.abs((ex * dx + ey * dy) / el / l) < PARALLEL) continue; const u = Math.max(0, Math.min(1, ((x - ax) * ex + (y - ay) * ey) / (el * el))), d = Math.hypot(ax + ex * u - x, ay + ey * u - y); if (d <= best) { best = d; h = Math.round(t[m - 1]! + (t[m + 2]! - t[m - 1]!) * u); } }
    return h;
  }
}
/** The heights of every tunnel. `ground`: the coarse ground at a mouth, cm. */
export async function lay(list: Stretch[], ground: (e: number, n: number) => Promise<number>, register: Register): Promise<Laid[]> {
  const key = (l: Int32Array, last: boolean) => last ? l[l.length - 2] + "/" + l[l.length - 1] : l[0] + "/" + l[1];
  const nodes = new Map<string, { at: [number, number][]; wheels: number; h?: number }>();   // at: [stretch, 0 first end | 1 last end]
  list.forEach((s, i) => { for (const last of [0, 1]) { const k = key(s.line, !!last), n = nodes.get(k) ?? nodes.set(k, { at: [], wheels: 0 }).get(k)!; n.at.push([i, last]); n.wheels = Math.max(n.wheels, s.ends[last]!); } });
  /** A mouth: one end of tunnel, where a drivable road comes in from outside. */
  const mouth = (k: string) => { const n = nodes.get(k)!; return n.at.length === 1 && n.wheels > 1; };
  const along = list.map((s) => { const a = [0]; for (let k = 2; k < s.line.length; k += 2) a.push(a.at(-1)! + Math.hypot(s.line[k]! - s.line[k - 2]!, s.line[k + 1]! - s.line[k - 1]!)); return a; });
  const known: (number | undefined)[][] = list.map((s) => { const o: (number | undefined)[] = [], n = s.line.length / 2; for (let k = 0; k < n; k++) { const a = Math.max(0, k - 1), b = Math.min(n - 1, k + 1); o.push(register.at(s.line[k * 2]!, s.line[k * 2 + 1]!, s.line[b * 2]! - s.line[a * 2]!, s.line[b * 2 + 1]! - s.line[a * 2 + 1]!)); } return o; });
  for (const [k, n] of nodes) if (mouth(k)) { const [i, last] = n.at[0]!, p = last ? known[i]!.length - 1 : 0; if (known[i]![p] === undefined) { const [e, no] = k.split("/").map(Number) as [number, number]; known[i]![p] = Math.round(await ground(e / 100, no / 100)); } }
  const heights: (number[] | undefined)[] = list.map(() => undefined), done = new Set<number>();
  /** Lays one way: stretches in order, each with the end it is entered by. Known heights are joined evenly; before the first and after the last the height stays. */
  const path = (way: [number, number][]) => {
    const pts: { i: number; k: number; s: number; h?: number }[] = []; let run = 0;
    for (const [i, enter] of way) { const n = list[i]!.line.length / 2; for (let q = 0; q < n; q++) { const k = enter ? n - 1 - q : q; if (q === 0 && pts.length) { const last = pts.at(-1)!; if (known[i]![k] !== undefined && last.h === undefined) last.h = known[i]![k]; continue; } const s = run + Math.abs(along[i]![k]! - along[i]![enter ? n - 1 : 0]!); pts.push({ i, k, s, h: known[i]![k] }); } run = pts.at(-1)!.s; }
    const start = nodes.get(key(list[way[0]![0]]!.line, !!way[0]![1]))!, end = nodes.get(key(list[way.at(-1)![0]]!.line, !way.at(-1)![1]))!;
    if (start.h !== undefined) pts[0]!.h = start.h; if (end.h !== undefined) pts.at(-1)!.h = end.h;
    const at = pts.flatMap((p, j) => p.h === undefined ? [] : [j]); if (!at.length) return false;
    for (let j = 0; j < pts.length; j++) { if (pts[j]!.h !== undefined) continue; const b = at.find((q) => q > j), a = [...at].reverse().find((q) => q < j); const p = pts[j]!; p.h = a === undefined ? pts[b!]!.h : b === undefined ? pts[a]!.h : pts[a]!.h! + (pts[b]!.h! - pts[a]!.h!) * (p.s - pts[a]!.s) / (pts[b]!.s - pts[a]!.s || 1); }
    for (const [i] of way) { heights[i] = new Array(list[i]!.line.length / 2); done.add(i); }
    pts.forEach((p, j) => { heights[p.i]![p.k] = Math.round(p.h!); if (j && pts[j - 1]!.i !== p.i) { const prev = pts[j - 1]!, n = list[p.i]!.line.length / 2, back = way.find(([i]) => i === p.i)![1] ? n - 1 : 0; heights[p.i]![back] = Math.round(prev.h!); } });
    start.h ??= pts[0]!.h; end.h ??= pts.at(-1)!.h; for (const [i, enter] of way) { nodes.get(key(list[i]!.line, !!enter))!.h ??= heights[i]![enter ? list[i]!.line.length / 2 - 1 : 0]; nodes.get(key(list[i]!.line, !enter))!.h ??= heights[i]![enter ? 0 : list[i]!.line.length / 2 - 1]; }
    return true;
  };
  /** The farthest a node can go over stretches not yet laid: distances and the way back. */
  const reach = (from: string[]) => { const dist = new Map<string, number>(), back = new Map<string, [number, number, string]>(), open = from.map((k) => [0, k] as [number, string]); for (const k of from) dist.set(k, 0);
    while (open.length) { open.sort((a, b) => b[0] - a[0]); const [d, k] = open.pop()!; if (d > dist.get(k)!) continue; for (const [i, last] of nodes.get(k)!.at) { if (done.has(i)) continue; const o = key(list[i]!.line, !last), nd = d + along[i]!.at(-1)!; if (nd < (dist.get(o) ?? Infinity)) { dist.set(o, nd); back.set(o, [i, last, k]); open.push([nd, o]); } } }
    return { dist, way: (to: string) => { const w: [number, number][] = []; for (let k = to; back.has(k);) { const [i, last, f] = back.get(k)!; w.unshift([i, last]); k = f; } return w; } }; };
  // tunnels one by one: the stretches that hang together
  const seen = new Set<string>();
  for (const [k0] of nodes) { if (seen.has(k0)) continue; const part: string[] = [], todo = [k0]; seen.add(k0); while (todo.length) { const k = todo.pop()!; part.push(k); for (const [i, last] of nodes.get(k)!.at) { const o = key(list[i]!.line, !last); if (!seen.has(o)) { seen.add(o); todo.push(o); } } }
    const mouths = part.filter(mouth).sort();
    // the longest way through: of all ways from one mouth to another, the one that is longest when each goes the shortest way
    let best: [number, number][] | undefined, most = -1; for (const m of mouths) { const r = reach([m]); for (const o of mouths) { const d = r.dist.get(o); if (o !== m && d !== undefined && d > most) { most = d; best = r.way(o); } } }
    if (!best && mouths.length) { const r = reach([mouths[0]!]); let far = mouths[0]!; for (const [k, d] of r.dist) if (d > (r.dist.get(far) ?? 0)) far = k; best = r.way(far); }
    if (best?.length) path(best);
    // then each branch to a mouth of its own, the longest first, from where it leaves what is laid
    for (let on = true; on;) { on = false; const laid = part.filter((k) => nodes.get(k)!.h !== undefined); if (!laid.length) break; const r = reach(laid); let to: string | undefined; for (const m of mouths) { const d = r.dist.get(m); if (d && (to === undefined || d > r.dist.get(to)!)) to = m; } if (to) { on = path(r.way(to)); } }
    // what is left joins laid places, or hangs from one
    for (let on = true; on;) { on = false; for (const k of part) for (const [i, last] of nodes.get(k)!.at) { if (done.has(i) || nodes.get(k)!.h === undefined) continue; if (path([[i, last]])) on = true; } }
  }
  return list.flatMap((s, i) => { const h = heights[i]; return h ? [{ id: s.id, from: s.from, heights: h, mouths: (mouth(key(s.line, false)) ? 1 : 0) | (mouth(key(s.line, true)) ? 2 : 0) }] : []; });
}
/** The stretches of tunnels.bin: way id (two numbers), from, drivable roads at each end, number of points, points. */
export function stretches(a: Int32Array): Stretch[] { const o: Stretch[] = []; for (let k = 0; k < a.length;) { const n = a[k + 5]!; o.push({ id: a[k]! * 1e6 + a[k + 1]!, from: a[k + 2]!, ends: [a[k + 3]!, a[k + 4]!], line: a.slice(k + 6, k + 6 + n * 2) }); k += 6 + n * 2; } return o; }
/** tunnel-heights.bin: way id (two numbers), from, mouths, number of points, heights. */
export function write(laid: Laid[]): Int32Array { const o: number[] = []; for (const l of laid) o.push(Math.floor(l.id / 1e6), l.id % 1e6, l.from, l.mouths, l.heights.length, ...l.heights); return Int32Array.from(o); }
export function read(a: Int32Array): Map<string, { heights: number[]; mouths: number }> { const o = new Map<string, { heights: number[]; mouths: number }>(); for (let k = 0; k < a.length;) { const n = a[k + 4]!; o.set(`${a[k]! * 1e6 + a[k + 1]!}:${a[k + 2]!}`, { mouths: a[k + 3]!, heights: Array.from(a.subarray(k + 5, k + 5 + n)) }); k += 5 + n; } return o; }

if (import.meta.main) {
  const [dir, coarse, register] = process.argv.slice(2) as [string, string, string | undefined], t0 = performance.now();
  const list = stretches(new Int32Array(await Bun.file(dir + "/tunnels.bin").arrayBuffer())), tubes: Int32Array[] = [];
  if (register) for (const f of readdirSync(register).filter((f) => f.endsWith(".json.gz")).sort()) for (const o of JSON.parse(new TextDecoder().decode(Bun.gunzipSync(new Uint8Array(await Bun.file(`${register}/${f}`).arrayBuffer())))).objekter) if (o.geometri?.srid === 5973) tubes.push(...lines(o.geometri.wkt ?? ""));
  const heights = new Heights(async (z, x, y) => { const f = Bun.file(`${coarse}/${z}/${x}/${y}.webp`); return await f.exists() ? new Uint8Array(await f.arrayBuffer()) : undefined; }, 64);
  const ground = async (e: number, n: number) => (await heights.over([e - 1, n - 1, e + 1, n + 1], 12))(e, n) * 100;
  const laid = await lay(list, ground, new Register(tubes)); await Bun.write(dir + "/tunnel-heights.bin", write(laid));
  let steep = 0, where = ""; for (const l of laid) { const s = list.find((q) => q.id === l.id && q.from === l.from)!; for (let k = 1; k < l.heights.length; k++) { const run = Math.hypot(s.line[k * 2]! - s.line[k * 2 - 2]!, s.line[k * 2 + 1]! - s.line[k * 2 - 1]!); if (run > 2000) { const g = Math.abs(l.heights[k]! - l.heights[k - 1]!) / run; if (g > steep) { steep = g; where = `${s.line[k * 2]! / 100},${s.line[k * 2 + 1]! / 100}`; } } } }
  console.log(JSON.stringify({ seconds: Math.round((performance.now() - t0) / 1000), stretches: list.length, "with heights": laid.length, "left without (closed)": list.length - laid.length, mouths: laid.reduce((n, l) => n + (l.mouths & 1) + (l.mouths >> 1), 0), "register tubes": tubes.length, "steepest over 20 m, %": +(steep * 100).toFixed(1), at: where }));
}
