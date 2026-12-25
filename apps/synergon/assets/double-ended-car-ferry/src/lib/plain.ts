// What every group needs: the form from its parameters, blocks told by where they begin and end, rooms of walls and a roof, and the same at the other end.
import type { Ctx } from "../../../../generator/assemble.ts";
import type { Kit, Mesh } from "../../../../generator/kit.ts";
import type { Form } from "./form.ts";

export type Vec3 = [number, number, number];
export type Six = readonly [number, number, number, number, number, number];
export const formOf = (c: Ctx): Form => ({ stations: c.arr("form.stations") as unknown as number[][], round: c.p("form.round") });
/** Places along the ship from one end to the other, from a list that begins amidships. */
export const bothWays = (half: number[]): number[] => [...half.slice(1).reverse().map((x) => -x), ...half];
/** A block: [from, to] along, [from, to] across, [from, to] up. */
export const block = (k: Kit, [a, b, c, d, e, f]: Six, bevel = 0): Mesh => k.translate(k.box(b - a, d - c, f - e, { bevel }), [(a + b) / 2, (c + d) / 2, e]);
/** The same at the other end: turned half round. */
export const turned = (k: Kit, m: Mesh): Mesh => k.rotate(m, [0, 0, 1], Math.PI);
/** At both ends. */
export const ends = (k: Kit, ...one: Mesh[]): Mesh[] => [...one, ...one.map((m) => turned(k, m))];
/** On both sides. */
export const sides = (k: Kit, ...port: Mesh[]): Mesh[] => [...port, ...port.map((m) => k.mirrorY(m))];
/** A hollow house: four walls and a roof on [half along, half across, from, to up], the walls `t` thick. Open below, where a deck is. */
export function room(k: Kit, [x, y, z0, z1]: number[], t: number): Mesh[] {
  const [hx, hy, lo, hi] = [x!, y!, z0!, z1!];
  return [block(k, [-hx, hx, hy - t, hy, lo, hi - t]), block(k, [-hx, hx, -hy, t - hy, lo, hi - t]), block(k, [hx - t, hx, t - hy, hy - t, lo, hi - t]), block(k, [-hx, t - hx, t - hy, hy - t, lo, hi - t]), block(k, [-hx, hx, -hy, hy, hi - t, hi])];
}
/** An upright round body between two heights. */
export const post = (k: Kit, r: number, z0: number, z1: number, segments: number, at: [number, number] = [0, 0]): Mesh => k.translate(k.cylinder(r, z1 - z0, { segments }), [at[0], at[1], z0]);
/** A body made about the Z axis, laid along X: its top points to +X. */
export const alongX = (k: Kit, m: Mesh): Mesh => k.rotate(m, [0, 1, 0], Math.PI / 2);
/** A body made about the Z axis, laid along Y: its top points to +Y. */
export const alongY = (k: Kit, m: Mesh): Mesh => k.rotate(m, [1, 0, 0], -Math.PI / 2);
