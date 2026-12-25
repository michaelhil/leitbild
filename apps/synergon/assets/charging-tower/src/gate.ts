// The gate that closes the opening towards the ship: three leaves in guides, which slide up behind one another; the lamps that show charging; the eyes that find the socket.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import { block, blocks, spaced, wide } from "./lib/plain.ts";

/** One leaf, counted from the top: a ribbed sheet that closes its third of the opening and laps over the next. */
const leaf = (at: number) => (c: Ctx) => {
  const k = c.kit, [low, high] = c.arr("body.gate") as Vec2, count = c.p("gate.leaves"), pitch = (high - low) / count, [thick, rib, lap] = c.arr("gate.sheet") as Vec3, half = c.p("gate.half"), x = (c.arr("gate.planes") as number[])[at]!, a = high - (at + 1) * pitch, b = a + pitch + lap, n = c.p("gate.ribs"), last = at === count - 1, [sealed, marked] = c.arr("gate.foot") as Vec2;
  const foot = last ? a + sealed : a, face = spaced(foot, b, n * 2 + 1).map((z, i): Vec2 => [i % 2 ? x : x - rib, z]);
  const sheet = wide(k, [[x - thick, foot], ...face, [x - thick, b]], -half, half);
  return last ? [k.part("gate_grey", sheet), k.part("rubber_black", block(k, [x - thick, x, -half, half, a, a + sealed])), k.part("signal_yellow", block(k, [x, x + rib, -half, half, a + sealed, a + sealed + marked]))] : k.part("gate_grey", sheet);
};

export const components: GroupModule["components"] = {
  C_gate_upper: leaf(0), C_gate_middle: leaf(1), C_gate_lower: leaf(2),
  C_gate_guides(c) {
    const k = c.kit, [x0, x1, y0, y1] = c.arr("gate.guides") as number[], [low] = c.arr("body.gate") as Vec2, top = c.p("gate.top");
    return k.part("zinc_grey", ...[-1, 1].map((s) => block(k, [x0!, x1!, Math.min(s * y0!, s * y1!), Math.max(s * y0!, s * y1!), low, top])));
  },
  C_lamp_channels(c) { return c.kit.part("roof_dark", ...blocks(c, "lamps.channels")); },
  C_charging_lamps(c) { return c.kit.part("lamp_green", ...blocks(c, "lamps.strips")); },
  C_position_sensors(c) {
    const k = c.kit, [r, long, up] = c.arr("sensors.eye") as Vec3, n = c.p("gate.corners"), bodies = c.arr("sensors.bodies") as number[][];
    const eyes = bodies.map(([, b, y0, y1, z0]) => k.translate(k.rotate(k.cylinder(r, long, { segments: n }), [0, 1, 0], Math.PI / 2), [b!, (y0! + y1!) / 2, z0! + up]));
    return [k.part("machine_grey", ...blocks(c, "sensors.bodies")), k.part("lamp_clear", ...eyes)];
  },
};
