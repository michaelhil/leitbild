// One of the three trains that press the water into the steam generators of LD-01, in outline: booster pump, motor, gear and main pump on one base. Numbers: params/body.toml.
import type { GroupModule } from "../../../generator/assemble.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import { crate, lying } from "../../../generator/outline.ts";
export const components: GroupModule["components"] = {
  C_motor: (c) => { const k = c.kit, [x, l, w, h] = c.arr("body.motor") as [number, number, number, number], b = c.arr("body.base")[2]!; return k.part("motor_green", crate(k, [x, 0, b], [l, w, h * 0.75], 0.08), crate(k, [x, 0, b + h * 0.75], [l * 0.8, w * 0.8, h / 4], 0.05)); },
  C_pumps: (c) => { const k = c.kit, z = c.p("body.axis"), [q, up] = c.arr("body.pipe") as Vec2; return k.part("casing_blue", ...["booster", "main"].flatMap((n) => { const [x, l, r] = c.arr("body." + n) as Vec3; return [lying(k, [[-l / 2, r * 0.55], [-l / 3, r], [l / 3, r], [l / 2, r * 0.55]], z, 28, [x, 0]), k.tubePath([[x + l / 6, 0, z], [x + l / 6, 0, z + up]], q, { segments: 18 }), crate(k, [x, 0, c.arr("body.base")[2]!], [l / 2, r, z - r / 2 - c.arr("body.base")[2]!])]; })); },
  C_gear: (c) => { const k = c.kit, [l, w, h] = c.arr("body.base") as Vec3, [x, gl, gw, gh] = c.arr("body.gear") as [number, number, number, number], z = c.p("body.axis"), [bx] = c.arr("body.booster") as Vec3, [mx] = c.arr("body.main") as Vec3; return [k.part("dark", crate(k, [0, 0, 0], [l, w, h]), lying(k, [[bx, 0.14], [mx, 0.14]], z, 14)), k.part("casing_grey", crate(k, [x, 0, h], [gl, gw, gh], 0.08))]; },
};
