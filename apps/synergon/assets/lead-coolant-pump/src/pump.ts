// What hangs in the lead: the shaft, the wheel, the bowl with the vanes, the bearing that runs in the lead. The column round it: outside.ts. Sizes: params/pump.toml.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import { Skin, TAU, polar, turned } from "../../../generator/skin.ts";
import { bladeRow } from "../../../generator/blades.ts";
import { BIG, HAND, heads, look, points, ring, through } from "./lib/shapes.ts";

export const components: GroupModule["components"] = {
  C_shaft(c) {
    const { k, gap } = look(c), [ro, ri, z0, z1] = c.arr("shaft.tube") as number[], plug = c.p("shaft.plug"), low = c.arr("shaft.low") as Vec2[], high = c.arr("shaft.high") as Vec2[], [s0, s1] = c.arr("clutch.sleeve") as Vec2, [, , c0, c1] = c.arr("clutch.ring") as number[], in_ = ri! - gap;
    const pipe = turned(k, [[ri!, z0!], [ro!, z0!], [ro!, z1!], [ri!, z1!]], BIG);
    const top: Vec2[] = [[0, z1! - plug], [in_, z1! - plug], [in_, z1! + gap], ...high.map(([r, z], i): Vec2 => [r, i ? z : z + gap]), [0, high.at(-1)![1]]], end: Vec2[] = [[0, z0! + plug], [in_, z0! + plug], [in_, z0! - gap], ...low.map(([r, z], i): Vec2 => [r, i ? z : z - gap]), [0, low.at(-1)![1]]];
    return [k.part("shaft_steel", pipe, turned(k, top, HAND), turned(k, end, HAND)), k.part("clutch_steel", ring(k, s0, s1, c0!, c1!, gap, HAND))];
  },
  C_impeller(c) {
    const { k, e } = look(c), s = new Skin(), [z0, z1] = c.arr("wheel.z") as Vec2, line = (key: string) => (c.arr(key) as number[]).map((r, i, a): Vec2 => [r, z0 + (z1 - z0) * i / (a.length - 1)]), hub = line("wheel.hub"), [bore, foot] = c.arr("wheel.bore") as Vec2;
    const row = bladeRow(s, { count: c.p("wheel.blades"), low: through(hub), high: through(line("wheel.tip")), angles: c.arr("wheel.blade_angles") as [Vec2, Vec2], turn: -1, thickness: c.p("wheel.blade"), along: 14, across: 4, between: 5, free: true });
    const rest = s.lathe([[hub[0]![0] - e, z0 + e / 2], [bore, z0 + e / 2], [bore, foot], [hub.at(-1)![0] - e, foot]], BIG);
    s.zip(row.low[0], rest[0]); s.zip(row.low[1], rest[1]);
    return k.part("wheel_steel", s.solid(k, 40));
  },
  /** One casting: the wall that narrows round the wheel and widens after it, the vanes, and the body in the middle with the bearing. Its flange and bolts at the top. */
  C_bowl(c) {
    const { k, e } = look(c), s = new Skin(), inner = c.arr("bowl.inner") as Vec2[], spread = c.arr("bowl.spread") as Vec2[], core = c.arr("bowl.core") as Vec2[], outer = c.arr("bowl.outer") as Vec2[], [tip, room, deep] = c.arr("bowl.core_end") as Vec3;
    const row = bladeRow(s, { count: c.p("bowl.vanes"), low: through(core), high: through(spread), angles: c.arr("bowl.vane_angles") as [Vec2, Vec2], turn: 1, thickness: c.p("bowl.vane"), along: 14, across: 3, between: 6, free: false });
    const wall = s.lathe([...outer, ...points(inner, 14).slice(0, -1)], BIG); s.zip(row.high![1], wall[0]); s.zip(row.high![0], wall[1]);
    const [r0, z0] = core[0]!, end = core.at(-1)!, bore = s.lathe([[r0 - e, z0 + e / 2], [room, z0 + e / 2], [room, deep]], HAND); s.zip(row.low[0], bore[0]); s.fan(bore[1], [0, 0, deep]);
    const nose = s.lathe([[end[0] * 0.55, end[1] - (end[1] - tip) * 0.7]], HAND); s.zip(row.low[1], nose[0]); s.fan(nose[0], [0, 0, tip]);
    const [f0, f1, z2, z3] = c.arr("bowl.flange") as number[], n = c.p("bowl.bolt_count"), [pitch, thread, flats, high, reach] = c.arr("bowl.bolts") as number[], back = c.p("look.gap");
    const flange = turned(k, [[f0!, z2!], [f1! - e, z2!], [f1!, z2! + e], [f1!, z3! - back], [f0!, z3! - back]], BIG, { holes: { count: n, pitch: pitch!, radius: thread! / 2 + e / 2, sides: 10 } });
    const shank = k.merge(Array.from({ length: n }, (_, i) => k.translate(k.cylinder(thread! / 2, reach! + z3! - z2! + high! / 2, { segments: 10 }), polar(pitch!, i / n * TAU, z2! - high! / 2))));
    return [k.part("bowl_steel", s.solid(k, 40), flange), k.part("fastener", heads(k, n, pitch!, flats!, high!, z2! - high! - back), shank)];
  },
  C_lead_bearing(c) { const { k, e } = look(c), [z0, z1] = c.arr("lead_bearing.z") as Vec2, [, , r0, r1] = c.arr("lead_bearing.r") as number[]; return k.part("carbide", ring(k, r0!, r1!, z0, z1, e, HAND)); },
  C_lead_bearing_sleeve(c) {
    const { k, e } = look(c), [z0, z1] = c.arr("lead_bearing.z") as Vec2, [r0, r1] = c.arr("lead_bearing.r") as Vec2, [b, n0, n1, rn] = c.arr("shaft.nut") as number[];
    return [k.part("carbide", ring(k, r0, r1, z0, z1, e, HAND)), k.part("shaft_steel", ring(k, b!, rn!, n0!, n1!, e, HAND))];
  },
};
