// The tower's body: a square tube of concrete in up to three pieces, the slab that closes it, and what stands on the roof.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Mesh } from "../../../generator/kit.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import { along, block, cast, shell, strip } from "./lib/plan.ts";

/** One piece of the shaft, from one height of `shaft.levels` to the next. */
const piece = (n: number, material: string): GroupModule["components"][string] => (c) => { const z = c.arr("shaft.levels") as number[]; return c.kit.part(material, cast(c, shell(c, c.p("shaft.side"), c.p("shaft.wall"), z[n]!, z[n + 1]!))); };
/** Posts and rails along pieces of a square of `side` on a roof at `z`, from [face, across] counter-clockwise to [face, across]. */
const rail = (c: Ctx, side: number, z: number, paths: number[][]) => paths.flatMap((path) => {
  const { kit } = c, [high, thick, inset] = c.arr("rail.size") as Vec3, [gap, bars] = c.arr("rail.posts") as Vec2, h = side / 2, from: Vec2 = [path[0]!, path[1]!], to: Vec2 = [path[2]!, path[3]!], half = thick! / 2;
  const posts = along(h, -inset!, from, to, gap!).map(([x, y]) => kit.translate(kit.box(thick!, thick!, high!), [x, y, z]));
  return [...posts, ...Array.from({ length: bars! }, (_, i) => kit.translate(kit.extrude(strip(h, -inset! - half, half - inset!, from, to), thick!), [0, 0, z + (high! * (i + 1)) / bars! - thick!]))];
});
export const components: GroupModule["components"] = {
  C_shaft: piece(0, "concrete"),
  C_white_band: piece(1, "band_white"),
  C_raised_part: piece(2, "concrete_dark"),
  C_roof: (c) => { const z = (c.arr("shaft.levels") as number[]).at(-1)!, side = c.p("shaft.side"); return c.kit.part("roof_felt", shell(c, side, 0, z, c.p("shaft.roof"))); },
  C_roof_rail: (c) => c.kit.part("steel_grey", ...rail(c, c.p("shaft.side"), c.p("shaft.roof"), c.arr("rail.path"))),
  // the raised head of the newer tower: concrete like the shaft, along one side
  C_head: (c) => { const [x, y, sx, sy, top] = c.arr("head.box") as number[], z = c.p("shaft.roof"); return c.kit.part("concrete", cast(c, c.kit.translate(c.kit.box(sx!, sy!, top! - z), [x!, y!, z]))); },
  C_head_rail: (c) => {
    const { kit } = c, [x, y, sx, sy, top] = c.arr("head.box") as number[], [high, thick, inset] = c.arr("rail.size") as Vec3, [gap, bars] = c.arr("rail.posts") as Vec2, w = sx! - 2 * inset!, d = sy! - 2 * inset!, all = [];
    for (const [long, off, turned] of [[w, d, 0], [d, w, 1]] as Vec3[]) { const n = Math.round(long / gap!), put = (m: Mesh) => kit.translate(turned ? kit.rotate(m, [0, 0, 1], Math.PI / 2) : m, [x!, y!, top!]);
      for (const s of [-1, 1]) { const at = (s * (off - thick!)) / 2; for (let i = turned; i <= n - turned; i++) all.push(put(kit.translate(kit.box(thick!, thick!, high!), [-long / 2 + thick! / 2 + (i * (long - thick!)) / n, at, 0]))); for (let i = 1; i <= bars!; i++) all.push(put(kit.translate(kit.box(turned ? long - 2 * thick! : long, thick!, thick!), [0, at, (high! * i) / bars! - thick!]))); } }
    return kit.part("steel_grey", ...all);
  },
  // the clad house of lift and stair of the older tower, with its door to the roof
  C_lift_head: (c) => {
    const { kit } = c, [x, y, sx, sy, top] = c.arr("lift_head.box") as number[], z = c.p("shaft.roof"), [n, deep, share] = c.arr("lift_head.ribs") as Vec3, [out, wide, high, side] = c.arr("lift_head.door") as number[], body = kit.translate(kit.box(sx!, sy!, top! - z), [x!, y!, z]);
    const ribs = [1, -1].flatMap((s) => Array.from({ length: n! }, (_, i) => kit.translate(kit.box((sx! / n!) * share!, deep!, top! - z), [x! - sx! / 2 + ((i + share!) * sx!) / n!, y! + s * (sy! / 2 + deep! / 2), z])));
    return [kit.part("cladding_grey", body, ...ribs), kit.part("door_grey", kit.translate(block(c, out!, wide!, high!), [x! + sx! / 2, y! + side!, z]))];
  },
  C_plant_house: (c) => { const [x, y, sx, sy, high] = c.arr("plant.box") as number[]; return c.kit.part("cladding_grey", c.kit.translate(c.kit.box(sx!, sy!, high!), [x!, y!, c.p("shaft.roof")])); },
  C_mast: (c) => {
    const { kit } = c, [x, y, foot, top] = c.arr("mast.at") as number[], [leg, rung, up] = c.arr("mast.tubes") as Vec3, [sides, rungs] = c.arr("mast.fine") as Vec2, z = c.p("shaft.roof"), high = top! - z, turn = (i: number) => (i / 3) * 2 * Math.PI;
    const at = (i: number, t: number): Vec3 => [x! + foot! * (1 - t) * Math.cos(turn(i)), y! + foot! * (1 - t) * Math.sin(turn(i)), z + t * high * up!], legs = [0, 1, 2].map((i) => kit.tubePath([at(i, leg! / high), at(i, 1 - leg! / foot!)], leg!, { segments: sides! }));
    const bars = Array.from({ length: rungs! }, (_, k) => (k + 1) / (rungs! + 1)).flatMap((t) => [0, 1, 2].map((i) => kit.tubePath([at(i, t), at(i + 1, t)], rung!, { segments: sides! })));
    return kit.part("steel_grey", ...legs, ...bars, kit.translate(kit.cylinder(leg!, high * (1 - up!) + leg!, { segments: sides! }), [x!, y!, z + high * up! - leg!]));
  },
};
