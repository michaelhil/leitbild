// The independent trip panel: the cabinet, two large trip switches and ten small ones on the sloping desk, bar indicators and lamps on the upright face.
// Sizes are in params/panel.toml.
import type { GroupModule } from "../../../generator/assemble.ts";
import { body, doors, evenly, grid, knob, plate } from "../../../generator/control-room.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";

export const components: GroupModule["components"] = {
  C_cabinet(c) {
    const k = c.kit, wide = c.p("panel.width"), [thick, gap, bevel] = c.arr("panel.door") as Vec3;
    return [...body(c), k.part("door", ...doors(k, c.p("panel.doors"), [-wide / 2, wide / 2], c.arr("panel.door_z") as Vec2, c.arr("panel.cabinet")[0]!, -1, { thick, gap, bevel }))];
  },
  C_controls(c) {
    const k = c.kit, [w, h, thick] = c.arr("field.size") as Vec3, z = c.p("field.from"), line = c.p("field.line"), middle = z + h / 2, [tr, tf, ts] = c.arr("field.trips") as Vec3, [r, far, step] = c.arr("field.knob") as Vec3, [n, rows] = c.arr("field.knobs") as Vec2;
    const ring = (q: number) => k.translate(k.rotate(k.cylinder(q * 3 / 2, thick, { segments: 28 }), [0, 1, 0], -Math.PI / 2), [-thick / 2, 0, 0]), on = (m: ReturnType<typeof ring>) => k.translate(m, [-thick, 0, 0]);
    const trips = evenly(2, ts, c.p("field.trip_at")), ys = evenly(n, step, c.p("field.knob_at")), zs = evenly(rows, c.p("field.rows"), middle);
    return [k.part("field_edge", plate(k, [-w / 2 - line, z - line], [w / 2 + line, z + h + line], [0, thick / 2])), k.part("field", plate(k, [-w / 2, z], [w / 2, z + h], [0, thick])),
      k.part("signal_yellow", ...grid(k, ring(tr), trips, [middle])), k.part("signal_red", ...grid(k, on(knob(k, tr, tf)), trips, [middle])), k.part("lamp_white", ...grid(k, ring(r), ys, zs)), k.part("knob_black", ...grid(k, on(knob(k, r, far)), ys, zs))];
  },
  C_face(c) {
    const k = c.kit, [mw, mh, mf] = c.arr("meters.size") as Vec3, [ww, wh, lift] = c.arr("meters.window") as Vec3, [bw, bh] = c.arr("meters.bar") as Vec2, [n] = c.arr("meters.grid") as Vec2, low = c.p("meters.up"), foot = low + (mh - wh) / 2, ys = evenly(n, c.p("meters.step"));
    const [ln, rows] = c.arr("lamps.grid") as Vec2, [lw, lh, lf] = c.arr("lamps.size") as Vec3, [sx, sz] = c.arr("lamps.step") as Vec2, zs = evenly(rows, sz, c.p("lamps.up")), lamp = plate(k, [-lw / 2, -lh / 2], [lw / 2, lh / 2], [0, lf], lf / 4);
    return [k.part("housing_black", ...ys.map((y) => plate(k, [y - mw / 2, low], [y + mw / 2, low + mh], [0, mf], lift * 4))), k.part("lamp_white", ...ys.map((y) => plate(k, [y - ww / 2, foot], [y + ww / 2, foot + wh], [mf, mf + lift])), ...grid(k, lamp, evenly(ln, sx), [zs[0]!])),
      k.part("signal_red", ...ys.map((y) => plate(k, [y - bw / 2, foot], [y + bw / 2, foot + bh], [mf + lift, mf + 2 * lift]))), k.part("signal_yellow", ...grid(k, lamp, evenly(ln, sx), [zs[1]!]))];
  },
};
