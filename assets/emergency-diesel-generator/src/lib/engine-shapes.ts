// Shapes several parts of the set are made of: bodies pushed along y, plates with holes along y, hollow bowls, hexagon nuts, a cast head
// as a distance field. All closed solids. No sizes here: every one is handed in.
import type { Kit, Mesh } from "../../../../generator/kit.ts";
import { type Vec2, type Vec3, add, cross, mul, norm, sub, dot } from "../../../../generator/math.ts";
import { Skin, pierced, turned } from "../../../../generator/skin.ts";

/** An outline in the plane of x and z pushed along y from y0 to y1, its rims broken by `bevel`. */
export function alongY(k: Kit, outline: Vec2[], y0: number, y1: number, bevel = 0): Mesh {
  const m = k.extrude(outline.map(([x, z]): Vec2 => [x, -z]), y1 - y0, { bevel });
  return k.translate(k.rotate(m, [1, 0, 0], -Math.PI / 2), [0, y0, 0]);
}
/** The same with holes: a plate in the plane of x and z, `y1 - y0` thick. */
export function piercedY(k: Kit, outline: Vec2[], holes: Vec2[][], y0: number, y1: number, bevel = 0): Mesh {
  const flip = (o: Vec2[]) => o.map(([x, z]): Vec2 => [x, -z]), m = pierced(k, flip(outline), holes.map(flip), y1 - y0, bevel);
  return k.translate(k.rotate(m, [1, 0, 0], -Math.PI / 2), [0, y0, 0]);
}
/** A rectangle with rounded corners about a middle (x, z). */
export const rect = (k: Kit, x: number, z: number, w: number, h: number, r: number, seg = 4): Vec2[] =>
  k.roundedRectOutline(w, h, Math.min(r, w / 2.01, h / 2.01), seg).map(([a, b]): Vec2 => [x + a, z + b]);
/** A circle about (x, z). */
export const circle = (k: Kit, x: number, z: number, r: number, n: number): Vec2[] => k.circleOutline(r, n).map(([a, b]): Vec2 => [x + a, z + b]);

/** A bowl: an outer skin (rings from the open rim up to the edge of the top) and an inner one (from the rim up to the ceiling), each
 *  closed by a fan; the two rims joined. All rings have as many points. */
export function bowl(k: Kit, outer: Vec3[][], inner: Vec3[][], top: Vec3, ceiling: Vec3): Mesh {
  const s = new Skin(), O = outer.map((r) => s.loop(r)), I = inner.map((r) => s.loop(r));
  for (let i = 0; i + 1 < O.length; i++) s.strip(O[i]!, O[i + 1]!);
  for (let i = 0; i + 1 < I.length; i++) s.strip(I[i]!, I[i + 1]!);
  s.strip(I[0]!, O[0]!); s.fan(O.at(-1)!, top); s.fan(I.at(-1)!, ceiling);
  return s.solid(k);
}
/** Rings joined one to the next, closed at both ends by fans: a loft whose ends may be any flat or bent loop. */
export function rings(k: Kit, loops: Vec3[][], crease?: number): Mesh {
  const s = new Skin(), L = loops.map((r) => s.loop(r)), mid = (r: Vec3[]) => mul(r.reduce((a, p) => add(a, p), [0, 0, 0] as Vec3), 1 / r.length);
  for (let i = 0; i + 1 < L.length; i++) s.strip(L[i]!, L[i + 1]!);
  s.fan(L[0]!, mid(loops[0]!)); s.fan(L.at(-1)!, mid(loops.at(-1)!));
  return s.solid(k, crease);
}
/** Stands a mesh built along z at `p`, its z along `d`, its x as near to `side` as can be. */
export function aimAt(k: Kit, m: Mesh, p: Vec3, d: Vec3, side: Vec3 = [1, 0, 0]): Mesh {
  const z = norm(d); let x = sub(side, mul(z, dot(side, z))); if (Math.hypot(...x) < 1e-6) x = Math.abs(z[2]) < 0.9 ? cross([0, 0, 1], z) : cross([0, 1, 0], z); x = norm(x);
  const y = cross(z, x), o: Mesh = { positions: [], normals: [], indices: m.indices.slice() };
  for (let i = 0; i < m.positions.length; i += 3) {
    const [a, b, c] = [m.positions[i]!, m.positions[i + 1]!, m.positions[i + 2]!], [na, nb, nc] = [m.normals[i]!, m.normals[i + 1]!, m.normals[i + 2]!];
    for (let j = 0; j < 3; j++) { o.positions.push(p[j]! + a * x[j]! + b * y[j]! + c * z[j]!); o.normals.push(na * x[j]! + nb * y[j]! + nc * z[j]!); }
  }
  return o;
}
/** A hollow round tube along a line of points, both ends cut square. */
export function hose(k: Kit, path: Vec3[], ro: number, n: number): Mesh { return k.tubePath(path, ro, { segments: n }); }
/** A coil spring: wire of radius `w` wound on radius `r`, `turns` turns over `h`, ground flat at both ends (the last half turn of each end flat). */
export function coil(k: Kit, r: number, w: number, h: number, turns: number, perTurn: number, sides: number): Mesh {
  const n = Math.round(turns * perTurn), pts: Vec3[] = [], flat = perTurn / 2;
  for (let i = 0; i <= n; i++) {
    const a = (i / perTurn) * 2 * Math.PI, t = i < flat ? w : i > n - flat ? h - w : w + ((i - flat) / (n - 2 * flat)) * (h - 2 * w);
    pts.push([r * Math.cos(a), r * Math.sin(a), t]);
  }
  return k.tubePath(pts, w, { segments: sides, crease: 70 });
}
/** A round body turned about an axis along y: the profile's [radius, y] from y0 on. */
export function turnedY(k: Kit, profile: Vec2[], at: Vec3, n: number): Mesh { return k.translate(k.rotate(turned(k, profile, n), [1, 0, 0], -Math.PI / 2), at); }
/** Of a closed outline in the plane of x and z: the same along y, as a field-free mesh; for round bars along y. */
/** A plate in the plane of y and z, made from an outline of [y, z] with holes, `t` thick from x on outward (or inward, t < 0). */
export function plateX(k: Kit, outline: Vec2[], holes: Vec2[][], x: number, t: number, bevel = 0): Mesh {
  const m = pierced(k, outline, holes, Math.abs(t), bevel);
  return k.translate(k.rotate(k.rotate(m, [0, 0, 1], Math.PI / 2), [0, 1, 0], Math.PI / 2), [t > 0 ? x : x + t, 0, 0]);
}
export const barY = (k: Kit, r: number, y0: number, y1: number, x: number, z: number, n: number, bevel = 0): Mesh =>
  k.translate(k.rotate(k.cylinder(r, y1 - y0, { segments: n, bevel }), [1, 0, 0], -Math.PI / 2), [x, y0, z]);
/** The smallest convex outline round some points. */
export function hull(points: Vec2[]): Vec2[] {
  const p = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]), turn = (o: Vec2, a: Vec2, b: Vec2) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const half = (list: Vec2[]) => { const h: Vec2[] = []; for (const q of list) { while (h.length >= 2 && turn(h[h.length - 2]!, h[h.length - 1]!, q) <= 0) h.pop(); h.push(q); } h.pop(); return h; };
  return [...half(p), ...half([...p].reverse())];
}
/** The same field repeated `n` times along y, `step` apart from `y0`: each point sees only the nearest copy. */
export const repeatY = (f: (x: number, y: number, z: number) => number, y0: number, step: number, n: number) => (x: number, y: number, z: number) => {
  const i = Math.max(0, Math.min(n - 1, Math.round((y - y0) / step))); return f(x, y - y0 - i * step, z);
};
/** The part of a closed outline (x, z) that lies below the height `h`. */
export function below(outline: Vec2[], h: number): Vec2[] {
  const out: Vec2[] = [];
  outline.forEach((p, i) => {
    const q = outline[(i + 1) % outline.length]!, pin = p[1] <= h, qin = q[1] <= h;
    if (pin) out.push(p);
    if (pin !== qin) { const t = (h - p[1]) / (q[1] - p[1]); out.push([p[0] + t * (q[0] - p[0]), h]); }
  });
  return out;
}

/** A nut or bolt head without chamfers, standing on z = 0: for the many seen from afar. */
export const nut = (k: Kit, flats: number, h: number): Mesh => k.extrude(Array.from({ length: 6 }, (_, i): Vec2 => { const a = (i / 6) * 2 * Math.PI, r = flats / Math.sqrt(3); return [r * Math.cos(a), r * Math.sin(a)]; }), h);
