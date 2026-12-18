// Closed solids the kit has no function for, each a lattice of cells between two surfaces: round and rectangular casings with
// openings, frames, pieces of a ring, lifting lugs, pipes that fit what they meet. No sizes in here. Every function returns one closed
// shell with its faces outward, so that a cut through the model can be filled. skin.ts does turned parts with holes and free shapes.
import { circleOutline, cylinder, extrude, merge, place, revolve, rotate, shade, type Mesh } from "./kit.ts";
import { add, cross, dot, mul, norm, sub, type Vec2, type Vec3 } from "./math.ts";

export const TURN = 2 * Math.PI;
export const polar = (r: number, a: number, z: number): Vec3 => [r * Math.cos(a), r * Math.sin(a), z];

/** A solid of `nu` by `nv` cells between two surfaces (side 0 and side 1). Cells that `open` names are left out: they become openings
 *  with walls of their own. With `wrap` the first and last column are the same. With `coarse` m, side 0 has one facet for every m of
 *  side 1: for an inside that few will see. Openings must then start and end on every m-th column, and must never meet at a corner only.
 *  Points that lie on a straight line between their neighbours, away from every opening, are left out. With `face` only that side's face is
 *  kept, looking away from the other side: an open sheet, for a version that is only seen from outside and never cut. */
export function lattice(nu: number, nv: number, at: (i: number, j: number, side: 0 | 1) => Vec3, o: { wrap?: boolean; open?: (i: number, j: number) => boolean; crease?: number; coarse?: number; face?: 0 | 1 } = {}): Mesh {
  if (o.face !== undefined) return faceOf(nu, nv, at, { ...o, face: undefined }, o.face);
  const pts: Vec3[] = [], tris: number[] = [], ids = new Map<number, number>(), m = o.coarse ?? 1, col = (i: number) => (o.wrap ? (i + nu) % nu : i);
  const id = (i: number, j: number, s: 0 | 1) => { const key = (col(i) * (nv + 1) + j) * 2 + s; let n = ids.get(key); if (n === undefined) { ids.set(key, (n = pts.length)); pts.push(at(col(i), j, s)); } return n; };
  const full = (i: number, j: number) => col(i) >= 0 && col(i) < nu && j >= 0 && j < nv && !o.open?.(col(i), j);
  const quad = (a: number, b: number, c: number, d: number) => tris.push(a, b, c, a, c, d);
  // the two faces: strips from bottom to top, each between two columns of the points that are needed
  const straight = (i: number, j: number, s: 0 | 1) => { const p = pts[id(i, j, s)], a = sub(pts[id(i, j - 1, s)], p), b = sub(pts[id(i, j + 1, s)], p); return norm2(cross(a, b)) < 1e-16 && dot(a, b) < 0; };
  const spare = (i: number, j: number, s: 0 | 1) => { const w = s ? 1 : m; return full(i, j) && full(i, j - 1) && full(i - w, j) && full(i - w, j - 1) && straight(i, j, s); };
  const strip = (i: number, k: number, j0: number, j1: number, s: 0 | 1) => {
    const side = (c: number) => { const o: number[] = []; for (let j = j0; j <= j1; j++) if (j === j0 || j === j1 || !spare(c, j, s)) o.push(j); return o; }, L = side(i), R = side(k);
    for (let a = 0, b = 0; a < L.length - 1 || b < R.length - 1; ) { const right = a === L.length - 1 || (b < R.length - 1 && R[b + 1] <= L[a + 1]), next = right ? id(k, R[b + 1], s) : id(i, L[a + 1], s), l = id(i, L[a], s), r = id(k, R[b], s); if (s) tris.push(l, r, next); else tris.push(r, l, next); if (right) b++; else a++; }
  };
  for (let i = 0; i < nu; i++) for (const s of i % m ? [1] as const : [0, 1] as const) for (let j = 0; j < nv; j++) if (full(i, j) && !full(i, j - 1)) { let e = j + 1; while (full(i, e)) e++; strip(i, i + (s ? 1 : m), j, e, s); }
  // a wall along one row: one facet of side 0 against m of side 1
  const ledge = (i: number, k: number, j: number) => { const a = id(i, j, 0), b = id(k, j, 0), d = Math.sign(i - k), rim = Array.from({ length: m + 1 }, (_, q) => id(k + d * q, j, 1)), half = (m + 1) >> 1; for (let q = 0; q < m; q++) tris.push(q < half ? b : a, rim[q], rim[q + 1]); tris.push(a, b, rim[half]); };
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
    if (!full(i, j)) continue;
    if (!full(i + 1, j)) quad(id(i + 1, j, 0), id(i + 1, j + 1, 0), id(i + 1, j + 1, 1), id(i + 1, j, 1));
    if (!full(i - 1, j)) quad(id(i, j + 1, 0), id(i, j, 0), id(i, j, 1), id(i, j + 1, 1));
    if (i % m) continue;
    if (!full(i, j - 1)) ledge(i, i + m, j);
    if (!full(i, j + 1)) ledge(i + m, i, j + 1);
  }
  return shade(pts, tris, { orient: true, crease: o.crease });
}
const norm2 = (v: Vec3) => dot(v, v);
/** One side's face of the lattice (its `face`): the solid is made whole and turned outward as always, then only the triangles whose three
 *  points all lie on that side are kept, with the directions they had in the solid. */
function faceOf(nu: number, nv: number, at: (i: number, j: number, side: 0 | 1) => Vec3, o: Parameters<typeof lattice>[3], face: 0 | 1): Mesh {
  const key = (p: ArrayLike<number>, i = 0) => `${Math.round(p[i]! * 1e6)},${Math.round(p[i + 1]! * 1e6)},${Math.round(p[i + 2]! * 1e6)}`, sides = new Map<string, number>();
  const whole = lattice(nu, nv, (i, j, s) => { const p = at(i, j, s), k = key(p); sides.set(k, (sides.get(k) ?? 0) | (1 << s)); return p; }, o);
  const mine = (v: number) => (((sides.get(key(whole.positions, 3 * v)) ?? 0) >> face) & 1) === 1, out: Mesh = { positions: [], normals: [], indices: [] }, kept = new Map<number, number>();
  for (let t = 0; t < whole.indices.length; t += 3) {
    const tri = whole.indices.slice(t, t + 3); if (!tri.every(mine)) continue;
    for (const v of tri) { let n = kept.get(v); if (n === undefined) { kept.set(v, (n = out.positions.length / 3)); out.positions.push(...whole.positions.slice(3 * v, 3 * v + 3)); out.normals.push(...whole.normals.slice(3 * v, 3 * v + 3)); } out.indices.push(n); }
  }
  return out;
}

/** A body of revolution that does not reach the axis: the outline [radius, z] is closed here. */
export const turned = (outline: Vec2[], seg: number, crease?: number): Mesh => revolve([...outline, outline[0]], { segments: seg, crease });
/** A plain disc. */
export const disc = (r: number, z0: number, z1: number, seg: number): Mesh => place(cylinder(r, z1 - z0, { segments: seg }), [0, 0, z0]);
/** A flat ring with its outer edges broken by `b`. */
export const hoop = (ri: number, ro: number, z0: number, z1: number, seg: number, b = 0): Mesh => turned(b > 0 ? [[ri, z0], [ro - b, z0], [ro, z0 + b], [ro, z1 - b], [ro - b, z1], [ri, z1]] : [[ri, z0], [ro, z0], [ro, z1], [ri, z1]], seg);

/** An opening in a round wall: middle and half width (rad), lower and upper edge. */
export type Window = [middle: number, half: number, z0: number, z1: number];
const apart = (a: number, b: number) => Math.abs(((a - b + 3 * Math.PI) % TURN) - Math.PI);
/** One round body between an inner and an outer outline, both [radius, z] from bottom to top: flanges, rings and walls in one solid,
 *  with openings; the inside has one facet for every `coarse` of the outside. An opening's lower and upper edge must lie on a plain wall of both outlines; its sides fall on the nearest facet edge. */
export function casing(seg: number, coarse: number, inner: Vec2[], outer: Vec2[], windows: Window[] = []): Mesh {
  const cuts = [...new Set(windows.flatMap((w) => [w[2], w[3]]))].sort((a, b) => a - b), rows: [Vec2, Vec2][] = [];
  const at = (line: Vec2[], z: number): Vec2 => { const k = line.findIndex((p, i) => i > 0 && line[i - 1][1] < z && p[1] > z); if (k < 0) throw new Error(`casing: an opening ends at ${z}, where the wall has a step`); const [p, q] = [line[k - 1], line[k]]; return [p[0] + ((q[0] - p[0]) * (z - p[1])) / (q[1] - p[1]), z]; };
  [...cuts, Infinity].forEach((z, i) => {
    const part = (line: Vec2[]) => line.filter((p) => p[1] < z && p[1] > (i ? cuts[i - 1] : -Infinity)), a = part(inner), b = part(outer);
    for (let k = 0; k < Math.max(a.length, b.length); k++) rows.push([a[Math.min(k, a.length - 1)] ?? rows.at(-1)![0], b[Math.min(k, b.length - 1)] ?? rows.at(-1)![1]]);
    if (z < Infinity) rows.push([at(inner, z), at(outer, z)]);
  });
  const mid = (j: number) => (rows[j][1][1] + rows[j + 1][1][1]) / 2;
  return lattice(seg, rows.length - 1, (i, j, s) => polar(rows[j][s][0], (i / seg) * TURN, rows[j][s][1]), { wrap: true, coarse, open: (i, j) => windows.some((w) => apart(((i + 0.5) / seg) * TURN, w[0]) < w[1] && mid(j) > w[2] && mid(j) < w[3]) });
}
/** A piece of a ring: radii, heights, from one angle to another in n facets. */
export const arcBlock = (r0: number, r1: number, z0: number, z1: number, a0: number, a1: number, n: number): Mesh => lattice(n, 1, (i, j, s) => polar(j ? r1 : r0, a0 + ((a1 - a0) * i) / n, s ? z1 : z0));

/** How far along X a line at distance y from the axis meets a round of radius r drawn with `seg` facets: its flats, so that parts touch. */
export const onRound = (r: number, seg: number) => (y: number) => Math.sqrt((r * Math.cos(Math.PI / seg)) ** 2 - y * y);
/** A flat plate of thickness t standing in the plane of X and Z, centred on Y = 0; its outline is [x, z]. */
export const web = (outline: Vec2[], t: number): Mesh => place(rotate(extrude(outline, t), [1, 0, 0], Math.PI / 2), [0, t / 2, 0]);

/** A plate between two curves, seen from above: x runs from `from(y)` to `to(y)`, y over ±half, z0 to z1. */
export const bridge = (half: number, from: (y: number) => number, to: (y: number) => number, z0: number, z1: number, n: number): Mesh => lattice(n, 1, (i, j, s) => { const y = -half + (2 * half * i) / n; return [j ? to(y) : from(y), y, s ? z1 : z0]; });

/** A rectangular frame standing out along +X: y over ±half, z0 to z1, its border `t` wide, from `from(y)` to `to`. */
export function rectFrame(half: number, z0: number, z1: number, t: number, from: (y: number) => number, to: number, n = 1): Mesh {
  const ys = [-half, ...Array.from({ length: n + 1 }, (_, i) => -half + t + ((2 * (half - t)) * i) / n), half], zs = [z0, z0 + t, z1 - t, z1];
  return lattice(ys.length - 1, 3, (i, j, s) => [s ? to : from(ys[i]), ys[i], zs[j]], { open: (i, j) => j === 1 && i > 0 && i < ys.length - 2 });
}

/** A rectangle across X: how far out, half its width along Y, lower and upper edge. */
export type Rect = [x: number, half: number, z0: number, z1: number];
/** One rectangular body between an inner and an outer row of rectangles: a box open at both ends, with its flanges in one solid. */
export function boxCasing(inner: Rect[], outer: Rect[]): Mesh {
  const rows = Math.max(inner.length, outer.length), corner = ([x, half, z0, z1]: Rect, i: number): Vec3 => [x, i === 0 || i === 3 ? -half : half, i < 2 ? z0 : z1];
  return lattice(4, rows - 1, (i, j, s) => { const line = s ? outer : inner; return corner(line[Math.min(j, line.length - 1)], i); }, { wrap: true });
}

/** The outline of a lifting lug standing on x = 0 ± half, with its hole, pushed `t` along Y (centred). */
export function lug(half: number, height: number, hole: number, t: number, n = 16): Mesh {
  const zc = height - half, ring = Array.from({ length: n }, (_, i) => ((i + 0.5) / n) * TURN);
  const edge = (a: number): Vec2 => { const x = Math.cos(a), z = Math.sin(a); if (z >= 0) return [half * x, zc + half * z]; const k = Math.min(half / Math.abs(x), zc / -z); return [k * x, zc + k * z]; };
  const corner = [Math.atan2(-zc, half), Math.atan2(-zc, -half)].map((a) => (a + TURN) % TURN);
  for (const c of corner) { let best = 0; ring.forEach((a, i) => { if (Math.abs(a - c) < Math.abs(ring[best] - c)) best = i; }); ring[best] = c; }
  return lattice(n, 1, (i, j, s) => { const a = ring[i], e = edge(a), p: Vec2 = j ? e : [hole * Math.cos(a), zc + hole * Math.sin(a)]; return [p[0], s ? t / 2 : -t / 2, p[1]]; }, { wrap: true });
}

/** A pipe's centreline with each corner rounded to radius r. */
export function bends(points: Vec3[], r: number, steps = 5): Vec3[] {
  const out: Vec3[] = [points[0]];
  for (let i = 1; i + 1 < points.length; i++) {
    const p = points[i], a = norm(sub(points[i - 1], p)), b = norm(sub(points[i + 1], p)), half = Math.acos(dot(a, b)) / 2, back = r / Math.tan(half), c = add(p, mul(norm(add(a, b)), r / Math.sin(half)));
    const s = norm(sub(add(p, mul(a, back)), c)), e = norm(sub(add(p, mul(b, back)), c)), turn = Math.PI - 2 * half;
    for (let j = 0; j <= steps; j++) { const t = j / steps; out.push(add(c, mul(add(mul(s, Math.sin((1 - t) * turn)), mul(e, Math.sin(t * turn))), r / Math.sin(turn)))); }
  }
  return [...out, points.at(-1)!];
}
/** A pipe along a centreline, hollow when `ri` is above 0. `fit` moves the points of its two ends onto what it meets. */
export function pipe(path: Vec3[], ro: number, ri: number, n: number, fit: { start?: (p: Vec3) => Vec3; end?: (p: Vec3) => Vec3 } = {}): Mesh {
  const last = path.length - 1, tan = (i: number) => norm(sub(path[Math.min(i + 1, last)], path[Math.max(i - 1, 0)])), U: Vec3[] = [];
  let u = norm(cross(Math.abs(tan(0)[2]) < 0.5 ? [0, 0, 1] : [1, 0, 0], tan(0)));
  for (let i = 0; i <= last; i++) { const t = tan(i); U.push((u = norm(sub(u, mul(t, dot(u, t)))))); }
  const point = (k: number, j: number, r: number): Vec3 => { const a = (k / n) * TURN, p = add(path[j], add(mul(U[j], r * Math.cos(a)), mul(cross(tan(j), U[j]), r * Math.sin(a)))); return j === 0 && fit.start ? fit.start(p) : j === last && fit.end ? fit.end(p) : p; };
  if (ri > 0) return lattice(n, last, (k, j, s) => point(k, j, s ? ro : ri), { wrap: true, crease: 80 });
  const pts: Vec3[] = [], tris: number[] = [];
  for (let j = 0; j <= last; j++) for (let k = 0; k < n; k++) pts.push(point(k, j, ro));
  for (let j = 0; j < last; j++) for (let k = 0; k < n; k++) { const a = j * n + k, b = j * n + ((k + 1) % n); tris.push(a, b, b + n, a, b + n, a + n); }
  for (let k = 1; k + 1 < n; k++) tris.push(0, k + 1, k, last * n, last * n + k, last * n + k + 1);
  return shade(pts, tris, { orient: true, crease: 80 });
}

/** A hexagon head: radius over its corners and height. `crisp` for the large ones; the others, in their hundreds, shade softly and need half the points. */
export const hex = ([r, h]: number[], crisp = false): Mesh => extrude(circleOutline(r, 6), h, { crease: crisp ? 65 : 95 });
/** A short round bar without a point on its axis: fewer triangles than a cylinder. */
export const bar = (r: number, h: number, n: number, crease = n < 8 ? 95 : 50): Mesh => extrude(circleOutline(r, n), h, { crease });
/** Turn what stands on z = 0 so that it stands on x = 0, pointing out along +X. */
export const outward = (m: Mesh): Mesh => rotate(m, [0, 1, 0], Math.PI / 2);
/** The same mesh at each of these angles round Z. */
export const atAngles = (m: Mesh, angles: number[]): Mesh => merge(angles.map((a) => rotate(m, [0, 0, 1], a)));
export const evenly = (n: number, start = 0): number[] => Array.from({ length: n }, (_, i) => start + (i / n) * TURN);
export const copies = (m: Mesh, at: Vec3[]): Mesh => merge(at.map((p) => place(m, p)));
/** A closed hollow: the same shell with its faces turned inward. */
export const hollow = (m: Mesh): Mesh => { const o = { positions: m.positions.slice(), normals: m.normals.map((v) => -v), indices: m.indices.slice() }; for (let t = 0; t < o.indices.length; t += 3) [o.indices[t + 1], o.indices[t + 2]] = [o.indices[t + 2], o.indices[t + 1]]; return o; };
/** Points along the rim of a rectangle (y over ±half, z0 to z1), about `pitch` apart, for its bolts. */
export function rim(half: number, z0: number, z1: number, pitch: number): Vec2[] {
  const ny = Math.max(1, Math.round((2 * half) / pitch)), nz = Math.max(1, Math.round((z1 - z0) / pitch)), out: Vec2[] = [];
  for (let i = 0; i < ny; i++) out.push([-half + (2 * half * i) / ny, z0], [half - (2 * half * i) / ny, z1]);
  for (let i = 0; i < nz; i++) out.push([half, z0 + ((z1 - z0) * i) / nz], [-half, z1 - ((z1 - z0) * i) / nz]);
  return out;
}
export { cylinder, extrude, merge, place, rotate };
