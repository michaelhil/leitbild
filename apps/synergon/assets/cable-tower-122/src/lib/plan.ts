// Square plans: a tower's faces are counted counter-clockwise from +X (0 +X, 1 +Y, 2 -X, 3 -Y), and a place on one is told as a person before it sees it:
// `across`, to the right of the face's middle, and `up`. No sizes in here.
import type { Ctx } from "../../../../generator/assemble.ts";
import type { Mesh } from "../../../../generator/kit.ts";
import type { Vec2, Vec3 } from "../../../../generator/math.ts";
import { pictured, pierced } from "../../../../generator/skin.ts";

const QUARTER = Math.PI / 2;
export const square = (side: number): Vec2[] => [[-side / 2, -side / 2], [side / 2, -side / 2], [side / 2, side / 2], [-side / 2, side / 2]];
/** Puts a mesh built before the +X face (x out of the wall, y to the right, z up) before face `f` of a square of half side `h`. */
export const before = (c: Ctx, m: Mesh, f: number, h: number, across: number, up: number): Mesh => c.kit.rotate(c.kit.translate(m, [h, across, up]), [0, 0, 1], f * QUARTER);
/** A block that touches the wall and stands out of it: `out` deep, `wide`, `high`, its foot at z = 0. */
export const block = (c: Ctx, out: number, wide: number, high: number): Mesh => c.kit.translate(c.kit.box(out, wide, high), [out / 2, 0, 0]);
/** A square tube, or a full slab where `wall` is nought, from z0 to z1. */
export const shell = (c: Ctx, side: number, wall: number, z0: number, z1: number): Mesh =>
  c.kit.translate(wall ? pierced(c.kit, square(side), [square(side - 2 * wall)], z1 - z0) : c.kit.box(side, side, z1 - z0), [0, 0, z0]);
/** Lays the concrete's picture on: its rows are heights, so that the bands of a day's work run round all four faces; each face takes another piece of it. */
export function cast(c: Ctx, m: Mesh): Mesh {
  const [tile, step] = c.arr("concrete.tile") as Vec2, face = (n: Vec3) => (Math.abs(n[0]) > Math.abs(n[1]) ? (n[0] > 0 ? 0 : 2) : n[1] > 0 ? 1 : 3);
  return pictured(m, (p, n) => { if (Math.abs(n[2]) > Math.max(Math.abs(n[0]), Math.abs(n[1]))) return [p[0] / tile!, p[1] / tile!]; const f = face(n); return [((f % 2 ? p[0] : p[1]) + f * step!) / tile!, -p[2] / tile!]; });
}
const spot = (h: number, f: number, out: number, across: number): Vec2 => { const a = f * QUARTER, [c, s] = [Math.round(Math.cos(a)), Math.round(Math.sin(a))]; return [c * (h + out) - s * across, s * (h + out) + c * across]; };
/** Points about `gap` apart on such a strip's middle line, one at each end and each corner. */
export function along(h: number, out: number, from: Vec2, to: Vec2, gap: number): Vec2[] {
  const stops = [spot(h, from[0], out, from[1]), ...Array.from({ length: to[0] - from[0] }, (_, i) => spot(h, from[0] + i, out, h + out)), spot(h, to[0], out, to[1])], all: Vec2[] = [stops[0]!];
  for (let i = 1; i < stops.length; i++) { const [p, q] = [stops[i - 1]!, stops[i]!], n = Math.max(1, Math.round(Math.hypot(q[0] - p[0], q[1] - p[1]) / gap)); for (let k = 1; k <= n; k++) all.push([p[0] + ((q[0] - p[0]) * k) / n, p[1] + ((q[1] - p[1]) * k) / n]); }
  return all;
}
/** The outline of a strip that goes counter-clockwise round the square, between `near` and `far` out of the wall: from [face, across] to [face, across], the
 *  second face counted on past 3 where it goes round. `round`: the corner after this face is an arc of so many pieces. */
export function strip(h: number, near: number, far: number, from: Vec2, to: Vec2, round?: Vec2): Vec2[] {
  const corner = (f: number, o: number): Vec2[] => { if (!round || f % 4 !== round[0] || !(o > 0)) return [spot(h, f, o, h + o)]; return Array.from({ length: round[1] + 1 }, (_, i) => { const a = (i / round[1]) * QUARTER; return spot(h, f, o * Math.cos(a), h + o * Math.sin(a)); }); };
  const line = (o: number) => [spot(h, from[0], o, from[1]), ...Array.from({ length: to[0] - from[0] }, (_, i) => corner(from[0] + i, o)).flat(), spot(h, to[0], o, to[1])];
  return [...line(far), ...line(near).reverse()];
}
