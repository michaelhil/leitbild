// The driver's cab on its bracket. The cab itself is the one all three cranes share.
import type { GroupModule } from "../../../generator/assemble.ts";
import type { Vec2 } from "../../../generator/math.ts";
import { cabin } from "../../quay-gantry-crane/src/lib/cab.ts";
import { slab } from "../../quay-gantry-crane/src/lib/steel.ts";

export const components: GroupModule["components"] = {
  C_operator_cab: (c) => {
    const { kit: k } = c, { light, glass, dark } = cabin(c), [x0, x1, y0, y1, z0, z1] = c.arr("cab.bracket") as number[];
    return [k.part("cab_light", ...light), k.part("glass_clear", ...glass), k.part("steel_pale", slab(k, [x0!, x1!], [y0!, y1!] as Vec2, [z0!, z1!])), ...(dark.length ? [k.part("house_dark", ...dark)] : [])];
  },
};
