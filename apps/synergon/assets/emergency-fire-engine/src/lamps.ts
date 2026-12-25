// Every group of lamps that lights by itself is a part of its own. All of a part shines when it is switched on, so what holds a lamp is drawn with cab or body.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Mesh } from "../../../generator/kit.ts";
import { blocks, headRounds, pair, panels, sixes, skin } from "../../../generator/lorry-cab.ts";
import { hood } from "../../../generator/road-fittings.ts";
import type { Vec3 } from "../../../shared/math.ts";

const one = (left: boolean, k: Ctx["kit"], ...m: Mesh[]) => left ? m : m.map((x) => k.mirrorY(x));
const blue = (left: boolean) => (c: Ctx) => { const [corner, edge, small] = c.arr("lamps.round") as Vec3; return c.kit.part("lamp_blue", ...one(left, c.kit, ...sixes(c, "lamps.blue").map((s, i) => hood(c.kit, s, i ? small : corner, i ? small / 2 : edge, c.p("round.bend"))), ...panels(c, skin(c), "lamps.blue_front"))); };
const turn = (left: boolean) => (c: Ctx) => c.kit.part("lamp_amber", ...one(left, c.kit, ...panels(c, skin(c), "lamps.turn_front"), ...blocks(c, "lamps.turn_rear")));
const both = (key: string, stuff: string) => (c: Ctx) => c.kit.part(stuff, ...pair(c.kit, ...blocks(c, key)));
export const components: GroupModule["components"] = {
  C_lamp_head: (c) => { const at = skin(c); return c.kit.part("lamp_clear", ...pair(c.kit, ...panels(c, at, "lamps.head"), ...headRounds(c, at).glasses)); },
  C_lamp_tail: both("lamps.tail", "lamp_red"), C_lamp_brake: both("lamps.brake", "lamp_red"), C_lamp_reverse: both("lamps.reverse", "lamp_clear"), C_lamp_marker: both("lamps.marker", "lamp_amber"),
  C_lamp_indicator_left: turn(true), C_lamp_indicator_right: turn(false), C_blue_left: blue(true), C_blue_right: blue(false),
};
