// Turned walls with round holes in them, whichever way the holes go: the end of a tank with nozzles, a pipe with a branch. The wall is laid out flat (its height as a distance
// from the first ring), points are set where rings and holes want them, joined to triangles (Delaunay), and folded up again: once as the outer face and once as the inner one.
import type { Kit, Mesh } from "../../../../generator/kit.ts";
import type { Vec2, Vec3 } from "../../../../generator/math.ts";
import { Skin, TAU, type Loop } from "../../../../generator/skin.ts";

/** A round hole: upright, about a line through [x, y] on the upper side of the wall; or level, its axis pointing out at the angle `at` and height `z`. */
export type Hole = { r: number; n: number } & ({ x: number; y: number } | { at: number; z: number });
/** `outside` and `inside`: [radius, height] from above downwards, as many points each. A radius of nought closes the wall there; else it ends in a rim. */
/** `plain`: so many rings at the lower end lie below all holes; they are joined ring to ring, for laid out flat an end that closes would be a wide circle. */
export interface Wall { outside: Vec2[]; inside: Vec2[]; round: number; holes: Hole[]; plain?: number }

/** Triangles between points in a plane so that no point lies in another triangle's circle. The points must not all lie on one circle or line. */
function delaunay(points: readonly Vec2[]): [number, number, number][] {
  const n = points.length, span = Math.max(...points.flat().map(Math.abs)) * n, all: Vec2[] = [...points, [-span, -span], [span, -span], [0, span]];
  type T = { v: [number, number, number]; x: number; y: number; q: number };
  const round = (a: number, b: number, c: number): T => {
    const [ax, ay] = all[a]!, bx = all[b]![0] - ax, by = all[b]![1] - ay, cx = all[c]![0] - ax, cy = all[c]![1] - ay, d = 2 * (bx * cy - by * cx), b2 = bx * bx + by * by, c2 = cx * cx + cy * cy, x = (cy * b2 - by * c2) / d, y = (bx * c2 - cx * b2) / d;
    return { v: [a, b, c], x: x + ax, y: y + ay, q: x * x + y * y };
  };
  let list = [round(n, n + 1, n + 2)];
  for (let i = 0; i < n; i++) {
    const [x, y] = all[i]!, edge = new Map<string, [number, number]>(), kept: T[] = [];
    for (const t of list) {
      if ((x - t.x) ** 2 + (y - t.y) ** 2 >= t.q) { kept.push(t); continue; }
      for (let e = 0; e < 3; e++) { const a = t.v[e]!, b = t.v[(e + 1) % 3]!, back = `${b},${a}`; if (edge.has(back)) edge.delete(back); else edge.set(`${a},${b}`, [a, b]); }
    }
    for (const [a, b] of edge.values()) kept.push(round(a, b, i));
    list = kept;
  }
  return list.map((t) => t.v).filter((v) => v.every((i) => i < n));
}

/** A closed solid: the wall with its holes. */
export function wall(k: Kit, w: Wall): Mesh {
  const rows = w.outside.length, edge = rows - 1 - (w.plain ?? 0), near = (r: number) => r < 1e-6;
  /** How far down the wall a point of the outline lies, laid out flat; the first ring lies far enough out to be a ring. */
  const start = near(w.outside[0]![0]) ? 0 : w.outside[0]![0], far = [start]; for (let i = 1; i < rows; i++) { const [a, b] = [w.outside[i - 1]!, w.outside[i]!]; far.push(far[i - 1]! + Math.max(1e-4, Math.hypot(b[0] - a[0], b[1] - a[1]))); }
  const around = (r: number) => Math.min(w.round, Math.max(8, Math.ceil(w.round * r / widest * 1.4 / 4) * 4)), widest = Math.max(...w.outside.map(([r]) => r)), flat = (s: number, a: number): Vec2 => [s * Math.cos(a), s * Math.sin(a)], fold = (p: Vec2, a: number): Vec3 => [p[0] * Math.cos(a), p[0] * Math.sin(a), p[1]];
  const points: { flat: Vec2; out: Vec3; in: Vec3; rim: number }[] = [];
  /** On the upper side: the height of an outline at a radius, and how far down that is. */
  const top = (line: Vec2[], r: number) => { let i = 1; while (i < rows - 1 && line[i]![0] < r) i++; const [a, b] = [line[i - 1]!, line[i]!], t = (r - a[0]) / (b[0] - a[0]); return { z: a[1] + t * (b[1] - a[1]), s: far[i - 1]! + t * (far[i]! - far[i - 1]!) }; };
  /** On the side: the radius at a height, and how far down. */
  const side = (line: Vec2[], z: number) => { let i = 1; while (i < rows - 1 && line[i]![1] > z) i++; const [a, b] = [line[i - 1]!, line[i]!], t = (a[1] - z) / (a[1] - b[1]); return { r: a[0] + t * (b[0] - a[0]), s: far[i - 1]! + t * (far[i]! - far[i - 1]!) }; };
  const on = (h: Hole, r: number, i: number): { flat: Vec2; out: Vec3; in: Vec3 } => {
    const a = i / h.n * TAU;
    if ("x" in h) { const x = h.x + r * Math.cos(a), y = h.y + r * Math.sin(a), q = Math.hypot(x, y), o = top(w.outside, q); return { flat: flat(o.s, Math.atan2(y, x)), out: [x, y, o.z], in: [x, y, top(w.inside, q).z] }; }
    const across = r * Math.cos(a), z = h.z + r * Math.sin(a), o = side(w.outside, z), q = side(w.inside, z), t = Math.asin(across / o.r), c = Math.cos(h.at), s = Math.sin(h.at), put = (r: number): Vec3 => { const deep = Math.sqrt(r * r - across * across); return [deep * c - across * s, deep * s + across * c, z]; };
    return { flat: flat(o.s, h.at + t), out: put(o.r), in: put(q.r) };
  };
  const ways = w.holes.map((h) => { const c = on(h, 0, 0).flat; return { c, clear: Math.max(...Array.from({ length: h.n }, (_, i) => { const p = on(h, h.r * 1.45, i).flat; return Math.hypot(p[0] - c[0], p[1] - c[1]); })) }; });
  w.holes.forEach((h, hole) => { for (const q of [1, 1.25]) for (let i = 0; i < h.n; i++) points.push({ ...on(h, h.r * q, i), rim: q === 1 ? hole : -1 }); });
  const loops: number[][] = [[], []];
  far.slice(0, edge + 1).forEach((s, row) => {
    const [o, q] = [w.outside[row]!, w.inside[row]!], end = row === 0 ? 0 : row === edge ? 1 : -1;
    if (s === 0) { if (!ways.some((h) => Math.hypot(h.c[0], h.c[1]) < h.clear)) points.push({ flat: [0, 0], out: [0, 0, o[1]], in: [0, 0, q[1]], rim: -1 }); return; }
    // fewer points round where the wall comes near its axis
    const n = end >= 0 ? w.round : around(o[0]);
    for (let i = 0; i < n; i++) {
      const a = i / n * TAU, p = flat(s, a); if (end < 0 && ways.some((h) => Math.hypot(p[0] - h.c[0], p[1] - h.c[1]) < h.clear)) continue;
      if (end >= 0) loops[end]!.push(points.length);
      // moved by a hair, so that no four points lie on one circle; the two ends stay
      const hair = end >= 0 ? 0 : 1e-5 * Math.sin(points.length * 12.9898); points.push({ flat: [p[0] + hair, p[1] - hair * .7], out: fold(o, a), in: fold(q, a), rim: -1 });
    }
  });
  const first = new Set(loops[0]), last = new Set(loops[1]), skin = new Skin(), out: Loop = skin.loop(points.map((p) => p.out)), within: Loop = skin.loop(points.map((p) => p.in));
  for (const t of delaunay(points.map((p) => p.flat))) {
    if (points[t[0]]!.rim >= 0 && t.every((i) => points[i]!.rim === points[t[0]]!.rim)) continue; if (first.size && t.every((i) => first.has(i))) continue; if (t.every((i) => last.has(i))) continue;
    skin.tri(out[t[0]]!, out[t[1]]!, out[t[2]]!); skin.tri(within[t[0]]!, within[t[2]]!, within[t[1]]!);
  }
  const join = (l: number[]) => skin.strip(l.map((i) => out[i]!), l.map((i) => within[i]!));
  w.holes.forEach((_, hole) => join(points.flatMap((p, i) => p.rim === hole ? [i] : [])));
  if (!near(w.outside[0]![0])) join(loops[0]!); if (edge === rows - 1) join(loops[1]!);
  else for (const [line, points] of [[w.outside, out], [w.inside, within]] as const) {
    let ring = loops[1]!.map((i) => points[i]!);
    for (const [r, z] of line.slice(edge + 1)) { if (near(r)) { skin.fan(ring, [0, 0, z]); break; } const next = skin.circle(r, z, around(r)); skin.zip(ring, next); ring = next; }
  }
  return skin.solid(k);
}
