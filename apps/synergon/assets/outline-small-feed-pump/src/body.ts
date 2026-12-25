// One of the feed pumps of a unit of LFR-01 in outline. Numbers: params/body.toml.
import type { GroupModule } from "../../../generator/assemble.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import { crate, lying } from "../../../generator/outline.ts";
export const components: GroupModule["components"] = {
  C_motor: (c) => { const k = c.kit, [x, l, w, h] = c.arr("body.motor") as [number, number, number, number], b = c.arr("body.base")[2]!; return k.part("motor_green", crate(k, [x, 0, b], [l, w, h * 0.75], 0.06), crate(k, [x, 0, b + h * 0.75], [l * 0.8, w * 0.8, h / 4], 0.04)); },
  C_pump: (c) => {
    const k = c.kit, [l, w, h] = c.arr("body.base") as Vec3, z = c.p("body.axis"), [m] = c.arr("body.motor"), [x, long, r] = c.arr("body.pump") as Vec3, [q, far] = c.arr("body.pipe") as Vec2;
    return [k.part("casing_blue", lying(k, [[-long / 2, r * 0.55], [-long / 3, r], [long / 3, r], [long / 2, r * 0.55]], z, 28, [x, 0]), ...[-1, 1].map((s) => k.tubePath([[x + s * long / 5, 0, z], [x + s * long / 5, 0, z + far]], q, { segments: 16 }))),
      k.part("dark", crate(k, [0, 0, 0], [l, w, h]), crate(k, [x, 0, h], [long / 2, r, z - r / 2 - h]), lying(k, [[m!, 0.09], [x, 0.09]], z, 14))];
  },
};
