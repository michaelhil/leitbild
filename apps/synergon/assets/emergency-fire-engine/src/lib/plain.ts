// What every group needs: blocks told by where they begin and end, and how a flat drawing or a turned part is stood up in the truck.
import type { Ctx } from "../../../../generator/assemble.ts";
import type { Kit, Mesh } from "../../../../generator/kit.ts";
import type { Vec2, Vec3 } from "../../../../generator/math.ts";
import { bends } from "../../../../generator/skin.ts";

export type Six = readonly [number, number, number, number, number, number];
/** A block: [from, to] ahead, [from, to] to the left, [from, to] up. */
export const block = (k: Kit, [a, b, c, d, e, f]: Six, bevel = 0): Mesh => k.translate(k.box(b - a, d - c, f - e, { bevel }), [(a + b) / 2, (c + d) / 2, e]);
/** What stands on the left, and the same on the right. */
export const pair = (k: Kit, ...left: Mesh[]): Mesh[] => [...left, ...left.map((m) => k.mirrorY(m))];
/** A drawing [ahead, up] made solid between two places across the truck. */
export const wide = (k: Kit, outline: Vec2[], from: number, to: number, bevel = 0): Mesh => k.translate(k.rotate(k.extrude(outline, to - from, { bevel }), [1, 0, 0], Math.PI / 2), [0, to, 0]);
/** What was built upward now points to the left. */
export const across = (k: Kit, m: Mesh): Mesh => k.rotate(m, [1, 0, 0], -Math.PI / 2);
/** What was built upward now points ahead. */
export const ahead = (k: Kit, m: Mesh): Mesh => k.rotate(m, [0, 1, 0], Math.PI / 2);
export const six = (c: Ctx, key: string) => c.arr(key) as unknown as Six;
export const sixes = (c: Ctx, key: string) => c.arr(key) as unknown as Six[];
/** Everything as far back and down as its own origin stands ahead and up. */
export const from = (k: Kit, [x, y, z]: Vec3, meshes: Mesh[]): Mesh[] => meshes.map((m) => k.translate(m, [-x, -y, -z]));
export const blocks = (c: Ctx, key: string, bevel = 0) => sixes(c, key).map((b) => block(c.kit, b, bevel));
/** Round bars, each a list: its radius alone, then the points it runs through; its corners are bent. */
export const bars = (c: Ctx, key: string): Mesh[] => (c.arr(key) as unknown as [[number, number], ...Vec3[]][]).map(([[r, bend], ...points]) => c.kit.tubePath(points.length > 2 ? bends(points, bend, c.p("round.bend")) : points, r, { segments: c.p("round.bar") }));
/** A piece of a ring as a drawing: round a point, between two radii, from one angle to another. */
export const arc = ([x, z]: Vec2, r0: number, r1: number, from: number, to: number, steps: number): Vec2[] => [r0, r1].flatMap((r, side) => Array.from({ length: steps + 1 }, (_, i) => { const a = from + (to - from) * (side ? steps - i : i) / steps; return [x + r * Math.cos(a), z + r * Math.sin(a)] as Vec2; }));
/** A drawing [aside, up] made solid between two places ahead. */
export const facing = (k: Kit, outline: Vec2[], from: number, to: number, bevel = 0): Mesh => k.translate(k.rotate(k.rotate(k.extrude(outline, to - from, { bevel }), [0, 0, 1], Math.PI / 2), [0, 1, 0], Math.PI / 2), [from, 0, 0]);
