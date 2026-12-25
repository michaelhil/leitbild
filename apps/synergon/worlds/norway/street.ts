// Distances to road, drive and wall on a sheet, and ways one can walk along. Chance always comes from a thing's own place.
import { FRAME, type P, type Road } from "./data.ts"; import { chance } from "./town.ts"; import { WIDE } from "./ways.ts";
export interface Sheet { x: number; z: number; step: number; n: number; data: Float32Array /* road, hard drive, gravel, wall: metres to each */ }
export { WIDE }; export const seed = (x: number, z: number, k = 0) => chance((Math.imul(Math.round(x * 10) + 7919, 73856093) ^ Math.imul(Math.round(z * 10) + 104729, 19349663)) + k * 7907);
/** P2: a national place in whole decimetres, by way of whole centimetres, so that a place on a 5 cm tie rounds the same way in every frame (float noise from the frame's offset decided it before). */ export const dm = (v: number) => Math.round(Math.round(v * 100) / 10);
export const here = (x: number, z: number, k = 0) => seed(dm(x + FRAME.e) / 10, dm(z - FRAME.n) / 10, k); /* P2: chance from a thing's place in the national grid, the same in every tile */ export const segs = (l: P[]) => l.slice(1).map((q, i) => [l[i]!, q] as const);
export const span = (v: number, o: number, s: Sheet) => Math.max(0, Math.min(s.n - 1, Math.round((v - o) / s.step)));
/** Every cell within `half` + `reach` of the segment a-b takes its distance to it, less `half`, where that is less than it holds. Nothing is made per
 *  cell, and the distance is Math.sqrt(x * x + z * z), several times quicker than Math.hypot (the cells keep their values to the bit, in Bun and V8). */
export function paint(s: Sheet, channel: number, a: P, b: P, half: number, reach = 7, data = s.data, wide = 4) {
  const ax = a[0], az = a[1], dx = b[0] - ax, dz = b[1] - az, L = dx * dx + dz * dz || 1, x0 = span(Math.min(ax, b[0]) - half - reach, s.x, s), x1 = span(Math.max(ax, b[0]) + half + reach, s.x, s), z0 = span(Math.min(az, b[1]) - half - reach, s.z, s), z1 = span(Math.max(az, b[1]) + half + reach, s.z, s);
  for (let j = z0; j <= z1; j++) { const pz = s.z + j * s.step; for (let i = x0; i <= x1; i++) { const px = s.x + i * s.step, t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / L)), ex = ax + dx * t - px, ez = az + dz * t - pz, d = Math.sqrt(ex * ex + ez * ez) - half, k = (j * s.n + i) * wide + channel; if (d < data[k]!) data[k] = d; } }
}
/** A road, and the roads it goes on in: another piece of the same way, or the straightest way of its kind at a joint. */
export interface Linked extends Road { next?: Linked[] }
/** Finds them, joint by joint, so that the answer never depends on what else is known. */
export function link(roads: Road[]): Linked[] {
  const out: Linked[] = roads.map((r) => ({ ...r, next: [] })), ends = new Map<string, { r: Linked; u: P; last: boolean }[]>(), key = (p: P) => Math.round(p[0] * 100) + "/" + Math.round(p[1] * 100);
  for (const r of out) for (const last of [false, true]) { const a = last ? r.line.at(-1)! : r.line[0]!, b = last ? r.line.at(-2)! : r.line[1]!, l = Math.hypot(a[0] - b[0], a[1] - b[1]) || 1, k = key(a); (ends.get(k) ?? ends.set(k, []).get(k)!).push({ r, u: [(a[0] - b[0]) / l, (a[1] - b[1]) / l], last }); }
  for (const l of ends.values()) { const pairs: { a: typeof l[number]; b: typeof l[number]; straight: number }[] = []; l.forEach((a, i) => l.slice(i + 1).forEach((b) => { if (a.r === b.r || a.r.kind !== b.r.kind) return; const one = a.r.id !== undefined && a.r.id === b.r.id && a.last !== b.last, straight = one ? 2 : Math.round(-1e6 * (a.u[0] * b.u[0] + a.u[1] * b.u[1])) / 1e6; if (straight >= .8) pairs.push({ a, b, straight }); })); const used = new Set<typeof l[number]>(); for (const { a, b } of pairs.sort((p, q) => q.straight - p.straight)) { if (used.has(a) || used.has(b)) continue; used.add(a); used.add(b); a.r.next!.push(b.r); b.r.next!.push(a.r); } }
  return out;
}
/** Distances to the nearest road on a sheet; where two roads meet, the corner between them is rounded. */
export function sheet(x: number, z: number, step: number, n: number, roads: Linked[], corner: number): Sheet {
  const s: Sheet = { x, z, step, n, data: new Float32Array(n * n * 4).fill(9) }, first = new Int32Array(n * n).fill(-1), second = new Float32Array(n * n).fill(9), one = new Float32Array(n * n).fill(9), far = x + n * step, deep = z + n * step, kin = roads.map((r) => new Set([r, ...r.next ?? [], ...(r.next ?? []).flatMap((q) => q.next ?? [])]));
  for (const pass of corner ? [0, 1] : [0]) roads.forEach((r, me) => { const xs = r.line.map((p) => p[0]), zs = r.line.map((p) => p[1]), x0 = Math.min(...xs) - 12, x1 = Math.max(...xs) + 12, z0 = Math.min(...zs) - 12, z1 = Math.max(...zs) + 12; if (x1 < x || x0 > far || z1 < z || z0 > deep) return; const I0 = span(x0, x, s), I1 = span(x1, x, s), J0 = span(z0, z, s), J1 = span(z1, z, s);
    for (const [a, b] of segs(r.line)) if (Math.max(a[0], b[0]) > x - 12 && Math.min(a[0], b[0]) < far + 12 && Math.max(a[1], b[1]) > z - 12 && Math.min(a[1], b[1]) < deep + 12) paint(s, 0, a, b, WIDE[r.kind]! / 2, 7, one, 1);
    for (let j = J0; j <= J1; j++) for (let i = I0; i <= I1; i++) { const k = j * n + i, d = one[k]!; if (d === 9) continue; one[k] = 9; if (!pass) { if (d < s.data[k * 4]!) { s.data[k * 4] = d; first[k] = me; } } else if (d < second[k]! && !kin[me]!.has(roads[first[k]!]!)) second[k] = d; } });
  if (corner) for (let i = 0; i < n * n; i++) { const a = s.data[i * 4]!, b = second[i]!; if (a > -1 && a < corner && b < corner) s.data[i * 4] = Math.min(a, corner - Math.hypot(corner - Math.max(a, 0), corner - b)); }
  return s;
}
export const read = (s: Sheet, c: number, x: number, z: number) => { const u = Math.max(0, Math.min(s.n - 1.001, (x - s.x) / s.step)), v = Math.max(0, Math.min(s.n - 1.001, (z - s.z) / s.step)), i = Math.floor(u), j = Math.floor(v), f = (a: number, b: number) => s.data[(b * s.n + a) * 4 + c]!, p = u - i, q = v - j; return (f(i, j) * (1 - p) + f(i + 1, j) * p) * (1 - q) + (f(i, j + 1) * (1 - p) + f(i + 1, j + 1) * p) * q; };
/** The lines where the distance is nought, the road on their left. */
export function edges(s: Sheet): P[][] {
  const next = new Map<string, [P, string]>(), starts = new Set<string>(), val = (i: number, j: number) => s.data[(j * s.n + i) * 4]!;
  for (let j = 0; j < s.n - 1; j++) for (let i = 0; i < s.n - 1; i++) { const c = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]] as const, v = c.map(([a, b]) => val(a, b)); if (v.every((q) => q < 0) || v.every((q) => q >= 0)) continue; const cross: { key: string; p: P; into: boolean }[] = []; for (let k = 0; k < 4; k++) { const a = c[k]!, b = c[(k + 1) % 4]!, va = v[k]!, vb = v[(k + 1) % 4]!; if (va < 0 === vb < 0) continue; const t = va / (va - vb); cross.push({ key: k === 0 ? `h${a}` : k === 1 ? `v${a}` : k === 2 ? `h${b}` : `v${b}`, p: [s.x + (a[0] + (b[0] - a[0]) * t) * s.step, s.z + (a[1] + (b[1] - a[1]) * t) * s.step], into: vb < 0 }); }
    for (const a of cross.filter((q) => q.into)) { const b = cross.find((q) => !q.into)!; next.set(a.key, [a.p, b.key]); starts.add(b.key); } }
  const out: P[][] = [], order = [...next.keys()].sort((a, b) => Number(starts.has(a)) - Number(starts.has(b)));
  for (const k of order) { if (!next.has(k)) continue; const line: P[] = []; let at = k; for (let e; (e = next.get(at));) { next.delete(at); line.push(e[0]); at = e[1]; } if (line.length > 6) out.push(line); }
  return out.map((l) => { let q = l; for (let k = 0; k < 3; k++) q = q.map((p, i) => i && i < q.length - 1 ? [(q[i - 1]![0] + 2 * p[0] + q[i + 1]![0]) / 4, (q[i - 1]![1] + 2 * p[1] + q[i + 1]![1]) / 4] as P : p); return q.filter((_, i) => i % 2 === 0 || i === q.length - 1); });
}
export const along = (line: P[]) => { const at = [0]; for (const [a, b] of segs(line)) at.push(at.at(-1)! + Math.hypot(b[0] - a[0], b[1] - a[1])); return { length: at.at(-1)!, at(s: number, side = 0): { p: P; t: P; r: P } { let i = 1; while (i < line.length - 1 && at[i]! < s - 1e-6) i++; /* a place on a corner, to within a micrometre, takes the segment before it in every square: each works its lengths out in its own frame, and the last digit of a sum must not choose */ const a = line[i - 1]!, b = line[i]!, l = at[i]! - at[i - 1]! || 1, k = (s - at[i - 1]!) / l, t: P = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], r: P = [-t[1], t[0]]; return { p: [a[0] + t[0] * k * l + r[0] * side, a[1] + t[1] * k * l + r[1] * side], t, r }; } }; };
export const COVER = { garden: 0, wood: 1, rock: 2, pitch: 3, meadow: 4, water: 5, built: 6 } as const;
export const WIRE = .011;
/** Metres above the sea at which a bridge's deck lies, `t` metres from its beginning of `long`: a slight rise between its banks. */
/** How far past its own ends a deck is still found, metres: a point that lies on a deck's end, rounded, still finds it (N10). */
export const DECK_END = .05;
/** How far a deck rises over that to leave room for a train: `by` metres, `at` metres from its beginning, down to nothing at its ends. */
export interface Rise { at: number; by: number }
/** How deep a deck of a length is under its surface, m. */ export const deepOf = (long: number) => Math.min(1.1, .35 + long * .012);
const gentle = (u: number) => { const v = Math.max(0, Math.min(1, u)); return v * v * (3 - 2 * v); };
export const deckAt = (d: { y0: number; y1: number; kind: string; rise?: Rise }, t: number, long: number) => d.kind === "quay" ? d.y0 + (d.y1 - d.y0) * t / long + .02 : (d.rise ? d.rise.by * gentle(t < d.rise.at ? t / d.rise.at : (long - t) / (long - d.rise.at)) : 0) + d.y0 + (d.y1 - d.y0) * t / long + 4 * Math.min(.9, long * .009) * t / long * (1 - t / long) + (WIDE[d.kind] ? .06 : .1);
