// The control room's ceiling, and the panes in the control room's south wall. Numbers: params/.
import type { GroupModule } from "../../../generator/assemble.ts";
import type { Mesh } from "../../../generator/kit.ts";

export const components: GroupModule["components"] = {
  C_ceiling_front: (c) => {
    const k = c.kit, [x0, y0, x1, y1] = c.arr("plan.room") as [number, number, number, number], [low, high] = c.arr("level.ceiling") as [number, number];
    return [k.part("room_wall", k.translate(k.box(x1 - x0, y1 - y0, high - low), [(x0 + x1) / 2, (y0 + y1) / 2, low]))];
  },
  C_glass_front: (c) => {
    const k = c.kit, y = c.arr("plan.room")[1]! - c.arr("plan.room_wall")[0]! / 2, all = c.arr("ways.glass"), panes: Mesh[] = [];
    for (let i = 0; i < all.length; i += 4) { const [x0, z0, x1, z1] = all.slice(i, i + 4) as [number, number, number, number]; panes.push(k.translate(k.box(x1 - x0, 0.02, z1 - z0), [(x0 + x1) / 2, y, z0])); }
    return [k.part("glazing", panes)];
  },
};
