// Gate and drop flap of an end, each in its joint's frame; both ends are the same drawing, the second turned half round by its subtree.
// The gate: a rounded beam across on two arms, drawn lowered; each arm turns on a boss that a post on the car deck carries (the post is the
// hull's). The flap: drawn up, a wall at the car deck's end, its inboard face on the hinge's line, so that lowered it goes on level with the deck; its
// lower edge is broken to clear the deck's end, it thins to its tip and carries its locking hook on the side that comes to lie down.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Vec2 } from "./lib/form.ts";
import { alongY, block, sides, type Vec3 } from "./lib/plain.ts";

const gate = (c: Ctx) => {
  const k = c.kit, [out, up, bar] = c.arr("gate.arm") as Vec3, [thick, wide, high] = c.arr("gate.beam") as Vec3, [round, corner] = c.arr("gate.round") as Vec2, [d0, d1] = c.arr("gate.deep") as Vec2, [boss, proud, n] = c.arr("gate.boss") as Vec3, y = wide / 2 - bar;
  const beam = k.translate(alongY(k, k.extrude(k.roundedRectOutline(thick, high, round, corner), wide)), [out, -wide / 2, up]);
  const arm = k.loft([[0, 0, d0], [out, up, d1]].map(([x, z, deep]) => [[x!, y - bar / 2, z! - deep! / 2], [x!, y + bar / 2, z! - deep! / 2], [x!, y + bar / 2, z! + deep! / 2], [x!, y - bar / 2, z! + deep! / 2]] as Vec3[]));
  return k.part("hull_white", beam, ...sides(k, arm, k.translate(alongY(k, k.cylinder(boss, bar + proud, { segments: n })), [0, y - bar / 2, 0])));
};
const flap = (c: Ctx) => {
  const k = c.kit, [thick, wide, long] = c.arr("flap.size") as Vec3, tip = c.p("flap.tip"), [at, size] = c.arr("flap.hook") as Vec2;
  const plate = k.loft([-wide / 2, wide / 2].map((y) => [[0, y, 0], [thick, y, thick], [tip, y, long], [0, y, long]] as Vec3[]));
  return k.part("steel_dark", plate, block(k, [tip / 2, size, -size / 2, size / 2, at - size / 2, at + size / 2]));
};
export const components: GroupModule["components"] = { C_gate_1: gate, C_gate_2: gate, C_flap_1: flap, C_flap_2: flap };
