// What the groups need: blocks told by where they begin and end.
import type { Ctx } from "../../../../generator/assemble.ts";
import type { Kit, Mesh } from "../../../../generator/kit.ts";
import type { Vec2 } from "../../../../generator/math.ts";

export type Six = readonly [number, number, number, number, number, number];
/** A block: [from, to] along X, [from, to] along Y, [from, to] up. */
export const block = (k: Kit, [a, b, c, d, e, f]: Six, bevel = 0): Mesh => k.translate(k.box(b - a, d - c, f - e, { bevel }), [(a + b) / 2, (c + d) / 2, e]);
export const blocks = (c: Ctx, key: string, bevel = 0) => (c.arr(key) as unknown as Six[]).map((b) => block(c.kit, b, bevel));
/** An upright round bar at a place: radius, from, to. */
export const post = (k: Kit, [x, y]: Vec2, r: number, low: number, high: number, segments: number): Mesh => k.translate(k.cylinder(r, high - low, { segments }), [x, y, low]);
/** Evenly spaced places from one to another, both ends included. */
export const spaced = (a: number, b: number, n: number): number[] => Array.from({ length: n }, (_, i) => n === 1 ? (a + b) / 2 : a + (b - a) * i / (n - 1));
