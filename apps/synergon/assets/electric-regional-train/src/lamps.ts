// The lamps at both ends, each a part of its own, on the nose of car 1 and on the same nose turned round.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import { middle, pair, type Vec2 } from "./lib/plain.ts";
import { nose } from "./lib/shell.ts";

const lamp = (key: string, stuff: string, two: boolean) => (c: Ctx) => { const m = nose(c, middle(c, 1)).on(c.arr(key) as Vec2[], c.arr("lamps.proud") as Vec2); return c.kit.part(stuff, ...(two ? pair(c.kit, m) : [m])); };
export const components: GroupModule["components"] = Object.fromEntries(["front", "rear"].flatMap((end) => [[`C_lamp_${end}_low`, lamp("lamps.low", "lamp_clear", true)], [`C_lamp_${end}_high`, lamp("lamps.high", "lamp_clear", false)], [`C_lamp_${end}_red`, lamp("lamps.red", "lamp_red", true)]]));
