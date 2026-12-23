// What is no part of the valve and is drawn to understand it: gas and oil as colours on the wall of the cylinder, the steam as beads, the two lamps of the control
// room, the pointer of the gauge.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import { aim, ringOf } from "../../../generator/skin.ts";
import { BIG, HAND, SMALL, X, Y } from "./lib/shapes.ts";
import { look } from "./valve.ts";

/** The upper lamp says open, the lower one shut. */
const lamp = (at: 1 | 2) => (c: Ctx) => {
  const k = c.kit, place = c.arr("lamps.place"), [d, wall, y0, y1] = c.arr("lamps.can") as [number, number, number, number], on: Vec3 = [place[0]!, y0, place[at]!];
  return [k.part("lamp_face", aim(k, k.translate(k.cylinder(d / 2 - wall, wall / 2, { segments: HAND }), [0, 0, wall / 2]), on, Y)), k.part("box_paint", aim(k, ringOf(k, d / 2 - wall, d / 2, 0, y1 - y0, HAND), on, Y))];
};
const light = (at: 1 | 2, colour: string) => (c: Ctx) => { const k = c.kit, place = c.arr("lamps.place"), [d, thick, y] = c.arr("lamps.light") as Vec3; return k.part(colour, aim(k, k.cylinder(d / 2, thick, { segments: HAND }), [place[0]!, y, place[at]!], Y)); };

export const components: GroupModule["components"] = {
  // The oil's colour lies on the wall all the way up to where the piston can go, the gas's above that. A second sheet of the gas's colour goes down with the
  // piston, before the oil's: so there is always gas above it and oil below.
  C_colours(c) {
    const k = c.kit, [t, off] = c.arr("colours.sheet") as Vec2, r = c.p("cylinder.bore") / 2 - off, high = c.arr("piston.head")[2]! + c.p("gate.stroke");
    return [k.part("oil", ringOf(k, r - t, r, c.arr("cylinder.head")[0]! + off, high, BIG)), k.part("gas", ringOf(k, r - t, r, high, c.arr("cylinder.wall")[2]! - off, BIG))];
  },
  C_gas_above(c) {
    const k = c.kit, [t, off] = c.arr("colours.sheet") as Vec2, r = c.arr("piston.head")[0]! / 2, z = c.arr("piston.head")[2]! + off, long = c.arr("cylinder.wall")[2]! - z - c.p("gate.stroke") - off * 2;
    return k.part("gas", ringOf(k, r - t, r, z, z + long, BIG));
  },
  C_steam(c) {
    const k = c.kit, step = c.p("beads.apart"), one = k.sphere(c.p("beads.size") / 2, { segments: SMALL / 2 }), [x0, z0] = c.arr("beads.low") as Vec2, at: Vec3[] = Array.from({ length: c.p("beads.low_count") }, (_, i): Vec3 => [x0 + i * step, 0, z0]);
    for (const z of c.arr("beads.rows")) for (const from of c.arr("beads.before")) for (let i = 0; i < c.p("beads.row_count"); i++) at.push([from + i * step, 0, z]);
    return k.part("steam", ...at.map((p) => k.translate(one, p)));
  },
  C_lamp_open: lamp(1), C_lamp_shut: lamp(2), C_light_open: light(1, "light_red"), C_light_shut: light(2, "light_green"),
  /** Drawn at the middle of the dial, pointing to nothing. */
  C_pointer(c) {
    const k = c.kit, [long, root, back, thick, y] = c.arr("dial.pointer") as [number, number, number, number, number], a = c.p("dial.zero"), at = (u: number, v: number): Vec2 => [u * Math.cos(a) - v * Math.sin(a), u * Math.sin(a) + v * Math.cos(a)];
    return k.part("dial_dark", k.translate(k.rotate(k.extrude([at(-back, -root / 2), at(long, 0), at(-back, root / 2)], thick), X, Math.PI / 2), [0, y, 0]));
  },
};
