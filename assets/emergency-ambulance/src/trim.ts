// What is fitted to the outside: bumpers, lamps, mirrors, blue lights, wheels and the underbody.
import type { GroupModule } from "../../../generator/assemble.ts";
import { TAU } from "../../../generator/skin.ts";
import { bodySkin } from "./lib/body-skin.ts";
import { blueLights } from "./lib/trim-blue.ts";
import { face } from "./lib/trim-face.ts";
import { nose, of, tail } from "./lib/trim-fit.ts";
import { stern } from "./lib/trim-rear.ts";
import { flanks } from "./lib/trim-side.ts";
import { underside } from "./lib/trim-under.ts";
import { wheel } from "./lib/trim-wheel.ts";

export const components: GroupModule["components"] = {
  C_exterior_fittings(c) {
    const skin = bodySkin(c), { a } = of(c, "trim"); return c.kit.mergeParts([...face(c, nose(skin, a("nose_grid"))), ...stern(c, tail(skin, a("tail_grid"))), ...flanks(c, skin)]);
  },
  C_warning_lights(c) { const skin = bodySkin(c); return blueLights(c, skin, nose(skin, of(c, "trim").a("nose_grid"))); },
  C_running_gear(c) {
    const k = c.kit, skin = bodySkin(c), { n, a } = of(c, "wheel"), hub = n("hub_height"), one = wheel(c, hub);
    const wheels = [skin.axle, 0].flatMap((x, i) => k.mapParts(one, (m) => { const q = k.place(m, [x, a("track")[i]! / 2, hub], [-TAU / 4, TAU / 4, 0]); return k.merge(q, k.mirrorY(q)); }));
    return k.mergeParts([...wheels, ...underside(c, skin)]);
  },
};
