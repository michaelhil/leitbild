// The cab with its glass and door, and what is in it: seat, levers, switch, steering wheel, pedals, screens; the mirrors outside.
// Its skin is one surface (lib/cab-shell.ts) from which body, posts, lining and glass are cut; nothing here has a size of its own.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Vec3 } from "../../../shared/math.ts";
import { both } from "./lib/plain.ts";
import { DARK, GLASS, PALE, shell } from "./lib/cab-shell.ts";
import { beacon, dark, floor, glass, lamps, lining, post, rails, roof, seams, stalk, wiper } from "./lib/cab-body.ts";
import { belt, consoles, dash, lever, seat, switches } from "./lib/cab-inside.ts";
import { arm, door, knuckles, mirror, pedal, pedalFoot, screen, wheel } from "./lib/cab-fittings.ts";

export const components: GroupModule["components"] = {
  C_cab(c) {
    const k = c.kit, s = shell(c), board = dash(c, s), panel = switches(c, s), side = consoles(c), lamp = lamps(c);
    return [k.part(DARK, ...dark(c, s), ...floor(c, s), ...seams(c, s), ...knuckles(c, s), ...lamp.box, stalk(c), ...wiper(c, s), ...board.black, ...panel.black, ...side.black), k.part("body_yellow", ...roof(c)), k.part("rail_orange", ...rails(c, s), beacon(c), ...belt(c)),
      k.part(PALE, ...lining(c, s), ...board.shell, ...panel.grey, ...side.pale, ...lamp.dots)];
  },
  C_cab_glass: (c) => c.kit.part(GLASS, ...glass(c, shell(c))),
  C_cab_door: (c) => door(c, shell(c)),
  C_operator_seat: (c) => c.kit.part(DARK, ...seat(c)),
  C_loader_lever: (c) => c.kit.part(DARK, ...lever(c, "lever.size")), C_steering_lever: (c) => c.kit.part(DARK, ...lever(c, "lever.small")),
  C_direction_switch(c) { const [l, w, h] = c.arr("switch.size") as Vec3; return c.kit.part("rail_orange", c.kit.translate(c.kit.box(l, w, h, { bevel: h / 4 }), [0, 0, -h / 2])); },
  C_steering_wheel: (c) => c.kit.part(DARK, ...wheel(c)),
  C_pedals: (c) => c.kit.part(DARK, ...pedalFoot(c)),
  C_pedal_brake_left: pedal, C_pedal_brake_right: pedal, C_pedal_throttle: pedal,
  C_screens(c) { const [, a, z] = c.arr("screen.arm") as number[], p = post(c, shell(c), a!, z!); return c.kit.part("screen_dark", ...screen(c, "screen.main"), ...arm(c, p.at, p.out)); },
  C_screen_small: (c) => c.kit.part("screen_dark", ...screen(c, "screen.small")),
  C_mirrors(c) { const m = mirror(c, shell(c)); return [c.kit.part(DARK, ...both(c, ...m.black)), c.kit.part("rod_bright", ...both(c, ...m.glass))]; },
};
