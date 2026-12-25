// The doors' leaves. On one side of a car the leaves that slide the same way are one part.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import { doorsOf } from "./lib/plain.ts";
import { leaf } from "./lib/leaf.ts";

const leaves = (car: number, side: number, way: number) => (c: Ctx) => {
  const at = doorsOf(c, car), both = at.map((s) => leaf(c, at[0], side, s, way));
  return [c.kit.part("door_yellow", ...both.map((l) => l.panel)), c.kit.part("glass_clear", ...both.map((l) => l.pane))];
};
export const components: GroupModule["components"] = Object.fromEntries([1, 2, 3, 4, 5].flatMap((car) => ([["left", 1], ["right", -1]] as const).flatMap(([side, y]) => ([["forward", 1], ["backward", -1]] as const).map(([way, x]) => [`C_car_${car}_doors_${side}_${way}`, leaves(car, y, x)]))));
