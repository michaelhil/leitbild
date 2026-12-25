// The obstacle light: every red lens of the tower is one part, so that one word lights them all; the seats they stand on are another.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Vec3 } from "../../../generator/math.ts";
import { before, block } from "./lib/plan.ts";

const tops = (c: Ctx) => c.arr("lights.top") as Vec3[], sides = (c: Ctx) => c.arr("lights.side") as Vec3[];
export const components: GroupModule["components"] = {
  C_obstacle_light: (c) => {
    const { kit } = c, [r, high] = c.arr("lights.lens") as number[], h = c.p("shaft.side") / 2, out = c.p("lights.arm"), lens = kit.cylinder(r!, high!, { segments: c.p("lights.round"), bevel: r! / 3 });
    return kit.part("lamp_red", ...tops(c).map((p) => kit.translate(lens, p)), ...sides(c).map(([f, a, z]) => before(c, kit.translate(lens, [out - r!, 0, 0]), f!, h, a!, z!)));
  },
  // a post under each lens on the roof, down to what it stands on, and a bracket under each on a face
  C_light_seats: (c) => {
    const { kit } = c, [r, , post] = c.arr("lights.lens") as Vec3, h = c.p("shaft.side") / 2, out = c.p("lights.arm"), foot = c.arr("lights.foot") as number[];
    return kit.part("steel_grey", ...tops(c).map((p, i) => kit.translate(kit.box(post!, post!, p[2] - foot[i]!), [p[0], p[1], foot[i]!])), ...sides(c).map(([f, a, z]) => before(c, block(c, out, 2 * r!, post!), f!, h, a!, z! - post!)));
  },
};
