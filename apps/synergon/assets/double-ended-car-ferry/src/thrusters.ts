// A thruster: a pod with a foil-shaped leg that steers like a rudder, a round plate that covers the hull's opening from below, and the round
// stem that passes it; and the propeller on the pod's +X end, a hub with a rounded cap and blades that are wide in the middle and twisted.
// Both are drawn in their joints' frames: the thruster about the leg's axis at the propeller's height, the propeller about its shaft.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Vec2 } from "./lib/form.ts";
import { alongX, block, post } from "./lib/plain.ts";

const thruster = (c: Ctx) => {
  const k = c.kit, [stem, up] = c.arr("thruster.leg") as Vec2, [long, round] = c.arr("thruster.pod") as Vec2, n = c.p("thruster.sides"), [high, low, thick, top] = c.arr("thruster.foil") as number[];
  const [wide, plate] = c.arr("thruster.plate") as Vec2, [f0, f1, deep, fin] = c.arr("thruster.fin") as number[], shape = c.arr("thruster.shape") as unknown as Vec2[];
  const pod = alongX(k, k.revolve([[0, -long / 2], ...shape.map(([t, r]): Vec2 => [r * round, (t - 1 / 2) * long]), [0, long / 2]], { segments: n }));
  const leg = k.loft([[low!, 0], [high!, top!]].map(([chord, z]) => k.ring(k.ellipseOutline(chord! / 2, thick! / 2, n), [0, 0, z!])));
  return k.part("steel_dark", pod, leg, post(k, wide, top!, top! + plate, n), post(k, stem, top!, up, n), block(k, [f0!, f1!, -fin! / 2, fin! / 2, -round - deep!, 0]));
};
const propeller = (c: Ctx) => {
  const k = c.kit, [r, long] = c.arr("propeller.hub") as Vec2, tip = c.p("propeller.across") / 2, count = c.p("propeller.blades"), n = c.p("thruster.sides"), share = c.p("propeller.thick"), points = c.p("propeller.points");
  const hub = alongX(k, k.revolve([[0, 0], [r, 0], ...(c.arr("propeller.cap") as unknown as Vec2[]).map(([t, s]): Vec2 => [s * r, t * long]), [0, long]], { segments: n }));
  // a blade stands on the hub along Z; each section is turned about Z by its angle to the disc
  const angles = c.arr("propeller.angles") as number[], blade = k.translate(k.loft((c.arr("propeller.sections") as unknown as Vec2[]).map(([at, wide], i) => k.ring(k.ellipseOutline(wide * share / 2, wide / 2, points), [0, 0, at * tip], { rpy: [0, 0, angles[i]!] }))), [long / 2, 0, 0]);
  return k.part("bronze", hub, ...Array.from({ length: count }, (_, q) => k.rotate(blade, [1, 0, 0], q * 2 * Math.PI / count)));
};
export const components: GroupModule["components"] = { C_thruster_1: thruster, C_thruster_2: thruster, C_propeller_1: propeller, C_propeller_2: propeller };
