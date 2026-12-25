// The low console: cabinet and worktop, the housing for cables with the screens' arms, four screens, and what lies on the desk. Sizes are in params/console.toml.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import { doors, evenly, housing } from "../../../generator/control-room.ts";
import { softBox } from "../../../generator/panels.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";

/** Where the four screens stand, as the spec places them: x, y, turned by. */
function places(c: Ctx): Vec3[] {
  const [x] = c.arr("screen.at") as Vec2, [w] = c.arr("screen.size") as Vec2, wide = w + 2 * c.p("screen.side"), gap = c.p("screen.apart"), turn = c.p("screen.turn");
  const inner = (gap + wide) / 2, outer = gap / 2 + c.p("screen.open") + wide * (1 + Math.cos(turn) / 2), near = x - wide / 2 * Math.sin(turn);
  return [[near, outer, turn], [x, inner, 0], [x, -inner, 0], [near, -outer, -turn]];
}
const screen = (c: Ctx) => { const k = c.kit, [deep, bevel] = c.arr("screen.deep") as Vec2; return k.part("housing_black", housing(k, c.arr("screen.size") as Vec2, [c.p("screen.side"), c.p("screen.foot")], deep, bevel)); };
const picture = (c: Ctx) => { const [w, h] = c.arr("screen.size") as Vec2; return c.kit.part("screen_dark", c.kit.sheet(w, h)); };

export const components: GroupModule["components"] = {
  C_cabinet(c) {
    const k = c.kit, [x0, x1] = c.arr("cabinet.from_to") as Vec2, [kick, back] = c.arr("cabinet.kick") as Vec2, wide = c.p("top.width"), end = c.p("cabinet.end"), low = c.p("top.height") - c.arr("top.thick")[0]!, from = c.p("cabinet.end_from"), [thick, gap, bevel] = c.arr("cabinet.door") as Vec3;
    const [long, high, step] = c.arr("cabinet.slots") as Vec3, n = c.p("cabinet.doors"), span: Vec2 = [-wide / 2 + end, wide / 2 - end], places = Array.from({ length: n }, (_, i) => span[0] + (i + 1 / 2) * (span[1] - span[0]) / n);
    return [k.part("cabinet", k.translate(k.box(x1 - x0, wide - 2 * end, low - kick), [(x0 + x1) / 2, 0, kick]), ...[-1, 1].map((s) => k.translate(k.box(x1 - from, end, low, { bevel }), [(x1 + from) / 2, s * (wide - end) / 2, 0]))),
      k.part("plinth_dark", k.translate(k.box(x1 - x0 - 2 * back, wide - 2 * end, kick), [(x0 + x1) / 2, 0, 0]),
        ...places.flatMap((y) => evenly(c.p("cabinet.slot_count"), step, low / 2 + kick).map((z) => k.translate(k.box(bevel, long, high), [x1 + thick + bevel / 2, y, z])))),
      k.part("door", ...doors(k, n, span, [kick + gap, low - gap], x1, 1, { thick, gap, bevel }))];
  },
  C_worktop(c) {
    const k = c.kit, [thick, bevel] = c.arr("top.thick") as Vec2, deep = c.p("top.depth"), wide = c.p("top.width"), strip = c.p("top.strip");
    return [k.part("worktop", k.translate(k.box(deep - strip, wide, thick, { bevel: bevel / 3 }), [(deep + strip) / 2, 0, -thick])), k.part("worktop_edge", k.translate(k.box(strip, wide, thick, { bevel }), [strip / 2, 0, -thick]))];
  },
  C_cover(c) {
    const k = c.kit, [x0, x1] = c.arr("cover.from_to") as Vec2, high = c.p("cover.high"), z = c.p("top.height"), [r, behind] = c.arr("arm.post") as Vec2, [side, plate] = c.arr("arm.head") as Vec2, lean = c.p("screen.lean"), up = c.arr("screen.at")[1]!, deep = c.arr("screen.deep")[0]!;
    const arms = places(c).flatMap(([x, y, turn]) => {
      const to = (d: number): Vec3 => [x + d * Math.cos(turn), y + d * Math.sin(turn), up], back = deep / Math.cos(lean), foot = to(back + behind);
      return [k.tubePath([[foot[0], foot[1], z], foot], r, { segments: 14 }), k.tubePath([foot, to(back + plate)], r, { segments: 14 }), k.place(k.translate(k.box(plate, side, side), [deep + plate / 2, 0, -side / 2]), [x, y, up], [0, lean, turn])];
    });
    return [k.part("cover", k.translate(k.box(x1 - x0, c.p("top.width"), high, { bevel: c.p("cover.bevel") }), [(x0 + x1) / 2, 0, z])), k.part("arm_metal", ...arms)];
  },
  C_keyboard(c) {
    const k = c.kit, [d, w, h] = c.arr("keyboard.size") as Vec3, [rows, row] = c.arr("keyboard.keys") as Vec2, [side, high] = c.arr("keyboard.key") as Vec2, [ml, mw, mh] = c.arr("keyboard.mouse") as Vec3, low = h - high, key = k.box(side, side, high, { bevel: high / 4 });
    return [k.part("housing_black", k.translate(k.box(d, w, low, { bevel: high / 2 }), [d / 2, 0, 0]), k.translate(softBox(ml, mw, mh, mh / 2), [d / 2, c.p("keyboard.mouse_at"), 0])),
      k.part("key_black", ...evenly(rows, d / (rows + 1), d / 2).flatMap((x) => evenly(row, (w - side) / row).map((y) => k.translate(key, [x, y, low]))))];
  },
  C_telephone(c) {
    const k = c.kit, [d, w, h] = c.arr("telephone.size") as Vec3, [hl, hw, hh] = c.arr("telephone.handset") as Vec3, x = d / 2, y = w / 2 - hw / 2;
    return [k.part("housing_black", k.translate(k.box(d, w, h * 2 / 3, { bevel: h / 10 }), [x, 0, 0]), k.translate(softBox(hl, hw, hh, hh / 3), [x, y, h * 2 / 3])),
      k.part("key_black", ...evenly(4, hw * 2 / 3, x).flatMap((a) => evenly(3, hw * 2 / 3, -hw / 2).map((b) => k.translate(k.box(hw / 2, hw / 2, hh / 8), [a, b, h * 2 / 3]))))];
  },
  C_alarm_keys(c) {
    const k = c.kit, [d, w, h] = c.arr("alarm.size") as Vec3, [side, step, high] = c.arr("alarm.key") as Vec3;
    return [k.part("housing_black", k.translate(k.box(d, w, h, { bevel: high / 2 }), [d / 2, 0, 0])), k.part("signal_amber", ...evenly(3, step).map((y) => k.translate(k.box(side, side, high, { bevel: high / 4 }), [d / 2, y, h])))];
  },
  C_screen_1: screen, C_screen_2: screen, C_screen_3: screen, C_screen_4: screen,
  S_screen_1: picture, S_screen_2: picture, S_screen_3: picture, S_screen_4: picture,
};
