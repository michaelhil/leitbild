// What the rear half is built of: sheets bent over tables of places, bodies through rings, gratings, pockets in a faceted body. No sizes in here.
// Everything is drawn in the drawing's own measures ([ahead of the front axle, aside, above the ground]); `placed` puts it into the model.
import type { Ctx } from "../../../../generator/assemble.ts";
import type { Mesh, Part } from "../../../../generator/kit.ts";
import { hollow, lattice } from "../../../../generator/lattice.ts";
import { bends, pierced } from "../../../../generator/skin.ts";
import { add, cross, mul, norm, sub, type Vec2, type Vec3 } from "../../../../generator/math.ts";

export const table = (c: Ctx, key: string) => c.arr(key) as unknown as number[][];
/** The model's place of everything drawn here. */
export const placed = (c: Ctx, parts: Part[]): Part[] => { const [x, z] = c.arr("layout.drawn") as Vec2; return c.kit.mapParts(parts, (m) => c.kit.translate(m, [x, 0, z])); };
/** A row of a table whose first column is x, rising or falling, read between its lines: the other columns at x. */
export function at(t: number[][], x: number): number[] {
  const up = t.at(-1)![0]! > t[0]![0]!; let i = t.findIndex((r) => (up ? r[0]! >= x : r[0]! <= x)); if (i < 0) i = t.length - 1; if (i === 0) i = 1;
  const a = t[i - 1]!, b = t[i]!, f = Math.max(0, Math.min(1, (x - a[0]!) / (b[0]! - a[0]!))); return a.slice(1).map((v, k) => v + (b[k + 1]! - v) * f);
}
/** The same on both sides of the machine. */
export const pair = (c: Ctx, ...m: Mesh[]): Mesh[] => [...m, ...m.map((x) => c.kit.mirrorY(x))];
export const box = (c: Ctx, [x0, x1, y0, y1, z0, z1]: number[], bevel = 0): Mesh => c.kit.translate(c.kit.box(Math.abs(x1! - x0!), Math.abs(y1! - y0!), Math.abs(z1! - z0!), { bevel }), [(x0! + x1!) / 2, (y0! + y1!) / 2, Math.min(z0!, z1!)]);
/** A plate seen from the side [x, z], between two distances aside, with holes in it. */
export function side(c: Ctx, o: Vec2[], y0: number, y1: number, bevel = 0, holes: Vec2[][] = []): Mesh {
  const k = c.kit, t = y1 - y0; return k.translate(k.rotate(holes.length ? pierced(k, o, holes, t, bevel) : k.extrude(o, t, { bevel }), [1, 0, 0], Math.PI / 2), [0, y1, 0]);
}
/** A plate seen from behind [y, z], between two places along the machine, with holes in it. */
export const across = (c: Ctx, o: Vec2[], x0: number, x1: number, bevel = 0, holes: Vec2[][] = []): Mesh => { const k = c.kit, m = holes.length ? pierced(k, o, holes, x1 - x0, bevel) : k.extrude(o, x1 - x0, { bevel }), P = m.positions, N = m.normals; for (const a of [P, N]) for (let i = 0; i < a.length; i += 3) [a[i], a[i + 1], a[i + 2]] = [a[i + 2]!, a[i]!, a[i + 1]!]; return k.translate(m, [x0, 0, 0]); };
/** A plate seen from above [x, y], with holes in it. */
export const flat = (c: Ctx, o: Vec2[], z0: number, z1: number, bevel = 0, holes: Vec2[][] = []): Mesh => { const k = c.kit; return k.translate(holes.length ? pierced(k, o, holes, z1 - z0, bevel) : k.extrude(o, z1 - z0, { bevel }), [0, 0, z0]); };
export const rect = (x0: number, x1: number, y0: number, y1: number): Vec2[] => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];

/** A round tube through points, its corners bent to a radius. */
export const tube = (c: Ctx, path: Vec3[], r: number, bend: number, steps: number, sides: number): Mesh => c.kit.tubePath(path.length > 2 ? bends(path, bend, steps) : path, r, { segments: sides });
/** A round body between two points. */
export const round = (c: Ctx, a: Vec3, b: Vec3, r: number, sides: number): Mesh => c.kit.tubePath([a, b], r, { segments: sides });

/** A tread: a plate with rows of long holes across the way one climbs. `n` holes along x and along y, `rim` of metal round each, the holes' corners cut by `cut`. */
export function grating(c: Ctx, [x0, x1, y0, y1]: number[], top: number, thick: number, [nx, ny]: number[], rim: number, cut: number, bevel: number): Mesh {
  const w = (x1! - x0! - rim * (nx! + 1)) / nx!, d = (y1! - y0! - rim * (ny! + 1)) / ny!, holes: Vec2[][] = [];
  for (let i = 0; i < nx!; i++) for (let j = 0; j < ny!; j++) { const a = x0! + rim + i * (w + rim), b = y0! + rim + j * (d + rim) + i * 1e-6, e = a + w, f = b + d; holes.push([[a + cut, b], [e - cut, b], [e, b + cut], [e, f - cut], [e - cut, f], [a + cut, f], [a, f - cut], [a, b + cut]]); }
  return flat(c, rect(x0!, x1!, y0!, y1!), top - thick, top, bevel, holes);
}

/** A body through rings of an outline: `stations` give, for each ring, where the outline's upper edge lies, where its lower edge, and from where to where it goes aside.
 *  The outline's points are parts of these lengths: [aside 0 to 1, down 0 to 1]. */
export interface Station { up: Vec2; low: Vec2; from: number; to: number }
export const rib = (c: Ctx, stations: Station[], outline: Vec2[], crease?: number): Mesh => c.kit.loft(stations.map((s) => outline.map(([a, d]): Vec3 => [s.up[0] + (s.low[0] - s.up[0]) * d, s.from + (s.to - s.from) * a, s.up[1] + (s.low[1] - s.up[1]) * d])), { crease });
/** The same, hollow: an outline inside the outline, its ends kept back from its ends by a share of the first and last piece; where the rib is thinner than a share of its greatest depth it stays solid. */
export function hollowRib(c: Ctx, s: Station[], outer: Vec2[], inner: Vec2[], [back, share]: Vec2): Mesh[] {
  const mix = (a: Station, b: Station): Station => { const m = (p: number, q: number) => p + (q - p) * back; return { up: [m(a.up[0], b.up[0]), m(a.up[1], b.up[1])], low: [m(a.low[0], b.low[0]), m(a.low[1], b.low[1])], from: m(a.from, b.from), to: m(a.to, b.to) }; };
  const deep = (a: Station) => Math.hypot(a.low[0] - a.up[0], a.low[1] - a.up[1]), most = Math.max(...s.map(deep)), room = s.filter((a) => deep(a) > most * share);
  return [rib(c, s, outer), hollow(rib(c, [mix(room[0]!, room[1]!), ...room.slice(1, -1), mix(room.at(-1)!, room.at(-2)!)], inner))];
}

/** A sheet of one thickness over a grid of places: `lines` run along it, each with the same number of points; it grows inward, away from `out`, with openings where `open` says. */
export function sheet(lines: Vec3[][], thick: number, o: { open?: (i: number, j: number) => boolean; crease?: number; wrap?: boolean } = {}): Mesh {
  const n = lines[0]!.length, m = lines.length, P = (i: number, j: number) => lines[j]![i]!;
  const step = (i: number, j: number, di: number, dj: number): Vec3 => { const w = (v: number, d: number, l: number) => (o.wrap && l === n ? (v + d + l) % l : Math.max(0, Math.min(l - 1, v + d))); return sub(P(w(i, di, n), w(j, dj, m)), P(w(i, -di, n), w(j, -dj, m))); };
  const normal = (i: number, j: number) => norm(cross(step(i, j, 1, 0), step(i, j, 0, 1)));
  return lattice(o.wrap ? n : n - 1, m - 1, (i, j, s) => (s ? P(i, j) : add(P(i, j), mul(normal(i, j), -thick))), o);
}

/** One field of a sheet: corners round a tip, seen from outside, thickened by `into`. */
export function field(c: Ctx, tip: Vec3, edge: Vec3[], into: Vec3, crease: number): Mesh {
  const n = edge.length, ring = [tip, ...edge], P = [...ring, ...ring.map((p) => add(p, into))], m = n + 1, t: number[] = [];
  for (let i = 1; i < n; i++) t.push(0, i, i + 1, m, m + i + 1, m + i);
  for (let i = 0; i < m; i++) { const j = (i + 1) % m; t.push(i, i + m, j + m, i, j + m, j); }
  return c.kit.shade(P, t, { orient: true, crease });
}

/** A faceted body, told by its corners, in which pockets are sunk into faces of four corners. */
export class Facets {
  points: Record<string, Vec3> = {}; faces: string[][] = []; private n = 0;
  /** A further corner p on the edge a to b, in every face that has it. */
  divide(a: string, b: string, p: string) { this.faces = this.faces.map((f) => f.flatMap((n, i) => { const e = f[(i + 1) % f.length]!; return (n === a && e === b) || (n === b && e === a) ? [n, p] : [n]; })); }
  /** Into the face a, b, c, d (seen from outside, counter-clockwise): its opening's corners, as parts of the way from a to b and from a to d; how far in it goes. */
  pocket(loop: [string, string, string, string], hole: Vec2[], into: Vec3) {
    const id = `pocket${this.n++}`, [a, b, c, d] = loop.map((p) => this.points[p]!) as [Vec3, Vec3, Vec3, Vec3], on = ([u, v]: Vec2): Vec3 => add(add(mul(a, (1 - u) * (1 - v)), mul(b, u * (1 - v))), add(mul(c, u * v), mul(d, (1 - u) * v)));
    hole.forEach((h, i) => { this.points[`${id}.${i}`] = on(h); this.points[`${id}.${i}+`] = add(on(h), into); });
    for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; this.faces.push([loop[i]!, loop[j]!, `${id}.${j}`, `${id}.${i}`], [`${id}.${i}`, `${id}.${j}`, `${id}.${j}+`, `${id}.${i}+`]); }
    this.faces.push([0, 1, 2, 3].map((i) => `${id}.${i}+`));
  }
}

/** Where the corner of one face lies on the edge of another, that edge is divided there, so that the two share their edges. */
export function joined(c: Ctx, m: Mesh, crease: number): Mesh {
  const P: Vec3[] = [], id = (i: number) => { const p = m.positions.slice(i * 3, i * 3 + 3) as Vec3, n = P.findIndex((q) => Math.hypot(...sub(p, q)) < 1e-6); return n < 0 ? P.push(p) - 1 : n; };
  let tris: Vec3[] = []; for (let t = 0; t < m.indices.length; t += 3) tris.push([id(m.indices[t]!), id(m.indices[t + 1]!), id(m.indices[t + 2]!)]);
  for (let again = true; again; ) {
    again = false; const used = new Set(tris.flatMap(([a, b, d]) => [[a, b], [b, d], [d, a]].map((e) => e.join()))), open = [...used].map((e) => e.split(",").map(Number) as Vec2).filter(([a, b]) => !used.has([b, a].join())), ends = [...new Set(open.flat())], cut = new Map<string, number>();
    for (const [a, b] of open) { const d = sub(P[b]!, P[a]!), l = Math.hypot(...d), on = ends.map((e): Vec2 => { const v = sub(P[e]!, P[a]!), s = (v[0] * d[0] + v[1] * d[1] + v[2] * d[2]) / l; return [e, Math.hypot(...sub(v, mul(d, s / l))) < 1e-6 && s > 1e-6 && s < l - 1e-6 ? s : Infinity]; }).sort((p, q) => p[1] - q[1])[0]!; if (on[1] < Infinity) cut.set([a, b].join(), on[0]); }
    tris = tris.flatMap((t): Vec3[] => { for (let i = 0; i < 3; i++) { const [a, b, d] = [t[i]!, t[(i + 1) % 3]!, t[(i + 2) % 3]!], n = cut.get([a, b].join()); if (n !== undefined) { again = true; return [[a, n, d], [n, b, d]]; } } return [t]; });
  }
  // a sliver at a corner that was turned over: its three edges are then used twice in the same direction
  const sides = ([a, b, d]: Vec3) => [[a, b], [b, d], [d, a]].map((e) => e.join()), uses = new Map<string, number>(); for (const e of tris.flatMap(sides)) uses.set(e, (uses.get(e) ?? 0) + 1);
  return c.kit.shade(P, tris.flatMap((t) => (sides(t).every((e) => uses.get(e)! > 1) ? [t[0], t[2], t[1]] : t)), { crease });
}
