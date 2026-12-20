// Sheets laid on the skin, with the skin's own direction at their points instead of the mean of the facets round them, so that a coarse
// grid still has clean highlights and neighbours look like one surface.
import type { Mesh } from "../../../../generator/kit.ts";
import { lattice } from "../../../../generator/lattice.ts";
import { cross, dot, mul, norm, sub, type Vec2, type Vec3 } from "../../../../generator/math.ts";
import { frame, type Surface } from "../../../../generator/panels.ts";

export interface Facing { p: Vec3; n: Vec3 }
/** A point of a surface and the direction it faces, taken over the distance `e`. */
export const facing = (at: Surface, a: number, b: number, d: number, e: number): Facing => {
  const p = at(a, b, d), n = norm(cross(sub(at(a + e, b, d), at(a - e, b, d)), sub(at(a, b + e, d), at(a, b - e, d)))); return { p, n: dot(n, sub(at(a, b, d + e), p)) < 0 ? mul(n, -1) : n };
};
/** The mesh with these directions, except where a facet looks elsewhere (a wall that ends there). */
export function polished(mesh: Mesh, on: Facing[]): Mesh {
  const key = (p: ArrayLike<number>, i = 0) => [0, 1, 2].map((k) => Math.round(p[i + k]! * 1e5)).join(), at = new Map(on.map((q) => [key(q.p), q.n])), normals = mesh.normals.slice();
  for (let i = 0; i < normals.length; i += 3) { const n = at.get(key(mesh.positions, i)); if (n && 4 * dot(n, normals.slice(i, i + 3) as Vec3) > 3) normals.splice(i, 3, ...n); }
  return { ...mesh, normals };
}
/** A closed band between two outlines of as many points, from depth d0 to d1 (panels' frame); with `only` (lattice's face) its face at d1 alone. */
export const band = (outer: Vec2[], inner: Vec2[], at: Surface, d0: number, d1: number, only: { face?: 1 } = {}): Mesh =>
  only.face ? lattice(outer.length, 1, (i, j, s) => at(...(j ? inner : outer)[i]!, s ? d1 : d0), { wrap: true, face: 1 }) : frame(outer, inner, at, d0, d1);
/** A convex outline on a surface from depth d0 to d1, as rows of `across` cells at most `step` apart. With `foot`, an outline of as many points, its
 *  sides slope from there. `only` may keep only the seen face (lattice's face). */
export function pane(outline: Vec2[], at: Surface, d0: number, d1: number, across: number, step: number, e: number, foot = outline, only: { face?: 1 } = {}): Mesh {
  const levels = outline.map((p) => p[1]).sort((a, b) => a - b).filter((v, i, all) => !i || v - all[i - 1]! > e / 4), rows = levels.flatMap((v, i) => { const w = levels[i + 1]; if (w === undefined) return [v]; const n = Math.max(1, Math.ceil((w - v) / step)); return Array.from({ length: n }, (_, k) => v + ((w - v) * k) / n); });
  const span = (line: Vec2[], v: number): Vec2 => { const hit: number[] = []; line.forEach((p, i) => { const q = line[(i + 1) % line.length]!, [lo, hi] = [Math.min(p[1], q[1]), Math.max(p[1], q[1])]; if (v < lo - e / 2 || v > hi + e / 2) return; if (hi - lo < e / 2) hit.push(p[0], q[0]); else hit.push(p[0] + (q[0] - p[0]) * Math.max(0, Math.min(1, (v - p[1]) / (q[1] - p[1])))); }); return [Math.min(...hit), Math.max(...hit)]; };
  const grid = (line: Vec2[]) => { const zs = line.map((p) => p[1]), [a, b] = [Math.min(...zs), Math.max(...zs)], [a0, b0] = [rows[0]!, rows.at(-1)!]; return rows.map((v) => { const z = a + ((v - a0) * (b - a)) / (b0 - a0), [lo, hi] = span(line, z); return Array.from({ length: across + 1 }, (_, i): Vec2 => [lo + ((hi - lo) * i) / across, z]); }); }, seen = grid(outline), hid = grid(foot);
  return polished(lattice(across, rows.length - 1, (i, j, s) => at(...(s ? seen : hid)[j]![i]!, s ? d1 : d0), only), seen.flat().map((q) => facing(at, ...q, d1, e)));
}
