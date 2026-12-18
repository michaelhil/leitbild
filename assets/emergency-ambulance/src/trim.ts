// What is fitted to the outside: bumpers, lamps, mirrors, blue lights, wheels and the underbody.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import { TAU } from "../../../generator/skin.ts";
import { bodySkin } from "./lib/body-skin.ts";
import { blueLights } from "./lib/trim-blue.ts";
import { face } from "./lib/trim-face.ts";
import { nose, of, tail } from "./lib/trim-fit.ts";
import { stern } from "./lib/trim-rear.ts";
import { flanks } from "./lib/trim-side.ts";
import { underside } from "./lib/trim-under.ts";
import { wheel } from "./lib/trim-wheel.ts";

/** A wheel in its own frame, its axle along y and its outside away from the vehicle: 1 for the left side, -1 for the right, its mirror image. */
const on = (side: 1 | -1) => (c: Ctx) => c.kit.mapParts(wheel(c), (m) => { const left = c.kit.place(m, [0, 0, 0], [-TAU / 4, TAU / 4, 0]); return side > 0 ? left : c.kit.mirrorY(left); });

export const components: GroupModule["components"] = {
  C_exterior_fittings(c) {
    const skin = bodySkin(c), { a } = of(c, "trim"); return c.kit.mergeParts([...face(c, nose(skin, a("nose_grid"))), ...stern(c, tail(skin, a("tail_grid"))), ...flanks(c, skin)]);
  },
  C_warning_lights(c) { const skin = bodySkin(c); return blueLights(c, skin, nose(skin, of(c, "trim").a("nose_grid"))); },
  C_running_gear: (c) => c.kit.mergeParts(underside(c, bodySkin(c))),
  C_wheel_front_left: on(1), C_wheel_front_right: on(-1), C_wheel_rear_left: on(1), C_wheel_rear_right: on(-1),
};
