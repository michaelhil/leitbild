// Every lamp that lights by itself is a part of its own: the floodlights together, the red mark, and each of the four signal lamps to the ferry.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Mesh } from "../../../generator/kit.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import { block, post, six, spaced } from "./lib/plain.ts";

const raised = (c: Ctx, meshes: Mesh[]) => meshes.map((m) => c.kit.translate(m, [0, 0, c.p("levels.quay")]));
/** The signal lamp at a place in the row, counted from the bridge's side. */
const signal = (at: number, material: string) => (c: Ctx) => {
  const k = c.kit, [first, last] = c.arr("signal.lamps") as Vec2, count = c.p("signal.lamp_count"), [r, out, z] = c.arr("signal.lamp") as Vec3, x = six(c, "signal.board")[0], y = spaced(first, last, count)[at]!;
  return k.part(material, ...raised(c, [k.translate(k.rotate(k.cylinder(r, out, { segments: c.p("quay.corners") }), [0, 1, 0], -Math.PI / 2), [x, y, z])]));
};

export const components: GroupModule["components"] = {
  C_lamp_flood(c) {
    const k = c.kit, [w, l, h] = c.arr("flood.head") as Vec3, high = (c.arr("mast.pole") as Vec3)[2], long = (c.arr("mast.arm") as Vec2)[0];
    return k.part("lamp_clear", ...raised(c, (c.arr("mast.at") as Vec2[]).map(([x, y]) => block(k, [x - w / 2, x + w / 2, y - long - l / 2, y - long + l / 2, high - h, high]))));
  },
  C_lamp_marker(c) {
    const k = c.kit, [x, y] = c.arr("marker.at") as Vec2, [, high] = c.arr("marker.post") as Vec2, [r, h] = c.arr("marker.light") as Vec2;
    return k.part("lamp_red", ...raised(c, [post(k, [x, y], r, high, high + h, c.p("quay.corners"))]));
  },
  C_signal_lamps(c) { return c.kit.part("roof_dark", ...raised(c, [block(c.kit, six(c, "signal.board"))])); },
  C_marker_light(c) { const [x, y] = c.arr("marker.at") as Vec2, [r, high] = c.arr("marker.post") as Vec2; return c.kit.part("zinc_grey", ...raised(c, [post(c.kit, [x, y], r, 0, high, c.p("quay.corners"))])); },
  C_signal_power: signal(0, "lamp_clear"), C_signal_radio: signal(1, "lamp_yellow"), C_signal_floating: signal(2, "lamp_green"), C_signal_fault: signal(3, "lamp_red"),
};
