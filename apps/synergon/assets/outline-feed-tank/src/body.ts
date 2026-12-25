// The tank from which the feed pumps of LD-01 draw, in outline; its deaerator drives the air out of the water. Numbers: params/body.toml.
import type { GroupModule } from "../../../generator/assemble.ts";
import type { Vec2 } from "../../../generator/math.ts";
import { crate, dished, lying } from "../../../generator/outline.ts";
export const components: GroupModule["components"] = {
  C_tank: (c) => { const k = c.kit, [long, r] = c.arr("body.tank") as Vec2; return k.part("lagging", lying(k, dished(long, r), c.p("body.axis"), 40)); },
  C_heads: (c) => { const k = c.kit, [, r] = c.arr("body.tank") as Vec2, [q, h] = c.arr("body.head") as Vec2; return k.part("lagging", ...(c.arr("body.heads") as number[]).map((x) => k.translate(k.cylinder(q, h, { segments: 24, bevel: q / 8 }), [x, 0, c.p("body.axis") + r * 0.95]))); },
  C_saddles: (c) => { const k = c.kit, [, r] = c.arr("body.tank") as Vec2, [l, w] = c.arr("body.saddle") as Vec2; return k.part("dark", ...(c.arr("body.saddles") as number[]).map((x) => crate(k, [x, 0, 0], [l, w, c.p("body.axis") - r * 0.6]))); },
};
