// Shapes the front group needs beside plain.ts: outlines with rounded corners, bent sheets, soft hoses, bolt heads, treads with a toothed edge.
import type { Ctx } from "../../../../generator/assemble.ts";
import type { Mesh } from "../../../../generator/kit.ts";
import { lattice } from "../../../../generator/lattice.ts";
import { aim, bends, pierced, rounded, type Corner } from "../../../../generator/skin.ts";
import { dot, norm, sub, type Vec2, type Vec3 } from "../../../../shared/math.ts";
import { drawn, plate, round, strip } from "./plain.ts";

/** An outline as read off the drawing, each corner with its radius [ahead of the front axle, above the ground, radius], in the model. */
export const shaped = (c: Ctx, key: string, closed = true): Vec2[] => { const at = drawn(c, key); return rounded((c.arr(key) as number[][]).map((p, i): Corner => [...at[i]!, p[2] ?? 0]), closed); };
/** Points read off the drawing that also lie aside: [ahead, aside, height] in the model. */
export const placed = (c: Ctx, points: Vec3[]): Vec3[] => { const [x, z] = c.arr("layout.drawn") as Vec2; return points.map((p) => [p[0] + x, p[1], p[2] + z]); };
/** A circle's outline about a point. */
export const ringed = (x: number, z: number, r: number, steps: number): Vec2[] => round([[x, z, r]], steps);
/** A plate seen from the side with holes in it and its outer edges broken. */
export const holed = (c: Ctx, side: Vec2[], holes: Vec2[][], from: number, to: number, bevel: number): Mesh => c.kit.translate(c.kit.rotate(pierced(c.kit, side, holes, to - from, bevel), [1, 0, 0], Math.PI / 2), [0, to, 0]);
/** A sheet bent along a line seen from the side, from one distance aside to another; its thickness goes to the left of the way. */
export const bent = (c: Ctx, key: string, thick: number, from: number, to: number): Mesh => plate(c, strip(shaped(c, key, false), thick), from, to);
/** What a view from ahead [aside, height] makes, from one place ahead to another. */
export const across = (c: Ctx, front: Vec2[], x0: number, x1: number): Mesh => c.kit.loft([x0, x1].map((x) => front.map(([y, z]): Vec3 => [x, y, z])));
/** The way off a line at each of its points: one metre off the line, to the left of the way. */
export const off = (line: Vec2[]): Vec2[] => { const s = strip(line, 1); return line.map((p, i) => { const q = s[2 * line.length - 1 - i]!; return [q[0] - p[0], q[1] - p[1]]; }); };
/** A soft line through all the points, what a hose does between its clamps; of its fine steps only those stay at which it has turned by `turn`. */
export function soft(points: Vec3[], turn: number): Vec3[] {
  const n = points.length, at = (i: number) => points[Math.max(0, Math.min(n - 1, i))]!, out: Vec3[] = [points[0]!], steps = 8;
  for (let i = 0; i + 1 < n; i++) for (let s = 1; s <= steps; s++) { const t = s / steps, [a, b, p, q] = [at(i - 1), at(i), at(i + 1), at(i + 2)]; out.push([0, 1, 2].map((k) => (2 * b[k]! + (p[k]! - a[k]!) * t + (2 * a[k]! - 5 * b[k]! + 4 * p[k]! - q[k]!) * t * t + (3 * b[k]! - a[k]! - 3 * p[k]! + q[k]!) * t * t * t) / 2) as Vec3); }
  const way = (i: number) => norm(sub(out[i + 1]!, out[i]!)); let last = way(0);
  return out.filter((_, i) => { if (i === 0 || i === out.length - 1) return true; const w = way(i); if (dot(w, last) > Math.cos(turn)) return false; last = w; return true; });
}
export const hose = (c: Ctx, points: Vec3[], r: number, [turn, faces]: Vec2): Mesh => c.kit.tubePath(soft(points, turn), r, { segments: faces });
/** A round body from one point on, along a way: fittings, pins, discs. */
export const stud = (c: Ctx, at: Vec3, way: Vec3, r: number, h: number, faces: number, bevel = 0): Mesh => aim(c.kit, c.kit.cylinder(r, h, { segments: faces, bevel }), at, way);
/** A bolt's head on a face, its way out of the face. */
export const head = (c: Ctx, at: Vec3, way: Vec3, flats: number, h: number): Mesh => stud(c, at, way, flats / Math.sqrt(3), h, 6);
/** A plate that lies on a face to the left: only the edge that is seen is broken. */
export const cover = (c: Ctx, side: Vec2[], from: number, to: number, bevel: number): Mesh => c.kit.translate(c.kit.rotate(c.kit.extrude(side, to - from, { bevelBottom: bevel }), [1, 0, 0], Math.PI / 2), [0, to, 0]);
/** A closed loop of tube through corners that are bent with one radius. */
export const loop = (c: Ctx, corners: Vec3[], r: number, bend: number, faces: number): Mesh => { const a = corners[0]!, b = corners.at(-1)!, mid = a.map((v, i) => (v + b[i]!) / 2) as Vec3; return c.kit.tubePath(bends([mid, ...corners, mid], bend, 5), r, { segments: faces }); };
/** A tread: a thin plate with round holes in rows, and along both long edges a rim standing on edge whose upper side is toothed. */
export function tread(c: Ctx, [x0, x1, y0, y1, z]: [number, number, number, number, number]): Mesh[] {
  const [t, rim, tooth] = c.arr("tread.size") as Vec3, [teeth, cols, rows] = c.arr("tread.count") as Vec3, r = c.p("tread.hole"), k = c.kit, turned = y1 - y0 > x1 - x0, l = Math.max(x1 - x0, y1 - y0), w = Math.min(x1 - x0, y1 - y0), step = l / teeth;
  const holes = Array.from({ length: cols * rows }, (_, i) => ringed(l * (((i % cols) + 1 / 2) / cols - 1 / 2), w * ((Math.floor(i / cols) + 1 / 2) / rows - 1 / 2), r, 8));
  const comb: Vec2[] = [[-l / 2, -rim], [l / 2, -rim], ...Array.from({ length: teeth }, (_, i): Vec2[] => [[l / 2 - step * i, 0], [l / 2 - step * (i + 1 / 3), tooth], [l / 2 - step * (i + 2 / 3), tooth]]).flat(), [-l / 2, 0]];
  return [k.translate(pierced(k, k.rectOutline(l, w), holes, t), [0, 0, -t]), plate(c, comb, -w / 2, t - w / 2), plate(c, comb, w / 2 - t, w / 2)].map((m) => k.translate(turned ? k.rotate(m, [0, 0, 1], Math.PI / 2) : m, [(x0 + x1) / 2, (y0 + y1) / 2, z]));
}
export { lattice };
