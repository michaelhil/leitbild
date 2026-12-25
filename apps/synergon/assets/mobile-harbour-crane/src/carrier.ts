// What stands still: the wheeled carrier with its driver's cab and generator, and the stabilisers it stands on when it works. The carrier lies along the quay (Y).
import type { GroupModule } from "../../../generator/assemble.ts";
import type { Mesh } from "../../../generator/kit.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import { along, beam, slab } from "../../quay-gantry-crane/src/lib/steel.ts";

const both = [1, -1], mid = (m: number, w: number): Vec2 => [m - w / 2, m + w / 2], side = (s: number, from: number, to: number): Vec2 => s > 0 ? [from, to] : [-to, -from];
export const components: GroupModule["components"] = {
  C_carrier: (c) => {
    const { kit: k } = c, [fx, fy, z0, z1] = c.arr("carrier.frame") as number[], [bx, by, bw, b0, b1] = c.arr("stabiliser.box") as number[], [cr, c1] = c.arr("carrier.column") as Vec2, [rr, r1] = c.arr("carrier.ring") as Vec2, n = c.p("fine.wheel"), cab = c.arr("carrier.cab") as number[], gen = c.arr("carrier.generator") as number[], [pane, pz0, pz1] = c.arr("carrier.panes") as Vec3;
    const body = (b: number[]) => slab(k, [b[0]!, b[1]!], [b[2]!, b[3]!], [z1!, b[4]!]), steel = [slab(k, mid(0, 2 * fx!), mid(0, 2 * fy!), [z0!, z1!]), ...both.map((s) => slab(k, mid(0, 2 * bx!), mid(s * by!, bw!), [b0!, b1!])), k.translate(k.cylinder(cr, c1 - z1!, { segments: n }), [0, 0, z1!])];
    const glass = [slab(k, [cab[0]! + pane, cab[1]! - pane], [cab[2]! - pane / 4, cab[2]!], [z1! + pz0, z1! + pz1]), slab(k, [cab[1]!, cab[1]! + pane / 4], [cab[2]! + pane, cab[3]! - pane], [z1! + pz0, z1! + pz1])];
    return [k.part("steel_pale", ...steel), k.part("house_dark", body(cab), body(gen)), k.part("steel_dark", ...glass, k.translate(k.cylinder(rr, r1 - c1, { segments: n }), [0, 0, c1]))];
  },
  C_axles: (c) => {
    const { kit: k } = c, [r, wide, hub, up] = c.arr("axle.wheel") as number[], lanes = c.arr("axle.lanes") as Vec2, [bx, by, bz] = c.arr("axle.block") as Vec3, [fx, , z0] = c.arr("carrier.frame") as number[], n = c.p("fine.wheel"), dark: Mesh[] = [], hubs: Mesh[] = [], steel: Mesh[] = [];
    for (const y of c.arr("axle.at") as number[]) for (const s of both) {
      for (const x of lanes) dark.push(along(k, side(s, x - wide! / 2, x + wide! / 2), y, up!, r!, n));
      hubs.push(along(k, side(s, lanes[1] + wide! / 2, lanes[1] + wide! / 2 + hub! / 6), y, up!, hub!, c.p("fine.round")), along(k, side(s, fx! - bx, lanes[0] - wide! / 2), y, up!, hub! / 3, c.p("fine.small")));
      steel.push(slab(k, side(s, fx! - bx, fx!), mid(y, by), [up! - bz, z0!]));
    }
    return [k.part("tyre_black", ...dark), k.part("cab_light", ...hubs), k.part("steel_dark", ...steel)];
  },
  C_stabilisers: (c) => {
    const { kit: k } = c, [bx, by] = c.arr("stabiliser.box") as number[], [ax, aw, a0, a1] = c.arr("stabiliser.arm") as number[], [px, py] = c.arr("stabiliser.at") as Vec2, [jr, sleeve] = c.arr("stabiliser.jack") as Vec2, [lx, ly, lz, rib] = c.arr("stabiliser.pad") as number[], step = c.p("stabiliser.step"), steel: Mesh[] = [], pads: Mesh[] = [], rods: Mesh[] = [];
    for (const s of both) for (const e of both) {
      steel.push(slab(k, side(s, bx!, ax!), mid(e * by!, aw!), [a0!, a1!]), k.translate(k.cylinder(sleeve, a0! - (a0! + lz!) / 2, { segments: c.p("fine.round") }), [s * px, e * py, (a0! + lz!) / 2]));
      rods.push(k.translate(k.cylinder(jr, (a0! + lz!) / 2 - lz!, { segments: c.p("fine.round") }), [s * px, e * py, lz!]));
      pads.push(slab(k, mid(s * px, lx!), mid(e * py, ly!), [0, rib!]), slab(k, mid(s * px, lx! / 3), mid(e * py, ly! * step), [rib!, lz!]), slab(k, mid(s * px, lx! * step), mid(e * py, lx!), [rib!, lz!]));
    }
    return [k.part("steel_pale", ...steel), k.part("rail_orange", ...pads), k.part("rod_bright", ...rods)];
  },
  C_carrier_ladder: (c) => {
    const { kit: k } = c, [wide, t, pitch] = c.arr("ladder.size") as Vec3, [x, y, z0, z1] = c.arr("ladder.at") as number[], out: Mesh[] = [];
    for (const s of both) out.push(beam(k, [x!, y! + (s * wide) / 2, z0!], [x!, y! + (s * wide) / 2, z1!], t, t));
    for (let z = z0! + pitch / 2; z < z1!; z += pitch) out.push(beam(k, [x!, y! - wide / 2, z], [x!, y! + wide / 2, z], t / 2, t / 2));
    return k.part("rail_orange", ...out);
  },
};
