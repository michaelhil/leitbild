// The smaller sister of the generator step-up transformer: the same tank, core, conservator, coolers, pit and wall from other numbers, with three bushings for the
// generator's voltage and two cable boxes for the house's. Sizes are in params/transformer.toml.
import type { GroupModule } from "../../../generator/assemble.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import { block, bushing, components as large, lid } from "../../generator-step-up-transformer/src/transformer.ts";

const { C_tank, C_core_and_windings, C_conservator, C_coolers_left, C_coolers_right, C_cabinet, C_pit, C_fire_wall } = large;
export const components: GroupModule["components"] = {
  C_tank, C_core_and_windings, C_conservator, C_coolers_left, C_coolers_right, C_cabinet, C_pit, C_fire_wall,
  C_cover: (c) => lid(c),
  C_high_voltage_bushings: (c) => { const y = c.arr("low.at")[1]!; return [-y, 0, y].flatMap((v) => c.kit.mapParts(bushing(c, "low", 18), (m) => c.kit.translate(m, [0, v, 0]))); },
  /** Two boxes on the end of the tank, one for each low winding, their cables going into the ground. */
  C_cable_boxes(c) {
    const k = c.kit, [l, wide, high] = c.arr("cables.box") as Vec3, z = c.p("cables.low"), [r, step, n] = c.arr("cables.cable") as Vec3, x = c.arr("tank.ends")[1]!, ground = c.arr("cables.ground") as Vec2;
    return (c.arr("cables.at") as number[]).flatMap((y) => [k.part("cabinet_light", block(c, [x, y - wide / 2, z], [x + l, y + wide / 2, z + high], r / 2)), k.part("cable_black", ...Array.from({ length: n }, (_, i) => k.translate(k.cylinder(r, z - ground[0], { segments: 10 }), [x + l / 2, y + (i - (n - 1) / 2) * step, ground[0]])))]);
  },
};
