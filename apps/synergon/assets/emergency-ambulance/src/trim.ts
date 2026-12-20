// What is fitted to the outside: bumpers, lamps, mirrors, blue lights, wheels and the underbody. What lights up is a part of its own for each group of
// lamps that light together, so that one can be lit without the others.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Mesh, Part } from "../../../generator/kit.ts";
import { TAU } from "../../../generator/skin.ts";
import { bodySkin } from "./lib/body-skin.ts";
import { blueLights, type Group } from "./lib/trim-blue.ts";
import { face } from "./lib/trim-face.ts";
import { both, nose, of, tail } from "./lib/trim-fit.ts";
import { stern } from "./lib/trim-rear.ts";
import { flanks } from "./lib/trim-side.ts";
import { underside } from "./lib/trim-under.ts";
import { wheel } from "./lib/trim-wheel.ts";

const front = (c: Ctx) => face(c, nose(bodySkin(c), of(c, "trim").a("nose_grid"))), rear = (c: Ctx) => stern(c, tail(bodySkin(c), of(c, "trim").a("tail_grid"))), warning = (c: Ctx) => blueLights(c, bodySkin(c), nose(bodySkin(c), of(c, "trim").a("nose_grid")));
/** The mirror image, for the right, of what is drawn on the left. */
const right = (draw: (c: Ctx) => Part[]) => (c: Ctx) => c.kit.mapParts(draw(c), c.kit.mirrorY);
const blue = (group: Group) => (c: Ctx) => [c.kit.part("lamp_blue", ...warning(c).lit[group])], indicator = (c: Ctx) => [c.kit.part("lamp_clear", ...front(c).lit.indicator, ...rear(c).lit.indicator)], pair = (c: Ctx, material: string, m: Mesh[]) => [c.kit.part(material, both(c.kit, ...m))];
/** A wheel in its own frame, its axle along y and its outside away from the vehicle. */
const rolling = (c: Ctx) => c.kit.mapParts(wheel(c), (m) => c.kit.place(m, [0, 0, 0], [-TAU / 4, TAU / 4, 0]));

export const components: GroupModule["components"] = {
  C_exterior_fittings: (c) => c.kit.mergeParts([...front(c).parts, ...rear(c).parts, ...flanks(c, bodySkin(c))]),
  C_lamp_head: (c) => pair(c, "lamp_clear", front(c).lit.head), C_lamp_brake: (c) => [c.kit.part("lamp_red", both(c.kit, ...rear(c).lit.brake), ...rear(c).lit.high)], C_lamp_tail: (c) => pair(c, "lamp_red", rear(c).lit.tail), C_lamp_reverse: (c) => pair(c, "lamp_clear", rear(c).lit.reverse),
  C_lamp_indicator_left: indicator, C_lamp_indicator_right: right(indicator),
  C_warning_lights: (c) => warning(c).housings,
  C_blue_front_left: blue("front"), C_blue_front_right: right(blue("front")), C_blue_grille_left: blue("grille"), C_blue_grille_right: right(blue("grille")),
  C_blue_wing_left: blue("wing"), C_blue_wing_right: right(blue("wing")), C_blue_rear_left: blue("rear"), C_blue_rear_right: right(blue("rear")),
  C_running_gear: (c) => c.kit.mergeParts(underside(c, bodySkin(c))),
  C_wheel_front_left: rolling, C_wheel_front_right: right(rolling), C_wheel_rear_left: rolling, C_wheel_rear_right: right(rolling),
};
