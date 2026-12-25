// One of the two small pumps of LD-01 that feed the steam generators when the plant starts and stops, in outline. Numbers: params/body.toml.
import type { GroupModule } from "../../../generator/assemble.ts";
import type { Vec3 } from "../../../generator/math.ts";
import { crate, lying } from "../../../generator/outline.ts";
export const components: GroupModule["components"] = {
  C_motor: (c) => { const k = c.kit, [x, l, w, h] = c.arr("body.motor") as [number, number, number, number]; return k.part("motor_green", crate(k, [x, 0, c.arr("body.base")[2]!], [l, w, h], 0.06)); },
  C_pump: (c) => { const k = c.kit, z = c.p("body.axis"), [l, w, h] = c.arr("body.base") as Vec3, [x, pl, r] = c.arr("body.pump") as Vec3, mx = c.arr("body.motor")[0]!; return [k.part("dark", crate(k, [0, 0, 0], [l, w, h]), lying(k, [[mx, 0.07], [x, 0.07]], z, 12)), k.part("casing_blue", lying(k, [[-pl / 2, r * 0.6], [-pl / 3, r], [pl / 3, r], [pl / 2, r * 0.6]], z, 24, [x, 0]), crate(k, [x, 0, h], [pl / 2, r, z - r / 2 - h]))]; },
};
