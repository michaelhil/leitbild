// What use leaves on the light sheet, and the cardboard of the boxes: each point's place in its picture.
import type { Ctx } from "../../../../generator/assemble.ts";
import type { Mesh } from "../../../../generator/kit.ts";
import type { Vec3 } from "../../../../generator/math.ts";
import { pictured } from "../../../../generator/skin.ts";

/** Upper half of the picture: what faces up, seen from above. Lower half: all sides, by their height, for mud is thrown up from below. */
export const splashed = (c: Ctx) => {
  const [long, across, low, high] = c.arr("hull.shell_picture") as [number, number, number, number];
  return (m: Mesh): Mesh => pictured(m, ([x, y, z], [, , up]) => up > Math.SQRT1_2 ? [x / long + 1 / 2, (y / across + 1 / 2) / 2] : [(x + (y * across) / long) / long + 1 / 2, 1 - (z - low) / (high - low) / 2]);
};
/** A box about `middle`: its picture shows lid, long side and short side next to each other; `way` -1 turns the long side round. */
export const cardboard = (m: Mesh, middle: Vec3, size: Vec3, way: number): Mesh => pictured(m, (p, normal) => {
  const [a, b, up] = p.map((v, i) => (v - middle[i]!) / size[i]! + 1 / 2) as Vec3, [nx, ny, nz] = normal.map(Math.abs) as Vec3, side = way < 0 ? 1 - b : b;
  return nz >= Math.max(nx, ny) ? [side / 3, a] : nx >= ny ? [(1 + side) / 3, 1 - up] : [(2 + a) / 3, 1 - up];
});
