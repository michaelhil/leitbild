// The ground of the station with holes where its three large houses stand, roads, and the smaller houses as blocks. Numbers: params/ground.toml.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import { block, rectangle, slab } from "../../../generator/hall.ts";
import type { Mesh, Part } from "../../../generator/kit.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import { arc } from "../../../generator/round.ts";

type Four = [number, number, number, number];
/** Roads: how wide, and the corners they go through. Own: they join what stands there, by no more than two ways in. */
const ROADS: [wide: number, through: Vec2[]][] = [
  [7, [[-90, -87], [135, -87], [135, 210], [-90, 210], [-90, -87]]], [7, [[-250, -92], [-90, -92]]], [7, [[-90, 142], [-16.1, 142]]], [7, [[-90, 85], [-215, 85]]],
  [5, [[-22, 210], [-22, 300], [120, 300], [120, 394], [107.5, 394]]], [4, [[-6, 312], [105, 312]]], [4, [[-6, 492], [105, 492]]], [3.5, [[-138, -40], [-120, -40], [-120, 0], [-22.4, 0]]], [3.5, [[80, -91], [80, 20], [67.1, 20]]],
];
/** The outline of the three large houses together: the tower, the house round it and the hall, which touch. */
function island(c: Ctx): Vec2[] {
  const r = c.p("ground.tower"), [south, east, low, high, north] = c.arr("ground.houses") as [number, number, number, number, number], [h0, h1, , far] = c.arr("ground.hall") as Four, y = (x: number) => Math.sqrt(r * r - x * x);
  return [[south, low], [east, low], [east, high], [h1, high], [h1, far], [h0, far], [h0, high], [north, high], ...arc(r, Math.atan2(y(north), north), Math.atan2(-y(south), south) + 2 * Math.PI, 32)];
}
/** Plain houses with the rim of their flat roofs. */
function houses(c: Ctx, name: string): Part[] {
  const k = c.kit, [wide, up] = c.arr("plain.rim") as Vec2, walls: Mesh[] = [], roofs: Mesh[] = [];
  for (const [x0, x1, y0, y1, h] of c.arr(name) as unknown as [number, number, number, number, number][]) {
    walls.push(block(k, [x0, y0, -0.5], [x1, y1, h - up]), block(k, [x0, y0, h - up], [x1, y0 + wide, h]), block(k, [x0, y1 - wide, h - up], [x1, y1, h]), block(k, [x0, y0 + wide, h - up], [x0 + wide, y1 - wide, h]), block(k, [x1 - wide, y0 + wide, h - up], [x1, y1 - wide, h]));
    roofs.push(block(k, [x0 + wide, y0 + wide, h - up], [x1 - wide, y1 - wide, h - up / 2]));
  }
  return [k.part("house_pale", ...walls), k.part("roof_grey", ...roofs)];
}

export const components: GroupModule["components"] = {
  C_ground(c) {
    const k = c.kit, land = c.arr("ground.land") as Four, [s0, s1] = c.arr("ground.sea") as Vec2, [z, thick, sea] = c.arr("ground.level") as Vec3, yard = c.arr("plain.yard") as Four, park = c.arr("plain.park") as Four, box = ([x0, x1, y0, y1]: Four) => rectangle([x0, x1], [y0, y1]);
    return [k.part("grass", slab(k, box(land), z, thick, [island(c)])), k.part("water", block(k, [s0, land[2], sea - thick], [s1, land[3], sea])), k.part("gravel", slab(k, box(yard), z + 0.08, 0.2)), k.part("road", slab(k, box(park), z + 0.08, 0.2))];
  },
  C_roads(c) {
    const k = c.kit, z = c.arr("ground.level")[0]!, [thick, sides] = c.arr("ground.road") as Vec2, out: Mesh[] = [];
    // Each road lies a hair higher than the one before, so that no two share a surface where they meet.
    for (const [n, [wide, through]] of ROADS.entries()) for (const [i, a] of through.entries()) {
      const up = thick - n * 0.004, b = through[i + 1]; if (i > 0 && b) out.push(k.translate(k.cylinder(wide / 2, up - 0.001, { segments: sides }), [a[0], a[1], z]));
      if (b) out.push(k.translate(k.rotate(block(k, [0, -wide / 2, 0], [Math.hypot(b[0] - a[0], b[1] - a[1]), wide / 2, up]), [0, 0, 1], Math.atan2(b[1] - a[1], b[0] - a[0])), [a[0], a[1], z]));
    }
    return k.part("road", ...out);
  },
  C_annex: (c) => houses(c, "plain.annex"),
  C_houses: (c) => houses(c, "plain.houses"),
  C_tanks: (c) => { const k = c.kit; return k.part("tank_pale", ...(c.arr("plain.tanks") as unknown as Four[]).map(([x, y, r, h]) => k.translate(k.revolve([[0, -0.5], [r, -0.5], [r, h * 0.92], [0, h]], { segments: 36 }), [x, y, 0]))); },
};
