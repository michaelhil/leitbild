// What every group needs: blocks told by where they begin and end, drawings made solid along or across, round bars.
import type { Ctx } from "../../../../generator/assemble.ts";
import type { Kit, Mesh } from "../../../../generator/kit.ts";
import type { Vec2 } from "../../../../generator/math.ts";

export type Six = readonly [number, number, number, number, number, number];
/** A block: [from, to] towards land, [from, to] to the left, [from, to] up. */
export const block = (k: Kit, [a, b, c, d, e, f]: Six, bevel = 0): Mesh => k.translate(k.box(b - a, d - c, f - e, { bevel }), [(a + b) / 2, (c + d) / 2, e]);
export const blocks = (c: Ctx, key: string, bevel = 0) => (c.arr(key) as unknown as Six[]).map((b) => block(c.kit, b, bevel));
/** A drawing [to the left, up] made solid between two places towards land. */
export const along = (k: Kit, outline: Vec2[], from: number, to: number): Mesh => k.translate(k.rotate(k.rotate(k.extrude(outline, to - from), [0, 0, 1], Math.PI / 2), [0, 1, 0], Math.PI / 2), [from, 0, 0]);
/** A round post standing at a place, from one height to another. */
export const post = (k: Kit, [x, y]: Vec2, r: number, low: number, high: number, segments: number): Mesh => k.translate(k.cylinder(r, high - low, { segments }), [x, y, low]);
/** A round bar towards land: its middle [to the left, up], its radius, from and to. */
export const rail = (k: Kit, [y, z]: Vec2, r: number, from: number, to: number, segments: number): Mesh => k.translate(k.rotate(k.cylinder(r, to - from, { segments }), [0, 1, 0], Math.PI / 2), [from, y, z]);
/** A round bar across: its middle [towards land, up], its radius, from and to. */
export const bar = (k: Kit, [x, z]: Vec2, r: number, from: number, to: number, segments: number): Mesh => k.translate(k.rotate(k.cylinder(r, to - from, { segments }), [1, 0, 0], -Math.PI / 2), [x, from, z]);
/** Evenly spaced places from one to another, both ends included. */
export const spaced = (a: number, b: number, n: number): number[] => Array.from({ length: n }, (_, i) => n === 1 ? (a + b) / 2 : a + (b - a) * i / (n - 1));

/** One fender panel, its middle at a place along the face, the ship on the left: a steel shield faced with sliding plates, on two legs, with two rubber elements behind it.
 *  Told by the records of the table "panel"; `behind` is the concrete's face. */
export function panel(c: Ctx, x: number, face: number, behind: number): { steel: Mesh[]; black: Mesh[] } {
  const k = c.kit, [low, high] = c.arr("panel.levels") as Vec2, w = c.p("panel.wide") / 2, [t, gap] = c.arr("panel.plates") as Vec2, rows = c.p("panel.rows"), [thick, slope] = c.arr("panel.shield") as Vec2, [lr, lx, foot] = c.arr("panel.legs") as number[], [ex, half, z0, z1] = c.arr("panel.elements") as number[], n = c.p("panel.corners");
  const back = face - t, inner = back - thick, tall = (high - low - 2 * slope - (rows + 1) * gap) / rows;
  // the shield's upper and lower edges lean back, so that a ledge on the ship does not catch
  const shield = along(k, [[back, low + slope], [back, high - slope], [back - thick / 2, high], [inner, high], [inner, low], [back - thick / 2, low]], x - w, x + w);
  return { steel: [shield, ...[-1, 1].map((s) => post(k, [x + s * lx!, inner + thick / 2], lr!, foot!, low, n))],
    black: [...Array.from({ length: rows }, (_, i) => block(k, [x - w + gap, x + w - gap, back, face, low + slope + gap + i * (tall + gap), low + slope + (i + 1) * (tall + gap)])), ...[-1, 1].map((s) => block(k, [x + s * ex! - half!, x + s * ex! + half!, behind, inner, z0!, z1!]))] };
}
