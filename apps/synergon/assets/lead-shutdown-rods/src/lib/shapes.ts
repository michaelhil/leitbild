// Shapes the groups of these rods share. Sizes come in as arguments, in metres; none is written here.
import type { Ctx } from "../../../../generator/assemble.ts";
import type { Kit, Mesh } from "../../../../generator/kit.ts";
import type { Vec2, Vec3 } from "../../../../generator/math.ts";
import { TAU, polar, rounded, turned, type Corner } from "../../../../generator/skin.ts";

/** Points round: a tube, a hand-sized part, a pin. */
export const BIG = 48, HAND = 32, SMALL = 16;
/** A turned part about z from [radius, height, corner] points. */
export const lathe = (k: Kit, profile: Corner[], seg = HAND): Mesh => turned(k, rounded(profile), seg);
/** A ring from height to height with broken edges. */
export const ring = (k: Kit, ri: number, ro: number, z0: number, z1: number, e = 0, seg = HAND): Mesh => lathe(k, [[ri, z0, e], [ro, z0, e], [ro, z1, e], [ri, z1, e]], seg);
/** A turned part of which only the back half stands (or from one angle to another): the outline [radius, height] carried round, closed at both ends. */
export const back = (k: Kit, profile: Vec2[], seg = BIG / 2, from = 0, to = TAU / 2): Mesh => k.loft(Array.from({ length: seg + 1 }, (_, i) => profile.map(([r, z]) => polar(r, from + (to - from) * i / seg, z))));
/** The same for a plain tube wall. */
export const wall = (k: Kit, ri: number, ro: number, z0: number, z1: number, seg = BIG / 2, from = 0, to = TAU / 2): Mesh => back(k, [[ri, z0], [ro, z0], [ro, z1], [ri, z1]], seg, from, to);
/** The outline of a plate seen from above that ends on the cut (y = 0): its far edge from right to left, then the cut from left to right with half rounds left free, [middle, radius] each. */
export const cutEdge = (far: Vec2[], free: Vec2[]): Vec2[] => [...far, ...free.slice().sort((a, b) => a[0] - b[0]).flatMap(([x, r]) => Array.from({ length: SMALL + 1 }, (_, i): Vec2 => { const a = TAU / 2 * (1 - i / SMALL); return [x + r * Math.cos(a), r * Math.sin(a)]; }))];
/** Half a round's edge from right to left. */
export const arc = (r: number, n = BIG / 2): Vec2[] => Array.from({ length: n + 1 }, (_, i): Vec2 => [r * Math.cos(TAU / 2 * i / n), r * Math.sin(TAU / 2 * i / n)]);
/** The back half of a round plate with half rounds left free along the cut. */
export const halfPlate = (k: Kit, r: number, free: Vec2[], z0: number, z1: number): Mesh => k.translate(k.extrude(cutEdge(arc(r), free), z1 - z0), [0, 0, z0]);
/** A block from one corner to the other. */
export const slab = (k: Kit, a: Vec3, b: Vec3, bevel = 0): Mesh => k.translate(k.box(b[0] - a[0], b[1] - a[1], b[2] - a[2], { bevel }), [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, a[2]]);
/** An upright round bar. */
export const bar = (k: Kit, r: number, z0: number, z1: number, at: Vec2 = [0, 0], seg = SMALL, bevel = 0): Mesh => k.translate(k.cylinder(r, z1 - z0, { segments: seg, bevel }), [at[0], at[1], z0]);
/** Half bodies, moved a hair behind the plane at which the page cuts. */
export const behind = (c: Ctx, ...meshes: Mesh[]): Mesh[] => meshes.map((m) => c.kit.translate(m, [0, c.p("look.behind"), 0]));
/** Moved sideways. */
export const aside = (k: Kit, x: number, ...meshes: Mesh[]): Mesh[] => meshes.map((m) => k.translate(m, [x, 0, 0]));
/** Made smaller about the origin, `n` times. */
export const smaller = (m: Mesh, n: number): Mesh => ({ ...m, positions: m.positions.map((v) => v / n) });
/** Where the eighteen pins of a rod stand round its stem: a six-sided net without its middle. */
export const pins = (pitch: number): Vec2[] => { const out: Vec2[] = []; for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) if ((i || j) && Math.abs(i + j) <= 2) out.push([pitch * (i + j / 2), pitch * j * Math.sqrt(3) / 2]); return out; };
