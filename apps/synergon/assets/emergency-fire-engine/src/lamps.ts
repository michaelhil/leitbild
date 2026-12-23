// Every group of lamps that lights by itself is a part of its own.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Mesh } from "../../../generator/kit.ts";
import type { Vec2, Vec3 } from "../../../shared/math.ts";
import { panels, skin } from "../../tipper-truck/src/lib/cab-skin.ts";
import { block, blocks, pair, sixes } from "./lib/plain.ts";

const one = (left: boolean, k: Ctx["kit"], ...m: Mesh[]) => left ? m : m.map((x) => k.mirrorY(x));
const blue = (left: boolean) => (c: Ctx) => { const r = c.p("lamps.round"); return c.kit.part("lamp_blue", ...one(left, c.kit, ...sixes(c, "lamps.blue").map((s) => block(c.kit, s, Math.min(r, (s[1] - s[0]) / 4))), ...panels(c, skin(c), "lamps.blue_front"))); };
const turn = (left: boolean) => (c: Ctx) => c.kit.part("lamp_amber", ...one(left, c.kit, ...panels(c, skin(c), "lamps.turn_front"), ...blocks(c, "lamps.turn_rear")));
const rear = (key: string, stuff: string) => (c: Ctx) => c.kit.part(stuff, ...pair(c.kit, ...blocks(c, key)));
export const components: GroupModule["components"] = {
  C_lamp_head(c) {
    const k = c.kit, at = skin(c), [a, b] = c.arr("lamps.head_out") as Vec2, rounds = (c.arr("lamps.head_rounds") as unknown as Vec3[]).map(([v, z, r]) => { const p = at(v, z, a), q = at(v, z, 1); return k.translate(k.rotate(k.rotate(k.cylinder(r, b - a, { segments: c.p("cab.corners") }), [0, 1, 0], Math.PI / 2), [0, 0, 1], Math.atan2(q[1] - p[1], q[0] - p[0])), p); });
    return k.part("lamp_clear", ...pair(k, ...panels(c, at, "lamps.head"), ...rounds));
  },
  C_lamp_tail: rear("lamps.tail", "lamp_red"), C_lamp_brake: rear("lamps.brake", "lamp_red"), C_lamp_reverse: rear("lamps.reverse", "lamp_clear"),
  C_lamp_indicator_left: turn(true), C_lamp_indicator_right: turn(false), C_blue_left: blue(true), C_blue_right: blue(false),
};
