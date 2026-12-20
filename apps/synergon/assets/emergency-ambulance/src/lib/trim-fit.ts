// Laying things on the body: level curves round the nose and round the tail as surfaces to draw on (metres along the curve from the
// middle, height), strips and standing pieces on any surface. The body's shape itself is body-skin.ts.
import type { Ctx } from "../../../../generator/assemble.ts";
import { shade, type Kit, type Mesh } from "../../../../generator/kit.ts";
import { lattice } from "../../../../generator/lattice.ts";
import { type Vec2, type Vec3, add, cross, mul, norm, sub } from "../../../../generator/math.ts";
import type { Surface } from "../../../../generator/panels.ts";
import { TAU, rounded, type Corner } from "../../../../generator/skin.ts";
import type { BodySkin } from "./body-skin.ts";

export const of = (c: Pick<Ctx, "p" | "arr">, table: string) => ({ n: (k: string) => c.p(`${table}.${k}`), a: (k: string) => c.arr(`${table}.${k}`) as number[], l: (k: string) => c.arr(`${table}.${k}`) as number[][] });
export const range = (n: number) => [...Array(n).keys()];
export const steps = (a: number, b: number, n: number) => range(n + 1).map((i) => a + ((b - a) * i) / n);
export const both = (k: Kit, ...m: Mesh[]) => { const one = k.merge(...m); return k.merge(one, k.mirrorY(one)); };
/** A box given by its limits. */
export const block = (k: Kit, x: number[], y: number[], z: number[], bevel = 0) => k.place(k.box(x[1]! - x[0]!, y[1]! - y[0]!, z[1]! - z[0]!, { bevel }), [(x[0]! + x[1]!) / 2, (y[0]! + y[1]!) / 2, z[0]!]);
export const soft = (corners: number[][], step: number) => rounded(corners as Corner[], true, 0, step);
export const circle = (a: number, b: number, r: number, n: number): Vec2[] => range(n).map((i) => [a + r * Math.cos((i / n) * TAU), b + r * Math.sin((i / n) * TAU)]);

/** A surface with, for a place along the vehicle and a height, how many metres along the curve that is. */
export interface Level { at: Surface; over: (x: number, z: number) => number }
function level(line: (z: number) => Vec2[], near: number, out: 1 | -1): Level {
  const kept = new Map<number, { p: Vec2[]; s: number[] }>();
  const curve = (z: number) => { let q = kept.get(z); if (!q) { const p = line(z), s = [0]; p.forEach((v, i) => { if (i) s.push(s[i - 1]! + Math.hypot(v[0] - p[i - 1]![0], v[1] - p[i - 1]![1])); }); kept.set(z, (q = { p, s })); } return q; };
  const spot = (a: number, z: number): Vec3 => { const { p, s } = curve(z), w = Math.abs(a), n = s.findIndex((v) => v > w), k = n < 0 ? s.length - 1 : Math.max(1, n), t = (w - s[k - 1]!) / (s[k]! - s[k - 1]!), y = p[k - 1]![1] + (p[k]![1] - p[k - 1]![1]) * t; return [p[k - 1]![0] + (p[k]![0] - p[k - 1]![0]) * t, a < 0 ? -y : y, z]; };
  return {
    at: (a, z, d) => d ? add(spot(a, z), mul(norm(cross(sub(spot(a + near, z), spot(a - near, z)), sub(spot(a, z + near), spot(a, z - near)))), out * d)) : spot(a, z),
    over: (x, z) => { const { p, s } = curve(z), k = p.findIndex((v, i) => i > 0 && (v[0] - x) * (p[i - 1]![0] - x) <= 0 && v[0] !== p[i - 1]![0]); return s[k - 1]! + ((s[k]! - s[k - 1]!) * (x - p[k - 1]![0])) / (p[k]![0] - p[k - 1]![0]); },
  };
}
/** Round the nose and back along the side. Below the body's lower edge it goes straight down. */
export function nose(skin: BodySkin, [columns, rows, back, step, near]: number[]): Level {
  const us = steps(skin.mark(4), skin.length, rows!), cols = steps(0, 1, columns!).map((t) => us.map((u) => { const { flat, corner } = skin.point(u); return skin.wrap(u, t * (flat + (corner * TAU) / 4), 0); }));
  return level((z) => {
    const p = cols.map((col): Vec2 => { let k = rows! - 1; while (k > 0 && col[k]![2] < z) k--; const a = col[k]!, b = col[k + 1]!, t = Math.max(0, Math.min(1, (a[2] - z) / (a[2] - b[2]))); return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; }), x0 = p.at(-1)![0], x1 = skin.axle - back!;
    return [...p, ...steps(x0, x1, Math.ceil((x0 - x1) / step!)).slice(1).map((x): Vec2 => [x, skin.half(x, z)])];
  }, near!, 1);
}
/** Round the tail and forward along the side. */
export const tail = (skin: BodySkin, [fine, reach, step, near]: number[]): Level => level((z) => {
  const x0 = skin.tail(z), round = steps(0, TAU / 4, fine!).map((a) => x0 + step! * (1 - Math.cos(a))), x1 = skin.rear + reach!, last = round.at(-1)!;
  return [[x0, 0], ...[...round, ...steps(last, x1, Math.ceil((x1 - last) / step!)).slice(1)].map((x): Vec2 => [x, skin.half(x, z)])];
}, near!, -1);

/** Places from a to b, as few as keep a straight piece within `sag` of the surface at that height. */
export function places(at: Surface, a: number, b: number, z: number, sag: number): number[] {
  const split = (p: number, q: number, deep: number): number[] => { const m = (p + q) / 2, [u, v, w] = [at(p, z, 0), at(m, z, 0), at(q, z, 0)]; return deep && Math.hypot(...v.map((x, i) => x - (u[i]! + w[i]!) / 2)) > sag ? [...split(p, m, deep - 1), ...split(m, q, deep - 1)] : [q]; };
  return [a, ...split(a, (a + b) / 2, 5), ...split((a + b) / 2, b, 5)];
}
/** An outline with points added wherever a straight piece of it would leave the surface by more than `sag`. */
export const follow = (at: Surface, line: Vec2[], sag: number): Vec2[] => line.flatMap((p, i) => {
  const split = (a: Vec2, b: Vec2, deep: number): Vec2[] => { const m: Vec2 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], [u, v, w] = [a, m, b].map((x) => at(x[0], x[1], 0)); return deep && Math.hypot(...v!.map((x, k) => x - (u![k]! + w![k]!) / 2)) > sag ? [...split(a, m, deep - 1), ...split(m, b, deep - 1)] : [b]; };
  return [p, ...split(p, line[(i + 1) % line.length]!, 4).slice(0, -1)];
});
/** The surface with its metres out taken level and square to its curve at that height (over a chord of 2 `w`), not along its normal: what
 *  stands on it keeps an even depth, where the facets of the body would tip the normal up and down. */
export const levelOut = (at: Surface, w: number): Surface => (s, h, d) => {
  const p = at(s, h, 0); if (!d) return p;
  const t = sub(at(s + w, h, 0), at(s - w, h, 0)), o = sub(at(s, h, 1), p), q = norm([t[1], -t[0], 0]), f = (q[0] * o[0] + q[1] * o[1] < 0 ? -1 : 1) * d;
  return [p[0] + q[0] * f, p[1] + q[1] * f, h];
};
/** A strip along a surface, from `from` metres out: places along it, and its section as height and metres out. */
export const strip = (at: Surface, along: number[], section: number[][], from: number): Mesh => lattice(along.length - 1, section.length - 1, (i, j, s) => at(along[i]!, section[j]![0]!, s ? section[j]![1]! : from));
/** A bumper's skirt round nose or tail: places along the body, section as height and metres out. Beyond `hold` the places are spread so
 *  that its ends follow the lip of a wheel arch, `end` metres along at a height. `shape` may move a point of the outer side. */
export function skirt(at: Surface, places: number[], hold: number, end: (z: number) => number, section: number[][], lift: number, crease: number, shape: (p: Vec3, a: number, out: number) => Vec3): Mesh {
  const far = places.at(-1)!;
  return lattice(places.length - 1, section.length - 1, (i, j, s) => { const [z, d] = section[j] as Vec2, q = Math.abs(places[i]!), a = Math.sign(places[i]!) * (q <= hold ? q : hold + ((q - hold) * (end(z) - hold)) / (far - hold)); return s ? shape(at(a, z, 0), a, d) : at(a, z, lift); }, { crease });
}
/** How far along the body the outer edge of a wheel arch's lip is at a height, in front of the front wheel (1) or behind the rear one (-1). */
export const archEnd = (c: Pick<Ctx, "p" | "arr">, l: Level, way: 1 | -1) => { const [R, hub] = (c.arr("body.arch") as Vec2[])[way > 0 ? 0 : 1]!, r = R + (c.arr("trim.arch_lip") as number[][])[2]![0]!, x = way > 0 ? c.p("body.wheelbase") : 0; return (z: number) => l.over(x + way * Math.sqrt(r * r - (z - hub) ** 2), z); };
/** An outline that is nowhere hollow, filled from `from` to `d` metres out in columns: far fewer triangles than a panel, which needs rings. `pieces` up
 *  each column let it follow a bend; `b` breaks its seen edge; the columns are as few as keep outline and bend within `sag`. */
export function fill(at: Surface, line: Vec2[], from: number, d: number, pieces: number, sag: number, b = 0): Mesh {
  const tiny = 1e-5, zs = line.map((p) => p[1]), mid = (Math.min(...zs) + Math.max(...zs)) / 2, all = [...new Set(line.map((p) => Math.round(p[0] / tiny) * tiny))].sort((p, q) => p - q).flatMap((v, i, o) => i ? places(at, o[i - 1]!, v, mid, sag).slice(1) : [v]), end = all.length - 1;
  const span = all.map((a, i) => { const x = i ? (i === end ? a - tiny : a) : a + tiny, zs = line.flatMap((p, k) => { const q = line[(k + 1) % line.length]!; return (p[0] - x) * (q[0] - x) <= 0 && p[0] !== q[0] ? [p[1] + ((q[1] - p[1]) * (x - p[0])) / (q[0] - p[0])] : []; }); return [Math.min(...zs), Math.max(...zs)] as const; });
  const skin = all.map((a, i) => steps(...span[i]!, pieces).map((z) => at(a, z, 0))), fits = (i: number, j: number) => range(j - i - 1).every((m) => { const w = i + 1 + m, t = (all[w]! - all[i]!) / (all[j]! - all[i]!); return skin[w]!.every((p, r) => Math.hypot(...p.map((v, q) => v - skin[i]![r]![q]! - (skin[j]![r]![q]! - skin[i]![r]![q]!) * t)) < sag); });
  const kept = [0]; while (kept.at(-1)! < end) { const i = kept.at(-1)!; let j = i + 1; while (j < end && fits(i, j + 1)) j++; kept.push(j); }
  const last = kept.length - 1, rows = b ? pieces + 2 : pieces, edge = (j: number) => b > 0 && (j === 0 || j === rows);
  const up = (i: number, j: number) => { const [z0, z1] = span[kept[i]!]!, e = b ? Math.min(b, (z1 - z0) / 3) : 0; return edge(j) ? (j ? z1 : z0) : z0 + e + ((z1 - z0 - 2 * e) * (j - (b ? 1 : 0))) / pieces; };
  return lattice(last, rows, (i, j, s) => at(all[kept[i]!]!, up(i, j), s ? (edge(j) || (b && (i === 0 || i === last)) ? d - b : d) : from));
}
/** A field from place to place and height to height, from `from` to `d` metres out, its long edges broken by `b`. */
export function tile(at: Surface, a: number[], z: number[], from: number, d: number, b: number | [number, number] = 0): Mesh {
  // b: the bevel along both z ends, or [below, above], 0 where the tile meets another flush
  const last = z.length - 1, [b0, b1] = typeof b === "number" ? [b, b] : b;
  const rows = [...(b0 ? [[z[0]!, d - b0], [z[0]! + b0, d]] : [[z[0]!, d]]), ...z.slice(1, -1).map((v) => [v, d]), ...(b1 ? [[z[last]! - b1, d], [z[last]!, d - b1]] : [[z[last]!, d]])];
  return lattice(a.length - 1, rows.length - 1, (i, j, s) => at(a[i]!, rows[j]![0]!, s ? rows[j]![1]! : from));
}
/** A ring on a surface: its section as loops of [radius, metres out], each joined to the next and the last to the first. */
export function ringOn(at: Surface, a: number, b: number, loops: number[][], n: number, crease = 60): Mesh {
  const pts = loops.flatMap(([r, d]) => circle(a, b, r!, n).map(([x, y]) => at(x, y, d!))), tris: number[] = [];
  for (let k = 0; k < loops.length; k++) for (let i = 0; i < n; i++) { const p = k * n, q = ((k + 1) % loops.length) * n, j = (i + 1) % n; tris.push(p + i, p + j, q + j, p + i, q + j, q + i); }
  return shade(pts, tris, { orient: true, crease });
}
/** A round thing on a surface: rings of [radius, metres out] from the back to the front; a ring of radius 0 is a point. The first and the last must be points. */
export function roundOn(at: Surface, a: number, b: number, rows: number[][], n: number, crease = 60): Mesh {
  const pts: Vec3[] = [], first: number[] = [], tris: number[] = [];
  for (const [r, d] of rows) { first.push(pts.length); pts.push(...(r ? circle(a, b, r, n) : [[a, b] as Vec2]).map(([x, y]) => at(x, y, d!))); }
  for (let k = 1; k < rows.length; k++) for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, P = (m: number) => first[k - 1]! + (rows[k - 1]![0] ? m : 0), Q = (m: number) => first[k]! + (rows[k]![0] ? m : 0);
    if (rows[k - 1]![0]) tris.push(P(i), P(j), Q(j)); if (rows[k]![0]) tris.push(P(i), Q(j), Q(i));
  }
  return shade(pts, tris, { orient: true, crease });
}
/** Puts a mesh that stands on z = 0 on a surface, its x along the drawing's first direction. */
export function stand(k: Kit, m: Mesh, at: Surface, a: number, b: number, d: number): Mesh {
  const p = at(a, b, d), n = norm(sub(at(a, b, 1), at(a, b, 0))), e = 1e-4, w = norm(cross(n, sub(at(a + e, b, 0), at(a - e, b, 0)))), t = cross(w, n);
  return k.transform(m, [t[0], w[0], n[0], p[0], t[1], w[1], n[1], p[1], t[2], w[2], n[2], p[2], 0, 0, 0, 1]);
}
