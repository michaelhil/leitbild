// The five navigation lamps, each its lens alone, so that a page can light it by its word.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import { hullOf, mastOf } from "./lib/boat.ts";
import { hull } from "./lib/hull.ts";

const lens = (c: Ctx, material: string, at: Vec3) => { const k = c.kit, [r, h] = c.arr("lamps.lens") as Vec2; return k.part(material, k.translate(k.cylinder(r, h, { segments: 10, bevel: r / 5 }), [at[0], at[1], at[2] - h / 2])); };
/** A sidelight on the bow rail: +1 port, -1 starboard. */
function side(c: Ctx, sign: number): Vec3 {
  const s = hull(hullOf(c)), [share, out, below] = c.arr("lamps.side") as Vec3, x = (share * c.p("hull.length")) / 2, y = Math.max(0, s.breadth(x) - c.p("rails.inset")), [high] = c.arr("rails.height") as Vec2;
  return [x, sign * (y + out), s.deck(x, y) + high - below];
}

export const components: GroupModule["components"] = {
  C_lamp_port: (c) => lens(c, "lamp_red", side(c, 1)),
  C_lamp_starboard: (c) => lens(c, "lamp_green", side(c, -1)),
  C_lamp_stern: (c) => {
    const s = hull(hullOf(c)), rail = c.arr("rails.stern") as number[], x = (rail[2]! * c.p("hull.length")) / 2, y = rail[3]!, [high] = c.arr("rails.height") as Vec2, [r] = c.arr("lamps.lens") as Vec2;
    return lens(c, "lamp_clear", [x - 2 * r, y, s.deck(x, y) + high - c.p("lamps.stern")]);
  },
  C_lamp_mast: (c) => { const m = mastOf(c), [high, ahead] = c.arr("lamps.mast") as Vec2; return lens(c, "lamp_clear", m.at(m.along(high), -ahead, 0)); },
  C_lamp_anchor: (c) => { const m = mastOf(c), [a] = c.arr("mast.section") as Vec2, [, share] = c.arr("mast.taper") as Vec2, [, h] = c.arr("lamps.lens") as Vec2; return lens(c, "lamp_clear", m.at(m.length - h / 2, a * (1 - share), 0)); },
};
