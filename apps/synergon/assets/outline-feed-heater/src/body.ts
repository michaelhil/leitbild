// One of the two heaters of LD-01 that warm the feed water with steam from the turbine, in outline. Numbers: params/body.toml.
import type { GroupModule } from "../../../generator/assemble.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import { crate, dished, lying } from "../../../generator/outline.ts";
export const components: GroupModule["components"] = {
  C_shell: (c) => { const k = c.kit, [long, r] = c.arr("body.shell") as Vec2, z = c.p("body.axis"), [x, fr, t] = c.arr("body.flange") as Vec3; return [k.part("lagging", lying(k, dished(long, r), z, 32)), k.part("dark", lying(k, [[x, fr], [x + t, fr]], z, 32))]; },
  C_saddles: (c) => { const k = c.kit, [, r] = c.arr("body.shell") as Vec2, [l, w] = c.arr("body.saddle") as Vec2; return k.part("dark", ...(c.arr("body.saddles") as number[]).map((x) => crate(k, [x, 0, 0], [l, w, c.p("body.axis") - r * 0.6]))); },
};
