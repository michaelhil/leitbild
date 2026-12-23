// Shapes both groups use: turned parts, bolts through a joint, half rods of water. Sizes come in as arguments, in metres; none is written here.
import type { Kit, Mesh } from "../../../../generator/kit.ts";
import type { Vec2, Vec3 } from "../../../../generator/math.ts";
import { type Corner, Skin, TAU, aim, around, eyePlate, polar, rounded, turned } from "../../../../generator/skin.ts";
import { type Field, rod } from "../../../../generator/field.ts";

/** Points round: the tank, a pipe or a valve, a bolt or a small pipe. */
export const AROUND = 96, HAND = 48, SMALL = 16;
export const X: Vec3 = [1, 0, 0], Z: Vec3 = [0, 0, 1];

/** A turned part from a profile of [radius, height, corner] points: closed, or from axis to axis. */
export const lathe = (k: Kit, profile: Corner[], seg: number): Mesh => turned(k, rounded(profile), seg);
/** The same mesh, built along z, laid along x with z = 0 at `x`. */
export const along = (k: Kit, m: Mesh, x: number): Mesh => aim(k, m, [x, 0, 0], X);
/** A hexagon nut standing on z = 0: across its flats, high, the radius of its hole. */
export const nut = (k: Kit, flats: number, h: number, hole: number): Mesh => eyePlate(k, Array.from({ length: 6 }, (_, i) => polar(flats / Math.sqrt(3), (i / 6) * TAU, 0).slice(0, 2) as Vec2), [0, 0], hole, h, SMALL, h / 12);
/** Studs from height `lo` to a nut on `hi`, on a circle, between the middle lines; with `below` a nut under `lo` too. */
export function studs(k: Kit, [d, circle, flats, h]: readonly number[], n: number, lo: number, hi: number, gap: number, below = false): Mesh {
  const out = h! + h! / 4, foot = below ? lo - out : lo, one = [k.translate(k.cylinder(d! / 2, hi + out - foot, { segments: SMALL, bevel: h! / 12 }), [0, 0, foot]), k.translate(nut(k, flats!, h!, d! / 2 + gap), [0, 0, hi])]; if (below) one.push(k.translate(nut(k, flats!, h!, d! / 2 + gap), [0, 0, lo - h!]));
  return around(k, k.translate(k.merge(...one), [circle! / 2, 0, 0]), n, Math.PI / n);
}
/** Round holes for those studs, as something to cut away; for a joint about z. */
export const studHoles = ([d, circle]: readonly number[], n: number, lo: number, hi: number, play: number): Field => {
  const each = Array.from({ length: n }, (_, i) => { const [x, y] = polar(circle! / 2, ((i + 0.5) / n) * TAU, 0); return rod([x, y, lo], [x, y, hi], d! / 2 + play); });
  return (x, y, z) => { let m = Infinity; for (const f of each) { const v = f(x, y, z); if (v < m) m = v; } return m; };
};
/** A turned part with those holes in its flat faces, drawn about z. */
export const flanged = (k: Kit, profile: Corner[], [d, circle]: readonly number[], n: number, play: number): Mesh => k.rotate(turned(k, rounded(profile), AROUND, { holes: { count: n, pitch: circle! / 2, radius: d! / 2 + play, sides: SMALL } }), Z, Math.PI / n);

/** Half of a round body behind a flat face: rings of [middle, direction across, radius], one after the other; the face lies `back` behind the middle, in y. */
export function half(k: Kit, rings: readonly (readonly [Vec3, Vec3, number])[], back: number, sides = SMALL * 2): Mesh {
  const s = new Skin(), L = rings.map(([p, u, r]) => { const a = Math.asin(back / r); return s.loop(Array.from({ length: sides + 1 }, (_, i): Vec3 => { const b = a + (Math.PI - 2 * a) * i / sides, c = r * Math.cos(b); return [p[0] + u[0] * c, p[1] + r * Math.sin(b), p[2] + u[2] * c]; })); });
  for (let i = 0; i + 1 < L.length; i++) s.strip(L[i]!, L[i + 1]!);
  for (const [loop, [p, , r]] of [[L[0]!, rings[0]!], [L.at(-1)!, rings.at(-1)!]] as const) s.fan(loop, [p[0], p[1] + (back + r) / 2, p[2]]);
  return s.solid(k);
}
