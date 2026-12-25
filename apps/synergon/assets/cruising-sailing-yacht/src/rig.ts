// Mast with its spreaders, the boom with the rod under it, the forestay, the car at the mainsail's head and the motoring cone.
import type { GroupModule } from "../../../generator/assemble.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import { level, mastOf } from "./lib/boat.ts";

const QUARTER = Math.PI / 2;

export const components: GroupModule["components"] = {
  // the node's z runs up the mast from its foot
  C_mast: (c) => {
    const k = c.kit, m = mastOf(c), [a, b] = c.arr("mast.section") as Vec2, [from, share] = c.arr("mast.taper") as Vec2, n = c.p("mast.facets"), outline = k.ellipseOutline(a, b, n), r = c.p("mast.spreader");
    // the anchor light stands on its top, and with it the mast is as high as stated
    const long = m.length - (c.arr("lamps.lens") as Vec2)[1] - c.p("lamps.anchor"), tube = k.loft([k.ring(outline, [0, 0, 0]), k.ring(outline, [0, 0, long - from]), k.ring(outline, [a * (share - 1), 0, long], { scale: share })]);
    const arms = (c.arr("mast.spreaders") as number[][]).flatMap(([at, back, out]) => [1, -1].map((s) => k.tubePath([[0, 0, at!], [-back!, s * out!, at!]], r, { segments: 6 })));
    return k.part("mast_grey", tube, arms);
  },
  C_main_head: (c) => { const [long, wide, high] = c.arr("halyard.car") as Vec3; return c.kit.part("metal_dark", c.kit.translate(c.kit.box(long, wide, high), [-long / 2, 0, -high])); },
  // the node turns about the pin behind the mast; the boom lies level when it points aft
  C_boom: (c) => {
    const k = c.kit, rake = c.p("mast.rake"), [high, wide] = c.arr("boom.section") as Vec2, [below, along, r] = c.arr("boom.kicker") as Vec3;
    const boom = k.rotate(k.rotate(k.extrude(k.ellipseOutline(high, wide, c.p("mast.facets")), c.p("boom.length")), [0, 1, 0], -QUARTER), [0, 1, 0], rake);
    const [, above] = c.arr("main.tack") as Vec2, clew = c.p("main.foot");              // and the strap that holds the sail's aft corner
    const [aft, under] = c.arr("boom.sheet") as Vec2;                              // the strap the mainsheet hangs on
    return k.part("mast_grey", boom, k.tubePath([[0, 0, -below], level(rake, along, high)], r, { segments: 6 }), k.tubePath([level(rake, aft, 0), level(rake, aft, under)], r / 4, { segments: 6 }), k.tubePath([level(rake, clew, 0), level(rake, clew, -high - above)], r / 4, { segments: 6 }));
  },
  // the forestay and the tube round it that the headsail is rolled on; the node's z runs up the stay from its foot. It is the rig's, so that the light version has it
  C_furler: (c) => {
    const k = c.kit, [r, end] = c.arr("stays.foil") as Vec2, long = c.p("stays.long");
    return k.part("metal_bright", k.translate(k.cylinder(r, long - 2 * end, { segments: 6 }), [0, 0, end]), k.cylinder(c.p("stays.wire"), long, { segments: 5 }));
  },
  // point down; the node's origin is its point. The rope it hangs on reaches the forestay when it is hoisted
  C_cone: (c) => {
    const k = c.kit, [r, h] = c.arr("cone.size") as Vec2, [x, low] = c.arr("cone.at") as Vec2, [foot, start] = c.arr("stays.fore") as Vec2, stay = start + (foot - x) / Math.tan(c.p("stays.lean")), over = stay - low - c.p("cone.hoist") - h;
    return k.part("shape_black", k.translate(k.rotate(k.cone(r, h, { segments: 12 }), [1, 0, 0], Math.PI), [0, 0, h]), k.translate(k.cylinder(c.p("stays.wire"), over, { segments: 5 }), [0, 0, h]));
  },
};
