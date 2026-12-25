// What is no part of the barrier: the concrete block it stands on, with the cable duct that comes up inside the box.
import type { GroupModule } from "../../../generator/assemble.ts";
import { block } from "./lib/shapes.ts";

export const components: GroupModule["components"] = {
  C_foundation(c) {
    const k = c.kit, [x0, x1, y0, y1, deep] = c.arr("foundation.block") as [number, number, number, number, number], [across, x, y, up, down] = c.arr("foundation.duct") as [number, number, number, number, number], top = -c.p("arm.height");
    return [k.part("concrete", block(k, [x0, x1, y0, y1, top - deep, top], deep / 60)), k.part("duct_grey", k.translate(k.tube(across / 2, across / 2 - across / 10, up, { segments: c.p("round.small") }), [x, y, top]))];
  },
};
