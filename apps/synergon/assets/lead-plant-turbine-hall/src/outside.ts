// What stands on the hall's roof. Numbers: params/outside.toml.
import type { GroupModule } from "../../../generator/assemble.ts";

export const components: GroupModule["components"] = {
  C_vents: (c) => {
    const k = c.kit, [every, long, wide, high] = c.arr("face.vents") as [number, number, number, number], top = c.arr("level.roof")[1]!, half = c.arr("plan.outside")[2]!, n = Math.floor(2 * half / every);
    return k.part("louvre", Array.from({ length: n }, (_, i) => k.translate(k.box(long, wide, high, { bevel: 0.04 }), [(i + 0.5 - n / 2) * every, 0, top])));
  },
};
