// The breaker between the generator of LD-01 and its transformers, in outline: three enclosed phases side by side. Numbers: params/body.toml.
import type { GroupModule } from "../../../generator/assemble.ts";
import type { Vec3 } from "../../../generator/math.ts";
import { crate, lying } from "../../../generator/outline.ts";
export const components: GroupModule["components"] = {
  C_phases: (c) => { const k = c.kit, [l, w, h] = c.arr("body.phase") as Vec3, s = c.p("body.step"), z = c.p("body.axis"), r = c.p("body.bus"); return [k.part("casing_grey", ...[-s, 0, s].map((y) => crate(k, [0, y, z - h / 2], [l * 0.7, w, h], 0.06))), k.part("box_light", ...[-s, 0, s].map((y) => lying(k, [[-l / 2, r], [l / 2, r]], z, 24, [0, y])))]; },
  C_drive: (c) => { const k = c.kit, [l, w, h] = c.arr("body.drive") as Vec3, z = c.p("body.axis") - c.arr("body.phase")[2]! / 2, s = c.p("body.step"), x = c.arr("body.phase")[0]! * 0.28; return [k.part("box_light", crate(k, [0, 0, 0], [l, w, h], 0.04)), k.part("dark", ...[-x, x].flatMap((u) => [-s, 0, s].map((y) => crate(k, [u, y, 0], [0.2, 0.2, z]))))]; },
};
