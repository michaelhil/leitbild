// What hangs in the lead: the column with the head it hangs on, the shaft, the wheel, the bowl with the vanes, the bearing that runs in the lead. Sizes: params/pump.toml.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import { Skin, TAU, polar, turned } from "../../../generator/skin.ts";
import { lattice } from "../../../generator/lattice.ts";
import { bladeRow } from "../../../generator/blades.ts";
import { BIG, HAND, heads, look, points, ring, through } from "./lib/shapes.ts";

/** The column's tube: the window towards the steam generator (-X), and gas holes on the other three sides above the lead. */
function tube(c: Ctx) {
  const [ro, ri] = c.arr("column.r") as Vec2, [low, high, wide] = c.arr("column.window") as Vec3, [v0, v1, vw] = c.arr("column.vents") as Vec3, [, z1] = c.arr("column.joint") as Vec2, [, foot] = c.arr("column.flange") as Vec2, g = c.p("look.gap");
  const w = Math.asin(wide / ro), v = vw / 2 / ro, holes = [0, TAU / 4, -TAU / 4], cuts = [-Math.PI + w, Math.PI - w, ...holes.flatMap((a) => [a - v, a + v])], step = TAU / BIG;
  const angles = [...cuts, ...Array.from({ length: BIG }, (_, i) => -Math.PI + i * step).filter((a) => !cuts.some((q) => Math.abs(q - a) < step / 3))].sort((a, b) => a - b), rows = [z1 - 4 * g, low, high, v0, v1, foot + 4 * g];
  const mid = (i: number) => (angles[i]! + (angles[i + 1] ?? angles[0]! + TAU)) / 2;
  return lattice(angles.length, rows.length - 1, (i, j, s) => polar(s ? ro : ri, angles[i]!, rows[j]!), { wrap: true, open: (i, j) => j === 1 ? Math.abs(mid(i)) > Math.PI - w : j === 3 && holes.some((a) => Math.abs(mid(i) - a) < v) });
}

export const components: GroupModule["components"] = {
  C_column(c) {
    const { k, e, soft } = look(c), [ro] = c.arr("column.r") as Vec2, [rf, z0, z1, hole] = c.arr("column.flange") as number[], [j0, j1, bore] = c.arr("column.joint") as Vec3, n = c.p("bowl.bolt_count"), [pitch, thread] = c.arr("bowl.bolts") as Vec2, [at, bolt] = c.arr("head_bolts.at") as Vec2;
    const head = turned(k, [[hole!, z0!], [rf! - e, z0!], [rf!, z0! + e], [rf!, z1! - soft], [rf! - soft, z1!], [hole!, z1!]], BIG, { holes: { count: c.p("head_bolts.count"), pitch: at, radius: bolt / 2 + e, sides: 12 } });
    const end = turned(k, [[bore, j0], [ro, j0], [ro, j1], [bore, j1]], BIG, { holes: { count: n, pitch, radius: thread / 2 + e / 2, sides: 10 } });
    // two lugs to lift it by: each an upright plate with an eye, along the radius
    const [l0, l1, top, thick, eye] = c.arr("column.lug") as number[], wide = l1! - l0!, a = c.p("column.lug_at"), up = top! - z1!;
    const plate = k.translate(k.rotate(lattice(24, 1, (i, j, s) => { const q = i / 24 * TAU, x = Math.cos(q), y = Math.sin(q), far = 1 / Math.max(Math.abs(x) / (wide / 2), Math.abs(y) / (up / 2)), r = j ? Math.min(far, wide * 0.62) : eye! * 0.8; return [x * r, y * r, s ? thick! / 2 : -thick! / 2]; }, { wrap: true }), [1, 0, 0], TAU / 4), [(l0! + l1!) / 2, 0, z1! + up / 2 - c.p("look.gap")]);
    return k.part("column_steel", head, tube(c), end, k.rotate(plate, [0, 0, 1], a), k.rotate(plate, [0, 0, 1], a + TAU / 2));
  },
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
