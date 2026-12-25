// Gives a line that somebody else's data describes (tracks that meet at joints) the shape this page can show: one smooth curve through every joint, near the
// map's own bends, with heights from the ground it lies on, evened as a line of that kind is, and where it is carried over a bridge or through a tunnel.
//   bun worlds/norway/lab/line.ts <line.json> <shape.json> [--steepest 25]
// <line.json> holds `tracks: [{ id, lengthM, shape: [[lon, lat, metres], ...] }]` and `points: [{ stem, main, side, opens: "down" | "up" }]`: at a joint the stem's end meets the
// beginnings of the other two (down), or their ends its beginning (up). <shape.json> gets `{ step, tracks: { id: [lon, lat, height, ...] }, spans: [[id, from, to, kind], ...] }`: a place
// about every `step` metres, evenly from end to end, the height that of the ground it is laid on. Heights are asked of the public service, as the page does.
import { open } from "node:fs/promises"; import { join } from "node:path"; import { lonLat, mercator, national } from "../../../packages/ground/frame.ts"; import { Heights, tilesAt, type Height } from "../../../packages/ground/heights.ts"; import { SIDE } from "../facts.ts"; import { Packs } from "../packs.ts"; import { MAPS, PUBLIC_HEIGHTS } from "./paths.ts";

export type Flat = [number, number];
export interface Joint { stem: string; main: string; side: string; opens: "down" | "up" }
export interface Track { id: string; lengthM: number; shape: [number, number, number][] }
/** m between two places. */ export const STEP = 5;
/** m a smoothed place may lie from the map's line. */ export const OFF = .9;

/** The places of all tracks in one list: a joint is one place that three tracks share. */
export interface Net { of: Map<string, number[]>; count: number; /** Runs of places that go smoothly through, each a list of place numbers. */ runs: number[][] }
export function netOf(tracks: readonly Track[], joints: readonly Joint[]): Net {
  const of = new Map<string, number[]>(); let count = 0; const at = new Map<string, number>(), key = (id: string, end: 0 | 1) => id + "/" + end;
  for (const j of joints) { const k = count++, s = j.opens === "down" ? 1 : 0, o = s ? 0 : 1; at.set(key(j.stem, s), k); at.set(key(j.main, o), k); at.set(key(j.side, o), k); }
  for (const t of tracks) { const n = Math.max(4, Math.round(t.lengthM / STEP)), l = [at.get(key(t.id, 0)) ?? count++]; for (let k = 1; k < n; k++) l.push(count++); l.push(at.get(key(t.id, 1)) ?? count++); of.set(t.id, l); }
  // each track with what it runs into at its end, a little way: the bend is judged over the joint too
  const runs = [...of.values()].map((l) => [...l]), few = (l: number[], end: boolean) => end ? l.slice(-4) : l.slice(0, 4);
  for (const j of joints) for (const leg of [j.main, j.side]) { const a = of.get(j.stem)!, b = of.get(leg)!; runs.push(j.opens === "down" ? [...few(a, true), ...few(b, false).slice(1)] : [...few(b, true), ...few(a, false).slice(1)]); }
  return { of, count, runs };
}
/** The values nearest to `want` (each as much as its weight) whose third differences along the runs are least, `stiff` as much as they count: bends stay bends, kinks go. */
export function even(net: Net, want: Float64Array, weight: Float64Array, stiff: number, second = 0, from?: Float64Array): Float64Array<ArrayBuffer> {
  const seen = new Set<string>(), rows: { at: number[]; by: number[]; w: number }[] = [];
  for (const r of net.runs) for (const [by, w] of [[[-1, 3, -3, 1], stiff], [[1, -2, 1], second]] as [number[], number][]) if (w) for (let k = 0; k + by.length <= r.length; k++) { const at = r.slice(k, k + by.length), id = by.length + ":" + at.join(); if (!seen.has(id)) { seen.add(id); rows.push({ at, by, w }); } }
  const n = net.count, times = (x: Float64Array) => { const y = new Float64Array(n); for (let i = 0; i < n; i++) y[i] = weight[i]! * x[i]!; for (const { at, by, w } of rows) { let s = 0; for (let k = 0; k < at.length; k++) s += by[k]! * x[at[k]!]!; s *= w; for (let k = 0; k < at.length; k++) y[at[k]!]! += by[k]! * s; } return y; };
  const x = Float64Array.from(from ?? want), b = Float64Array.from(want, (v, i) => v * weight[i]!), dot = (p: Float64Array, q: Float64Array) => { let s = 0; for (let i = 0; i < n; i++) s += p[i]! * q[i]!; return s; }, diag = Float64Array.from(weight); for (const { at, by, w } of rows) at.forEach((i, k) => { diag[i]! += w * by[k]! ** 2; });
  const y = times(x), r = b.map((v, i) => v - y[i]!), z = r.map((v, i) => v / diag[i]!), p = Float64Array.from(z); let rz = dot(r, z); const stop = 1e-16 * Math.max(1, dot(b, b.map((v, i) => v / diag[i]!)));
  for (let k = 0; k < 20_000 && rz > stop; k++) { const q = times(p), a = rz / dot(p, q); for (let i = 0; i < n; i++) { x[i]! += a * p[i]!; r[i]! -= a * q[i]!; z[i] = r[i]! / diag[i]!; } const was = rz; rz = dot(r, z); for (let i = 0; i < n; i++) p[i] = z[i]! + rz / was * p[i]!; }
  return x;
}
/** The line's course: the map's, smoothed, no place farther than OFF from where the map has it. */
export function course(net: Net, tracks: readonly Track[]): { x: Float64Array; y: Float64Array; off: number } {
  const X = new Float64Array(net.count), Y = new Float64Array(net.count), mid: Flat = national(tracks[0]!.shape[0]![0], tracks[0]!.shape[0]![1]);
  for (const t of tracks) { const l = net.of.get(t.id)!, s = t.shape.map(([lon, lat, m]) => [...national(lon, lat), m] as const); let k = 1; l.forEach((i, q) => { const m = q / (l.length - 1) * t.lengthM; while (k < s.length - 1 && s[k]![2] < m) k++; const a = s[k - 1]!, b = s[k]!, u = (m - a[2]) / (b[2] - a[2] || 1); X[i] = a[0] + (b[0] - a[0]) * u - mid[0]; Y[i] = a[1] + (b[1] - a[1]) * u - mid[1]; }); }
  const weight = new Float64Array(net.count).fill(1); let x = X, y = Y, off = 0;
  for (let round = 0; round < 60; round++) { x = even(net, X, weight, 400, 0, x); y = even(net, Y, weight, 400, 0, y); off = 0; let more = false; for (let i = 0; i < net.count; i++) { const d = Math.hypot(x[i]! - X[i]!, y[i]! - Y[i]!); off = Math.max(off, d); if (d > OFF) { weight[i]! *= 1 + 2 * (d / OFF - 1) + .3; more = true; } } if (!more) break; }
  return { x: x.map((v) => v + mid[0]), y: y.map((v) => v + mid[1]), off };
}
/** Heights along it: the ground's, where it lies on the ground, evened; a bank or a ditch that the survey sees beside the track counts less the more it stands out. */
export function profile(net: Net, ground: Float64Array, carried: Uint8Array): Float64Array<ArrayBuffer> {
  const weight = Float64Array.from(carried, (c) => c ? 1e-6 : 1); let h = Float64Array.from(ground);
  for (let round = 0; round < 12; round++) { h = even(net, ground, weight, 3e4, 300, h); for (let i = 0; i < net.count; i++) if (!carried[i]) { const d = Math.abs(ground[i]! - h[i]!); weight[i] = d < .15 ? 1 : .15 / d; } }
  return h;
}

if (import.meta.main) {
  const [from, to] = process.argv.slice(2) as [string, string], line = await Bun.file(from).json() as { tracks: Track[]; points: Joint[] }, net = netOf(line.tracks, line.points), c = course(net, line.tracks), round = (v: number, k: number) => Math.round(v * k) / k;
  const packs = new Packs(async (file, a, b) => { const f = await open(join(MAPS.national!, file)).catch(() => undefined); if (!f) return undefined; try { const out = new Uint8Array(b - a); const { bytesRead } = await f.read(out, 0, b - a, a); return out.subarray(0, bytesRead); } finally { await f.close(); } });
  const heights = new Heights(tilesAt(PUBLIC_HEIGHTS), 256), squares = new Map<string, number[]>(); for (let i = 0; i < net.count; i++) { const k = Math.floor(c.x[i]! / SIDE) + "/" + Math.floor(c.y[i]! / SIDE); (squares.get(k) ?? squares.set(k, []).get(k)!).push(i); }
  const ground = new Float64Array(net.count), carried = new Uint8Array(net.count), hidden = new Uint8Array(net.count);
  for (const [k, all] of squares) {
    const [i, j] = k.split("/").map(Number) as [number, number], E = i * SIDE, N = j * SIDE, xs = all.map((q) => c.x[q]!), ys = all.map((q) => c.y[q]!), h: Height = await heights.over([Math.min(...xs) - 4, Math.min(...ys) - 4, Math.max(...xs) + 4, Math.max(...ys) + 4], 15), f = await packs.get(i, j);
    const rails = [...(f?.roads ?? []).filter((r) => r.kind === "rail").map((r) => ({ l: r.line, as: r.tunnel ? 2 : r.bridge ? 1 : 0 })), ...(f?.decks ?? []).filter((d) => d.kind === "rail").map((d) => ({ l: d.line, as: 1 }))];
    for (const q of all) { const x = c.x[q]!, y = c.y[q]!; ground[q] = (h(x, y) * 2 + h(x + 1, y) + h(x - 1, y) + h(x, y + 1) + h(x, y - 1)) / 6; let least = 4, as = 0; for (const r of rails) for (let v = 1; v < r.l.length / 2; v++) { const ax = r.l[v * 2 - 2]! / 100 + E, ay = r.l[v * 2 - 1]! / 100 + N, dx = r.l[v * 2]! / 100 + E - ax, dy = r.l[v * 2 + 1]! / 100 + N - ay, t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1))), d = Math.hypot(x - ax - t * dx, y - ay - t * dy); if (d < least - .05) { least = d; as = r.as; } } carried[q] = as ? 1 : 0; hidden[q] = as === 2 ? 1 : 0; }
  }
  const h = profile(net, ground, carried), tracks: Record<string, number[]> = {}, spans: [string, number, number, string][] = []; let steep = 0, jolt = 0, bump = 0, sharp = Infinity;
  for (const t of line.tracks) { const l = net.of.get(t.id)!, step = t.lengthM / (l.length - 1); tracks[t.id] = l.flatMap((q) => { const [lon, lat] = lonLat(...mercator(c.x[q]!, c.y[q]!)); return [round(lon, 1e7), round(lat, 1e7), round(h[q]!, 1e3)]; });
    for (const [as, kind] of [[0, "bridge"], [1, "tunnel"]] as const) { let k = 0; while (k < l.length) { const is = (q: number) => carried[l[q]!] && hidden[l[q]!] === as; if (!is(k)) { k++; continue; } const a = k; while (k < l.length && is(k)) k++; spans.push([t.id, round(Math.max(0, a - .5) * step, 10), round(Math.min(l.length - 1, k - .5) * step, 10), kind]); } }
    for (let k = 1; k < l.length; k++) { const s = (h[l[k]!]! - h[l[k - 1]!]!) / step; steep = Math.max(steep, Math.abs(s)); if (k > 1) { const [a, b, d] = [l[k - 2]!, l[k - 1]!, l[k]!], u = [c.x[b]! - c.x[a]!, c.y[b]! - c.y[a]!] as const, v = [c.x[d]! - c.x[b]!, c.y[d]! - c.y[b]!] as const, turn = Math.abs(Math.atan2(u[0] * v[1] - u[1] * v[0], u[0] * v[0] + u[1] * v[1])); sharp = Math.min(sharp, step / (turn || 1e-9)); jolt = Math.max(jolt, Math.abs(s - (h[b]! - h[a]!) / step)); } if (!carried[l[k]!]) bump = Math.max(bump, Math.abs(h[l[k]!]! - ground[l[k]!]!)); } }
  await Bun.write(to, JSON.stringify({ step: STEP, tracks, spans }) + "\n"); const most = Number(process.argv[process.argv.indexOf("--steepest") + 1]) || 25;
  console.log(JSON.stringify({ places: net.count, offTheMap: round(c.off, 100), sharpestBend: Math.round(sharp), steepestPerMille: round(steep * 1000, 10), joltPerMille: round(jolt * 1000, 100), mostFromTheGround: round(bump, 100), spans }, null, 1)); if (steep * 1000 > most) throw new Error(`steeper than ${most} per thousand`);
}
