// bun worlds/norway/bake/tunnels.ts <work folder> <coarse height tiles, z/x/y.webp> [<folder of the road register's tunnel tubes> [<near-ground tiles, 15/x/y.webp>]]
// Every drivable tunnel whole, from mouth to mouth, and the height of the road under each of its points (anywhere-norway/cases/TUNNELS.md,
// 1 to 4). The map step leaves the tunnel stretches in tunnels.bin; this writes tunnel-heights.bin, which the last step puts into the facts.
// The rule, the same for every tunnel: a height is known where the road register measured its tube (within 10 m, running the same way), and
// at a mouth from the near ground (the page's own z15 tiles, where given; else the coarse ground) where the register says nothing, read OUT
// beyond the mouth along the way (a portal in a cliff has the rock face over it: there the ground is not the road's; coordinator, 18 December). A mouth's height from the ground is one more measurement, kept only where the tunnel's line through it is nowhere steeper than 12 % (keep, below); where it is not kept the mouth takes the tunnel's height, and the road outside eases onto its own ground (../make.ts deckEnds). Between known heights it runs evenly along the way. The longest way
// through, from one mouth to another, is laid first; then each branch from where it leaves to its own mouth, beginning at the height of the
// fork; then what joins two laid places. What has no known height at all is left without one, and the driving engine is told it is closed.
import { readdirSync } from "node:fs"; import { Heights } from "../../../packages/ground/heights.ts"; import { lines, NEAR } from "./tubes.ts";
/** A stretch of tunnel road as the map step leaves it: way id, where on the way it starts (cm), how many drivable roads meet at each end, the line in whole cm. */
export interface Stretch { id: number; from: number; ends: [number, number]; line: Int32Array }
/** What a stretch is given: its height under each point, cm, and which of its ends are mouths (1: the first, 2: the last). */
export interface Laid { id: number; from: number; heights: number[]; mouths: number }
const PARALLEL = .9, CELL = 100_000, /** cm: how far out along the way, past the mouth, its height is read from the ground */ OUT = 1000;
/** The steepest a tunnel road is laid: no road tunnel in Norway is steeper (the steepest under the sea are about 10 %). */
export const STEEPEST = .12;
/** What laying dropped, by tunnel (the stretches that hang together, numbered as met): register heights and mouths' ground heights offered and
 * dropped, fork heights kept against the rule, stretches left closed between two laid places too far apart, ways laid as an even line between ends too far apart, and a point of the tunnel (cm) to
 * find it by. */
export interface Report { tunnels: { offered: number; dropped: number; ground: number; groundDropped: number; against: number; closed: number; even: number; at: string }[] }
/** Of the points with a height, the largest set whose even line is nowhere steeper than STEEPEST (a longest chain over the points in order);
 * `fixed` points (laid already) count above all others. Of sets as large, the one with more heights the register measured is kept, then the one
 * whose heights read from the ground (`g`, a mouth) lie lower (a portal in a cliff reads the rock above it, never below), then the one whose
 * line climbs and falls least (coordinator, 18 December: a mouth from the ground is no longer fixed). Returns the kept indices; the others' heights are cleared. */
export function keep(pts: { s: number; h?: number; g?: boolean }[], fixed: Set<number>): number[] {
  type Worth = [number, number, number, number];   // size, measured by the register, minus the heights from the ground, climb
  const c = pts.flatMap((p, j) => p.h === undefined ? [] : [j]), own = (j: number): Worth => fixed.has(j) ? [1e6, 0, 0, 0] : pts[j]!.g ? [1, 0, -pts[j]!.h!, 0] : [1, 1, 0, 0];
  const better = (x: Worth, y: Worth) => x[0] !== y[0] ? x[0] > y[0] : x[1] !== y[1] ? x[1] > y[1] : x[2] !== y[2] ? x[2] > y[2] : x[3] < y[3];
  const best = c.map(own), from = c.map(() => -1);
  for (let b = 1; b < c.length; b++) { const pb = pts[c[b]!]!, w = own(c[b]!); for (let a = 0; a < b; a++) { const pa = pts[c[a]!]!, d = Math.abs(pb.h! - pa.h!); if (d > STEEPEST * (pb.s - pa.s)) continue; const o = best[a]!, n: Worth = [o[0] + w[0], o[1] + w[1], o[2] + w[2], o[3] + d]; if (better(n, best[b]!)) { best[b] = n; from[b] = a; } } }
  let e = 0; for (let b = 1; b < c.length; b++) if (better(best[b]!, best[e]!)) e = b;
  const kept = new Set<number>(); for (let b = e; b >= 0 && c.length; b = from[b]!) kept.add(c[b]!);
  for (const j of fixed) if (pts[j]?.h !== undefined) kept.add(j);
  for (const j of c) if (!kept.has(j)) pts[j]!.h = undefined;
  return [...kept].sort((a, b) => a - b);
}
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
export async function lay(list: Stretch[], ground: (e: number, n: number) => Promise<number>, register: Register, report: Report = { tunnels: [] }): Promise<Laid[]> {
  const key = (l: Int32Array, last: boolean) => last ? l[l.length - 2] + "/" + l[l.length - 1] : l[0] + "/" + l[1];
  const nodes = new Map<string, { at: [number, number][]; wheels: number; h?: number }>();   // at: [stretch, 0 first end | 1 last end]
  list.forEach((s, i) => { for (const last of [0, 1]) { const k = key(s.line, !!last), n = nodes.get(k) ?? nodes.set(k, { at: [], wheels: 0 }).get(k)!; n.at.push([i, last]); n.wheels = Math.max(n.wheels, s.ends[last]!); } });
  /** A mouth: one end of tunnel, where a drivable road comes in from outside. */
  const mouth = (k: string) => { const n = nodes.get(k)!; return n.at.length === 1 && n.wheels > 1; };
  const along = list.map((s) => { const a = [0]; for (let k = 2; k < s.line.length; k += 2) a.push(a.at(-1)! + Math.hypot(s.line[k]! - s.line[k - 2]!, s.line[k + 1]! - s.line[k - 1]!)); return a; });
  const fromGround = new Set<number>(); const known: (number | undefined)[][] = list.map((s) => { const o: (number | undefined)[] = [], n = s.line.length / 2; for (let k = 0; k < n; k++) { const a = Math.max(0, k - 1), b = Math.min(n - 1, k + 1); o.push(register.at(s.line[k * 2]!, s.line[k * 2 + 1]!, s.line[b * 2]! - s.line[a * 2]!, s.line[b * 2 + 1]! - s.line[a * 2 + 1]!)); } return o; });
  for (const [k, n] of nodes) if (mouth(k)) { const [i, last] = n.at[0]!, p = last ? known[i]!.length - 1 : 0; if (known[i]![p] === undefined) { const [e, no] = k.split("/").map(Number) as [number, number], l = list[i]!.line, q = last ? p - 1 : p + 1, dx = e - l[q * 2]!, dy = no - l[q * 2 + 1]!, d = Math.hypot(dx, dy) || 1; known[i]![p] = Math.round(await ground((e + dx / d * OUT) / 100, (no + dy / d * OUT) / 100)); fromGround.add(i * 1e6 + p); } }
  const heights: (number[] | undefined)[] = list.map(() => undefined), done = new Set<number>();
  let tunnel: Report["tunnels"][number] = { offered: 0, dropped: 0, ground: 0, groundDropped: 0, against: 0, closed: 0, even: 0, at: "" }; const refused = new Set<number>();
  /** Lays one way: stretches in order, each with the end it is entered by. Known heights are joined evenly; before the first and after the last the height stays. */
  const path = (way: [number, number][]) => {
    const pts: { i: number; k: number; s: number; h?: number; g?: boolean }[] = []; let run = 0;
    for (const [i, enter] of way) { const n = list[i]!.line.length / 2; for (let q = 0; q < n; q++) { const k = enter ? n - 1 - q : q; if (q === 0 && pts.length) { const last = pts.at(-1)!; if (known[i]![k] !== undefined && last.h === undefined) last.h = known[i]![k]; continue; } const s = run + Math.abs(along[i]![k]! - along[i]![enter ? n - 1 : 0]!); pts.push({ i, k, s, h: known[i]![k], g: fromGround.has(i * 1e6 + k) }); } run = pts.at(-1)!.s; }
    const sk = key(list[way[0]![0]]!.line, !!way[0]![1]), ek = key(list[way.at(-1)![0]]!.line, !way.at(-1)![1]), start = nodes.get(sk)!, end = nodes.get(ek)!;
    if (start.h !== undefined) pts[0]!.h = start.h; if (end.h !== undefined) pts.at(-1)!.h = end.h;
    // what is measured along this way, kept only where it is nowhere steeper than STEEPEST, from mouth to mouth: a place laid already and a mouth
    // the register measured are always kept; the 12 % chooses among the rest, a mouth read from the ground among them (DEVIATIONS, 18 December:
    // tunnel heights, rule D; mouths from the ground no longer fixed, the road outside eased onto them as from a deck's end)
    const fixed = new Set<number>(); if (start.h !== undefined || (mouth(sk) && pts[0]!.h !== undefined && !pts[0]!.g)) fixed.add(0); if (end.h !== undefined || (mouth(ek) && pts.at(-1)!.h !== undefined && !pts.at(-1)!.g)) fixed.add(pts.length - 1);
    const apart = fixed.size === 2 && Math.abs(pts.at(-1)!.h! - pts[0]!.h!) > STEEPEST * pts.at(-1)!.s;
    // a way between two laid places further apart than that stays closed, as one with no height does (coordinator, 18 Dec)
    if (apart && !mouth(sk) && !mouth(ek)) { if (!refused.has(way[0]![0])) { refused.add(way[0]![0]); tunnel.closed++; } return false; }
    // a way that ends at a mouth, its ends further apart than that: an even line between them, listed
    if (apart) { for (let j = 1; j < pts.length - 1; j++) pts[j]!.h = undefined; tunnel.even++; }
    const offered = pts.flatMap((p, j) => p.h === undefined || fixed.has(j) ? [] : [j]), at = apart ? [0, pts.length - 1] : keep(pts, fixed); if (!at.length) return false;
    for (const j of offered) { const g = fromGround.has(pts[j]!.i * 1e6 + pts[j]!.k), lost = pts[j]!.h === undefined; if (g) { tunnel.ground++; if (lost) tunnel.groundDropped++; } else { tunnel.offered++; if (lost) tunnel.dropped++; } }
    for (let q = 1; q < at.length; q++) { const a = pts[at[q - 1]!]!, b = pts[at[q]!]!; if (Math.abs(b.h! - a.h!) > STEEPEST * (b.s - a.s)) tunnel.against++; }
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
  for (const [k0] of nodes) { if (seen.has(k0)) continue; const part: string[] = [], todo = [k0]; seen.add(k0); report.tunnels.push(tunnel = { offered: 0, dropped: 0, ground: 0, groundDropped: 0, against: 0, closed: 0, even: 0, at: k0 }); while (todo.length) { const k = todo.pop()!; part.push(k); for (const [i, last] of nodes.get(k)!.at) { const o = key(list[i]!.line, !last); if (!seen.has(o)) { seen.add(o); todo.push(o); } } }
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
  const [dir, coarse, register, fine] = process.argv.slice(2) as [string, string, string | undefined, string | undefined], t0 = performance.now();
  const list = stretches(new Int32Array(await Bun.file(dir + "/tunnels.bin").arrayBuffer())), tubes: Int32Array[] = [];
  if (register) for (const f of readdirSync(register).filter((f) => f.endsWith(".json.gz")).sort()) for (const o of JSON.parse(new TextDecoder().decode(Bun.gunzipSync(new Uint8Array(await Bun.file(`${register}/${f}`).arrayBuffer())))).objekter) if (o.geometri?.srid === 5973) tubes.push(...lines(o.geometri.wkt ?? ""));
  const heights = new Heights(async (z, x, y) => { const f = Bun.file(fine && z === 15 ? `${fine}/${z}/${x}/${y}.webp` : `${coarse}/${z}/${x}/${y}.webp`); return await f.exists() ? new Uint8Array(await f.arrayBuffer()) : undefined; }, 64);
  const ground = async (e: number, n: number) => (await heights.over([e - 1, n - 1, e + 1, n + 1], fine ? 15 : 12))(e, n) * 100;
  const report: Report = { tunnels: [] }, laid = await lay(list, ground, new Register(tubes), report); await Bun.write(dir + "/tunnel-heights.bin", write(laid));
  let steep = 0, where = ""; for (const l of laid) { const s = list.find((q) => q.id === l.id && q.from === l.from)!; for (let k = 1; k < l.heights.length; k++) { const run = Math.hypot(s.line[k * 2]! - s.line[k * 2 - 2]!, s.line[k * 2 + 1]! - s.line[k * 2 - 1]!); if (run > 2000) { const g = Math.abs(l.heights[k]! - l.heights[k - 1]!) / run; if (g > steep) { steep = g; where = `${s.line[k * 2]! / 100},${s.line[k * 2 + 1]! / 100}`; } } } }
  const sum = (f: (x: Report["tunnels"][number]) => number) => report.tunnels.reduce((n, x) => n + f(x), 0), t = report.tunnels.filter((x) => x.offered + x.ground), lost = t.filter((x) => x.dropped && x.dropped > x.offered / 4).sort((a, b) => b.dropped / b.offered - a.dropped / a.offered);
  let steep1 = 0, where1 = ""; for (const l of laid) { const s = list.find((q) => q.id === l.id && q.from === l.from)!; for (let k = 1; k < l.heights.length; k++) { const run = Math.hypot(s.line[k * 2]! - s.line[k * 2 - 2]!, s.line[k * 2 + 1]! - s.line[k * 2 - 1]!); if (run >= 100) { const g = (Math.abs(l.heights[k]! - l.heights[k - 1]!) - 1) / run; if (g > steep1) { steep1 = g; where1 = `${s.line[k * 2]! / 100},${s.line[k * 2 + 1]! / 100}`; } } } }
  console.log(JSON.stringify({ "tunnels with heights offered": t.length, "register heights offered": sum((x) => x.offered), "of them dropped": sum((x) => x.dropped), "tunnels that lost any": t.filter((x) => x.dropped).length, "tunnels that lost more than a quarter": lost.length, "mouth grounds offered": sum((x) => x.ground), "of those dropped": sum((x) => x.groundDropped), "tunnels with no register height to begin with": t.filter((x) => !x.offered).length, "tunnels left with no register height": t.filter((x) => x.offered && x.dropped === x.offered).length, "fork heights kept against the rule": sum((x) => x.against), "stretches closed between two laid places more than 12 % apart": sum((x) => x.closed), "ways laid evenly, their ends more than 12 % apart (at)": report.tunnels.filter((x) => x.even).map((x) => x.at), "steepest over 1 m, less 1 cm of rounding, %": +(steep1 * 100).toFixed(2), "at": where1, "lost most (dropped/offered at a point, cm)": lost.slice(0, 15).map((x) => `${x.dropped}/${x.offered} at ${x.at}`) }));
  console.log(JSON.stringify({ seconds: Math.round((performance.now() - t0) / 1000), stretches: list.length, "with heights": laid.length, "left without (closed)": list.length - laid.length, mouths: laid.reduce((n, l) => n + (l.mouths & 1) + (l.mouths >> 1), 0), "register tubes": tubes.length, "steepest over 20 m, %": +(steep * 100).toFixed(1), at: where }));
}
