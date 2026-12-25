// Shapes the groups of this steam generator share. Sizes come in as arguments, in metres; none is written here.
import type { Ctx } from "../../../../generator/assemble.ts";
import type { Kit, Mesh } from "../../../../generator/kit.ts";
import type { Vec2, Vec3 } from "../../../../generator/math.ts";
import { type Corner, TAU, polar, rounded, turned } from "../../../../generator/skin.ts";

/** Points round: a body the size of the pump, a hand-sized part, a pin. */
export const BIG = 72, HAND = 40, SMALL = 16;
export const look = (c: Ctx) => { const [e, soft, fillet] = c.arr("look.edge") as Vec3; return { k: c.kit, e, soft, fillet, gap: c.p("look.gap") }; };
/** A turned part about z from [radius, height, corner] points: closed, or from axis to axis. */
export const lathe = (k: Kit, profile: Corner[], seg = BIG): Mesh => turned(k, rounded(profile), seg);
/** A plain ring from height to height with broken edges. */
export const ring = (k: Kit, ri: number, ro: number, z0: number, z1: number, e: number, seg = BIG): Mesh => lathe(k, [[ri, z0, e], [ro, z0, e], [ro, z1, e], [ri, z1, e]], seg);
/** Hexagon heads on a circle about z, standing on `z`, or hanging under it. */
export const heads = (k: Kit, n: number, r: number, flats: number, high: number, z: number, start = 0): Mesh => k.merge(Array.from({ length: n }, (_, i) => k.translate(k.extrude(Array.from({ length: 6 }, (_, j) => polar(flats / Math.sqrt(3), j / 6 * TAU, 0).slice(0, 2) as Vec2), high), polar(r, start + i / n * TAU, z))));
/** A block from one corner to the other. */
export const slab = (k: Kit, a: Vec3, b: Vec3, bevel = 0): Mesh => k.translate(k.box(b[0] - a[0], b[1] - a[1], b[2] - a[2], { bevel }), [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, a[2]]);
