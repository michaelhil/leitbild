// What is under the vehicle and not seen from a distance: engine and shaft, axles with springs, gears and brakes.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Mesh } from "../../../generator/kit.ts";
import type { Vec2, Vec3 } from "../../../shared/math.ts";
import { across, ahead, block, pair, six } from "../../../generator/lorry-cab.ts";

/** The beam between two wheels on its springs, with the drum of its gears where it is driven. */
function axle(c: Ctx, x: number, track: number, gears: boolean): Mesh[] {
  const k = c.kit, z = c.p("axles.height"), [r, drum, less] = c.arr("axles.beam") as Vec3, n = c.p("axles.corners"), long = track - 2 * less, [half, a, b, low, high] = c.arr("axles.springs") as unknown as [number, number, number, number, number], [brake, wide] = c.arr("axles.brake") as Vec2;
  return [k.translate(across(k, k.cylinder(r, long, { segments: n })), [x, -long / 2, z]), ...pair(k, block(k, [x - half, x + half, a, b, z + low, z + high]), k.translate(across(k, k.cylinder(brake, wide, { segments: n })), [x, long / 2 - (gears ? 2.6 : 1) * wide, z])), ...(gears ? [k.translate(ahead(k, k.cylinder(drum, c.p("axles.drum"), { segments: n, bevel: r })), [x - c.p("axles.drum") / 2, 0, z])] : [])];
}
export const components: GroupModule["components"] = {
  C_engine(c) { const k = c.kit, e = c.p("frame.edge"), [a, b, r, z] = c.arr("engine.shaft") as unknown as [number, number, number, number]; return k.part("frame_dark", block(k, six(c, "engine.block"), e), block(k, six(c, "engine.gears"), e), k.translate(ahead(k, k.cylinder(r, b - a, { segments: c.p("axles.corners") })), [a, 0, z])); },
  C_front_axle: (c) => c.kit.part("frame_dark", ...axle(c, c.p("axles.front"), c.p("axles.track"), false)),
  C_rear_axle: (c) => c.kit.part("frame_dark", ...axle(c, 0, c.p("axles.rear_track"), true)),
};
