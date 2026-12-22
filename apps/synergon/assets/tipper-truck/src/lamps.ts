// Every group of lamps that lights by itself is a part of its own.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Vec3 } from "../../../generator/math.ts";
import { panels, skin } from "./lib/cab-skin.ts";
import { blocks, pair } from "./lib/plain.ts";

const turn = (left: boolean) => (c: Ctx) => { const k = c.kit, all = [...panels(c, skin(c), "lamps.turn_front"), ...blocks(c, "lamps.turn_side")]; return k.part("lamp_amber", ...left ? all : all.map((m) => k.mirrorY(m))); };
export const components: GroupModule["components"] = {
  C_lamp_head(c) {
    const k = c.kit, at = skin(c), out = c.p("lamps.head_out");
    const rounds = (c.arr("lamps.head_rounds") as unknown as Vec3[]).map(([v, z, r]) => { const p = at(v, z, 0), q = at(v, z, 1), l = k.cylinder(r, out, { segments: c.p("cab.corners") }); return k.translate(k.rotate(k.rotate(l, [0, 1, 0], Math.PI / 2), [0, 0, 1], Math.atan2(q[1] - p[1], q[0] - p[0])), at(v, z, out)); });
    return k.part("lamp_clear", ...pair(k, ...panels(c, at, "lamps.head"), ...rounds));
  },
  C_lamp_brake: (c) => c.kit.part("lamp_red", ...pair(c.kit, ...blocks(c, "lamps.brake"))),
  C_lamp_reverse: (c) => c.kit.part("lamp_clear", ...pair(c.kit, ...blocks(c, "lamps.reverse"))),
  C_lamp_indicator_left: turn(true), C_lamp_indicator_right: turn(false),
};
