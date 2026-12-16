// Mud and dust on what is near the ground.
import type { Ctx } from "../../../../generator/assemble.ts";
import type { Mesh } from "../../../../generator/kit.ts";
import type { Vec2 } from "../../../../generator/math.ts";
import { pictured } from "../../../../generator/skin.ts";

/** Each point's place in the picture: along the machine, and as high as it stands above the ground. */
export const soiled = (c: Ctx) => { const [span, reach] = c.arr("hull.picture") as Vec2; return (m: Mesh): Mesh => pictured(m, ([x, , z]) => [x / span + 1 / 2, 1 - z / reach]); };
/** The light shell. Upper half of the picture: what faces up, seen from above. Lower half: all sides, by their height, for mud is thrown up from below. */
export const splashed = (c: Ctx) => {
  const [long, across, low, high] = c.arr("shell.picture") as [number, number, number, number];
  return (m: Mesh): Mesh => pictured(m, ([x, y, z], [, , up]) => up > Math.SQRT1_2 ? [x / long + 1 / 2, (y / across + 1 / 2) / 2] : [(x + (y * across) / long) / long + 1 / 2, 1 - (z - low) / (high - low) / 2]);
};
