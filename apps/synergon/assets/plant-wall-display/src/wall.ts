// One picture of the overview wall: the frame that carries it, the display, and the panels that close the wall below it. Sizes are in params/wall.toml.
import type { GroupModule } from "../../../generator/assemble.ts";
import { doors, evenly } from "../../../generator/control-room.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";

export const components: GroupModule["components"] = {
  /** Posts and rails, and a dark plate behind the gap between the picture and the panels below it. */
  C_mount(c) {
    const k = c.kit, [w, h] = c.arr("wall.size") as Vec2, low = c.p("wall.low"), n = c.p("mount.posts"), [d, wide] = c.arr("mount.post") as Vec2, back = c.p("wall.deep") - c.p("wall.thick"), top = low + h - c.p("mount.over"), rail = k.box(back - d, w - wide, wide), dark = c.arr("cladding.size")[0]!, high = c.p("mount.plate"), front = c.p("wall.deep") - c.p("cladding.back") - dark, stay = k.box(front - d, w - wide, wide);
    return k.part("frame_dark", ...evenly(n, (w - wide) / (n - 1)).map((y) => k.translate(k.box(d, wide, top), [-d / 2, y, 0])), ...[low + wide, top - 2 * wide].map((z) => k.translate(rail, [-(d + back) / 2, 0, z])), ...(c.arr("mount.stays") as Vec2).map((z) => k.translate(stay, [-(d + front) / 2, 0, z])), k.translate(k.box(dark, w, high), [-back + dark / 2, 0, low - high]));
  },
  C_cladding(c) {
    const k = c.kit, [w] = c.arr("wall.size") as Vec2, x = c.p("cladding.back") - c.p("wall.deep"), [thick, gap, bevel] = c.arr("cladding.size") as Vec3, [foot, in_] = c.arr("cladding.foot") as Vec2, top = c.p("wall.low") - c.arr("wall.rim")[1]! - c.p("cladding.gap");
    return [k.part("cladding", ...doors(k, c.p("cladding.panels"), [-w / 2, w / 2], [foot, top], x, 1, { thick, gap, bevel })), k.part("plinth_dark", k.translate(k.box(thick, w, foot), [x + in_ + thick / 2, 0, 0]))];
  },
  C_panel(c) {
    const k = c.kit, [w, h] = c.arr("wall.size") as Vec2, [side, rim] = c.arr("wall.rim") as Vec2, deep = c.p("wall.thick");
    return k.part("frame_dark", k.translate(k.box(deep, w - side, h + 2 * rim, { bevel: c.p("wall.bevel") }), [deep / 2, 0, -h / 2 - rim]));
  },
  S_screen: (c) => { const [w, h] = c.arr("wall.size") as Vec2; return c.kit.part("screen_dark", c.kit.sheet(w, h)); },
};
