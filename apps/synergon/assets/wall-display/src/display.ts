// Wall display, group "display": a flat set on a flat wall bracket. Frame: Z up, the floor at z = 0, the wall at x = 0, the screen
// faces -X; the origin is on the floor under the middle of the bracket, on the wall's face.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import { about, housing, mark, ribs, wallBracket } from "../../../generator/flat-panel.ts";

const size = (c: Ctx) => (key: string) => c.p("display." + key);

export const components: GroupModule["components"] = {
  // Housing (the node is the set's middle): the bezel round the lit area with a small plain plate in its lower border, and the rear
  // shell with its bulge and vent ribs.
  C_panel(c) {
    const k = c.kit, p = size(c), t = p("thickness"), [inset, slope, round] = c.arr("display.bulge") as number[], [margin, band] = c.arr("display.vent") as number[];
    const sizes = { corner: p("corner"), bevel: p("bevel"), border: p("border"), lip: p("lip"), front: p("bezel_depth"), edge: p("edge"), bulge: [inset!, slope!, round!] as [number, number, number] }, set = housing(p("width"), p("height"), t, sizes);
    const upper = p("height") / 2 - inset! - slope! - margin!, across = p("width") - 2 * (inset! + slope! + round!);
    return [k.part("bezel_dark", set.bezel), k.part("shell_grey", set.shell, mark(p("height"), t, sizes, c.arr("display.mark")), ribs(about(0, upper - band! / 2, across, band!), p("vent_ribs"), p("vent_share"), t / 2, p("vent_proud")))];
  },
  // The lit area with an abstract site overview (generator/textures.ts).
  S_screen(c) {
    const p = size(c), rim = p("border");
    return c.kit.part("screen_overview", c.kit.sheet(p("width") - 2 * rim, p("height") - 2 * rim));
  },
  // Wall bracket: a plate on the wall with two rails, and two upright arms on the set's rear that hang on the rails.
  C_mount(c) {
    const p = size(c);
    return c.kit.part("bracket_steel", wallBracket(p("centre"), p("standoff") - p("thickness") / 2, [p("plate_width"), p("plate_height"), p("plate_thickness")], c.arr("display.rail"), c.arr("display.arm"), p("bevel") / 2));
  },
};
