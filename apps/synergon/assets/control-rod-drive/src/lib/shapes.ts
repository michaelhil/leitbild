// Shapes both files use: a turned body of which only the back half is drawn, and a half plate with a round bay. Sizes come in as arguments, in metres.
import type { Ctx } from "../../../../generator/assemble.ts";
import type { Kit, Mesh } from "../../../../generator/kit.ts";
import type { Vec2, Vec3 } from "../../../../generator/math.ts";
import { type Corner, TAU, polar, rounded } from "../../../../generator/skin.ts";

/** Points round: a whole body, and a pin; rings from the rim of a broken-off end to its middle. */
export const ROUND = 40, SMALL = 16, INWARD = 4;
export const X: Vec3 = [1, 0, 0], Y: Vec3 = [0, 1, 0], Z: Vec3 = [0, 0, 1];

/** A closed profile of [radius, height, corner] points, turned from one angle to another. */
export const swept = (k: Kit, profile: Corner[], from = 0, to = Math.PI, seg = ROUND): Mesh => {
  const p = rounded(profile); return k.loft(Array.from({ length: seg + 1 }, (_, i) => p.map(([r, z]) => polar(r!, from + ((to - from) * i) / seg, z!))));
};
/** As swept, with the profile made anew at each place round (0 at one end of the turn, 1 at the other): every one with as many points. */
export const sweptBy = (k: Kit, at: (t: number) => Corner[], from = 0, to = Math.PI, seg = ROUND): Mesh => k.loft(Array.from({ length: seg + 1 }, (_, i) => rounded(at(i / seg)).map(([r, z]) => polar(r!, from + ((to - from) * i) / seg, z!))));
/** How far a broken-off end stands off its height at a place round (0 at one end of the half turn, 1 at the other): a smooth wave, `deep` from trough to
 *  crest, so many of them round the half. The line a drawing breaks a shaft off with where a length is left out. */
export const broken = (t: number, waves: number, deep: number) => (Math.sin(t * waves * TAU) * deep) / 2;
/** The broken-off end of a whole round bar about z: from its flat face at `z0` up to `z1`, where it ends in that same wave, falling off to nothing in the middle. */
export const brokenEnd = (k: Kit, r: number, z0: number, z1: number, waves: number, deep: number, seg = ROUND): Mesh => {
  const ring = (s: number, z: (t: number) => number) => Array.from({ length: seg }, (_, i) => polar(r * s, (i / seg) * TAU, z((i / seg) * 2)));
  return k.loft([ring(1, () => z0), ...Array.from({ length: INWARD + 1 }, (_, j) => (INWARD - j) / INWARD).map((s) => ring(s, (t) => z1 + s * broken(t, waves, deep)))], { capEnd: false });
};
/** The back half of such a body, a little behind the axis. */
export const halfBy = (c: Ctx, at: (t: number) => Corner[]): Mesh => c.kit.translate(sweptBy(c.kit, at), [0, c.p("view.back"), 0]);
/** The back half of a turned body, a little behind the axis. */
export const half = (c: Ctx, ...profiles: Corner[][]): Mesh => c.kit.translate(c.kit.merge(profiles.map((p) => swept(c.kit, p))), [0, c.p("view.back"), 0]);
/** A plain ring as such a profile. */
export const band = (ri: number, ro: number, z0: number, z1: number, corner = 0): Corner[] => [[ri, z0, corner], [ro, z0, corner], [ro, z1, corner], [ri, z1, corner]];
/** The back half of a plate `wide` across and `deep` backwards, its far corners rounded, with a bay of radius `r` round the axis; from a height to another, its upper and lower edges broken by `bevel`. */
export function bay(k: Kit, wide: number, deep: number, corner: number, r: number, z0: number, z1: number, bevel = 0): Mesh {
  const n = ROUND / 2, w = wide / 2, turn = (x: number, a: number): Vec2[] => corner ? Array.from({ length: n / 2 + 1 }, (_, i) => { const t = a + (i / n) * Math.PI; return [x + corner * Math.cos(t), deep - corner + corner * Math.sin(t)] as Vec2; }) : [[x, deep]];
  const outline: Vec2[] = [[w, 0], ...turn(w - corner, 0), ...turn(corner - w, Math.PI / 2), [-w, 0], ...Array.from({ length: n * 2 + 1 }, (_, i) => { const a = Math.PI - (i / (n * 2)) * Math.PI; return [r * Math.cos(a), r * Math.sin(a)] as Vec2; })];
  return k.translate(k.extrude(outline, z1 - z0, { bevel }), [0, 0, z0]);
}
/** A round bar along Y between two places, at x and z. */
export const pin = (k: Kit, d: number, x: number, z: number, y0: number, y1: number): Mesh => k.translate(k.rotate(k.cylinder(d / 2, y1 - y0, { segments: SMALL }), X, -Math.PI / 2), [x, y0, z]);
/** A plate standing in the plane of X and Z, `t` thick, its near face at y. */
export const upright = (k: Kit, outline: Vec2[], y: number, t: number): Mesh => k.translate(k.rotate(k.extrude(outline, t), X, Math.PI / 2), [0, y + t, 0]);
