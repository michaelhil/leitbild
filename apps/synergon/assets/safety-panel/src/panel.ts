// The safety panel: the cabinet, four groups of switches on the sloping desk, four screens with lamps over them on the upright face. Sizes are in params/panel.toml.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import { body, doors, evenly, grid, knob, plate } from "../../../generator/control-room.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";

const groups = (c: Ctx) => evenly(4, c.p("screen.step"));
const picture = (c: Ctx) => { const [w, h] = c.arr("screen.size") as Vec2; return c.kit.part("screen_dark", c.kit.sheet(w, h)); };

export const components: GroupModule["components"] = {
  C_cabinet(c) {
    const k = c.kit, wide = c.p("panel.width"), [thick, gap, bevel] = c.arr("panel.door") as Vec3;
    return [...body(c), k.part("door", ...doors(k, c.p("panel.doors"), [-wide / 2, wide / 2], c.arr("panel.door_z") as Vec2, c.arr("panel.cabinet")[0]!, -1, { thick, gap, bevel }))];
  },
  C_controls(c) {
    const k = c.kit, [w, h, thick] = c.arr("field.size") as Vec3, z = c.p("field.from"), line = c.p("field.line"), [side, across, along, far] = c.arr("field.button") as [number, number, number, number], [n, rows] = c.arr("field.buttons") as Vec2, [r, high, step] = c.arr("field.knob") as Vec3;
    const button = plate(k, [-side / 2, -side / 2], [side / 2, side / 2], [thick, far], thick / 4), ys = groups(c), buttons = (y: number, row: number) => evenly(n, across, y).map((u) => k.translate(button, [0, u, evenly(rows, along, c.p("field.button_up") + z)[row]!]));
    const turn = k.translate(knob(k, r, high), [-thick, 0, 0]), ring = k.translate(k.rotate(k.cylinder(r * 3 / 2, thick, { segments: 24 }), [0, 1, 0], -Math.PI / 2), [-thick / 2, 0, 0]), at = (m: typeof turn) => grid(k, m, ys.flatMap((y) => evenly(c.p("field.knobs"), step, y)), [c.p("field.knob_up") + z]);
    return [k.part("field_edge", ...ys.map((y) => plate(k, [y - w / 2 - line, z - line], [y + w / 2 + line, z + h + line], [0, thick / 2]))), k.part("field", ...ys.map((y) => plate(k, [y - w / 2, z], [y + w / 2, z + h], [0, thick]))),
      k.part("lamp_white", ...ys.flatMap((y) => buttons(y, 0))), k.part("signal_red", ...ys.flatMap((y) => buttons(y, 1))), k.part("signal_yellow", ...at(ring)), k.part("knob_black", ...at(turn))];
  },
  C_face(c) {
    const k = c.kit, [w, h] = c.arr("screen.size") as Vec2, [rim, far, bevel] = c.arr("screen.rim") as Vec3, up = c.p("screen.up"), [n, rows] = c.arr("lamps.grid") as Vec2, [lw, lh, lf] = c.arr("lamps.size") as Vec3, [sx, sz] = c.arr("lamps.step") as Vec2, ys = groups(c), zs = evenly(rows, sz, c.p("lamps.up"));
    const lamp = plate(k, [-lw / 2, -lh / 2], [lw / 2, lh / 2], [0, lf], lf / 4), row = (z: number) => grid(k, lamp, ys.flatMap((y) => evenly(n, sx, y)), [z]);
    return [k.part("housing_black", ...ys.map((y) => plate(k, [y - w / 2 - rim, up - h / 2 - rim], [y + w / 2 + rim, up + h / 2 + rim], [0, far], bevel))), k.part("lamp_white", ...row(zs[0]!)), k.part("signal_yellow", ...row(zs[1]!))];
  },
  S_screen_1: picture, S_screen_2: picture, S_screen_3: picture, S_screen_4: picture,
};
