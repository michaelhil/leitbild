// The cab's skin as one surface, and what is cut from it: lower body, posts, frames, lining, glass. A point of the skin is told by its place
// on the plan (0 in the middle of the front, the last one in the middle of the rear, minus on the right) and its height; `d` goes outward from it.
// Heights and lengths are given as read off the drawing; points come out in the model.
import type { Ctx } from "../../../../generator/assemble.ts";
import type { Mesh } from "../../../../generator/kit.ts";
import type { Vec2, Vec3 } from "../../../../shared/math.ts";
import { lattice } from "../../../../generator/lattice.ts";
import type { Surface } from "../../../../generator/panels.ts";
import { ahead } from "./plain.ts";

export const DARK = "cab_dark", PALE = "cab_light", GLASS = "glass_clear";
export const level = (c: Ctx, z: number) => z + (c.arr("layout.drawn") as Vec2)[1];

/** A smooth line through points that never swings beyond them; past both ends it goes on as its own mirror image. */
function through(points: Vec2[]): (u: number) => Vec2 {
  const last = points.length - 1, at = (i: number): Vec2 => { const p = points[i < 0 ? -i : i > last ? 2 * last - i : i]!; return i < 0 || i > last ? [p[0], -p[1]] : p; }, gap = (i: number) => Math.hypot(at(i + 1)[0] - at(i)[0], at(i + 1)[1] - at(i)[1]);
  const slope = (i: number, k: 0 | 1) => (at(i + 1)[k] - at(i)[k]) / gap(i), tangent = (i: number, k: 0 | 1) => { const a = slope(i - 1, k), b = slope(i, k), p = 2 * gap(i) + gap(i - 1), q = gap(i) + 2 * gap(i - 1); return a * b <= 0 ? 0 : (p + q) / (p / a + q / b); };
  return (u) => { const i = Math.min(last - 1, Math.max(0, Math.floor(u))), t = u - i, h = gap(i), one = (k: 0 | 1) => (1 + 2 * t) * (1 - t) ** 2 * at(i)[k] + t * (1 - t) ** 2 * h * tangent(i, k) + t * t * (3 - 2 * t) * at(i + 1)[k] + t * t * (t - 1) * h * tangent(i + 1, k); return [one(0), one(1)]; };
}

export interface Shell {
  /** the plan's last place, in the middle of the rear */ last: number;
  at(u: number, z: number, d: number): Vec3;
  /** the same seen from the side [ahead, height], from in front and from behind [aside, height] */ side(sign: 1 | -1): Surface; front: Surface;
  /** the place on the plan at this length or this distance aside, left */ placeAhead(x: number, z: number): number; placeAside(y: number, z: number): number;
  /** how high the dark lower body reaches */ sill(u: number): number; sillAhead(x: number): number;
  /** places between two others, close enough for the curve; past the middle of the rear they count on */ places(a: number, b: number): number[];
}
export function shell(c: Ctx): Shell {
  const [, zf, zw, zh] = c.arr("cab.levels") as number[], plans = ["cab.foot", "cab.waist", "cab.head"].map((key) => through(c.arr(key) as Vec2[])), last = (c.arr("cab.foot") as Vec2[]).length - 1, fine = c.arr("cab.fine") as number[], step = 1 / 64;
  const plan = (u: number, z: number): Vec2 => { const up = z > zw!, t = up ? (z - zw!) / (zh! - zw!) : Math.max(0, (z - zf!) / (zw! - zf!)), a = plans[up ? 1 : 0]!(u), b = plans[up ? 2 : 1]!(u); return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; };
  const at = (v: number, z: number, d: number): Vec3 => {
    const u = Math.abs(v), s = v < 0 ? -1 : 1, p = plan(u, z), a = u < step ? ([plan(step, z)[0], -plan(step, z)[1]] as Vec2) : plan(u - step, z), b = u > last - step ? ([plan(last - step, z)[0], -plan(last - step, z)[1]] as Vec2) : plan(u + step, z), l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    return [ahead(c, p[0] + ((b[1] - a[1]) / l) * d), s * (p[1] - ((b[0] - a[0]) / l) * d), level(c, z)];
  };
  const find = (f: (u: number) => boolean, lo: number, hi: number) => { for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; if (f(m)) lo = m; else hi = m; } return (lo + hi) / 2; };
  const placeAhead = (x: number, z: number) => find((u) => plan(u, z)[0] > x, 0, 12), placeAside = (y: number, z: number) => find((u) => plan(u, z)[1] < y, 0, 7);
  const knots = c.arr("cab.sill") as Vec2[], sillAhead = (x: number) => { const i = knots.findIndex((k) => k[0] < x); if (i === 0) return knots[0]![1]; if (i < 0) return knots.at(-1)![1]; const [a, b] = [knots[i - 1]!, knots[i]!], t = (x - a[0]) / (b[0] - a[0]); return a[1] + (b[1] - a[1]) * t * t * (3 - 2 * t); };
  const sill = (v: number) => { let z = zw!; for (let i = 0; i < 6; i++) z = sillAhead(plan(Math.abs(v), z)[0]); return z; };
  const places = (a: number, b: number) => { const o = [a]; for (let s = -last; s < 2 * last; s++) { const n = fine[s < 0 ? -s - 1 : s < last ? s : 2 * last - s - 1]!; for (let i = 0; i < n; i++) { const u = s + i / n; if (u > a + step && u < b - step) o.push(u); } } return [...o, b]; };
  return { last, at, placeAhead, placeAside, sill, sillAhead, places, side: (sign) => (x, z, d) => at(sign * placeAhead(x, z), z, d), front: (y, z, d) => at(Math.sign(y) * placeAside(Math.abs(y), z), z, d) };
}

/** A sheet of the skin between places and heights: at each place its own heights, from `inner` to `outer`, each a distance or told by place and row. */
type Off = number | ((u: number, row: number) => number);
export function sheet(s: Shell, us: number[], rows: (u: number) => number[], inner: Off, outer: Off, o: { wrap?: boolean; open?: (u: number, row: number) => boolean; crease?: number } = {}): Mesh {
  const turn = 2 * s.last, place = (u: number) => (u > s.last ? u - turn : u), z = us.map((u) => rows(place(u))), off = (f: Off, u: number, j: number) => (typeof f === "number" ? f : f(u, j)), n = us.length;
  return lattice(o.wrap ? n : n - 1, z[0]!.length - 1, (i, j, side) => s.at(place(us[i]!), z[i]![j]!, off(side ? outer : inner, place(us[i]!), j)), { wrap: o.wrap, open: o.open && ((i, j) => o.open!((us[i]! + us[(i + 1) % n]!) / 2, j)), crease: o.crease });
}
/** The heights from a lower edge to the glass's upper one, with one more where the skin's plan changes its slope. */
export const upTo = (c: Ctx, low: number, high: number): number[] => { const w = (c.arr("cab.levels") as number[])[2]!, part = (high - low) / 8; return low < w ? [low, w, high] : [low, low + part, high]; };
