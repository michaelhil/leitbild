// Wheels, axles, frame, engine and tank: plain bodies on the final axles.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Mesh, Part } from "../../../generator/kit.ts";
import type { Vec2 } from "../../../generator/math.ts";
import { rounded, turned } from "../../../generator/skin.ts";
import { across, ahead, block, from, pair, six, wide } from "./lib/plain.ts";

type Vec4 = readonly [number, number, number, number];
/** One wheel or two side by side, the outside to the left; those on the right are its mirror. */
function wheel(c: Ctx): Part[] {
  const k = c.kit, n = c.p("wheel.corners"), R = c.p("wheel.radius"), half = c.p("wheel.width") / 2, soft = c.p("wheel.corner"), [out, inner, deep, thick] = c.arr("wheel.rim") as unknown as Vec4, [hub, stands] = c.arr("wheel.hub") as Vec2;
  const tyre = turned(k, rounded([[out, -half + soft / 2], [R - soft, -half], [R, -half + soft], [R, half - soft], [R - soft, half], [out, half - soft / 2]]), n), face = half - deep;
  const rim = turned(k, [[0, face - 2 * thick], [inner, face - 2 * thick], [inner, -half + soft], [out, -half + soft], [out, half - soft], [inner, half - soft], [inner, face], [hub, face], [hub, face + stands], [0, face + stands]], n);
  const at = c.id.includes("driven") ? [-c.p("wheel.apart") / 2, c.p("wheel.apart") / 2] : [0], stand = (m: Mesh) => at.map((y) => k.translate(across(k, m), [0, y, 0])), side = (m: Mesh[]) => c.id.endsWith("right") ? m.map((x) => k.mirrorY(x)) : m;
  return [k.part("tyre_black", ...side(stand(tyre))), k.part("rim_grey", ...side(stand(rim)))];
}
/** The beam between two wheels, `x` ahead of the node's origin, on its springs, with the drum of its gears where it is driven and those of its brakes where they can be seen. */
function axle(c: Ctx, x: number, z: number, track: number, gears: boolean): Mesh[] {
  const k = c.kit, [r, drum, less] = c.arr("axles.beam") as unknown as [number, number, number], n = c.p("axles.corners"), long = track - 2 * less, beam = k.translate(across(k, k.cylinder(r, long, { segments: n })), [x, -long / 2, z]);
  const [brake, wideBrake] = c.arr("axles.brake") as Vec2, [a, b, low, high] = c.arr("axles.springs") as unknown as Vec4, springs = pair(k, block(k, [x - c.p("axles.spring") / 2, x + c.p("axles.spring") / 2, a, b, z + low, z + high]));
  return gears ? [beam, ...springs, k.translate(ahead(k, k.cylinder(drum, c.p("axles.drum"), { segments: n })), [x - c.p("axles.drum") / 2, 0, z])] : [beam, ...springs, ...pair(k, k.translate(across(k, k.cylinder(brake, wideBrake, { segments: n })), [x, long / 2 - wideBrake, z]))];
}
export const components: GroupModule["components"] = {
  C_frame(c) {
    const k = c.kit, e = c.p("frame.edge"), up = [0, 0, c.p("lean.height")] as [number, number, number], [, , , rail, low, high] = six(c, "frame.rails"), beams = (c.arr("frame.across") as unknown as Vec2[]).map(([a, b]) => block(k, [a, b, -rail, rail, low, high]));
    return [k.part("frame_dark", ...from(k, up, [...pair(k, ...["rails", "subframe", "hinge", "bar_arms", "guards"].map((s) => block(k, six(c, `frame.${s}`)))), ...beams, block(k, six(c, "frame.bar"), e), block(k, six(c, "frame.box"), e)])),
      k.part("lamp_red", ...from(k, up, pair(k, block(k, six(c, "frame.lamp")))))];
  },
  C_engine(c) { const k = c.kit, e = c.p("frame.edge"), [a, b, r, z] = c.arr("engine.shaft") as unknown as Vec4; return k.part("frame_dark", block(k, six(c, "engine.block"), e), block(k, six(c, "engine.gears"), e), k.translate(ahead(k, k.cylinder(r, b - a, { segments: c.p("axles.corners") })), [a, 0, z])); },
  C_fuel_tank(c) { const k = c.kit, [a, b, right, left, low, high] = six(c, "tank.block"), q = c.p("tank.corner"); return k.part("rim_grey", wide(k, [[a, low], [b, low], [b, high], [a, high]], right, left, q / 2)); },
  C_front_axle: (c) => c.kit.part("frame_dark", ...axle(c, c.p("axles.front"), c.p("axles.height"), c.p("axles.track"), false)),
  C_driven_axles: (c) => c.kit.part("frame_dark", ...[1, -1].flatMap((s) => axle(c, s * c.p("axles.driven"), c.p("axles.height"), c.p("axles.rear_track"), true))),
  C_last_axle: (c) => c.kit.part("frame_dark", ...axle(c, 0, 0, c.p("axles.track"), false)),
  ...Object.fromEntries(["front", "driven_1", "driven_2", "last"].flatMap((at) => ["left", "right"].map((side) => [`C_wheel_${at}_${side}`, wheel]))),
};
