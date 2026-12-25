// One of the two vessels that dry and reheat the steam between the high-pressure and the low-pressure cylinders of LD-01, in outline. Numbers: params/body.toml.
import type { GroupModule } from "../../../generator/assemble.ts";
import type { Vec2 } from "../../../generator/math.ts";
import { crate, dished, lying } from "../../../generator/outline.ts";
export const components: GroupModule["components"] = {
  C_vessel: (c) => { const k = c.kit, [long, r] = c.arr("body.vessel") as Vec2; return k.part("lagging", lying(k, dished(long, r), c.p("body.axis"), 40)); },
  C_saddles: (c) => { const k = c.kit, [, r] = c.arr("body.vessel") as Vec2, z = c.p("body.axis"), [l, w] = c.arr("body.saddle") as Vec2; return [k.part("dark", ...(c.arr("body.saddles") as number[]).map((x) => crate(k, [x, 0, 0], [l, w, z - r * 0.6]))), k.part("lagging", ...(c.arr("body.nozzles") as unknown as Vec2[]).map(([x, q]) => k.translate(k.cylinder(q, r / 3, { segments: 24 }), [x, 0, z + r * 0.92])))]; },
};
