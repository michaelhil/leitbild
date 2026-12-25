// What is cooled, in outline: the vessel with its lid and its lead, the guard vessel round it, and the ribs on that. Sizes: params/vessel.toml.
import type { GroupModule } from "../../../generator/assemble.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import { type Corner, around, turned } from "../../../generator/skin.ts";
import { WIDE, block, dish, lathe, look, ring } from "./lib/shapes.ts";

export const components: GroupModule["components"] = {
  C_vessel(c) {
    const { k, soft } = look(c), R = c.p("vessel.r"), t = c.p("vessel.wall"), [ro, z0, z1] = c.arr("vessel.rim") as Vec3, [rl, l0, l1] = c.arr("vessel.lid") as Vec3;
    return [
      k.part("vessel_steel", turned(k, [...dish(c, t), [R + t, z0], [ro, z0], [ro, z1], [R, z1], ...dish(c, 0).reverse()], WIDE)),
      k.part("lid_steel", lathe(k, [[0, l0], [rl, l0], [rl, l1, soft], [0, l1]])),
    ];
  },
  C_lead(c) {
    const { k, gap } = look(c), R = c.p("vessel.r"), z = c.p("vessel.lead");
    return k.part("lead_warm", turned(k, [...dish(c, -gap), [R - gap, z], [0, z]], WIDE));
  },
  C_guard_vessel(c) {
    const { k, e } = look(c), R = c.p("vessel.r"), [ri, ro] = c.arr("guard.r") as Vec2, top = c.p("guard.top");
    return k.part("guard_steel", turned(k, [...dish(c, ro - R), [ro, top], [ri, top], ...dish(c, ri - R).reverse()], WIDE));
  },
  C_ribs(c) {
    const { k } = look(c), [r0, r1, z0, z1] = c.arr("guard.rib") as number[], b = c.p("guard.rib_wide");
    return k.part("rib_steel", around(k, block(k, r0!, r1!, -b / 2, b / 2, z0!, z1!), c.p("guard.ribs"), 0));
  },
};
