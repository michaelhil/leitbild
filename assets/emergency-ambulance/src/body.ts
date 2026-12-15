// The vehicle's body: shell with the frames of its openings, glass, shut lines, the stripe. Doors that are drawn open are the group doors',
// bumpers, lamps, mirrors and what is under the body the group trim's; both lay their parts on the same skin (lib/body-skin.ts).
import type { GroupModule } from "../../../generator/assemble.ts";
import { cabHole, glass, screen } from "./lib/body-glass.ts";
import { fields, fittings, ribs, seams, stripe } from "./lib/body-lines.ts";
import { bodyShell, rearFrame, sideFrame } from "./lib/body-shell.ts";
import { bodySkin } from "./lib/body-skin.ts";
import { fixedHinges } from "./lib/doors-hinge.ts";

export const components: GroupModule["components"] = {
  C_body(c) {
    const k = c.kit, skin = bodySkin(c), shell = bodyShell(c, skin, screen(c, skin), cabHole(c)), windows = glass(c, skin), squares = stripe(c, skin);
    return [
      k.part("paint_yellow", shell.mesh, rearFrame(c, skin, shell), sideFrame(c, skin), fields(c, skin), ribs(c, skin), fixedHinges(c, skin)),
      k.part("glass_clear", windows.clear), k.part("trim_dark", windows.rim, seams(c, skin), fittings(c, skin)),
      k.part("marking_green", squares.green), k.part("marking_white", squares.white),
    ];
  },
};
