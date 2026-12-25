// What stands on the lid in cool air: the seal that holds the argon, the bearing and the one-way clutch, the flywheel, the rotor of the motor. Stand, hood and motor: outside.ts.
// Sizes: params/head.toml.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import { TAU, around, mix, polar, turned } from "../../../generator/skin.ts";
import { lattice, pipe } from "../../../generator/lattice.ts";
import { BIG, HAND, SMALL, heads, lathe, look, ring, slab } from "./lib/shapes.ts";

/** How far round one of the clutch's ramps a place is, 0 to 1; a roller stands free where a quarter of it is past. */
const RAMP = [0, 25, 50, 75, 97], FREE = 25;

export const components: GroupModule["components"] = {
  C_head_gasket(c) { const { k } = look(c), [r0, r1, t] = c.arr("head_bolts.gasket") as Vec3, g = c.p("look.gap"); return k.part("gasket", ring(k, r0, r1, g / 2, t, g, BIG)); },
  C_head_bolts(c) {
    const { k } = look(c), [r, d, flats, high, washer] = c.arr("head_bolts.at") as number[], n = c.p("head_bolts.count"), [, , top] = c.arr("column.flange") as Vec3, g = c.p("look.gap"), under = high! / 4;
    const one = [k.translate(k.cylinder(washer!, under - g, { segments: SMALL * 2 }), [r!, 0, top + g]), k.translate(k.cylinder(d! / 2, top + under - 4 * g, { segments: SMALL }), [r!, 0, 4 * g])];
    return k.part("fastener", around(k, k.merge(...one), n), heads(k, n, r!, flats!, high!, top + under));
  },
  C_gas_seal(c) {
    const { k, e } = look(c), body = c.arr("gas_seal.body") as Vec2[], [room, r0, r1] = c.arr("gas_seal.room") as Vec3, [a, b] = c.arr("gas_seal.ring_r") as Vec2, bore = body[0]![0], [pitch, flats, high] = c.arr("gas_seal.bolts") as Vec3, n = c.p("gas_seal.bolt_count"), g = c.p("look.gap");
    const [po, pi, z, far] = c.arr("gas_seal.pipe") as number[], at = c.p("gas_seal.pipe_at"), wall = body[3]![0], way = (r: number): Vec3 => polar(r, at, z!);
    return [k.part("seal_steel", lathe(k, [...body.map(([r, h]): [number, number, number] => [r, h, e]), [bore, r1], [room, r1], [room, r0], [bore, r0]], HAND)), k.part("seal_ring", ...(c.arr("gas_seal.rings") as Vec2[]).map(([z0, z1]) => ring(k, a, b, z0, z1, e, HAND))),
      k.part("fastener", heads(k, n, pitch, flats, high, body[2]![1] + g)), k.part("gas_pipe", pipe([way(wall - e), way(far!)], po!, pi!, SMALL))];
  },
  C_top_bearing(c) {
    const { k, e } = look(c), g = c.p("look.gap"), rows = c.arr("bearing.rows") as Vec3, [a0, a1, b0, b1, high] = c.arr("bearing.ring") as number[], r = c.p("bearing.ball"), count = c.p("bearing.ball_count"), mid = (a1! + b0!) / 2, h = high! / 2 - g;
    const barrel = lathe(k, [[0, -h * 0.8], [r * 0.6, -h * 0.8], [r - g, -h * 0.3], [r - g, h * 0.3], [r * 0.6, h * 0.8], [0, h * 0.8]], SMALL);
    return [k.part("housing_paint", lathe(k, (c.arr("bearing.housing") as Vec2[]).map(([x, z]) => [x, z, e]), BIG)),
      k.part("bearing_steel", ...rows.flatMap((z) => [ring(k, a0!, a1!, z - h, z + h, e, HAND), ring(k, b0!, b1! - g, z - h, z + h, e, HAND), around(k, k.translate(barrel, [mid, 0, z]), count)]))];
  },
  /** Its inside narrows ten times round: a roller that is carried to the narrow end sticks between ring and shaft. */
  C_clutch_ring(c) {
    const { k } = look(c), [wide, ro, z0, z1] = c.arr("clutch.ring") as number[], ramp = c.p("clutch.ramp"), n = c.p("clutch.count"), step = TAU / n, m = RAMP.length;
    // turned a quarter of a ramp on, so that the free rollers stand at angle 0, one tenth of the way round, and so on; narrower the further back (against the turning) one goes
    const angle = (i: number) => (Math.floor(i / m) - (RAMP[i % m]! - FREE) / 100) * step, order = Array.from({ length: n * m }, (_, i) => i).sort((a, b) => angle(a) - angle(b));
    return k.part("clutch_steel", lattice(n * m, 1, (i, j, s) => { const q = order[i]!; return polar(s ? ro! : wide! - ramp * RAMP[q % m]! / 100, angle(q), j ? z1! : z0!); }, { wrap: true }));
  },
  C_clutch_rollers(c) { const { k, e } = look(c), [r, pitch, z0, z1] = c.arr("clutch.rollers") as number[]; return k.part("roller_red", around(k, k.translate(k.cylinder(r!, z1! - z0!, { segments: SMALL * 2, bevel: e }), [pitch!, 0, z0!]), c.p("clutch.count"))); },
  C_flywheel(c) {
    const { k, e, soft } = look(c), R = c.p("flywheel.diameter") / 2, [z0, z1] = c.arr("flywheel.disc") as Vec2, [bore, rh, h0, h1] = c.arr("flywheel.hub") as number[], [m0, m1, wide, t] = c.arr("flywheel.mark") as number[], g = c.p("look.gap");
    const stripe = slab(k, [m0!, -wide! / 2, z1 + g], [m1!, wide! / 2, z1 + t!]), down = slab(k, [R + g / 2, -wide! / 2, z0 + soft * 2], [R + t!, wide! / 2, z1 - soft * 2]);
    return [k.part("flywheel_steel", lathe(k, [[bore!, h0!, e], [rh!, h0!, e], [rh!, z0, soft], [R, z0, soft], [R, z1, soft], [rh!, z1, soft], [rh!, h1!, e], [bore!, h1!, e]])), k.part("mark_white", ...[0, TAU / 2].flatMap((a) => [k.rotate(stripe, [0, 0, 1], a), k.rotate(down, [0, 0, 1], a)]))];
  },
  C_motor_rotor(c) {
    const { k, e, soft } = look(c), [R, z0, z1, r] = c.arr("motor.rotor") as number[], [s0, s1, rc, sc] = c.arr("motor.shaft") as number[], [, , h0] = c.arr("motor.hood") as Vec3, fan = R! + soft * 4;
    return [k.part("shaft_steel", lathe(k, [[0, s0!], [rc!, s0!, e], [rc!, sc!, e], [r!, sc!, soft], [r!, s1!, e], [0, s1!]], HAND)), k.part("rotor_iron", ring(k, r! + c.p("look.gap"), R!, z0!, z1!, e)), k.part("seal_ring", ring(k, r! + c.p("look.gap"), fan, h0 + soft * 4, h0 + soft * 6, e, HAND))];
  },
};
