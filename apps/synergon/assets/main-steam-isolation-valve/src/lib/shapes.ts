// Shapes both groups use: nuts, turned parts, copies on a circle. Sizes come in as arguments, in metres; none is written here.
import type { Kit, Mesh } from "../../../../generator/kit.ts";
import type { Vec2, Vec3 } from "../../../../generator/math.ts";
import { type Corner, TAU, aim, around, eyePlate, polar, rounded, turned } from "../../../../generator/skin.ts";
import { type Field, rod } from "../../../../generator/field.ts";

/** Points round: a body the size of the valve, a hand-sized part, a pin or a bolt. */
export const BIG = 80, HAND = 48, SMALL = 24;
export const X: Vec3 = [1, 0, 0], Y: Vec3 = [0, 1, 0], Z: Vec3 = [0, 0, 1];

/** A turned part from a profile of [radius, height, corner] points: closed, or from axis to axis. */
export const lathe = (k: Kit, profile: Corner[], seg: number): Mesh => turned(k, rounded(profile), seg);
/** A hexagon nut standing on z = 0: across its flats, high, the radius of its hole. */
export const nut = (k: Kit, flats: number, h: number, hole: number): Mesh => eyePlate(k, Array.from({ length: 6 }, (_, i) => polar(flats / Math.sqrt(3), (i / 6) * TAU, 0).slice(0, 2) as Vec2), [0, 0], hole, h, SMALL, h / 12);
/** `n` copies of a mesh on a circle of radius `r`, the first at the angle `start`. */
export const circled = (k: Kit, m: Mesh, n: number, r: number, start = 0): Mesh => around(k, k.translate(m, [r, 0, 0]), n, start);
/** Bolts through a joint from height `lo` to `hi`: round bars with a nut at each end, standing out of it a little; on a circle, between the middle lines. */
export function through(k: Kit, [d, circle, flats, h]: readonly number[], n: number, lo: number, hi: number, gap: number): Mesh {
  const out = h! + h! / 4, one = k.merge(k.translate(k.cylinder(d! / 2, hi - lo + out * 2, { segments: SMALL, bevel: h! / 12 }), [0, 0, lo - out]), k.translate(nut(k, flats!, h!, d! / 2 + gap), [0, 0, hi]), k.translate(nut(k, flats!, h!, d! / 2 + gap), [0, 0, lo - h!]));
  return circled(k, one, n, circle! / 2, Math.PI / n);
}
/** Round holes through a flange for those bolts, as something to cut away; for a flange about z. */
export const boltHoles = ([d, circle]: readonly number[], n: number, lo: number, hi: number, play: number): Field => {
  const at = Array.from({ length: n }, (_, i) => polar(circle! / 2, ((i + 0.5) / n) * TAU, 0)), each = at.map(([x, y]) => rod([x, y, lo], [x, y, hi], d! / 2 + play));
  return (x, y, z) => { let m = Infinity; for (const f of each) { const v = f(x, y, z); if (v < m) m = v; } return m; };
};
/** A turned part with those holes in its flat faces, drawn about z, the first hole at the angle `start`. */
export const flanged = (k: Kit, profile: Corner[], [d, circle]: readonly number[], n: number, play: number, start = Math.PI / n): Mesh =>
  k.rotate(turned(k, rounded(profile), BIG, { holes: { count: n, pitch: circle! / 2, radius: d! / 2 + play, sides: SMALL } }), Z, start);
/** Studs that stand in a thread from height `lo` up, each with a nut on the face at `hi`; on a circle, between the middle lines. */
export function studs(k: Kit, [d, circle, flats, h]: readonly number[], n: number, lo: number, hi: number, gap: number): Mesh {
  return circled(k, k.merge(k.translate(k.cylinder(d! / 2, hi - lo + h! + h! / 4, { segments: SMALL, bevel: h! / 12 }), [0, 0, lo]), k.translate(nut(k, flats!, h!, d! / 2 + gap), [0, 0, hi])), n, circle! / 2, Math.PI / n);
}
/** A closed box of sheet: its outside, and the same turned inside out as its hollow. From one corner to the other. */
export function hollowBox(k: Kit, a: Vec3, b: Vec3, wall: number): Mesh {
  const of = (t: number) => k.translate(k.box(b[0] - a[0] - 2 * t, b[1] - a[1] - 2 * t, b[2] - a[2] - 2 * t), [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, a[2] + t]), m = of(wall);
  return k.merge(of(0), { ...m, normals: m.normals.map((x) => -x), indices: m.indices.map((_, i, all) => all[i % 3 === 1 ? i + 1 : i % 3 === 2 ? i - 1 : i]!) });
}
/** The same mesh, built along z, laid along x with z = 0 at `x`. */
export const along = (k: Kit, m: Mesh, x: number): Mesh => aim(k, m, [x, 0, 0], X);
