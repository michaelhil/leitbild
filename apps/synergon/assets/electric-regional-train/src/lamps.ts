// The lamps at both ends, on the nose of car 1 and on the same nose turned round: the white ones one part, the red ones another. Two of each stand in a recess of the nose.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import { middle, type Vec2 } from "./lib/plain.ts";
import { nose } from "./lib/shell.ts";

const on = (c: Ctx) => nose(c, middle(c, 1)), deep = (c: Ctx) => c.arr("lamps.deep") as Vec2;
const white = (c: Ctx) => c.kit.part("lamp_clear", on(c).lamp("lamps.low", deep(c)), on(c).on(c.arr("lamps.high") as Vec2[], c.arr("lamps.proud") as Vec2));
const red = (c: Ctx) => c.kit.part("lamp_red", on(c).lamp("lamps.red", deep(c)));
export const components: GroupModule["components"] = Object.fromEntries(["front", "rear"].flatMap((end) => [[`C_lamp_${end}_white`, white], [`C_lamp_${end}_red`, red]]));
