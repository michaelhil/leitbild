// Rudder and propeller, which move; anchors, mooring gear, the thrusters' mouths and the marks on the side, which do not.
import type { GroupModule } from "../../../generator/assemble.ts";
import type { Vec2 } from "../../../generator/math.ts";
import { lines } from "./lib/lines.ts";
import { across, ahead, at, blocks, laid, pair, posts, rail } from "./lib/plain.ts";

export const components: GroupModule["components"] = {
  // in the frame of its stock: the blade hangs below
  C_rudder(c) { const k = c.kit, h = c.p("rudder.height"), [r, up] = c.arr("rudder.stock") as number[]; return k.part("hull_red", k.translate(k.extrude(c.arr("rudder.outline") as Vec2[], h), [0, 0, -h]), k.cylinder(r!, up!, { segments: c.p("propeller.round") })); },
  // in the frame of its shaft, x ahead
  C_propeller(c) {
    const k = c.kit, [r, long, aft, cap] = c.arr("propeller.hub") as number[], n = c.p("propeller.blades"), t = c.p("propeller.thick"), round = c.p("propeller.round");
    const blade = k.rotate(k.rotate(k.translate(k.extrude(c.arr("propeller.blade") as Vec2[], t), [0, 0, -t / 2]), [1, 1, 1], 2 * Math.PI / 3), [0, 0, 1], -c.p("propeller.pitch"));
    const hub = k.translate(ahead(k, k.cylinder(r!, long!, { segments: round })), [-aft!, 0, 0]), end = k.translate(k.rotate(k.cone(r!, cap!, { segments: round }), [0, 1, 0], -Math.PI / 2), [-aft!, 0, 0]);
    return k.part("bronze", hub, end, ...Array.from({ length: n }, (_, i) => k.rotate(blade, [1, 0, 0], 2 * Math.PI * i / n)));
  },
  C_anchors(c) {
    const k = c.kit, l = lines(c), [s, z] = c.arr("anchor.at") as number[], [long, high, thick] = c.arr("anchor.fluke") as number[], [a, b, d] = c.arr("anchor.shank") as number[];
    return k.part("gear_dark", ...pair(k, laid(c, l, k.box(long!, high!, thick!), s!, z!), laid(c, l, k.box(a!, b!, d!), s!, z! + (high! + b!) / 2)));
  },
  C_mooring_gear: (c) => c.kit.part("gear_dark", ...pair(c.kit, ...blocks(c, "moor.winches"), ...posts(c, "moor.bollards", c.p("moor.round")))),
  C_thruster_mouths(c) {
    const k = c.kit, l = lines(c), [s, z, r, out] = c.arr("thruster.bow") as number[], [s2, z2, r2, out2] = c.arr("thruster.stern") as number[], round = c.p("propeller.round");
    return k.part("gear_dark", ...pair(k, laid(c, l, k.cylinder(r!, out!, { segments: round }), s!, z!), k.translate(across(k, k.cylinder(r2!, out2!, { segments: round })), at(c, s2!, c.p("skeg.half"), z2!))));
  },
  C_rails: (c) => c.kit.part("paint_white", ...rail(c, "rails.poop", "rails.size"), ...rail(c, "rails.roof", "rails.size")),
  C_hull_marks(c) {
    const k = c.kit, l = lines(c), [long, broad, thick] = c.arr("marks.tick") as number[], [ls, lz, lr] = c.arr("marks.line") as number[], [bar, wide, disc] = c.arr("marks.sign") as number[], [[ts, tz], [bs, bz]] = c.arr("marks.signs") as number[][];
    const ticks = (c.arr("marks.places") as number[]).flatMap((s) => (c.arr("marks.ticks") as number[]).map((z) => laid(c, l, k.box(long!, broad!, thick!), s, z)));
    const cross = [1, -1].map((side) => laid(c, l, k.rotate(k.box(bar!, wide!, thick!), [0, 0, 1], side * Math.PI / 4), ts!, tz!));
    return k.part("mark_white", ...pair(k, ...ticks, ...cross, laid(c, l, k.cylinder(lr!, thick!, { segments: c.p("propeller.round") }), ls!, lz!), laid(c, l, k.box(lr! * 3, broad! / 2, thick!), ls!, lz!), laid(c, l, k.cylinder(disc!, thick!, { segments: c.p("propeller.round") }), bs!, bz!)));
  },
};
