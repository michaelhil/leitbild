// What is under the truck and not seen from a distance: engine and shaft, axles with springs, gears and brakes.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Mesh } from "../../../generator/kit.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import { across, ahead, block, blocks, pair, six } from "../../../generator/lorry-cab.ts";

type Vec4 = readonly [number, number, number, number];
type Vec5 = readonly [number, number, number, number, number];
/** The beam between two wheels, `x` ahead of the node's origin, on its springs, with the drum of its gears where it is driven and those of its brakes where they can be seen. */
function axle(c: Ctx, x: number, z: number, track: number, gears: boolean): Mesh[] {
  const k = c.kit, [thick, drum, less] = c.arr("axles.beam") as Vec3, [slim, a0, b0, h0] = c.arr("axles.steered") as unknown as Vec4, r = gears ? thick : slim, n = c.p("axles.corners"), long = track - 2 * less, beam = k.translate(across(k, k.cylinder(r, long, { segments: n })), [x, -long / 2, z]);
  const [brake, wideBrake] = c.arr("axles.brake") as Vec2, [a, b, low, high] = c.arr("axles.springs") as unknown as Vec4, springs = pair(k, block(k, [x - c.p("axles.spring") / 2, x + c.p("axles.spring") / 2, a, b, z + low, z + high]));
  const [back, aside, foot, tall, wideAir] = c.arr("axles.bellows") as unknown as Vec5, air = pair(k, k.translate(k.cylinder(wideAir, tall, { segments: n }), [x + back, aside, z + foot]));
  return gears ? [beam, ...springs, ...air, k.translate(ahead(k, k.cylinder(drum, c.p("axles.drum"), { segments: n, bevel: r })), [x - c.p("axles.drum") / 2, 0, z])] : [beam, block(k, [x - a0, x + a0, -b0, b0, z - h0, z + h0], h0 / 4), ...springs, ...pair(k, k.translate(across(k, k.cylinder(brake, wideBrake, { segments: n })), [x, long / 2 - wideBrake, z]))];
}
export const components: GroupModule["components"] = {
  C_engine(c) { const k = c.kit, e = c.p("frame.edge"), [a, b, r, z] = c.arr("engine.shaft") as unknown as Vec4; return k.part("frame_dark", block(k, six(c, "engine.block"), e), block(k, six(c, "engine.gears"), e), ...blocks(c, "engine.parts", e), k.translate(ahead(k, k.cylinder(r, b - a, { segments: c.p("axles.corners") })), [a, 0, z])); },
  C_front_axle: (c) => c.kit.part("frame_dark", ...axle(c, c.p("axles.front"), c.p("axles.height"), c.p("axles.track"), false)),
  C_driven_axles: (c) => c.kit.part("frame_dark", ...[1, -1].flatMap((s) => axle(c, s * c.p("axles.driven"), c.p("axles.height"), c.p("axles.rear_track"), true))),
  C_last_axle: (c) => c.kit.part("frame_dark", ...axle(c, 0, 0, c.p("axles.track"), false)),
};
