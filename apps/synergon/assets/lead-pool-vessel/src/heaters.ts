// The parts of the one lead heater that is changed; what the light version shows of the heaters too is in heads.ts. Sizes: params/heaters.toml.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Mesh } from "../../../generator/kit.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import { TAU } from "../../../generator/skin.ts";
import { HAND, SMALL, look, ring } from "./lib/shapes.ts";
import { bolt, cartridge, first, plug } from "./lib/heater.ts";

/** The valve and the gauge of the helium that fills the well. */
function helium(c: Ctx): Mesh[] {
  const { k, gap } = look(c), [r, reach, dial, z] = c.arr("heater.helium") as number[], from = (c.arr("heater.box") as Vec2)[0] + gap;
  return [k.translate(k.rotate(k.cylinder(r!, reach! - from, { segments: SMALL }), [0, 1, 0], TAU / 4), [from, 0, z!]), k.translate(k.rotate(k.cylinder(dial!, r! * 2, { segments: HAND }), [0, 1, 0], TAU / 4), [reach! + gap, 0, z!])];
}

export const components: GroupModule["components"] = {
  C_well_bolts: (c) => first(c, [c.kit.part("fastener", bolt(c, "well_bolt", c.p("heater.well_flange") + c.p("look.gap")))]),
  C_heater_seal(c) { const [ro, ri, z0, z1] = c.arr("heater.seal") as number[]; return first(c, [c.kit.part("seal_ring", ring(c.kit, ri!, ro!, z0!, z1!, 0, HAND))]); },
  C_heater_cartridge: (c) => first(c, cartridge(c)),
  C_cartridge_bolts: (c) => first(c, [c.kit.part("fastener", bolt(c, "collar_bolt", (c.arr("heater.collar") as Vec3)[2] + c.p("look.gap"), TAU / 16))]),
  C_heater_plug: (c) => first(c, [c.kit.part("seal_ring", plug(c))]),
  C_helium_valve: (c) => first(c, [c.kit.part("copper", ...helium(c).slice(0, 1)), c.kit.part("dial", ...helium(c).slice(1))]),
};
