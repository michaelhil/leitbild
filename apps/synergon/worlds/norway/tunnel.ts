// What is seen of a tunnel (anywhere-norway/cases/TUNNELS.md, 5 to 7): a plain lined tube by rule from the road's width, walls and a vault over
// the road and its edge lines, a lamp every 20 m, a concrete collar at each mouth. The ground is opened only at the mouths, where it lies inside the
// tube within 30 m of one. Deeper in, where an even floor comes so near the ground that the tube would stand out of it, two things are drawn by
// where the eye is: the ground there only while the eye is outside every tube, those pieces of tube only while it is inside one; and what lies on that ground, the map's tracks and fences, goes with it (`crossed`). So nothing of the
// outside shows inside, and nothing of the tube outside but at its mouths. The floor is the height the bake gave each point, slid onto the ground near a mouth (./ways.ts, heightOn); ./make.ts reads
// it with the page's own height function, so picture and driving engine stand on the same floor.
import type { P, Road } from "./data.ts"; import { WIDE } from "./street.ts"; import { At, type Batch, KIND, rgb, type C3 } from "./town.ts";
/** A metre beside the road, walls to 3.2 m, a vault 0.6 of the half width higher; a lamp every 20 m, the first 10 m in; a collar 1.2 m broad and 1 m deep. */
const SHOULDER = 1, WALL = 3.2, ARCH = .6, LAMPS = 20, ARCS = 10, COLLAR = 1.2, DEEP = 1;
/** How far into a tube from a mouth the ground is opened, metres. */
export const MOUTH = 30;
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
 * 1 within 30 m of a mouth (ground there is opened), 2 deeper in (ground there is drawn only while the eye is outside every tube). */
export function zone(list: Tube[], x: number, z: number, y: number): 0 | 1 | 2 {
  let found: 0 | 1 | 2 = 0;
  for (const t of list) { if (x < t.box[0] || x > t.box[1] || z < t.box[2] || z > t.box[3]) continue;
    for (let k = 1; k < t.line.length; k++) { const a = t.line[k - 1]!, b = t.line[k]!, dx = b[0] - a[0], dz = b[1] - a[1], l2 = dx * dx + dz * dz || 1, u = ((x - a[0]) * dx + (z - a[1]) * dz) / l2;
      if (u < 0 || u > 1) continue;   // a bend's outer corner is left closed; past either end is outside
      const across = Math.abs((x - a[0]) * dz - (z - a[1]) * dx) / Math.sqrt(l2); if (across > t.half + .3) continue;
      const s = t.run[k - 1]! + u * (t.run[k]! - t.run[k - 1]!), f = floorAt(t, s); if (y > f + .05 && y < f + crown(t.half) + .3) { if (fromMouth(t, s) <= MOUTH) return 1; found = 2; } } }
  return found;
}
/** The same for a piece of something that lies on the ground from `a` to `e` and `half` metres to each side, a track or a fence: 1 if any of it is in the opened ground, else 2 if any of it is in a tube. */
export function crossed(list: Tube[], a: P, e: P, half: number, ground: (x: number, z: number) => number): 0 | 1 | 2 {
  if (!list.length) return 0; const dx = e[0] - a[0], dz = e[1] - a[1], l = Math.hypot(dx, dz) || 1, n = Math.max(1, Math.ceil(l / 2)); let found: 0 | 1 | 2 = 0;
  for (let k = 0; k <= n; k++) for (const o of half ? [-half, 0, half] : [0]) { const x = a[0] + dx * k / n - dz / l * o, z = a[1] + dz * k / n + dx / l * o, at = zone(list, x, z, ground(x, z)); if (at === 1) return 1; if (at) found = at; }
  return found;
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
 * A piece more than 30 m from a mouth whose vault or walls come within 0.3 m of the ground goes to `inner`, drawn only while the eye is inside. */
export function draw(t: Tube, to: { b: Batch; decals: Batch }, inner: { b: Batch; decals: Batch }, level: number, pieces: Pieces, own: (p: P) => boolean, ground: (x: number, z: number) => number, through: Tube[] = []) {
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
    b.quad(G, [-DEEP, .01, t.half], [0, .01, t.half], [0, .01, -t.half], [-DEEP, .01, -t.half], KIND.asphalt, ROAD); }
}
