// One of the three upright pumps that lift the water out of the condensers of LD-01, in outline; its pump part hangs in a can below the floor. Numbers: params/body.toml.
import type { GroupModule } from "../../../generator/assemble.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import {  } from "../../../generator/outline.ts";
export const components: GroupModule["components"] = {
  C_motor: (c) => { const k = c.kit, [r, z0, z1] = c.arr("body.motor") as Vec3; return [k.part("motor_green", k.translate(k.cylinder(r, z1 - z0 - r / 3, { segments: 32, bevel: r / 12 }), [0, 0, z0])), k.part("dark", k.translate(k.cylinder(r * 0.7, r / 3, { segments: 28 }), [0, 0, z1 - r / 3]))]; },
  C_head: (c) => { const k = c.kit, [r, base, h] = c.arr("body.head") as Vec3, z0 = c.arr("body.motor")[1]!, [q, reach] = c.arr("body.outlet") as Vec2; return [k.part("dark", k.cylinder(base, h, { segments: 32 })), k.part("casing_grey", k.translate(k.cylinder(r, z0 - h, { segments: 28 }), [0, 0, h]), k.tubePath([[0, 0, (h + z0) / 2], [reach, 0, (h + z0) / 2]], q, { segments: 20 }))]; },
};
