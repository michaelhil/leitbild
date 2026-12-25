// What stands on the outside of the house. Numbers: params/.
import type { GroupModule } from "../../../generator/assemble.ts";

export const components: GroupModule["components"] = {
  C_canopy_front: (c) => {
    const k = c.kit, [wide, deep, thick] = c.arr("face.canopy") as [number, number, number], y = c.arr("plan.outside")[1]!, z = c.arr("face.entrance")[2]!;
    return [k.part("steel", k.translate(k.box(wide, deep, thick, { bevel: 0.03 }), [0, y - deep / 2, z]), [-1, 1].map((s) => k.translate(k.cylinder(0.09, z, { segments: 16 }), [s * (wide / 2 - 0.6), y - deep + 0.4, 0])))];
  },
  C_plant: (c) => {
    const k = c.kit, [x0, y0, x1, y1, h] = c.arr("face.plant") as [number, number, number, number, number], top = c.arr("level.roof")[1]!;
    return [k.part("louvre", k.translate(k.box(x1 - x0, y1 - y0, h, { bevel: 0.04 }), [(x0 + x1) / 2, (y0 + y1) / 2, top]))];
  },
};
