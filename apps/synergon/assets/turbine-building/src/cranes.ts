// The two bridge cranes on their common rails: two girders, a beam with wheels at each end, a trolley, a hook. Sizes are in params/cranes.toml.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import { block } from "../../../generator/hall.ts";
import type { Part } from "../../../generator/kit.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";

const crane = (name: "large" | "small", trolleyAt: 0 | 1) => (c: Ctx): Part[] => {
  const k = c.kit, x = c.p(`crane.${name}_at`), [high, wide, apart] = c.arr(`crane.${name}`) as Vec3, half = c.p("crane.span") / 2, rail = c.p("rail.top"), [fh, fw, lift] = c.arr("crane.foot") as Vec3, [th, tw] = c.arr("crane.trolley") as Vec2, y = c.arr("crane.trolley_at")[trolleyAt]!, [down, size, rope] = c.arr("crane.hook") as Vec3;
  const foot = rail + lift, on = foot + fh, girders = [-apart / 2, apart / 2].map((d) => block(k, [x + d - wide / 2, -half - fw / 2, on], [x + d + wide / 2, half + fw / 2, on + high]));
  const feet = [-half, half].map((v) => block(k, [x - apart / 2 - wide, v - fw / 2, foot], [x + apart / 2 + wide, v + fw / 2, on]));
  const wheel = k.translate(k.rotate(k.cylinder(lift, fw / 3, { segments: 12 }), [1, 0, 0], Math.PI / 2), [0, fw / 6, rail + lift]), wheels = [-half, half].flatMap((v) => [-1, -1 / 2, 1 / 2, 1].map((s) => k.translate(wheel, [x + s * (apart / 2 + wide / 2), v, 0])));
  const trolley = block(k, [x - apart / 2 - wide / 2, y - tw / 2, on + high], [x + apart / 2 + wide / 2, y + tw / 2, on + high + th]), low = rail - down;
  const ropes = [-1, 1].flatMap((a) => [-1, 1].map((b) => k.tubePath([[x + a * size / 3, y + b * size / 3, low + size], [x + a * size / 3, y + b * size / 3, on + high]], rope, { segments: 5 })));
  return [k.part("crane_paint", ...girders, ...feet), k.part("machine_dark", ...wheels, trolley, block(k, [x - size / 2, y - size / 2, low], [x + size / 2, y + size / 2, low + size])), k.part("rope", ...ropes)];
};
export const components: GroupModule["components"] = { C_crane_large: crane("large", 0), C_crane_small: crane("small", 1) };
