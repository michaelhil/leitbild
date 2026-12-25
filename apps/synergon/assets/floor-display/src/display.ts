// Freestanding display, group "display": a flat set on a column that stands on a base plate. Frame: Z up, the floor at z = 0, the
// screen faces -X; the origin is on the floor at the centre of the column.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import { about, base, bolts, column, head, housing, mark, ribs } from "../../../generator/flat-panel.ts";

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
  // The lit area with abstract process content (generator/textures.ts).
  S_screen(c) {
    const p = size(c), rim = p("border");
    return c.kit.part("screen_process", c.kit.sheet(p("width") - 2 * rim, p("height") - 2 * rim));
  },
  // Floor stand: a base plate on four feet, a column with a channel for the cords down its rear (open at its foot, where the cords
  // leave), and the head that holds the set: a plate bolted to the set's rear.
  C_mount(c) {
    const k = c.kit, p = size(c), sides = p("round_sides"), rise = p("base_height"), [hw, hh, ht] = c.arr("display.head") as number[], near = p("post_depth") / 2, far = p("standoff") - p("thickness") / 2;
    const plate = base(p("base_depth"), p("base_width"), rise, p("base_corner"), p("base_chamfer"), c.arr("display.foot"), sides);
    const post = column(p("post_depth"), p("post_width"), p("centre") + hh! / 2 - rise, p("post_corner"), p("bevel"), c.arr("display.channel"), c.p("ports.height") * 2);
    const [apart, radius, proud] = c.arr("display.head_bolts") as number[], heads = [[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([a, b]): [number, number] => [(a! * apart!) / 2, p("centre") + (b! * apart!) / 2]);
    const carrier = k.merge(head(p("centre"), near, far, [hw!, hh!, ht!], p("head_neck"), p("bevel") / 2), bolts(heads, -(far - ht!), radius!, proud!, sides));
    return [k.part("stand_graphite", plate.plate, k.translate(post.cover, [0, 0, rise])), k.part("stand_silver", k.translate(post.post, [0, 0, rise]), carrier), k.part("rubber_black", plate.feet)];
  },
};
