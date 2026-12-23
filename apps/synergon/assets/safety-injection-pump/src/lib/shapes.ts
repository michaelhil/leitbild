// Shapes both groups use. Sizes come in as arguments, in metres; none is written here.
import type { Kit, Mesh } from "../../../../generator/kit.ts";
import type { Vec2, Vec3 } from "../../../../generator/math.ts";
import { type Corner, Skin, TAU, aim, polar, rounded, turned } from "../../../../generator/skin.ts";
import type { Ctx } from "../../../../generator/assemble.ts";

/** Points round: a body the size of the pump, a hand-sized part, a pin. */
export const BIG = 64, HAND = 40, SMALL = 20;
export const X: Vec3 = [1, 0, 0], Y: Vec3 = [0, 1, 0], Z: Vec3 = [0, 0, 1];
export const look = (c: Ctx) => { const [cell, fine] = c.arr("look.fine") as Vec2, [e, soft, fillet] = c.arr("look.edge") as Vec3; return { k: c.kit, cell, fine, e, soft, fillet, gap: c.p("look.gap") }; };

/** A turned part about z from [radius, height, corner] points: closed, or from axis to axis. */
export const lathe = (k: Kit, profile: Corner[], seg = BIG): Mesh => turned(k, rounded(profile), seg);
/** What was built along z, laid along the shaft: its height becomes x. */
export const along = (k: Kit, m: Mesh): Mesh => aim(k, m, [0, 0, 0], X);
/** A turned part about the shaft from [radius, x, corner] points. */
export const spindle = (k: Kit, profile: Corner[], seg = BIG): Mesh => along(k, lathe(k, profile, seg));
/** A block from one corner to the other. */
export const slab = (k: Kit, a: Vec3, b: Vec3, bevel = 0): Mesh => k.translate(k.box(b[0] - a[0], b[1] - a[1], b[2] - a[2], { bevel }), [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, a[2]]);
/** Part of a ring between two lines of [radius, height] points, as many in each, from the angle `a` to `b` round z; its ends are flat. */
export function piece(k: Kit, inner: Vec2[], outer: Vec2[], a: number, b: number, seg: number): Mesh {
  const s = new Skin(), n = Math.max(2, Math.round((b - a) / TAU * seg)), line = (L: Vec2[], i: number) => s.loop(L.map(([r, z]) => polar(r, a + (b - a) * i / n, z)));
  const rows = Array.from({ length: n + 1 }, (_, i) => [line(inner, i), line(outer, i)] as const), last = inner.length - 1;
  for (let i = 0; i < n; i++) {
    const [p, q] = rows[i]!, [u, v] = rows[i + 1]!; s.strip(p, u, true); s.strip(q, v, true);
    s.quad(p[0]!, u[0]!, v[0]!, q[0]!); s.quad(p[last]!, u[last]!, v[last]!, q[last]!);
  }
  for (const [p, q] of [rows[0]!, rows[n]!]) s.strip(p, q, true);
  return s.solid(k);
}
/** The upper (`up`) or lower half of a ring about the shaft, a hair short of the joint between them. Laid along the shaft, the angle 0 of `piece` looks down. */
export const half = (k: Kit, up: boolean, inner: Vec2[], outer: Vec2[], gap: number): Mesh => { const a = up ? TAU / 4 : -TAU / 4, d = gap / Math.max(...outer.map(([r]) => r)); return along(k, piece(k, inner, outer, a + d, a + TAU / 2 - d, BIG)); };
/** Hexagon heads on a circle of radius `r` about z, standing on `z`. */
export const heads = (k: Kit, n: number, [r, flats, high]: readonly number[], z: number, start = 0): Mesh => k.merge(Array.from({ length: n }, (_, i) => k.translate(k.extrude(Array.from({ length: 6 }, (_, j) => polar(flats! / Math.sqrt(3), j / 6 * TAU, 0).slice(0, 2) as Vec2), high!), polar(r!, start + i / n * TAU, z))));
