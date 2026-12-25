// What one sees of the six lead heaters from outside: the well and the head of the one that is changed, the other five closed, the one across the vessel open too. Sizes: params/heaters.toml.
import type { GroupModule } from "../../../generator/assemble.ts";
import type { Mesh } from "../../../generator/kit.ts";
import type { Vec3 } from "../../../generator/math.ts";
import { HAND, SMALL, look, place, put, steps } from "./lib/shapes.ts";
import { box, cartridge, first, plug, well } from "./lib/heater.ts";

export const components: GroupModule["components"] = {
  C_heater_well: (c) => first(c, [c.kit.part("well_steel", ...well(c))]),
  C_heater_head: (c) => first(c, [c.kit.part("heater_paint", box(c))]),
  C_heaters(c) {
    const { k, e, gap } = look(c), rest = (c.arr("places.heaters") as number[]).slice(1), seen = c.arr("heads.open") as number[], open = rest.filter((i) => seen.includes(i)), shut = rest.filter((i) => !seen.includes(i)), at = (m: Mesh[], list: number[]) => list.map((i) => put(k, k.merge(m), place(c, "outer", i))), [ro, , low] = c.arr("heater.well") as Vec3, t = c.p("heater.well_flange"), flange = (c.arr("places.outer") as Vec3)[2], [f, f0, f1] = c.arr("heater.collar") as Vec3, inner = cartridge(c);
    return [k.part("well_steel", ...at(well(c), open), ...at([steps(k, low, [[ro, 0]], 0, SMALL), steps(k, gap, [[flange, t]], e, HAND)], shut)), k.part("heater_steel", ...at([inner[0]!.mesh], open), ...at([steps(k, f0, [[f, f1]], e, HAND)], shut)), ...(open.length ? [k.part("magnesia", ...at([inner[1]!.mesh], open)), k.part("wire", ...at([inner[2]!.mesh], open))] : []), k.part("heater_paint", ...at([box(c), plug(c)], rest))];
  },
};
