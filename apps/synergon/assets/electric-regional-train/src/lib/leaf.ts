// A leaf of a door: a piece of the car's own wall with a window, which moves away as it is.
import type { Ctx } from "../../../../generator/assemble.ts";
import type { Mesh } from "../../../../generator/kit.ts";
import type { Vec2 } from "./plain.ts";
import { wall } from "./shell.ts";

/** On one side (1 left, -1 right), of the door at `s`, the leaf that slides ahead (1) or back (-1), in a frame whose origin is at `mid`. */
export function leaf(c: Ctx, mid: number, side: number, s: number, way: number): { panel: Mesh; pane: Mesh } {
  const [a, b, low, high, thick] = c.arr("door.leaf") as [number, number, number, number, number], [p, q, sill, top] = c.arr("door.pane") as [number, number, number, number], [out, back] = c.arr("window.pane") as Vec2;
  const span = (u: number, v: number): Vec2 => (way > 0 ? [s - v, s - u] : [s + u, s + v]), [h0, h1] = span(p, q);
  return { panel: wall(c, mid, side, span(a, b), [low, high], [0, thick], [[h0, h1, sill, top]]), pane: wall(c, mid, side, [h0, h1], [sill, top], [out, back]) };
}
/** The same door shut and in one piece, its two windows as one: for a distance. */
export function shut(c: Ctx, mid: number, side: number, s: number): { panel: Mesh; pane: Mesh } {
  const [, b, low, high, thick] = c.arr("door.leaf") as [number, number, number, number, number], [, q, sill, top] = c.arr("door.pane") as [number, number, number, number], across: Vec2 = [s - q, s + q];
  return { panel: wall(c, mid, side, [s - b, s + b], [low, high], [0, thick], [[...across, sill, top]]), pane: wall(c, mid, side, across, [sill, top], c.arr("window.pane") as Vec2) };
}
