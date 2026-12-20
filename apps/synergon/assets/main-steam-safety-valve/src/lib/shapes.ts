// Shapes both groups of the valve use: nuts, studs, threads, bars bent in one plane. Sizes come in as arguments, in metres; none is written here.
import type { Kit, Mesh } from "../../../../generator/kit.ts";
import type { Vec2, Vec3 } from "../../../../generator/math.ts";
import { Skin, TAU, polar, rounded, turned } from "../../../../generator/skin.ts";
import { type Field, rod, solidOf, within } from "../../../../generator/field.ts";

/** Points round: a body the size of the valve, a hand-sized part, a pin or a wire. */
export const BIG = 80, HAND = 48, SMALL = 24;

/** A hexagon nut standing on z = 0: across its flats, high, the hole; both faces chamfered at 30 degrees as nuts are. */
export function nut(k: Kit, flats: number, h: number, hole: number, fine: number): Mesh {
  const r = flats / 2, face = r * Math.sqrt(3) / 2 + r / 12;
  const hexagon: Field = (x, y, z) => Math.max(...[0, 1, 2].map((i) => Math.abs(x * Math.cos(i * Math.PI / 3) + y * Math.sin(i * Math.PI / 3)) - r), Math.abs(z - h / 2) - h / 2);
  const chamfer: Field = (x, y, z) => (Math.hypot(x, y) - face - (h / 2 - Math.abs(z - h / 2)) * Math.sqrt(3)) / 2;
  const f = within(0, hexagon, chamfer), bore = rod([0, 0, -h], [0, 0, h * 2], hole / 2), cell = flats / 28;
  return solidOf(k, (x, y, z) => Math.max(f(x, y, z), -bore(x, y, z)), { min: [-r * 2, -r * 2, 0], max: [r * 2, r * 2, h], cell, fine, crease: 40 });
}
/** Copies of a mesh at points, each turned about z by `turn`. */
export const at = (k: Kit, m: Mesh, points: Vec3[], turn = 0): Mesh => k.merge(...points.map((p) => k.translate(turn ? k.rotate(m, [0, 0, 1], turn) : m, p)));
/** `n` points on a circle of radius `r` at height `z`, the first at angle `start`. */
export const circle = (n: number, r: number, z: number, start = 0): Vec3[] => Array.from({ length: n }, (_, i) => polar(r, start + (i / n) * TAU, z));

/** A round bar between two heights, its ends chamfered by `e`. */
export const stud = (k: Kit, r: number, z0: number, z1: number, e: number, seg = SMALL): Mesh =>
  turned(k, [[0, z0], [r - e, z0], [r, z0 + e], [r, z1 - e], [r - e, z1], [0, z1]], seg);
/** A turned part from a profile of [radius, height, corner] points, its corners broken. */
export const lathe = (k: Kit, profile: [number, number, number?][], seg: number): Mesh => turned(k, rounded(profile), seg);

/** A thread between two heights on a bar of radius `r`, or on a tube with the hole `inner`: a V of depth `d` and pitch `p` runs round it. Its ends
 *  are cut square and chamfered by half a pitch. */
export function thread(k: Kit, r: number, d: number, p: number, z0: number, z1: number, n: number, inner = 0): Mesh {
  const s = new Skin(), rows = Math.max(2, Math.round((z1 - z0) / (p / 4))), dz = (z1 - z0) / rows, tri = (v: number) => { const t = ((v % 1) + 1) % 1; return Math.abs(t * 2 - 1); };
  const L: number[][] = [];
  for (let j = 0; j <= rows; j++) {
    const z = z0 + j * dz, edge = Math.min(z - z0, z1 - z) / (p / 2);
    L.push(s.loop(Array.from({ length: n }, (_, i) => { const a = (i / n) * TAU, deep = d * (1 - tri((z - z0) / p - i / n)), rr = r - Math.max(deep, d * (1 - Math.min(1, edge))); return polar(rr, a, z); })));
  }
  for (let j = 0; j < rows; j++) s.strip(L[j]!, L[j + 1]!);
  if (inner > 0) { const lo = s.circle(inner, z0, n), hi = s.circle(inner, z1, n); s.strip(lo, L[0]!); s.strip(L[rows]!, hi); s.strip(hi, lo); }
  else { s.fan(L[0]!, [0, 0, z0]); s.fan([...L[rows]!].reverse(), [0, 0, z1]); }
  return s.solid(k, 70);
}

/** Distance in a plane to a line of points, less a half thickness that runs from `a` at the first point to `b` at the last. */
export function band(points: Vec2[], a: number, b = a): (u: number, v: number) => number {
  const lengths = points.slice(1).map((q, i) => Math.hypot(q[0] - points[i]![0], q[1] - points[i]![1])), total = lengths.reduce((s, l) => s + l, 0);
  return (u, v) => {
    let best = Infinity, along = 0;
    for (let i = 0; i + 1 < points.length; i++) {
      const [x0, y0] = points[i]!, [x1, y1] = points[i + 1]!, dx = x1 - x0, dy = y1 - y0, l = lengths[i]!, t = Math.max(0, Math.min(1, ((u - x0) * dx + (v - y0) * dy) / (l * l)));
      const half = a + (b - a) * (along + t * l) / total, d = Math.hypot(u - x0 - dx * t, v - y0 - dy * t) - half; if (d < best) best = d; along += l;
    }
    return best;
  };
}
/** A shape drawn in the plane of x and z, as thick as `w` across y, its edges rounded by `e`. */
export const acrossY = (plane: (u: number, v: number) => number, y0: number, y1: number, e: number): Field => (x, y, z) => {
  const u = plane(x, z) + e, v = Math.abs(y - (y0 + y1) / 2) - (y1 - y0) / 2 + e, o = Math.max(u, v);
  return o <= 0 ? o - e : Math.hypot(Math.max(u, 0), Math.max(v, 0)) - e;
};
/** The same in the plane of x and y, between two heights. */
export const upright = (plane: (u: number, v: number) => number, z0: number, z1: number, e: number): Field => (x, y, z) => acrossY(plane, z0, z1, e)(x, z, y);
