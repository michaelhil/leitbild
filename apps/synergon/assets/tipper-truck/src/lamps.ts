// Every group of lamps that lights by itself is a part of its own. All of a part shines when it is switched on, so what holds a lamp is drawn with cab or frame.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import { blocks, headRounds, pair, panels, skin } from "../../../generator/lorry-cab.ts";

const turn = (left: boolean) => (c: Ctx) => { const k = c.kit, all = [...panels(c, skin(c), "lamps.turn_front"), ...blocks(c, "lamps.turn_side")]; return k.part("lamp_amber", ...left ? all : all.map((m) => k.mirrorY(m))); };
const both = (key: string, stuff: string) => (c: Ctx) => c.kit.part(stuff, ...pair(c.kit, ...blocks(c, key)));
export const components: GroupModule["components"] = {
  C_lamp_head: (c) => { const at = skin(c); return c.kit.part("lamp_clear", ...pair(c.kit, ...panels(c, at, "lamps.head"), ...headRounds(c, at).glasses)); },
  C_lamp_tail: both("lamps.tail", "lamp_red"), C_lamp_brake: both("lamps.brake", "lamp_red"), C_lamp_reverse: both("lamps.reverse", "lamp_clear"),
  C_lamp_beacon: (c) => { const [x, y, z, r, h, bevel] = c.arr("lamps.beacons") as unknown as [number, number, number, number, number, number]; return c.kit.part("lamp_amber", ...pair(c.kit, c.kit.translate(c.kit.cylinder(r, h, { segments: c.p("cab.corners"), bevel }), [x, y, z]))); },
  C_lamp_indicator_left: turn(true), C_lamp_indicator_right: turn(false),
};
