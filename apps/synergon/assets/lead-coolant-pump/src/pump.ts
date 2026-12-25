// What hangs in the lead: the shaft, the wheel, the bearing that runs in the lead. The column round them and the bowl: outside.ts. Sizes: params/pump.toml.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import { Skin, turned } from "../../../generator/skin.ts";
import { bladeRow } from "../../../generator/blades.ts";
import { BIG, HAND, look, ring, through } from "./lib/shapes.ts";

export const components: GroupModule["components"] = {
  C_shaft(c) {
    const { k, gap } = look(c), [ro, ri, z0, z1] = c.arr("shaft.tube") as number[], plug = c.p("shaft.plug"), low = c.arr("shaft.low") as Vec2[], high = c.arr("shaft.high") as Vec2[], [s0, s1] = c.arr("clutch.sleeve") as Vec2, [, , c0, c1] = c.arr("clutch.ring") as number[], in_ = ri! - gap;
    const pipe = turned(k, [[ri!, z0!], [ro!, z0!], [ro!, z1!], [ri!, z1!]], BIG);
    const top: Vec2[] = [[0, z1! - plug], [in_, z1! - plug], [in_, z1! + gap], ...high.map(([r, z], i): Vec2 => [r, i ? z : z + gap]), [0, high.at(-1)![1]]], end: Vec2[] = [[0, z0! + plug], [in_, z0! + plug], [in_, z0! - gap], ...low.map(([r, z], i): Vec2 => [r, i ? z : z - gap]), [0, low.at(-1)![1]]];
    return [k.part("shaft_steel", pipe, turned(k, top, HAND), turned(k, end, HAND)), k.part("clutch_steel", ring(k, s0, s1, c0!, c1!, gap, HAND))];
  },
  C_impeller(c) {
    const { k, e } = look(c), s = new Skin(), [z0, z1] = c.arr("wheel.z") as Vec2, line = (key: string) => (c.arr(key) as number[]).map((r, i, a): Vec2 => [r, z0 + (z1 - z0) * i / (a.length - 1)]), hub = line("wheel.hub"), [bore, foot] = c.arr("wheel.bore") as Vec2;
    const row = bladeRow(s, { count: c.p("wheel.blades"), low: through(hub), high: through([0, 1 / 2, 1].map((t): Vec2 => [c.p("wheel.diameter") / 2, z0 + (z1 - z0) * t])), angles: c.arr("wheel.blade_angles") as [Vec2, Vec2], turn: -1, thickness: c.p("wheel.blade"), along: 14, across: 4, between: 5, free: true });
    const rest = s.lathe([[hub[0]![0] - e, z0 + e / 2], [bore, z0 + e / 2], [bore, foot], [hub.at(-1)![0] - e, foot]], BIG);
    s.zip(row.low[0], rest[0]); s.zip(row.low[1], rest[1]);
    return k.part("wheel_steel", s.solid(k, 40));
  },
  C_lead_bearing(c) { const { k, e } = look(c), [z0, z1] = c.arr("lead_bearing.z") as Vec2, [, , r0, r1] = c.arr("lead_bearing.r") as number[]; return k.part("carbide", ring(k, r0!, r1!, z0, z1, e, HAND)); },
  C_lead_bearing_sleeve(c) {
    const { k, e } = look(c), [z0, z1] = c.arr("lead_bearing.z") as Vec2, [r0, r1] = c.arr("lead_bearing.r") as Vec2, [b, n0, n1, rn] = c.arr("shaft.nut") as number[];
    return [k.part("carbide", ring(k, r0, r1, z0, z1, e, HAND)), k.part("shaft_steel", ring(k, b!, rn!, n0!, n1!, e, HAND))];
  },
};
