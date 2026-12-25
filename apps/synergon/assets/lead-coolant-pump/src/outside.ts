// What is seen of the pump from outside, all that its light version draws: the column with the head it hangs on, the bowl at its lower end, the bearing stand, the hood of the flywheel, the motor.
// Sizes: params/pump.toml, params/head.toml; what the light version draws no finer or leaves out: params/light.toml.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import { Skin, TAU, mix, polar, turned } from "../../../generator/skin.ts";
import { lattice } from "../../../generator/lattice.ts";
import { bladeRow } from "../../../generator/blades.ts";
import { liftingEye, weldBead } from "../../../generator/machine-dress.ts";
import { HAND, heads, lathe, look, points, ring, slab, through } from "./lib/shapes.ts";

/** The column's tube: the window towards the steam generator (-X), and gas holes on the other three sides above the lead. */
function tube(c: Ctx) {
  const [ro, ri] = c.arr("column.r") as Vec2, [low, high, wide] = c.arr("column.window") as Vec3, [v0, v1, vw] = c.arr("column.vents") as Vec3, [, z1] = c.arr("column.joint") as Vec2, [, foot] = c.arr("column.flange") as Vec2, g = c.p("look.gap"), big = c.p("outside.round");
  const w = Math.asin(wide / ro), v = vw / 2 / ro, holes = [0, TAU / 4, -TAU / 4], cuts = [-Math.PI + w, Math.PI - w, ...holes.flatMap((a) => [a - v, a + v])], step = TAU / big;
  const angles = [...cuts, ...Array.from({ length: big }, (_, i) => -Math.PI + i * step).filter((a) => !cuts.some((q) => Math.abs(q - a) < step / 3))].sort((a, b) => a - b), rows = [z1 - 4 * g, low, high, v0, v1, foot + 4 * g];
  const mid = (i: number) => (angles[i]! + (angles[i + 1] ?? angles[0]! + TAU)) / 2;
  return lattice(angles.length, rows.length - 1, (i, j, s) => polar(s ? ro : ri, angles[i]!, rows[j]!), { wrap: true, open: (i, j) => j === 1 ? Math.abs(mid(i)) > Math.PI - w : j === 3 && holes.some((a) => Math.abs(mid(i) - a) < v) });
}

/** One casting: the wall that narrows round the wheel and widens after it, the vanes, and the body in the middle with the bearing. Its flange and bolts at the top. */
function bowl(c: Ctx) {
  const { k, e, big, fine } = look(c), s = new Skin(), inner = c.arr("bowl.inner") as Vec2[], spread = c.arr("bowl.spread") as Vec2[], core = c.arr("bowl.core") as Vec2[], outer = c.arr("bowl.outer") as Vec2[], [tip, room, deep] = c.arr("bowl.core_end") as Vec3;
  const [f0, f1, z2, z3] = c.arr("bowl.flange") as number[], [throat, past] = inner.at(-2)!;
  const [pitch, thread, flats, high, reach] = c.arr("bowl.bolts") as number[];
  // the light version: the wall and its flange, without vanes and body; one ring inside the column's wall stands for the ends of the bolts
  if (!fine) return [k.part("bowl_steel", lathe(k, [...outer.slice(0, -1), [outer.at(-1)![0], z2!], [f1!, z2!], [f1!, z3!], [pitch! + thread! / 2, z3!], [pitch! + thread! / 2, z3! + reach!], [pitch! - thread! / 2, z3! + reach!], [pitch! - thread! / 2, z3!], [throat, z3!], [throat, past], spread.at(-1)!].map(([r, z]) => [r, z, 0]), big))];
  const row = bladeRow(s, { count: c.p("bowl.vanes"), low: through(core), high: through(spread), angles: c.arr("bowl.vane_angles") as [Vec2, Vec2], turn: 1, thickness: c.p("bowl.vane"), along: 14, across: 3, between: 6, free: false });
  const wall = s.lathe([...outer, ...points(inner, 14).slice(0, -1)], big); s.zip(row.high![1], wall[0]); s.zip(row.high![0], wall[1]);
  const [r0, z0] = core[0]!, end = core.at(-1)!, bore = s.lathe([[r0 - e, z0 + e / 2], [room, z0 + e / 2], [room, deep]], HAND); s.zip(row.low[0], bore[0]); s.fan(bore[1], [0, 0, deep]);
  const nose = s.lathe([[end[0] * 0.55, end[1] - (end[1] - tip) * 0.7]], HAND); s.zip(row.low[1], nose[0]); s.fan(nose[0], [0, 0, tip]);
  const n = c.p("bowl.bolt_count"), back = c.p("look.gap");
  const flange = turned(k, [[f0!, z2!], [f1! - e, z2!], [f1!, z2! + e], [f1!, z3! - back], [f0!, z3! - back]], big, { holes: { count: n, pitch: pitch!, radius: thread! / 2 + e / 2, sides: 10 } });
  const shank = k.merge(Array.from({ length: n }, (_, i) => k.translate(k.cylinder(thread! / 2, reach! + z3! - z2! + high! / 2, { segments: 10 }), polar(pitch!, i / n * TAU, z2! - high! / 2))));
  return [k.part("bowl_steel", s.solid(k, 40), flange), k.part("fastener", heads(k, n, pitch!, flats!, high!, z2! - high! - back), shank)];
}

export const components: GroupModule["components"] = {
  C_column(c) {
    const { k, e, soft, big, fine } = look(c), [ro] = c.arr("column.r") as Vec2, [rf, z0, z1, hole] = c.arr("column.flange") as number[], [j0, j1, bore] = c.arr("column.joint") as Vec3, n = c.p("bowl.bolt_count"), [pitch, thread] = c.arr("bowl.bolts") as Vec2, [at, bolt] = c.arr("head_bolts.at") as Vec2;
    const head = turned(k, [[hole!, z0!], [rf! - e, z0!], [rf!, z0! + e], [rf!, z1! - soft], [rf! - soft, z1!], [hole!, z1!]], big, fine ? { holes: { count: c.p("head_bolts.count"), pitch: at, radius: bolt / 2 + e, sides: 12 } } : {});
    const end = turned(k, [[bore, j0], [ro, j0], [ro, j1], [bore, j1]], big, fine ? { holes: { count: n, pitch, radius: thread / 2 + e / 2, sides: 10 } } : {});
    // two lugs to lift it by: each an upright plate with an eye, along the radius
    const [l0, l1, top, thick, eye] = c.arr("column.lug") as number[], wide = l1! - l0!, a = c.p("column.lug_at"), up = top! - z1!;
    const plate = k.translate(k.rotate(lattice(24, 1, (i, j, s) => { const q = i / 24 * TAU, x = Math.cos(q), y = Math.sin(q), far = 1 / Math.max(Math.abs(x) / (wide / 2), Math.abs(y) / (up / 2)), r = j ? Math.min(far, wide * 0.62) : eye! * 0.8; return [x * r, y * r, s ? thick! / 2 : -thick! / 2]; }, { wrap: true }), [1, 0, 0], TAU / 4), [(l0! + l1!) / 2, 0, z1! + up / 2 - c.p("look.gap")]);
    // the seams between the lengths the column is welded of; the light version has none
    const [bead, proud] = c.arr("column.weld") as Vec2, welds = fine ? (c.arr("column.welds") as number[]).map((z) => k.translate(weldBead(k, ro, bead, proud, big), [0, 0, z])) : [];
    return k.part("column_steel", head, tube(c), end, k.rotate(plate, [0, 0, 1], a), k.rotate(plate, [0, 0, 1], a + TAU / 2), ...welds);
  },
  C_bowl: bowl,
  C_bearing_stand(c) {
    const { k, e, soft, big, fine } = look(c), [rf, z0, z1] = c.arr("stand.foot") as Vec3, [o0, i0, o1, i1] = c.arr("stand.wall") as number[], [rd, d0, d1, hole] = c.arr("stand.deck") as number[], [s0, , h0, h1] = c.arr("stand.shelf") as number[], [w0, w1] = c.arr("stand.openings") as Vec2, half = c.p("stand.opening_half"), g = c.p("look.gap");
    const rows = [z1 - g, w0, w1, d0! + g], share = (z: number) => (z - z1) / (d0! - z1), wide = Math.round(half / TAU * big), quarter = big / 4;
    const wall = lattice(big, 3, (i, j, s) => polar(mix(s ? o0! : i0!, s ? o1! : i1!, share(rows[j]!)), i / big * TAU, rows[j]!), { wrap: true, open: (i, j) => { const q = (i + quarter / 2) % quarter; return j === 1 && Math.abs(((i % quarter) + 1 / 2) - quarter / 2) < wide && q >= 0; } });
    const inside = (z: number) => mix(i0!, i1!, share(z)) + e, foot = lathe(k, [[i0!, z0, 0], [rf, z0, e], [rf, z1, soft], [i0!, z1, 0]], big), deck = lathe(k, [[hole!, d0!, e], [rd!, d0!, e], [rd!, d1!, e], [hole!, d1!, e]], big);
    const shelf = turned(k, [[s0!, h0!], [inside(h0!), h0!], [inside(h1!), h1!], [s0!, h1!]], big), [pitch, flats, high] = c.arr("stand.bolts") as Vec3;
    // the light version has neither shaft nor bearing: a plain body stands for them, so that nobody looks through the stand
    const body = fine ? [] : [lathe(k, [[0, z1, 0], [(c.arr("bearing.housing") as Vec2[])[1]![0], z1, 0], [(c.arr("bearing.housing") as Vec2[])[1]![0], d0!, 0], [0, d0!, 0]], big)];
    return [k.part("stand_paint", wall, foot, deck, shelf, ...body), ...(fine ? [k.part("fastener", heads(k, c.p("stand.bolt_count"), pitch, flats, high, z1 + g, TAU / (2 * c.p("stand.bolt_count"))))] : [])];
  },
  C_flywheel_casing(c) {
    const { k, e, soft, big, fine } = look(c), [ro, ri, z0, z1] = c.arr("casing.shell") as number[], [under, hole] = c.arr("casing.top") as Vec2, [w0, w1] = c.arr("casing.windows") as Vec2, g = c.p("look.gap"), rows = [z0!, w0, w1, under + g], part = big / 8;
    return k.part("casing_paint", lattice(big, 3, (i, j, s) => polar(s ? ro! : ri!, i / big * TAU, rows[j]!), { wrap: true, open: (i, j) => fine && j === 1 && i % part < part / 2 }), lathe(k, [[hole, under, e], [ro!, under, 0], [ro!, z1!, soft], [hole, z1!, e]], big));
  },
  C_motor(c) {
    const { k, e, soft, big, fine } = look(c), g = c.p("look.gap"), [ro, ri, z0, z1] = c.arr("motor.frame") as number[], [far, thick, f0, f1] = c.arr("motor.fins") as number[], n = c.p("motor.fin_count"), [bore, e0, e1] = c.arr("motor.end") as Vec3, [ho, hi, h0, h1] = c.arr("motor.hood") as number[], [so, si, s0, s1] = c.arr("motor.stator") as number[], [wo, wi, out] = c.arr("motor.ends") as Vec3;
    const [b0, b1, wide, l0, l1] = c.arr("motor.box") as number[], at = c.p("motor.box_at"), fin = slab(k, [ro! - e, -thick! / 2, f0!], [far!, thick! / 2, f1!]), step = TAU / n, free = Array.from({ length: n }, (_, i) => i * step).filter((a) => Math.abs(Math.sin((a - at) / 2)) > wide! / ro! / 3);
    const box = k.rotate(slab(k, [b0!, -wide! / 2, l0!], [b1!, wide! / 2, l1!], soft), [0, 0, 1], at), door = k.rotate(slab(k, [b1! + g, -wide! / 2 + soft * 2, l0! + soft * 2], [b1! + soft, wide! / 2 - soft * 2, l1! - soft * 2], e), [0, 0, 1], at);
    // two lifting eyes on the housing, standing out between the ribs; the light version has none
    const [bar, hole, stem, high] = c.arr("motor.eyes") as number[], eyes = fine ? (c.arr("motor.eyes_at") as number[]).map((a) => k.rotate(k.translate(k.rotate(liftingEye(k, bar!, hole!, stem!), [0, 1, 0], TAU / 4), [ro! - e, 0, high!]), [0, 0, 1], a)) : [];
    return [k.part("motor_paint", lathe(k, (c.arr("motor.bell") as Vec2[]).map(([r, z]) => [r, z, e]), big), ring(k, ri!, ro!, z0! - g, z1! + g, e, big), ...free.map((a) => k.rotate(fin, [0, 0, 1], a)), ...eyes, ring(k, bore, ro!, e0, e1, e, big), lathe(k, [[ho!, h0!, e], [ho!, h1!, soft * 2], [bore, h1!, e], [bore, h1! - (ho! - hi!), e], [hi!, h1! - (ho! - hi!), 0], [hi!, h0!, e]], big)),
      ...(fine ? [k.part("stator_iron", ring(k, si!, so!, s0!, s1!, e)), k.part("copper", ring(k, wi, wo, s0! - out, s0! - g, soft), ring(k, wi, wo, s1! + g, s1! + out, soft))] : []), k.part("box_paint", box, door)];
  },
};
