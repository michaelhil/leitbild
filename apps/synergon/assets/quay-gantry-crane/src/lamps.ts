// The red obstacle lights, each a part of its own, so that they can be lit.
import type { GroupModule } from "../../../generator/assemble.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";

const lamp = (key: string): GroupModule["components"][string] => (c) => { const { kit: k } = c, [r, high] = c.arr("lamps.size") as Vec2; return k.part("lamp_red", k.translate(k.cylinder(r, high, { segments: c.p("fine.round") }), c.arr(key) as Vec3)); };
export const components: GroupModule["components"] = { C_obstacle_light_apex: lamp("lamps.apex"), C_obstacle_light_boom: lamp("lamps.boom") };
