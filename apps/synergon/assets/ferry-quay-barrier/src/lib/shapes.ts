// Plain shapes in the barrier's frame: x along the lowered arm, y along the shaft, z up.
import type { Kit, Mesh } from "../../../../generator/kit.ts";
import type { Vec2, Vec3 } from "../../../../generator/math.ts";
import { bends, pierced } from "../../../../generator/skin.ts";

export type Six = [number, number, number, number, number, number];
export const TURN = Math.PI * 2, QUARTER = Math.PI / 2;

/** A block: [from, to] along the arm, [from, to] along the shaft, [from, to] up. */
export const block = (k: Kit, [a, b, c, d, e, f]: Six, bevel = 0): Mesh => k.translate(k.box(b - a, d - c, f - e, { bevel }), [(a + b) / 2, (c + d) / 2, e]);
/** A rectangle as a drawing. */
export const rect = (a: number, b: number, c: number, d: number): Vec2[] => [[a, c], [b, c], [b, d], [a, d]];
/** A circle as a drawing. */
export const circle = (x: number, z: number, r: number, corners: number): Vec2[] => Array.from({ length: corners }, (_, i): Vec2 => [x + r * Math.cos((i / corners) * TURN), z + r * Math.sin((i / corners) * TURN)]);
/** A drawing [along the arm, up] with holes, made solid from `from` to `to` along the shaft. */
export const sheet = (k: Kit, outline: Vec2[], holes: Vec2[][], from: number, to: number, bevel = 0): Mesh => k.translate(k.rotate(pierced(k, outline, holes, to - from, bevel), [1, 0, 0], QUARTER), [0, to, 0]);
/** A drawing [along the shaft, up] with holes, made solid from `from` to `to` along the arm. */
export const profile = (k: Kit, outline: Vec2[], holes: Vec2[][], from: number, to: number): Mesh => {
  const turned = (o: Vec2[]) => o.map(([y, z]): Vec2 => [-z, y]);
  return k.translate(k.rotate(pierced(k, turned(outline), holes.map(turned), to - from), [0, 1, 0], QUARTER), [from, 0, 0]);
};
/** A round bar along the shaft's direction, from `from` to `to`, its axis at [x, z]. */
export const rod = (k: Kit, r: number, from: number, to: number, x: number, z: number, corners: number): Mesh => k.translate(k.rotate(k.cylinder(r, to - from, { segments: corners }), [1, 0, 0], -QUARTER), [x, from, z]);
/** A ring along the shaft's direction. */
export const ring = (k: Kit, outer: number, inner: number, from: number, to: number, x: number, z: number, corners: number): Mesh => k.translate(k.rotate(k.tube(outer, inner, to - from, { segments: corners }), [1, 0, 0], -QUARTER), [x, from, z]);
/** A round bar along the arm's direction, from `from` to `to`, its axis at [y, z]. */
export const bar = (k: Kit, r: number, from: number, to: number, y: number, z: number, corners: number): Mesh => k.translate(k.rotate(k.cylinder(r, to - from, { segments: corners }), [0, 1, 0], QUARTER), [from, y, z]);
/** A round bar standing up at [x, y], from `from` to `to`. */
export const upright = (k: Kit, r: number, x: number, y: number, from: number, to: number, corners: number): Mesh => k.translate(k.cylinder(r, to - from, { segments: corners }), [x, y, from]);
/** The same with its two edges broken by `bevel`. */
export const softBar = (k: Kit, r: number, from: number, to: number, y: number, z: number, corners: number, bevel: number): Mesh => k.translate(k.rotate(k.cylinder(r, to - from, { segments: corners, bevel }), [0, 1, 0], QUARTER), [from, y, z]);
/** A cable through the points of a record [x, y, z, x, y, z, …], bent with radius `bend`. */
export const cable = (k: Kit, flat: number[], r: number, bend: number, corners: number): Mesh => k.tubePath(bends(Array.from({ length: flat.length / 3 }, (_, i): Vec3 => [flat[3 * i]!, flat[3 * i + 1]!, flat[3 * i + 2]!]), bend), r, { segments: corners });
/** A hexagon, flat sides `flats` apart, as a drawing. */
export const hexagon = (x: number, z: number, flats: number): Vec2[] => circle(x, z, flats / Math.sqrt(3), 6);

/** The teeth of a wheel: `pitch` is half across the circle it rolls on, `whole` the teeth on a full circle, `tip` and `root` how far a tooth reaches outside
 *  and inside that circle, `press` the angle at which two teeth push on one another, `play` how much thinner a tooth is than the gap it runs in, `pieces` the
 *  straight pieces of a flank. */
export interface Teeth { pitch: number; whole: number; tip: number; root: number; press: number; play: number; pieces: number }
/** A toothed rim about [0, 0] as a drawing, anticlockwise from angle `from` to `to`, each step with its tooth in the middle. The flanks are involutes, so two
 *  wheels drawn with the same teeth roll on one another without running into each other; inside the circle the involute starts from, a flank is straight. */
export const rim = ({ pitch, whole, tip, root, press, play, pieces }: Teeth, from: number, to: number): Vec2[] => {
  const step = TURN / whole, n = Math.round((to - from) / step), base = pitch * Math.cos(press), low = pitch - root, high = pitch + tip, inv = (a: number) => Math.tan(a) - a;
  const half = (r: number) => step / 4 - play / (4 * pitch) + inv(press) - inv(Math.acos(Math.min(1, base / r)));
  const start = Math.max(low, base), flank = [...(low < base ? [low] : []), ...Array.from({ length: pieces + 1 }, (_, i) => start + (high - start) * i / pieces)];
  return Array.from({ length: n }, (_, i) => from + (i + 1 / 2) * step).flatMap((mid) => [...flank.map((r): [number, number] => [r, mid - half(r)]), ...flank.toReversed().map((r): [number, number] => [r, mid + half(r)])]).map(([r, a]): Vec2 => [r * Math.cos(a), r * Math.sin(a)]);
};
/** An arc about [0, 0] as a drawing, from angle `from` to `to` in `pieces` steps, both ends with it. */
export const arc = (r: number, from: number, to: number, pieces: number): Vec2[] => Array.from({ length: pieces + 1 }, (_, i): Vec2 => { const a = from + (to - from) * i / pieces; return [r * Math.cos(a), r * Math.sin(a)]; });
/** The same drawing somewhere else. */
export const moved = (o: Vec2[], x: number, z: number): Vec2[] => o.map(([a, b]): Vec2 => [a + x, b + z]);
export type { Vec3 };
