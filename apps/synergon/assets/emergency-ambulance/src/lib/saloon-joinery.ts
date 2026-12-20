// Joinery: boards cut to an outline, doors and drawer fronts with a recessed pull, roller shutters, rounded aluminium edges.
// Furniture is drawn on the left; the right side's is turned over (mirrorY). No sizes in here.
import { extrude, mirrorY, shade, transform, tubePath, type Mesh } from "../../../../generator/kit.ts";
import type { Mat4, Vec2, Vec3 } from "../../../../generator/math.ts";
import { drawnIn, softRect } from "../../../../generator/panels.ts";

export type Span = [number, number];
const AXES: Record<"x" | "y" | "z", (from: number, to: number) => Mat4> = {
  x: (from) => [0, 0, 1, from, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1], y: (_, to) => [1, 0, 0, 0, 0, 0, -1, to, 0, 1, 0, 0, 0, 0, 0, 1], z: (from) => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, from, 0, 0, 0, 1],
};
/** A board whose outline lies across an axis: in (y, z) for x, (x, z) for y, (x, y) for z. Both its edges are broken by `bevel`. */
export const board = (axis: "x" | "y" | "z", outline: Vec2[], [from, to]: Span, bevel = 0): Mesh => transform(extrude(outline, to - from, { bevel }), AXES[axis](from, to));
/** A board between two corners. */
export const block = (x: Span, y: Span, z: Span, bevel = 0): Mesh => board("z", softRect(x[0], y[0], x[1], y[1], bevel, 1), z, bevel);
/** A strip with rounded long edges along an axis: an aluminium edge, a rail. `a` and `b` are its two spans across, in the order of `board`. */
export const strip = (axis: "x" | "y" | "z", a: Span, b: Span, along: Span, r: number, n = 2): Mesh => board(axis, softRect(a[0], b[0], a[1], b[1], r, n), along);
export const tube = (points: Vec3[], r: number, segments: number): Mesh => tubePath(points, r, { segments });
export const bothSides = (m: Mesh): Mesh[] => [m, mirrorY(m)];

/** Where a front stands: its lower corner, along and up, and the way it looks. */
export type Stand = (a: number, b: number, d: number) => Vec3;
/** A door or drawer front of width w and height h, its outer face at 0, with a pull pressed into it: middle along and up, length, height, depth. */
export function leaf(w: number, h: number, t: number, r: number, bevel: number, at: Stand, pull?: [number, number, number, number, number], n = 3, crease = 40): Mesh {
  const pts: Vec3[] = [], tris: number[] = [], edge = softRect(0, 0, w, h, r, n), m = edge.length;
  const loop = (o: Vec2[], d: number) => { const i = pts.length; for (const [a, b] of o) pts.push(at(a, b, d)); return i; };
  const join = (p: number, q: number) => { for (let i = 0; i < m; i++) { const j = (i + 1) % m; tris.push(p + i, p + j, q + j, p + i, q + j, q + i); } };
  const cap = (p: number, a: number, b: number, d: number, up: boolean) => { const c = pts.push(at(a, b, d)) - 1; for (let i = 0; i < m; i++) { const j = (i + 1) % m; if (up) tris.push(p + i, p + j, c); else tris.push(p + j, p + i, c); } };
  const back = loop(edge, -t), side = loop(edge, -bevel), face = loop(drawnIn(edge, bevel), 0); cap(back, w / 2, h / 2, -t, false); join(back, side); join(side, face);
  // the faces stay flat: only the round ends of the pull are smooth
  if (pull) { const [pa, pb, l, ph, deep] = pull, rim = softRect(pa - l / 2, pb - ph / 2, pa + l / 2, pb + ph / 2, ph / 2, n), o = loop(rim, 0), i = loop(drawnIn(rim, bevel), -deep); join(face, o); join(o, i); cap(i, pa, pb, -deep, true); }
  else cap(face, w / 2, h / 2, 0, true);
  return shade(pts, tris, { orient: true, crease });
}

/** A roller shutter: slats of one height over a thickness t, each with a rounded back. Looks along -y, its face at y. */
export function shutter(x: Span, z: Span, y: number, t: number, slats: number, groove: number): Mesh {
  const h = (z[1] - z[0]) / slats, face = Array.from({ length: slats }, (_, i): Vec2[] => { const b = z[0] + i * h; return [[y + groove, b], [y, b + groove], [y, b + h - groove]]; }).flat();
  return board("x", [...face, [y + groove, z[1]], [y + t, z[1]], [y + t, z[0]]].reverse() as Vec2[], x);
}
