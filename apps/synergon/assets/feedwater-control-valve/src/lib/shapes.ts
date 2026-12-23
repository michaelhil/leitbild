// Shapes the groups use: nuts, turned parts, copies on a circle. Sizes come in as arguments, in metres; none is written here.
import type { Kit, Mesh } from "../../../../generator/kit.ts";
import type { Vec2, Vec3 } from "../../../../generator/math.ts";
import { type Corner, TAU, aim, around, eyePlate, polar, rounded, turned } from "../../../../generator/skin.ts";

/** Points round: a body the size of the valve, a hand-sized part, a pin or a bolt. */
export const BIG = 80, HAND = 48, SMALL = 24;
export const X: Vec3 = [1, 0, 0], Y: Vec3 = [0, 1, 0], Z: Vec3 = [0, 0, 1];

/** A turned part from a profile of [radius, height, corner] points: closed, or from axis to axis. */
export const lathe = (k: Kit, profile: Corner[], seg: number): Mesh => turned(k, rounded(profile), seg);
/** A hexagon nut standing on z = 0: across its flats, high, the radius of its hole. */
export const nut = (k: Kit, flats: number, h: number, hole: number): Mesh => eyePlate(k, Array.from({ length: 6 }, (_, i) => polar(flats / Math.sqrt(3), (i / 6) * TAU, 0).slice(0, 2) as Vec2), [0, 0], hole, h, SMALL, h / 12);
/** `n` copies of a mesh on a circle of radius `r`, the first at the angle `start`. */
export const circled = (k: Kit, m: Mesh, n: number, r: number, start = 0): Mesh => around(k, k.translate(m, [r, 0, 0]), n, start);
/** A turned part with `n` round holes in its flat faces, for bolts of a thickness on a circle, drawn about z, the first hole at the angle `start`. */
export const flanged = (k: Kit, profile: Corner[], [d, circle]: readonly number[], n: number, play: number, start = Math.PI / n): Mesh =>
  k.rotate(turned(k, rounded(profile), Math.ceil(BIG / 2 / n) * 2 * n, { holes: { count: n, pitch: circle! / 2, radius: d! / 2 + play, sides: SMALL } }), Z, start);
/** The same mesh, built along z, laid along x with z = 0 at `x`. */
export const along = (k: Kit, m: Mesh, x: number): Mesh => aim(k, m, [x, 0, 0], X);
