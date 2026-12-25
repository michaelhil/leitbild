// What is seen of a tunnel (anywhere-norway/cases/TUNNELS.md, 5 to 7): a plain lined tube by rule from the road's width, walls and a vault over
// the road and its edge lines, a lamp every 20 m, a concrete collar at each mouth. The ground is opened only at the mouths, cut along the
// tube within 30 m of one (`openings`). Deeper in, where an even floor comes so near the ground that the tube would stand out of it, two things are drawn by
// where the eye is: the ground there only while the eye is outside every tube, those pieces of tube only while it is inside one; and what lies on that ground, the map's tracks and fences, goes with it (`crossed`). So nothing of the
// outside shows inside, and nothing of the tube outside but at its mouths. The floor is the height the bake gave each point, slid onto the ground near a mouth (./ways.ts, heightOn); ./make.ts reads
// it with the page's own height function, so picture and driving engine stand on the same floor.
import type { P, Road } from "./data.ts"; import { WIDE } from "./street.ts"; import { At, type Batch, KIND, rgb, type C3 } from "./town.ts";
/** A metre beside the road, walls to 3.2 m, a vault 0.6 of the half width higher; a lamp every 20 m, the first 10 m in; a collar 1.2 m broad and 1 m deep. */
const SHOULDER = 1, WALL = 3.2, ARCH = .6, LAMPS = 20, ARCS = 10, COLLAR = 1.2, DEEP = 1;
/** How far into a tube from a mouth the ground is opened, metres. */
export const MOUTH = 30;
/** How far before a mouth the ground is cut at least, metres: it begins to rise some 1.5 m before one. */
export const FRONT = 2;
/** Half the width of a tube for a road of this kind, or for a track (only of a line that is told, ./course.ts: the map knows no floor of the others), metres. */
export const halfOf = (kind: string) => kind === "rail" ? 3.5 : (WIDE[kind] ?? 0) / 2 + SHOULDER;
export interface Tube { line: P[]; y: number[]; run: number[]; half: number; road: number; box: [number, number, number, number]; mouth: [boolean, boolean] }
export const crown = (half: number) => WALL + ARCH * half;
/** The tunnels of a place that have a floor under every point. */
export function tubes(roads: Road[]): Tube[] {
  const out: Tube[] = [];
  for (const r of roads) { if (!r.tunnel || !r.heights || !WIDE[r.kind] && r.kind !== "rail" || r.line.length < 2 || r.heights.some((h) => !Number.isFinite(h))) continue;
    const run = [0]; for (let k = 1; k < r.line.length; k++) run.push(run.at(-1)! + Math.hypot(r.line[k]![0] - r.line[k - 1]![0], r.line[k]![1] - r.line[k - 1]![1]));
    const road = (WIDE[r.kind] ?? 0) / 2, half = halfOf(r.kind), xs = r.line.map((p) => p[0]), zs = r.line.map((p) => p[1]);
    out.push({ line: r.line, y: r.heights, run, half, road, box: [Math.min(...xs) - half, Math.max(...xs) + half, Math.min(...zs) - half, Math.max(...zs) + half], mouth: r.mouth ?? [false, false] }); }
  return out;
}
/** The floor `s` metres along a tube. */
export const floorAt = (t: Tube, s: number) => { const q = Math.max(0, Math.min(t.run.at(-1)!, s)); let k = 1; while (k < t.run.length - 1 && t.run[k]! < q) k++; const a = t.run[k - 1]!, b = t.run[k]!; return t.y[k - 1]! + (t.y[k]! - t.y[k - 1]!) * ((q - a) / (b - a || 1)); };
/** How far `s` metres along a tube lies from its nearer mouth (Infinity: it has none in this square). */
const fromMouth = (t: Tube, s: number) => Math.min(t.mouth[0] ? s : Infinity, t.mouth[1] ? t.run.at(-1)! - s : Infinity);
/** Whether something lying at `y` at x, z is inside a tube, within its walls, between its ends, above its floor and under its vault: 0 not,
 * 1 within 30 m of a mouth (ground there is opened), 2 deeper in (ground there is drawn only while the eye is outside every tube; from .3 m under the floor, or the two would show through each other). `front`: 1 too so far before a mouth. */
export function zone(list: Tube[], x: number, z: number, y: number, front = 0): 0 | 1 | 2 {
  let found: 0 | 1 | 2 = 0;
  for (const t of list) { if (x < t.box[0] || x > t.box[1] || z < t.box[2] || z > t.box[3]) continue;
    for (let k = 1; k < t.line.length; k++) { const a = t.line[k - 1]!, b = t.line[k]!, dx = b[0] - a[0], dz = b[1] - a[1], l2 = dx * dx + dz * dz || 1, u = ((x - a[0]) * dx + (z - a[1]) * dz) / l2;
      const l = Math.sqrt(l2), last = t.line.length - 1; if (u < (k === 1 && t.mouth[0] ? -front / l : 0) || u > (k === last && t.mouth[1] ? 1 + front / l : 1)) continue;   // a bend's outer corner is left closed; past either end is outside
      const across = Math.abs((x - a[0]) * dz - (z - a[1]) * dx) / l; if (across > t.half + .3) continue;
      const s = t.run[k - 1]! + u * (t.run[k]! - t.run[k - 1]!), f = floorAt(t, s), at = fromMouth(t, s) <= MOUTH; if (y > f + (at ? .05 : -.3) && y < f + crown(t.half) + .3) { if (at) return 1; found = 2; } } }
  return found;
}
/** Whether a tree or a bush that stands at x, z on ground of height `y`, so high and its leaves so far to each side, reaches into the room of a tube: one beside a tunnel that lies as low as the ground there, such as a snow shed, does with its crown. */
export const grownInto = (list: Tube[], x: number, z: number, y: number, high: number, wide: number): boolean => list.some((t) => {
  if (x < t.box[0] - wide || x > t.box[1] + wide || z < t.box[2] - wide || z > t.box[3] + wide) return false;
  for (let k = 1; k < t.line.length; k++) { const a = t.line[k - 1]!, b = t.line[k]!, dx = b[0] - a[0], dz = b[1] - a[1], u = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1)));
    if (Math.hypot(x - a[0] - u * dx, z - a[1] - u * dz) > t.half + .3 + wide) continue; const f = floorAt(t, t.run[k - 1]! + u * (t.run[k]! - t.run[k - 1]!)); if (y < f + crown(t.half) + .3 && y + high > f) return true; }
  return false; });
/** Room that is opened at a mouth: a body with flat sides, each as a, b, c, d with a·x + b·y + c·z + d over 0 inside, the first two across the way, the fifth its floor; which of those two stands before a mouth; and what it reaches over on the ground. */
export interface Opening { sides: [number, number, number, number][]; before: [boolean, boolean]; box: [number, number, number, number] }
/** The openings of a place's tubes, piece by piece from `front` metres before each mouth, where its collar stands, to `past` metres beyond the 30: the ground is cut along them (`outside`). At a bend two pieces meet at half its angle. */
export function openings(list: Tube[], front: number, past: number): Opening[] {
  const out: Opening[] = [];
  for (const t of list) { const long = t.run.at(-1)!, reach = t.half + .3, way = (k: number): P => { const a = t.line[k - 1]!, b = t.line[k]!, l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; }, runs: [number, number][] = [];
    if (t.mouth[0]) runs.push([-front, Math.min(MOUTH + past, t.mouth[1] ? long + front : long)]); if (t.mouth[1] && !(runs[0] && runs[0][1] >= long + front)) runs.push([Math.max(long - MOUTH - past, t.mouth[0] ? -front : 0), long + front]);
    for (const [from, to] of runs) for (let k = 1; k < t.line.length; k++) { const last = k === t.line.length - 1, r0 = k === 1 ? -Infinity : t.run[k - 1]!, r1 = last ? Infinity : t.run[k]!; if (Math.max(from, r0) >= Math.min(to, r1)) continue;
      const a = t.line[k - 1]!, d = way(k), l = t.run[k]! - t.run[k - 1]!, y = t.y[k - 1]!, climb = (t.y[k]! - y) / (l || 1), lies = climb * (d[0] * a[0] + d[1] * a[1]) - y, sides: Opening["sides"] = [];
      /** Across the way at a place: square to it, or where two pieces meet at half their angle. `on`: 1 the room begins there, -1 it ends. */
      const across = (at: P, n: P, on: 1 | -1) => { const m = Math.hypot(n[0], n[1]) || 1; sides.push([on * n[0] / m, 0, on * n[1] / m, -on * (n[0] * at[0] + n[1] * at[1]) / m]); }, spot = (s: number): P => [a[0] + d[0] * (s - t.run[k - 1]!), a[1] + d[1] * (s - t.run[k - 1]!)], joint = (q: number): P => { const o = way(q), e = way(q + 1); return [o[0] + e[0], o[1] + e[1]]; };
      if (r0 > from) across(a, joint(k - 1), 1); else across(spot(from), d, 1); if (r1 < to) across(t.line[k]!, joint(k), -1); else across(spot(to), d, -1);
      for (const o of [1, -1]) sides.push([-d[1] * o, 0, d[0] * o, reach - o * (d[0] * a[1] - d[1] * a[0])]);
      sides.push([-climb * d[0], 1, -climb * d[1], lies - .05], [climb * d[0], -1, climb * d[1], crown(t.half) + .3 - lies]);
      const p = spot(Math.max(from, r0 - reach)), q = spot(Math.min(to, r1 + reach)); out.push({ sides, before: [k === 1 && from === -front, last && to === long + front], box: [Math.min(p[0], q[0]) - reach, Math.max(p[0], q[0]) + reach, Math.min(p[1], q[1]) - reach, Math.max(p[1], q[1]) + reach] }); } }
  return out;
}
/** How far under a tunnel's floor the earth of a cut edge reaches, m: under the strip before the collar too (`draw`). */
const UNDER = .04;
/** Whether a flat piece is more than a line or a point: over a square millimetre. */
const large = (ring: number[][]) => { let x = 0, y = 0, z = 0; for (let k = 0; k < ring.length; k++) { const a = ring[k]!, b = ring[(k + 1) % ring.length]!; x += a[1]! * b[2]! - a[2]! * b[1]!; y += a[2]! * b[0]! - a[0]! * b[2]!; z += a[0]! * b[1]! - a[1]! * b[0]!; } return Math.hypot(x, y, z) / 2 > 1e-6; };
/** What of a flat piece with corners `ring` (x, y, z, and whatever goes with each) lies outside every opening, as pieces that go round the same way; the very piece where nothing is cut off.
 * `step`: told of every edge that the cut leaves standing over the floor, before a mouth, beside the way or where the ground rises from the floor: its two ends, a little under the floor below each, and the way level into the room. One would look under the ground there from inside. An edge wholly over the vault is not told. */
export function outside(ring: number[][], list: Opening[], step?: (a: number[], b: number[], floor: [number, number], into: P) => void): number[][][] {
  let all = [ring]; const x0 = Math.min(...ring.map((p) => p[0]!)), x1 = Math.max(...ring.map((p) => p[0]!)), z0 = Math.min(...ring.map((p) => p[2]!)), z1 = Math.max(...ring.map((p) => p[2]!));
  for (const { sides, before, box } of list) { if (x0 > box[1] || x1 < box[0] || z0 > box[3] || z1 < box[2]) continue;
    all = all.flatMap((piece) => { const over = (p: number[], [a, b, c, d]: Opening["sides"][number]) => a * p[0]! + b * p[1]! + c * p[2]! + d; if (sides.some((s) => piece.every((p) => over(p, s) <= 1e-6))) return [piece];
      const kept: number[][][] = []; let rest = piece;
      for (const s of sides) { const part = (on: 1 | -1) => rest.flatMap((b, k) => { const a = rest[(k + rest.length - 1) % rest.length]!, u = over(a, s) * on, v = over(b, s) * on, mid = () => a.map((q, i) => q + (b[i]! - q) * u / (u - v)); return v >= 0 ? u < 0 ? [mid(), b] : [b] : u > 0 ? [mid()] : []; }), off = part(-1); if (large(off)) { kept.push(off); const n = sides.indexOf(s); if (step && (n < 2 ? before[n] : n < 5 && (before[0] || before[1]))) off.forEach((b, k) => { const a = off[(k + off.length - 1) % off.length]!, high = over(a, sides[4]!) + .05 + UNDER, low = over(b, sides[4]!) + .05 + UNDER, dx = b[0]! - a[0]!, dz = b[2]! - a[2]!, l = Math.hypot(dx, dz);
        if (l < 1e-6 || Math.abs(over(a, s)) > 1e-6 || Math.abs(over(b, s)) > 1e-6 || Math.max(high, low) < .01 || Math.max(over(a, sides[5]!), over(b, sides[5]!)) < 0) return; const away = off.reduce((sum, p) => sum + (p[0]! - a[0]!) * dz - (p[2]! - a[2]!) * dx, 0) > 0 ? -1 : 1; step(a, b, [a[1]! - Math.max(0, high), b[1]! - Math.max(0, low)], [away * dz / l, -away * dx / l]); }); } rest = part(1); if (rest.length < 3) break; }
      return kept; }); }
  return all;
}
/** The same for a piece of something that lies on the ground from `a` to `e` and `half` metres to each side, a track or a fence: 1 if any of it is in the opened ground, else 2 if any of it is in a tube. */
export function crossed(list: Tube[], a: P, e: P, half: number, ground: (x: number, z: number) => number): 0 | 1 | 2 {
  if (!list.length) return 0; const dx = e[0] - a[0], dz = e[1] - a[1], l = Math.hypot(dx, dz) || 1, n = Math.max(1, Math.ceil(l / 2)); let found: 0 | 1 | 2 = 0;
  for (let k = 0; k <= n; k++) for (const o of half ? [-half, 0, half] : [0]) { const x = a[0] + dx * k / n - dz / l * o, z = a[1] + dz * k / n + dx / l * o, at = zone(list, x, z, ground(x, z), FRONT); if (at === 1) return 1; if (at) found = at; }
  return found;
}
/** Takes out of a batch every triangle that reaches into a tube, seen at places a metre apart, and gives them: what stands on the ground over a shallow tunnel, or the foot of its wall, comes through the vault. `own`: where the tubes' own pieces lie, from and to; they stay. */
export function reaching(list: Tube[], { pos, idx }: Pick<Batch, "pos" | "idx">, own: readonly [number, number]): number[] {
  if (!list.length) return []; const out: number[] = [], levels = list.map((t) => [Math.min(...t.y) - .3, Math.max(...t.y) + crown(t.half) + .3] as const); let kept = 0;
  const inside = (a: number, b: number, c: number) => {
    const v = (i: number, o: number) => pos[i * 3 + o]!, low = [0, 1, 2].map((o) => Math.min(v(a, o), v(b, o), v(c, o))), high = [0, 1, 2].map((o) => Math.max(v(a, o), v(b, o), v(c, o))), by = list.filter((t, k) => high[0]! > t.box[0] - .3 && low[0]! < t.box[1] + .3 && high[2]! > t.box[2] - .3 && low[2]! < t.box[3] + .3 && high[1]! > levels[k]![0] && low[1]! < levels[k]![1]);
    if (!by.length) return false; const n = Math.max(2, Math.ceil(Math.max(...[0, 1, 2].map((o) => high[o]! - low[o]!)))); for (let p = 0; p <= n; p++) for (let q = 0; q <= n - p; q++) { const at = (o: number) => v(a, o) + (v(b, o) - v(a, o)) * p / n + (v(c, o) - v(a, o)) * q / n; if (zone(by, at(0), at(2), at(1))) return true; } return false; };
  for (let k = 0; k < idx.length; k += 3) { const a = idx[k]!, b = idx[k + 1]!, c = idx[k + 2]!; if ((k < own[0] || k >= own[1]) && inside(a, b, c)) out.push(a, b, c); else { idx[kept] = a; idx[kept + 1] = b; idx[kept + 2] = c; kept += 3; } }
  idx.length = kept; return out;
}
/** Whether a house with this ground plan, from `low` to `high`, stands in a tube. */
export const housed = (list: Tube[], ring: P[], low: number, high: number) => list.some((t) => ring.some((a, k) => { const e = ring[(k + 1) % ring.length]!, n = Math.max(1, Math.ceil(Math.hypot(e[0] - a[0], e[1] - a[1]) / 2));
  for (let q = 0; q < n; q++) for (let y = low; y < high + 2; y += 2) if (zone([t], a[0] + (e[0] - a[0]) * q / n, a[1] + (e[1] - a[1]) * q / n, Math.min(y, high))) return true; return false; }));
/** How far forward, for each metre to the right, a tube is cut at `s`: at a bend both pieces end at half its angle, so that their walls meet; nothing elsewhere. */
export function cut(t: Tube, s: number): number { const k = t.run.findIndex((r) => Math.abs(r - s) < 1e-6); if (k < 1 || k >= t.line.length - 1) return 0; const [a, b, c] = [t.line[k - 1]!, t.line[k]!, t.line[k + 1]!], turn = Math.atan2(c[1] - b[1], c[0] - b[0]) - Math.atan2(b[1] - a[1], b[0] - a[0]); return Math.tan(Math.atan2(Math.sin(turn), Math.cos(turn)) / 2); }
/** The profile: walls and vault from the left foot over the top to the right foot, across and up from the road's middle. */
const profile = (half: number, wall = WALL): [number, number][] => { const o: [number, number][] = [[-half, 0], [-half, wall]]; for (let k = 1; k < ARCS; k++) { const a = Math.PI - Math.PI * k / ARCS; o.push([half * Math.cos(a), wall + ARCH * half * Math.sin(a)]); } o.push([half, wall], [half, 0]); return o; };
const LINING = rgb("#8e8b85"), ROAD = rgb("#3b3a38"), WHITE = rgb("#d8d6cf"), LAMP = rgb("#fff1c8"), CONCRETE = rgb("#a19e97"), DIM = { high: [0, 0, 0, 0] };
type Pieces = (line: P[], long: number, f: (a: P, e: P, s: number, s1: number) => void) => void;
/** A tube's pieces in a part of a square, those whose middle the part owns (`pieces`, ./squares.ts), and a collar at each mouth the part owns.
 * A piece that reaches into one of `through`, the tubes of a told track, is left out: the map knows how deep a road's tunnel lies, but a track's only at its ends, so the two can meet.
 * `front`: how far before a mouth the ground is cut (`openings`).
 * A piece more than 30 m from a mouth whose vault or walls come within 0.3 m of the ground goes to `inner`, drawn only while the eye is inside. */
export function draw(t: Tube, to: { b: Batch; decals: Batch }, inner: { b: Batch; decals: Batch }, level: number, pieces: Pieces, own: (p: P) => boolean, ground: (x: number, z: number) => number, through: Tube[] = [], front = DEEP) {
  const pro = profile(t.half), top = crown(t.half);
  pieces(t.line, level > 1 ? 4 : 8, (a, e, s0, s1) => {
    const l = Math.hypot(e[0] - a[0], e[1] - a[1]), ya = floorAt(t, s0), d = floorAt(t, s1) - ya, G = new At(a[0], ya, a[1], Math.atan2(e[1] - a[1], e[0] - a[0])), c0 = cut(t, s0), c1 = -cut(t, s1), at = (end: 0 | 1, y: number, z: number): C3 => end ? [l + z * c1, y + d, z] : [z * c0, y, z];
    if (through.length && [0, .25, .5, .75, 1].some((v) => [[0, 0] as const, ...pro].some(([z, y]) => { const p = G.p(v * l, 0, z); return zone(through, p[0], p[2], ya + d * v + y); }))) return;
    const near = (v: number) => [[0, top], [-t.half, WALL], [t.half, WALL]].some(([z, y]) => { const p = G.p(v * l, 0, z!); return ground(p[0], p[2]) < ya + d * v + y! + .3; }), { b, decals } = fromMouth(t, (s0 + s1) / 2) > MOUTH && [0, .5, 1].some(near) ? inner : to;
    for (let k = 1; k < pro.length; k++) { const [z0, y0] = pro[k - 1]!, [z1, y1] = pro[k]!; b.quad(G, at(0, y0, z0), at(1, y0, z0), at(1, y1, z1), at(0, y1, z1), KIND.concrete, LINING, DIM); }
    b.quad(G, at(0, .01, t.half), at(1, .01, t.half), at(1, .01, -t.half), at(0, .01, -t.half), KIND.asphalt, ROAD, DIM);
    if (level > 1 && t.road) for (const z of [-(t.road - .15), t.road - .15]) decals.quad(G, [0, .016, z + .07], [l, d + .016, z + .07], [l, d + .016, z - .07], [0, .016, z - .07], KIND.plain, WHITE);
    for (let m = Math.ceil((s0 - LAMPS / 2) / LAMPS) * LAMPS + LAMPS / 2; m < s1; m += LAMPS) { const x = m - s0, y = top - .12 + d * x / l; b.box(G, x - .6, y - .14, -.13, x + .6, y, .13, KIND.plain, LAMP, "rlfbu"); }
  });
  // a collar round each mouth: its face, its outer shell and its inside, a metre out of the hill
  const { b } = to; for (const end of [0, 1] as const) { if (!t.mouth[end]) continue; const p = end ? t.line.at(-1)! : t.line[0]!, q = end ? t.line.at(-2)! : t.line[1]!; if (!own(p)) continue;
    const G = new At(p[0], floorAt(t, end ? t.run.at(-1)! : 0), p[1], Math.atan2(q[1] - p[1], q[0] - p[0])), outer = profile(t.half + COLLAR, WALL + COLLAR * ARCH), c = (x: number, z: number, y: number): C3 => [x, y, z];
    for (let k = 1; k < pro.length; k++) { const [z0, y0] = pro[k - 1]!, [z1, y1] = pro[k]!, [Z0, Y0] = outer[k - 1]!, [Z1, Y1] = outer[k]!;
      b.quad(G, c(-DEEP, z0, y0), c(-DEEP, z1, y1), c(-DEEP, Z1, Y1), c(-DEEP, Z0, Y0), KIND.concrete, CONCRETE);
      b.quad(G, c(-DEEP, Z0, Y0), c(-DEEP, Z1, Y1), c(0, Z1, Y1), c(0, Z0, Y0), KIND.concrete, CONCRETE);
      b.quad(G, c(-DEEP, z0, y0), c(0, z0, y0), c(0, z1, y1), c(-DEEP, z1, y1), KIND.concrete, LINING, DIM); }
    b.quad(G, [-DEEP, .01, t.half], [0, .01, t.half], [0, .01, -t.half], [-DEEP, .01, -t.half], KIND.asphalt, ROAD);
    if (front > DEEP) { const w = t.half + .3; b.quad(G, [-front, -.03, w], [-DEEP, -.03, w], [-DEEP, -.03, -w], [-front, -.03, -w], KIND.asphalt, ROAD);   // under the level ground before the collar: seen only where higher ground was cut away
      b.quad(G, [.002 - DEEP, -.04, -w], [.002 - DEEP, -.04, w], [.002 - DEEP, .01, w], [.002 - DEEP, .01, -w], KIND.asphalt, ROAD); } }   // and the step from it up to the floor, seen from outside
}
