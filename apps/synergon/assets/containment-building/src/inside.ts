// The polar crane: two girders that turn on a ring under the dome, a trolley, a hook. Sizes are in params/inside.toml.
import type { GroupModule } from "../../../generator/assemble.ts";
import { crate } from "../../../generator/outline.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";

export const components: GroupModule["components"] = {
  C_crane(c) {
    const k = c.kit, [long, wide, high] = c.arr("crane.girder") as Vec3, rail = c.p("crane.rail"), y = c.p("crane.apart") / 2, [fw, fh] = c.arr("crane.foot") as Vec2, across = Math.sqrt((long / 2) ** 2 - y ** 2);
    return [k.part("crane_yellow", ...[-y, y].map((v) => crate(k, [0, v, rail + fh], [2 * across, wide, high])), ...[-1, 1].map((s) => crate(k, [s * (across - fw / 2), 0, rail], [fw, 2 * y + wide, fh])))];
  },
  C_trolley(c) {
    const k = c.kit, [long, high, x] = c.arr("crane.trolley") as Vec3, on = c.p("crane.rail") + c.arr("crane.foot")[1]! + c.arr("crane.girder")[2]!, y = c.p("crane.apart"), [down, size, rope] = c.arr("crane.hook") as Vec3, low = c.p("crane.rail") - down;
    return [k.part("machine_dark", crate(k, [x, 0, on], [long, y, high]), crate(k, [x, 0, low], [size, size, size])), k.part("steel_line", ...[-1, 1].flatMap((a) => [-1, 1].map((b) => k.tubePath([[x + a * size / 3, b * size / 3, low + size], [x + a * size / 3, b * size / 3, on]], rope, { segments: 5 }))))];
  },
};
