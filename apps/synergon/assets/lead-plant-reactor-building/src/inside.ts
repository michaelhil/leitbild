// What belongs to the house itself inside it: wells, ducts, the crane. Numbers: params/inside.toml.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import { railing } from "../../../generator/building.ts";
import type { Mesh, Part } from "../../../generator/kit.ts";
import type { Vec3 } from "../../../generator/math.ts";
import { split } from "./storeys.ts";

const rails = (c: Ctx, from: number, to: number) => {
  const k = c.kit, [x, z] = c.arr("crane.rail") as number[], [w, d] = c.arr("crane.bracket") as number[], mid = (from + to) / 2, l = to - from, at = (sx: number, sz: number, px: number, pz: number) => k.translate(k.box(sx, l, sz), [px, mid, pz]);
  return [k.part("concrete", [-1, 1].map((s) => at(w!, d!, s * (x! + 0.25), z! - d! - 0.15))), k.part("steel", [-1, 1].map((s) => at(0.12, 0.15, s * x!, z! - 0.15)))];
};
/** The two ducts for cold air south (-1) or north (1) of the vessel: down along the west wall; the inner one goes straight into the pit, the outer one round the corner of its block. */
function ducts(c: Ctx, s: 1 | -1): Part[] {
  const k = c.kit, [w, inner, outer, east] = c.arr("duct.inlet") as [number, number, number, number], [low, high] = c.arr("duct.into_pit") as number[], [, metal] = c.arr("level.front") as number[], x = c.arr("plan.outside")[0]! + c.p("plan.wall") + w / 2 + 0.05, half = c.p("cell.outside");
  const box = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, bevel = 0.02) => k.translate(k.box(x1 - x0, Math.abs(y1 - y0), z1 - z0, { bevel }), [(x0 + x1) / 2, (y0 + y1) / 2, z0]), m: Mesh[] = [], bands: Mesh[] = [];
  for (const y of [s * inner, s * outer]) {
    m.push(box(x - w / 2, x + w / 2, y - w / 2, y + w / 2, low!, metal! - 0.1));
    for (let z = low! + 1; z < metal!; z += 1.4) bands.push(box(x - w / 2 - 0.04, x + w / 2 + 0.04, y - w / 2 - 0.04, y + w / 2 + 0.04, z, z + 0.05));
  }
  m.push(box(x + w / 2 - 0.02, -half, s * inner - w / 2, s * inner + w / 2, low!, high!), box(x + w / 2 - 0.02, east + w / 2, s * outer - w / 2, s * outer + w / 2, low!, high!), box(east - w / 2, east + w / 2, s * half, s * (outer - w / 2 + 0.02), low!, high!));
  return [k.part("duct_metal", m), k.part("steel", bands)];
}

export const components: GroupModule["components"] = {
  C_wells: (c) => {
    const k = c.kit, slab = (c.arr("level.slabs") as number[])[3]!, wells = [c.arr("well.pump") as number[], c.arr("well.generator") as number[]];
    const each = (f: (r: number, x: number, y: number, deep: number) => Mesh) => wells.flatMap(([r, deep, x0, x1, y]) => [x0!, x1!].map((x) => f(r!, x, y!, deep!)));
    return k.part("steel", each((r, x, y, deep) => k.translate(k.tube(r + 0.03, r, deep - slab, { segments: 32 }), [x, y, -deep])), each((r, x, y) => k.translate(k.cylinder(r + 0.12, 0.05, { segments: 32, bevel: 0.01 }), [x, y, 0])));
  },
  C_ducts: (c) => ducts(c, -1),
  C_ducts_front: (c) => ducts(c, 1),
  C_lid_beams_front: (c) => {
    const k = c.kit, [w, d, gap] = c.arr("beam.lid") as number[], open = c.p("cell.room"), n = Math.round((2 * open) / w!), step = (2 * open) / n;
    return [k.part("concrete", Array.from({ length: n }, (_, i) => k.translate(k.box(2 * open - gap! * 2, step - gap!, d! - 0.02, { bevel: 0.03 }), [0, -open + step * (i + 0.5), -d!]))),
      k.part("steel", Array.from({ length: n }, (_, i) => [-1, 1].map((s) => k.translate(k.cylinder(0.14, 0.02, { segments: 16 }), [s * open * 0.7, -open + step * (i + 0.5), -0.021]))).flat())];
  },
  C_crane_rails: (c) => rails(c, -(c.arr("crane.rail") as number[])[2]!, split(c, false)),
  C_crane_rails_front: (c) => rails(c, split(c, true), (c.arr("crane.rail") as number[])[2]!),
  C_crane: (c) => {
    const k = c.kit, [x, z] = c.arr("crane.rail") as number[], [w, d, off] = c.arr("crane.girder") as number[], at = (sx: number, sy: number, sz: number, p: Vec3) => k.translate(k.box(sx, sy, sz, { bevel: 0.03 }), p), y = [-off!, off!];
    return [k.part("crane_yellow", y.map((v) => at(2 * x! - 0.3, w!, d!, [0, v, z! + 0.25])), [-1, 1].map((s) => at(0.5, 2 * off! + 1.6, 0.6, [s * x!, 0, z! + 0.12]))),
      k.part("steel", y.map((v) => at(2 * x! - 0.6, 0.08, 0.08, [0, v, z! + 0.25 + d!])), y.flatMap((v) => railing([[-x! + 0.4, v + Math.sign(v) * w! / 2, z! + 0.25 + d!], [x! - 0.4, v + Math.sign(v) * w! / 2, z! + 0.25 + d!]], { height: 1.0, post: 0.04, every: 1.6 }))),
      k.part("louvre", [-1, 1].flatMap((s) => y.map((v) => k.translate(k.rotate(k.cylinder(0.2, 0.12, { segments: 20 }), [0, 1, 0], Math.PI / 2), [s * x! - 0.06, v * 1.3, z! + 0.2]))))];
  },
  C_crane_trolley: (c) => {
    const k = c.kit, [, z] = c.arr("crane.rail") as number[], [, d] = c.arr("crane.girder") as number[], [sx, sy, sz] = c.arr("crane.trolley") as number[], [h, hw, hh] = c.arr("crane.hook") as number[], top = z! + 0.33 + d!;
    const drum = k.translate(k.rotate(k.cylinder(0.42, 1.6, { segments: 28, bevel: 0.03 }), [0, 1, 0], Math.PI / 2), [-0.8, 0, top + 0.75]);
    const small = k.translate(k.rotate(k.cylinder(0.24, 1.1, { segments: 24, bevel: 0.02 }), [0, 1, 0], Math.PI / 2), [-0.55, 0.85, top + 0.55]);
    const ropes = [-0.28, -0.1, 0.1, 0.28].map((x) => k.translate(k.cylinder(0.02, top + 0.4 - h! - hh!, { segments: 6 }), [x, 0, h! + hh!]));
    const curve = k.tubePath(Array.from({ length: 13 }, (_, i) => { const a = Math.PI * (0.5 + (i / 12) * 1.35); return [0.2 * Math.cos(a), 0, h! - 0.42 + 0.2 * Math.sin(a)] as Vec3; }), 0.055, { segments: 10 });
    return [k.part("crane_yellow", k.translate(k.box(sx!, sy!, sz! * 0.35, { bevel: 0.04 }), [0, 0, top]), k.translate(k.box(hw!, 0.4, hh!, { bevel: 0.08 }), [0, 0, h!])), k.part("steel", drum, small, ropes, curve, k.translate(k.cylinder(0.06, 0.3, { segments: 12 }), [0, 0, h! - 0.28]))];
  },
};
