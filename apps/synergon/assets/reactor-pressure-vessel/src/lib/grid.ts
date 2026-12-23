// What stands on the square grid of the core, and faces with an opening in many of its squares, flat or on a ball: the plates over and under the core, and the head.
import type { Ctx } from "../../../../generator/assemble.ts";
import type { Kit, Mesh } from "../../../../generator/kit.ts";
import type { Vec2, Vec3 } from "../../../../generator/math.ts";
import { type Loop, Skin, TAU, carved, ringOf } from "../../../../generator/skin.ts";

/** A place in the core: columns to the right and rows to the back, counted from the middle. */
export type Place = Vec2;
/** Every place that holds an assembly. */
export function places(c: Ctx): Place[] {
  const reach = c.arr("core.reach") as number[], out: Place[] = [], n = reach.length - 1;
  for (let j = -n; j <= n; j++) for (let i = -reach[Math.abs(j)]!; i <= reach[Math.abs(j)]!; i++) out.push([i, j]); return out;
}
/** A quarter of a pattern, mirrored to all four. */
export const mirrored = (quarter: readonly Place[]): Place[] => { const out = new Map<string, Place>(); for (const [i, j] of quarter) for (const a of [i, -i]) for (const b of [j, -j]) out.set(`${a + 0},${b + 0}`, [a + 0, b + 0]); return [...out.values()]; };
export const clusters = (c: Ctx): Place[] => mirrored(c.arr("core.clusters") as Place[]);
export const among = (of: readonly Place[]) => { const set = new Set(of.map(([i, j]) => `${i},${j}`)); return ([i, j]: Place) => set.has(`${i},${j}`); };
/** The middle of a place, m. */
export const middle = (c: Ctx, [i, j]: Place): Vec2 => { const p = c.p("core.pitch"); return [i * p, j * p]; };
/** The place at the cut where only the back of an assembly is drawn, so that the water is seen. */
export const isSlot = (c: Ctx) => { const [a, b] = c.arr("core.slot") as Vec2; return ([i, j]: Place) => i === a && j === b; };

export const square = (half: number): Vec2[] => [[-half, -half], [half, -half], [half, half], [-half, half]];
export const round = (r: number, n: number): Vec2[] => Array.from({ length: n }, (_, i) => { const a = (i + 0.5) / n * TAU; return [r * Math.cos(a), r * Math.sin(a)]; });

/** Squares of the grid that belong together, and the opening of each, seen from its middle; null for a closed one. */
export interface Grid { pitch: number; cells: readonly Place[]; hole: (at: Place) => Vec2[] | null }
/** Height of a face at a distance from the axis. */
export type Height = (r: number) => number;
export const flat = (z: number): Height => () => z;
export const ball = (radius: number, middle: number): Height => (r) => middle + Math.sqrt(radius * radius - r * r);

/** The edge of the squares, once round. */
function edge(cells: readonly Place[]): Place[] {
  const has = among(cells), next = new Map<string, Place>(), key = (p: Place) => p.join();
  for (const [i, j] of cells) {
    if (!has([i, j - 1])) next.set(key([i, j]), [i + 1, j]);
    if (!has([i + 1, j])) next.set(key([i + 1, j]), [i + 1, j + 1]);
    if (!has([i, j + 1])) next.set(key([i + 1, j + 1]), [i, j + 1]);
    if (!has([i - 1, j])) next.set(key([i, j + 1]), [i, j]);
  }
  const first = [...next.keys()][0]!.split(",").map(Number) as Place, out: Place[] = []; let at = first;
  do { out.push(at); at = next.get(key(at))!; } while (key(at) !== key(first) && out.length <= next.size);
  if (out.length !== next.size) throw new Error("grid: the squares have more than one edge"); return out;
}
/** The edge as an outline in metres. A corner [i, j] is the lower left one of its square. */
export const outline = (cells: readonly Place[], pitch: number): Vec2[] => edge(cells).map(([i, j]) => [(i - 0.5) * pitch, (j - 0.5) * pitch]);

/** One face: the squares with their openings, then rings out to the loop `rim`. Gives back the openings, in the order of the squares. */
export function face(s: Skin, g: Grid, h: Height, rings: readonly number[], rim: Loop, seg: number): Loop[] {
  const ids = new Map<string, number>(), at = (x: number, y: number): Vec3 => [x, y, h(Math.hypot(x, y))];
  const corner = (i: number, j: number) => { const q = `${i},${j}`; if (!ids.has(q)) ids.set(q, s.add(at((i - 0.5) * g.pitch, (j - 0.5) * g.pitch))); return ids.get(q)!; };
  const holes: Loop[] = [];
  for (const [i, j] of g.cells) {
    const L = [corner(i, j), corner(i + 1, j), corner(i + 1, j + 1), corner(i, j + 1)] as [number, number, number, number], hole = g.hole([i, j]); if (!hole) { s.quad(...L); continue; }
    const cx = i * g.pitch, cy = j * g.pitch, H = s.loop(hole.map(([x, y]) => at(cx + x, cy + y))); s.zip(H, L, (p) => Math.atan2(p[1] - cy, p[0] - cx)); holes.push(H);
  }
  let last: Loop = edge(g.cells).map(([i, j]) => corner(i, j));
  for (const r of rings) { const L = s.circle(r, h(r), seg); s.zip(last, L); last = L; }
  s.zip(last, rim); return holes;
}
/** A round plate with the openings of the grid. */
export function plate(k: Kit, g: Grid, r: number, z0: number, z1: number, seg: number): Mesh {
  const s = new Skin(), low = s.circle(r, z0, seg), high = s.circle(r, z1, seg), a = face(s, g, flat(z0), [], low, seg), b = face(s, g, flat(z1), [], high, seg);
  s.strip(low, high); a.forEach((L, i) => s.strip(L, b[i]!)); return s.solid(k);
}
/** A wall between two outlines with the same number of corners. */
export function wall(k: Kit, inner: Vec2[], outer: Vec2[], z0: number, z1: number): Mesh {
  const s = new Skin(), at = (o: Vec2[], z: number) => s.loop(o.map(([x, y]) => [x, y, z] as Vec3)), [a, b, c, d] = [at(inner, z0), at(outer, z0), at(outer, z1), at(inner, z1)] as [Loop, Loop, Loop, Loop];
  s.strip(a, b); s.strip(b, c); s.strip(c, d); s.strip(d, a); return s.solid(k);
}
/** An upright square tube: a ring with four corners, which needs half the points of a block with an opening. */
export const tube = (k: Kit, out: number, inn: number, z0: number, z1: number): Mesh => k.rotate(ringOf(k, inn * Math.SQRT2, out * Math.SQRT2, z0, z1, 4), [0, 0, 1], TAU / 8);
/** An upright block with openings side by side. */
export const block = (k: Kit, half: Vec2, z0: number, z1: number, openings: readonly (readonly [at: Vec2, half: Vec2])[]): Mesh =>
  carved(k, [-half[0], -half[1], z0], [half[0], half[1], z1], openings.map(([at, h]) => [[at[0] - h[0], at[1] - h[1], z0 - 1], [at[0] + h[0], at[1] + h[1], z1 + 1]] as const));
