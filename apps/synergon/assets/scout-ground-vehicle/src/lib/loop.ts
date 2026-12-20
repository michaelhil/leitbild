// The line a belt takes round its wheels, and the lugs on it. Seen from the left: [ahead, up].
import type { Kit, Mesh } from "../../../../generator/kit.ts";
import type { Vec2, Vec3 } from "../../../../generator/math.ts";
import { frame } from "../../../../generator/panels.ts";
import { TAU } from "../../../../generator/skin.ts";

/** A wheel: [ahead, up, radius]. */
export type Round = Vec3;
/** Which way out lies where the belt runs straight from one wheel to the next. */
export const out = (a: Round, b: Round) => Math.atan2(b[1] - a[1], b[0] - a[0]) - Math.acos((a[2] - b[2]) / Math.hypot(b[0] - a[0], b[1] - a[1]));
/** Round the wheels, which are named counter-clockwise, a point every `step` at least; each line `more` further out has as many points. */
export function loop(wheels: Round[], step: number): (more: number) => Vec2[] {
  const n = wheels.length, points = wheels.flatMap((w, i) => {
    const from = out(wheels[(i + n - 1) % n]!, w), to = out(w, wheels[(i + 1) % n]!), turn = (((to - from) % TAU) + TAU) % TAU, steps = Math.max(1, Math.ceil(turn / step));
    return Array.from({ length: steps + 1 }, (_, j) => ({ w, a: from + (turn * j) / steps }));
  });
  return (more) => points.map(({ w, a }): Vec2 => [w[0] + (w[2] + more) * Math.cos(a), w[1] + (w[2] + more) * Math.sin(a)]);
}
/** A closed band between two lines of as many points, from one place across the machine to another. */
export const band = (outer: Vec2[], inner: Vec2[], from: number, to: number): Mesh => frame(outer, inner, (x, z, y) => [x, y, z], from, to);

/** Blocks on the outside of a line, evenly round it, the nearest whole number to `pitch`; a lug is [across, at its foot, on top, height]. `rows`: the middles across, each row a share of a pitch on. */
export function lugs(k: Kit, line: Vec2[], [w, foot, top, high]: readonly [number, number, number, number], pitch: number, rows: number[]): Mesh[] {
  const n = line.length, far = [0]; line.forEach((p, i) => { const q = line[(i + 1) % n]!; far.push(far[i]! + Math.hypot(q[0] - p[0], q[1] - p[1])); });
  const all = far[n]!, count = Math.round(all / pitch);
  return rows.flatMap((y, row) => Array.from({ length: count }, (_, i) => {
    const s = ((i + row / rows.length) / count) * all, j = far.findIndex((f, m) => m > 0 && f > s) - 1, p = line[j]!, q = line[(j + 1) % n]!, l = far[j + 1]! - far[j]!, t: Vec2 = [(q[0] - p[0]) / l, (q[1] - p[1]) / l], d = s - far[j]!;
    const ring = (half: number, up: number): Vec3[] => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => [p[0] + t[0] * (d + u! * half) + t[1] * up, y + (v! * w) / 2, p[1] + t[1] * (d + u! * half) - t[0] * up]);
    return k.loft([ring(foot / 2, -high / 10), ring(top / 2, high)]);
  }));
}
