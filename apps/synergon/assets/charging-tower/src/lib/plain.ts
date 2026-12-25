// What every group needs: blocks told by where they begin and end, drawings made solid along or across the tower, round bars.
import type { Ctx } from "../../../../generator/assemble.ts";
import type { Kit, Mesh } from "../../../../generator/kit.ts";
import type { Vec2 } from "../../../../generator/math.ts";

export type Six = readonly [number, number, number, number, number, number];
/** A block: [from, to] towards the ship, [from, to] to the left, [from, to] up. */
export const block = (k: Kit, [a, b, c, d, e, f]: Six, bevel = 0): Mesh => k.translate(k.box(b - a, d - c, f - e, { bevel }), [(a + b) / 2, (c + d) / 2, e]);
export const blocks = (c: Ctx, key: string, bevel = 0) => (c.arr(key) as unknown as Six[]).map((b) => block(c.kit, b, bevel));
/** A drawing [towards the ship, up] made solid between two places across the tower. */
export const wide = (k: Kit, outline: Vec2[], from: number, to: number): Mesh => k.translate(k.rotate(k.extrude(outline, to - from), [1, 0, 0], Math.PI / 2), [0, to, 0]);
/** A round post standing at a place, from one height to another. */
export const post = (k: Kit, [x, y]: Vec2, r: number, low: number, high: number, segments: number): Mesh => k.translate(k.cylinder(r, high - low, { segments }), [x, y, low]);
/** A round bar towards the ship: its middle [to the left, up], its radius, from and to. */
export const rail = (k: Kit, [y, z]: Vec2, r: number, from: number, to: number, segments: number): Mesh => k.translate(k.rotate(k.cylinder(r, to - from, { segments }), [0, 1, 0], Math.PI / 2), [from, y, z]);
/** Evenly spaced places from one to another, both ends included. */
export const spaced = (a: number, b: number, n: number): number[] => Array.from({ length: n }, (_, i) => n === 1 ? (a + b) / 2 : a + (b - a) * i / (n - 1));
/** Neighbours of a list: [first, second], [second, third] … */
export const pairs = (list: readonly number[]): Vec2[] => list.slice(1).map((b, i): Vec2 => [list[i]!, b]);
