// What bags, pads, straps and belts are made of. A bag is drawn straight and its zips, bands and pockets laid on it; then all of it is
// swelled together, so what lies on the bag stays on it. Drawings are in a (across), b (up) and c (out of the drawing, toward who looks at it).
import { extrude, loft, recomputeNormals, rotateRpy, shade, translate, type Mesh } from "../../../../generator/kit.ts";
import { drawnIn, frame, type Surface } from "../../../../generator/panels.ts";
import { TAU } from "../../../../generator/skin.ts";
import type { Vec2, Vec3 } from "../../../../generator/math.ts";

export const flat: Surface = (a, b, d) => [a, b, d];
const limits = (o: Vec2[], k: 0 | 1) => [Math.min(...o.map((p) => p[k])), Math.max(...o.map((p) => p[k]))] as const;

/** A soft slab: the outline from c = 0 to `depth`, its rim rounded by r in n steps, with `rings` loops of points from the rim to the middle
 *  in front and `back` behind; 0 leaves the back flat and sharp, for what is sewn on. */
export function cushion(outline: Vec2[], depth: number, r: number, n = 2, rings = 3, back = 1): Mesh {
  const N = outline.length, [a0, a1] = limits(outline, 0), [b0, b1] = limits(outline, 1), mid: Vec2 = [(a0 + a1) / 2, (b0 + b1) / 2], rim = back ? Math.min(r, depth / 2) : r;
  const toward = (o: Vec2[], t: number) => o.map((p): Vec2 => [mid[0] + (p[0] - mid[0]) * t, mid[1] + (p[1] - mid[1]) * t]), inner = drawnIn(outline, rim);
  const half = (rings: number) => [...Array.from({ length: Math.max(0, rings - 1) }, (_, k) => ({ o: toward(inner, (k + 1) / rings), c: 0 })), ...Array.from({ length: n + 1 }, (_, k) => { const t = (k / n) * (TAU / 4); return { o: drawnIn(outline, rim * (1 - Math.sin(t))), c: rim * (1 - Math.cos(t)) }; })];
  const rows = [...(back ? half(back) : [{ o: outline, c: 0 }]), ...half(rings).map(({ o, c }) => ({ o, c: depth - c })).reverse()], pts: Vec3[] = rows.flatMap(({ o, c }) => o.map(([a, b]): Vec3 => [a, b, c])), tris: number[] = [];
  for (let j = 0; j + 1 < rows.length; j++) for (let i = 0; i < N; i++) { const q = (i + 1) % N, [p, s, t, u] = [j * N + i, j * N + q, (j + 1) * N + q, (j + 1) * N + i]; tris.push(p, s, t, p, t, u); }
  const low = pts.push([...mid, 0]) - 1, high = pts.push([...mid, depth]) - 1, top = (rows.length - 1) * N;
  for (let i = 0; i < N; i++) { const q = (i + 1) % N; tris.push(q, i, low, top + i, top + q, high); }
  return shade(pts, tris, { orient: true, crease: 60 });
}

/** Swells what is drawn on a box by up to `by` in the middle of its faces; nothing at its edges. */
export function swell(m: Mesh, lo: Vec3, hi: Vec3, by: Vec3): Mesh {
  const o = { ...m, positions: m.positions.slice() };
  for (let i = 0; i < o.positions.length; i += 3) {
    const q = [0, 1, 2].map((k) => (2 * o.positions[i + k]! - lo[k]! - hi[k]!) / (hi[k]! - lo[k]!)), f = q.map((v) => Math.max(0, 1 - v * v));
    for (let k = 0; k < 3; k++) o.positions[i + k]! += by[k]! * q[k]! * f[(k + 1) % 3]! * f[(k + 2) % 3]!;
  }
  return recomputeNormals(o, 60);
}

/** A closed band round an outline, from `low` to `high` across it, standing `out` proud and sunk by `sunk`. */
export const round = (outline: Vec2[], low: number, high: number, out: number, sunk: number, at: Surface = flat): Mesh => frame(drawnIn(outline, -out), drawnIn(outline, sunk), at, low, high, { crease: 60 });

/** A drawing wrapped round an outline in a and c: its first number runs along the outline from its first point, its second is the height b. */
export const wrapped = (outline: Vec2[]): { at: Surface; marks: number[] } => {
  const marks = [0]; outline.forEach((p, i) => { const q = outline[(i + 1) % outline.length]!; marks.push(marks[i]! + Math.hypot(q[0] - p[0], q[1] - p[1])); });
  return { marks, at: (s, b, d) => { const k = Math.max(0, Math.min(outline.length - 1, marks.findIndex((m) => m > s + 1e-9) - 1)), t = (s - marks[k]!) / (marks[k + 1]! - marks[k]!), o = drawnIn(outline, -d), p = o[k]!, q = o[(k + 1) % o.length]!; return [p[0] + (q[0] - p[0]) * t, b, p[1] + (q[1] - p[1]) * t]; } };
};
/** A padded strip or a cord along a line on a surface, its edges half round. Each point: [a, b, width, thickness, how far its middle lies out]. */
export function padded(line: number[][], at: Surface, n = 3): Mesh {
  return loft(line.map((p, i) => {
    const q = line[Math.max(0, i - 1)]!, r = line[Math.min(line.length - 1, i + 1)]!, l = Math.hypot(r[0]! - q[0]!, r[1]! - q[1]!), [a, b, w, t, d] = p as [number, number, number, number, number], end = Math.min(w, t) / 2;
    return Array.from({ length: 2 * n + 2 }, (_, k) => { const right = k <= n, turn = ((k - (right ? 0 : 1)) / n - 0.5) * (TAU / 2), s = (right ? 1 : -1) * (w / 2 - end) + end * Math.cos(turn); return at(a - ((r[1]! - q[1]!) / l) * s, b + ((r[0]! - q[0]!) / l) * s, d + (Math.sin(turn) * t) / 2); });
  }), { crease: 60 });
}

/** Webbing that is seen from its edge: a line [a, b] with a thickness to its left, `width` wide, the middle of it on c = 0. */
export function webbing(line: Vec2[], t: number, width: number): Mesh {
  const side = line.map((p, i): Vec2 => {
    const q = line[Math.max(0, i - 1)]!, r = line[Math.min(line.length - 1, i + 1)]!, unit = (u: Vec2, v: Vec2) => { const l = Math.hypot(v[0] - u[0], v[1] - u[1]) || 1; return [(v[0] - u[0]) / l, (v[1] - u[1]) / l]; };
    const u = i ? unit(q, p) : unit(p, r), v = i < line.length - 1 ? unit(p, r) : u, m = [-(u[1]! + v[1]!), u[0]! + v[0]!], k = (2 * t) / (m[0]! * m[0]! + m[1]! * m[1]!); return [p[0] + m[0]! * k, p[1] + m[1]! * k];
  });
  return translate(extrude([...line, ...side.reverse()], width, { crease: 60 }), [0, 0, -width / 2]);
}

/** Stands a drawing up: b becomes up, and it looks at -y, turned by `yaw` about the upright axis. */
export const upright = (m: Mesh, yaw = 0): Mesh => rotateRpy(m, [TAU / 4, 0, yaw]);
