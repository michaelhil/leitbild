// Wheels, axles, shafts, gearbox with converter, pumps, engine.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Mesh, Part } from "../../../generator/kit.ts";
import { castings, fittings } from "./lib/drive-engine.ts";
import { axle, frontShaft, gearbox, pumps, rearShafts } from "./lib/drive-line.ts";
import { rim, tyre } from "./lib/drive-wheel.ts";

const GREY = "engine_grey", GREEN = "engine_green", STEEL = "steel_dark", BODY = "body_yellow";
/** A wheel round its hub, its outside to the left (a rim on the right is turned over). The tyre looks the same either way round and stays as it is, so that its data lies in the file once. */
const wheel = (c: Ctx): Part[] => {
  const k = c.kit, way = c.id.endsWith("right") ? 1 : -1, lay = (m: Mesh, side: number) => k.rotate(m, [1, 0, 0], side * Math.PI / 2);
  return [k.part("tyre_black", lay(tyre(c), -1)), k.part(BODY, ...rim(c, c.id.includes("front"), way).map((m) => lay(m, way)))];
};
export const components: GroupModule["components"] = {
  C_wheel_front_left: wheel, C_wheel_front_right: wheel, C_wheel_rear_left: wheel, C_wheel_rear_right: wheel,
  C_front_axle: (c) => c.kit.part(BODY, ...axle(c, true, -1)), C_rear_axle: (c) => c.kit.part(BODY, ...axle(c, false, 1)),
  C_drive_shafts: (c) => c.kit.part(STEEL, ...rearShafts(c)), C_drive_shaft_front: (c) => c.kit.part(STEEL, ...frontShaft(c)),
  C_transmission: (c) => c.kit.part(GREY, ...gearbox(c)), C_hydraulic_pumps: (c) => c.kit.part(STEEL, ...pumps(c)),
  C_engine: (c) => [c.kit.part(GREEN, ...castings(c)), c.kit.part(STEEL, ...fittings(c))],
};
