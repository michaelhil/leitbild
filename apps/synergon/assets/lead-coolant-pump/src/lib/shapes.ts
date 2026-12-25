// Shapes the groups of this pump share. Sizes come in as arguments, in metres; none is written here.
import type { Ctx } from "../../../../generator/assemble.ts";
import type { Kit, Mesh } from "../../../../generator/kit.ts";
import type { Vec2, Vec3 } from "../../../../generator/math.ts";
import { type Corner, TAU, polar, rounded, turned } from "../../../../generator/skin.ts";

/** Points round: a body the size of the pump (what is seen from outside takes `outside.round`), a hand-sized part, a pin. */
export const BIG = 72, HAND = 40, SMALL = 16;
export const look = (c: Ctx) => { const [e, soft, fillet] = c.arr("look.edge") as Vec3; return { k: c.kit, e, soft, fillet, gap: c.p("look.gap"), big: c.p("outside.round"), fine: c.p("outside.inside") > 0 }; };
/** A turned part about z from [radius, height, corner] points: closed, or from axis to axis. */
export const lathe = (k: Kit, profile: Corner[], seg = BIG): Mesh => turned(k, rounded(profile), seg);
/** A plain ring from height to height with broken edges. */
export const ring = (k: Kit, ri: number, ro: number, z0: number, z1: number, e: number, seg = BIG): Mesh => lathe(k, [[ri, z0, e], [ro, z0, e], [ro, z1, e], [ri, z1, e]], seg);
/** Hexagon heads on a circle about z, standing on `z`, or hanging under it. */
export const heads = (k: Kit, n: number, r: number, flats: number, high: number, z: number, start = 0): Mesh => k.merge(Array.from({ length: n }, (_, i) => k.translate(k.extrude(Array.from({ length: 6 }, (_, j) => polar(flats / Math.sqrt(3), j / 6 * TAU, 0).slice(0, 2) as Vec2), high), polar(r, start + i / n * TAU, z))));
/** A block from one corner to the other. */
export const slab = (k: Kit, a: Vec3, b: Vec3, bevel = 0): Mesh => k.translate(k.box(b[0] - a[0], b[1] - a[1], b[2] - a[2], { bevel }), [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, a[2]]);
/** The curve through a few [radius, height] points, by how far one is along it (0 to 1): smooth, and through each of them. */
export const through = (p: readonly Vec2[]) => (t: number): Vec2 => {
  const n = p.length - 1, x = Math.min(n - 1e-9, Math.max(0, t * n)), i = Math.floor(x), u = x - i, at = (j: number) => p[Math.max(0, Math.min(n, j))]!, [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
  return [0, 1].map((q) => 0.5 * (2 * b[q]! + (c[q]! - a[q]!) * u + (2 * a[q]! - 5 * b[q]! + 4 * c[q]! - d[q]!) * u * u + (3 * b[q]! - a[q]! - 3 * c[q]! + d[q]!) * u * u * u)) as Vec2;
};
/** So many points along it. */
export const points = (p: readonly Vec2[], n: number): Vec2[] => { const f = through(p); return Array.from({ length: n + 1 }, (_, i) => f(i / n)); };
