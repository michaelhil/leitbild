// Mud and dust on what is near the ground.
import type { Ctx } from "../../../../generator/assemble.ts";
import type { Mesh } from "../../../../generator/kit.ts";
import type { Vec2 } from "../../../../generator/math.ts";
import { pictured } from "../../../../generator/skin.ts";

/** Each point's place in the picture: along the machine, and as high as it stands above the ground. */
export const soiled = (c: Ctx) => { const [span, reach] = c.arr("hull.picture") as Vec2; return (m: Mesh): Mesh => pictured(m, ([x, , z]) => [x / span + 1 / 2, 1 - z / reach]); };
