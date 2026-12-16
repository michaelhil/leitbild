// What every group needs: halves with their mirror images, how a flat drawing is stood up in the machine, the line of the roof, a lens from its record.
import type { Ctx } from "../../../../generator/assemble.ts";
import type { Kit, Mesh } from "../../../../generator/kit.ts";
import { lens } from "../../../../generator/lens.ts";
import type { Vec2 } from "../../../../generator/math.ts";
import { mix } from "../../../../generator/skin.ts";

export type Four = [number, number, number, number]; export type Five = [number, number, number, number, number]; type Six = [number, number, number, number, number, number];
/** A whole outline from its left half, seen from above. */
export const both = (half: Vec2[]): Vec2[] => [...half, ...half.map(([x, y]): Vec2 => [x, -y]).reverse()];
/** What stands on the left, and the same on the right. */
export const pair = (k: Kit, ...left: Mesh[]): Mesh[] => [...left, ...left.map((m) => k.mirrorY(m))];
/** Drawn as [to the left, up] and pushed up: now pushed ahead. */
export const ahead = (k: Kit, m: Mesh): Mesh => k.rotate(k.rotate(m, [0, 0, 1], Math.PI / 2), [0, 1, 0], Math.PI / 2);
/** How high the lid is at a place along the machine: level in front of its shoulders, falling to the tail. */
export const roof = (c: Ctx) => { const [from, high, to, low] = c.arr("lid.roof") as Four; return (x: number) => x >= from ? high : mix(high, low, (from - x) / (from - to)); };
/** A lens as its record says, standing on z = 0 and looking up: the rim with its steps, and the glass. */
export function eye(c: Ctx, key: string): Mesh[] {
  const [radius, high, rim, deep, glass, dome] = c.arr(key) as Six, l = lens(c.kit, { radius, high, rim, deep, glass, dome, steps: c.p("eyes.steps"), corners: (c.arr("fine.corners") as Vec2)[1] });
  return [l.rings, l.glass];
}
