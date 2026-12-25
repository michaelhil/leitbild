// Wheelsets, all alike: two wheels turned from one section, and the axle.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import { turned } from "../../../generator/skin.ts";
import { across, pair, type Vec2 } from "./lib/plain.ts";

const wheelset = (c: Ctx) => {
  const k = c.kit, n = c.p("wheel.corners"), [r, long] = c.arr("wheel.axle") as Vec2;
  return k.part("wheel_steel", ...pair(k, across(k, turned(k, c.arr("wheel.section") as Vec2[], n))), across(k, k.translate(k.cylinder(r, 2 * long, { segments: n }), [0, 0, -long])));
};
export const components: GroupModule["components"] = Object.fromEntries([1, 2, 3, 4, 5, 6, 7].flatMap((n) => ["front", "rear"].map((w) => [`C_bogie_${n}_wheelset_${w}`, wheelset])));
