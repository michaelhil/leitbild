// What belongs to the hall itself inside it: railings, the crane. Numbers: params/.
import type { GroupModule } from "../../../generator/assemble.ts";
import { railing } from "../../../generator/building.ts";
import type { Mesh } from "../../../generator/kit.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";

type Four = [number, number, number, number];
export const components: GroupModule["components"] = {
  C_well_rails: (c) => {
    const [middle, w, s, n] = c.arr("plan.well") as Four, z = c.arr("level.floors")[2]!, [height, post, every] = c.arr("stair.rail") as Vec3;
    return c.kit.part("steel", [-middle, middle].flatMap((x) => railing([[x - w, s, z], [x + w, s, z], [x + w, n, z], [x - w, n, z], [x - w, s, z]], { height, post, every })));
  },
  C_edge_rail: (c) => {
    const [x0, , , , , , x1] = c.arr("plan.stairs") as number[], y = c.p("plan.side") + c.arr("frame.every")[2]!, z = c.arr("level.floors")[3]!, [height, post, every] = c.arr("stair.rail") as Vec3;
    return c.kit.part("steel", railing([[x0!, y, z], [x1!, y, z]], { height, post, every }));
  },
  C_crane: (c) => {
    const k = c.kit, [south, north, z] = c.arr("frame.rails") as Vec3, [w, d, off] = c.arr("crane.girder") as Vec3, mid = (south + north) / 2, span = north - south, xs = [-off, off], [height, post, every] = c.arr("stair.rail") as Vec3, top = z + 0.3 + d;
    const at = (sx: number, sy: number, sz: number, p: Vec3) => k.translate(k.box(sx, sy, sz, { bevel: 0.03 }), p);
    return [k.part("crane_yellow", xs.map((x) => at(w, span - 0.3, d, [x, mid, z + 0.3])), [south, north].map((y) => at(2 * off + 2, 0.55, 0.7, [0, y, z + 0.12]))),
      k.part("steel", xs.map((x) => at(0.09, span - 0.7, 0.08, [x, mid, top])), xs.flatMap((x) => { const out = x + Math.sign(x) * w / 2; return railing([[out, south + 0.5, top], [out, north - 0.5, top]], { height, post, every }); }))];
  },
  C_crane_trolley: (c) => {
    const k = c.kit, z = c.arr("frame.rails")[2]!, d = c.arr("crane.girder")[1]!, [sx, sy, sz] = c.arr("crane.trolley") as Vec3, [low, hw, hh] = c.arr("crane.hook") as Vec3, top = z + 0.38 + d;
    const drum = k.translate(k.rotate(k.cylinder(0.45, 1.9, { segments: 28, bevel: 0.03 }), [0, 1, 0], Math.PI / 2), [-0.95, 0, top + 0.85]);
    const ropes = [-0.3, -0.1, 0.1, 0.3].map((x) => k.translate(k.cylinder(0.025, top + 0.4 - low - hh, { segments: 6 }), [x, 0, low + hh]));
    const curve = k.tubePath(Array.from({ length: 13 }, (_, i): Vec3 => { const a = Math.PI * (0.5 + (i / 12) * 1.35); return [0.24 * Math.cos(a), 0, low - 0.5 + 0.24 * Math.sin(a)]; }), 0.065, { segments: 10 });
    return [k.part("crane_yellow", k.translate(k.box(sx, sy, sz * 0.35, { bevel: 0.04 }), [0, 0, top]), k.translate(k.box(hw, 0.5, hh, { bevel: 0.08 }), [0, 0, low])), k.part("steel", drum, ropes, curve, k.translate(k.cylinder(0.07, 0.36, { segments: 14 }), [0, 0, low - 0.3]))];
  },
};
