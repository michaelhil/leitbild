// The feed tank of one unit of LFR-01 in outline. Numbers: params/body.toml.
import type { GroupModule } from "../../../generator/assemble.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import { crate, dished, lying } from "../../../generator/outline.ts";
export const components: GroupModule["components"] = {
  C_shell: (c) => { const k = c.kit, [long, r] = c.arr("body.shell") as Vec2, z = c.p("body.axis"), [x, hr, top] = c.arr("body.head") as Vec3; return k.part("lagging", lying(k, dished(long, r), z, 36), k.translate(k.cylinder(hr, top - z - r / 2, { segments: 28, bevel: hr / 4 }), [x, 0, z + r / 2])); },
  C_saddles: (c) => { const k = c.kit, [, r] = c.arr("body.shell") as Vec2, [l, w] = c.arr("body.saddle") as Vec2; return k.part("dark", ...c.arr("body.saddles").map((x: number) => crate(k, [x, 0, 0], [l, w, c.p("body.axis") - r * 0.6]))); },
};
