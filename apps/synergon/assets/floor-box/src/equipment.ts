// Floor box, group "equipment": the body under the floor, the lid in its frame with a piece of floor covering laid in it, and the cord
// outlet with its brush. Frame: Z up, the floor's surface at z = 0, the origin at the centre of the lid.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import { about, band, bars, boss, holed, inner, plate, up } from "../../../generator/enclosure.ts";

const box = (c: Ctx) => (key: string) => c.p("box." + key);
/** The lid's outline, and the height of the dark pan under the inlay (the inlay's underside). */
const lid = (c: Ctx) => { const p = box(c), size = p("lid_size"); return { rect: about(0, 0, size, size), pan: p("lid_proud") - p("inlay_thickness") }; };
/** The cord outlet's opening in the lid: across Y, along X. */
const outlet = (c: Ctx) => { const [sx, sy] = c.arr("box.flap") as number[]; return about(0, c.p("ports.flap_x"), sy!, sx!); };

export const components: GroupModule["components"] = {
  // Body under the floor: a sheet-steel tub with a collar that lies in the floor tile's cut-out, and knock-outs for conduits in its sides.
  C_box_body(c) {
    const k = c.kit, p = box(c), s = p("body_size"), top = -p("lid_thickness"), [collar, rise] = c.arr("box.collar") as number[], [radius, proud] = c.arr("box.knockout") as number[], each = p("knockout_count"), sides = p("round_sides");
    const tub = up(plate(about(0, 0, s, s), p("body_corner"), top - p("body_depth"), top - rise!, p("body_bevel")));
    const rim = up(plate(about(0, 0, collar!, collar!), p("body_corner"), top - rise!, top, p("bevel")));
    const middle = top - rise! - (p("body_depth") - rise!) / 2;
    const side = k.merge(Array.from({ length: each }, (_, i) => boss(((2 * i + 1) / (2 * each) - 1 / 2) * s, middle, s / 2, s / 2 + proud!, radius!, sides, proud! / 3)));
    return k.part("box_zinc", tub, rim, [0, 1, 2, 3].map((q) => k.rotate(side, [0, 0, 1], (q * Math.PI) / 2)));
  },
  // The frame that stands a few millimetres proud of the floor, and the lid inside it: a steel edge, the floor covering laid in, a
  // hand hole with its bar. The dark pan under the inlay shows in the joint between frame and lid and in the hand hole.
  C_box_lid(c) {
    const k = c.kit, p = box(c), { rect, pan } = lid(c), w = p("trim_width"), t = p("lid_thickness"), proud = p("lid_proud"), [joint, edge] = c.arr("box.joint") as number[], [hx, length, width] = c.arr("box.handle") as number[];
    const hand = about(0, hx!, length!, width!), field = inner(rect, w + joint! + edge!);
    const frame = up(band(rect, p("corner"), w, -t, p("trim_height"), p("bevel")));
    const steel = up(band(inner(rect, w + joint!), 0, edge!, pan, proud, 0, 0)), bar = up(plate(about(0, hx!, length!, width! / 3), 0, pan, proud - (proud - pan) / 3, 0, 0));
    const inlay = up(holed(field, 0, [{ rect: outlet(c) }, { rect: hand, corner: width! / 2 }], pan, proud));
    return [k.part("metal_bright", frame, steel, bar), k.part("inlay_grey", inlay), k.part("panel_dark", up(plate(inner(rect, w), 0, -t, pan, 0, 0)))];
  },
  // Cord outlet in the lid: a metal surround and the brush the cords come up through.
  C_box_flap(c) {
    const k = c.kit, p = box(c), { pan } = lid(c), rect = outlet(c), surround = p("brush_surround"), field = inner(rect, surround), proud = p("lid_proud");
    const brush = [up(plate(field, 0, pan, (pan + proud) / 2, 0, 0)), up(bars(field, p("brush_ribs"), p("brush_share"), pan, proud, { upright: true }))];
    return [k.part("metal_bright", up(band(rect, 0, surround, pan, p("trim_height"), p("bevel") / 2, 0))), k.part("rubber_black", brush)];
  },
};
