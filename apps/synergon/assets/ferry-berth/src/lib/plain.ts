// What every group needs: blocks told by where they begin and end, drawings made solid along or across the berth, round bars and rolled sections.
import type { Ctx } from "../../../../generator/assemble.ts";
import type { Kit, Mesh } from "../../../../generator/kit.ts";
import type { Vec2, Vec3 } from "../../../../generator/math.ts";

export type Six = readonly [number, number, number, number, number, number];
/** A block: [from, to] towards land, [from, to] to the left, [from, to] up. */
export const block = (k: Kit, [a, b, c, d, e, f]: Six, bevel = 0): Mesh => k.translate(k.box(b - a, d - c, f - e, { bevel }), [(a + b) / 2, (c + d) / 2, e]);
export const six = (c: Ctx, key: string) => c.arr(key) as unknown as Six;
export const sixes = (c: Ctx, key: string) => c.arr(key) as unknown as Six[];
export const blocks = (c: Ctx, key: string, bevel = 0) => sixes(c, key).map((b) => block(c.kit, b, bevel));
/** A drawing [towards land, up] made solid between two places across the berth. */
export const wide = (k: Kit, outline: Vec2[], from: number, to: number, bevel = 0): Mesh => k.translate(k.rotate(k.extrude(outline, to - from, { bevel }), [1, 0, 0], Math.PI / 2), [0, to, 0]);
/** A drawing [to the left, up] made solid between two places along the berth. */
export const along = (k: Kit, outline: Vec2[], from: number, to: number, bevel = 0): Mesh => k.translate(k.rotate(k.rotate(k.extrude(outline, to - from, { bevel }), [0, 0, 1], Math.PI / 2), [0, 1, 0], Math.PI / 2), [from, 0, 0]);
/** A round bar across the berth: its middle [towards land, up], its radius, from and to across. */
export const bar = (k: Kit, [x, z]: Vec2, r: number, from: number, to: number, segments: number): Mesh => k.translate(k.rotate(k.cylinder(r, to - from, { segments }), [1, 0, 0], -Math.PI / 2), [x, from, z]);
/** A round bar along the berth: its middle [to the left, up], its radius, from and to along. */
export const rail = (k: Kit, [y, z]: Vec2, r: number, from: number, to: number, segments: number): Mesh => k.translate(k.rotate(k.cylinder(r, to - from, { segments }), [0, 1, 0], Math.PI / 2), [from, y, z]);
/** A round post standing at a place, from one height to another. */
export const post = (k: Kit, [x, y]: Vec2, r: number, low: number, high: number, segments: number, top = r): Mesh => k.translate(k.cylinder(r, high - low, { segments, radiusTop: top }), [x, y, low]);
/** The outline of a rolled H section, its top in the middle of [0, 0]: [depth, flange width, web, flange thickness]. */
export const section = ([h, b, w, t]: readonly number[]): Vec2[] => [[-b! / 2, 0], [b! / 2, 0], [b! / 2, -t!], [w! / 2, -t!], [w! / 2, t! - h!], [b! / 2, t! - h!], [b! / 2, -h!], [-b! / 2, -h!], [-b! / 2, t! - h!], [-w! / 2, t! - h!], [-w! / 2, -t!], [-b! / 2, -t!]];
/** Everything moved so that a place of the berth becomes the part's own origin, and raised by a level. */
export const from = (k: Kit, [x, y, z]: Vec3, meshes: Mesh[]): Mesh[] => meshes.map((m) => k.translate(m, [-x, -y, -z]));
/** A drawing lifted or shifted: each point [a, b] becomes [a + da, b + db]. */
export const moved = (outline: Vec2[], da: number, db: number): Vec2[] => outline.map(([a, b]) => [a + da, b + db]);
/** Evenly spaced places from one to another, both ends included. */
export const spaced = (a: number, b: number, n: number): number[] => Array.from({ length: n }, (_, i) => n === 1 ? (a + b) / 2 : a + (b - a) * i / (n - 1));
