// Standpipes on the lid, the holders with their foils, and the pipes to the tank, broken off where some ten metres are left out. Sizes: params/pipes.toml.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Mesh } from "../../../generator/kit.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import { TAU, aim, around, hex, ringOf, turned } from "../../../generator/skin.ts";
import { bends, lattice, pipe } from "../../../generator/lattice.ts";
import { flange, lid, rounds, tube } from "./lib/places.ts";

const stands = (c: Ctx) => [c.p("stand.first"), c.p("stand.second")];
const holes = (c: Ctx) => { const [pitch, , radius] = c.arr("holder.bolt") as Vec3; return { count: c.p("holder.bolt_count"), pitch, radius, sides: rounds(c)[2] }; };
/** A plate of the holder or a flange beside it, round z, with holes for the bolts: from and to above the lid. */
const plate = (c: Ctx, [from, to]: Vec2) => ringOf(c.kit, tube(c).ri, c.p("holder.across") / 2, lid(c, from), lid(c, to), rounds(c)[0], (c.arr("look.edge") as Vec3)[0], holes(c));
const bolts = (c: Ctx): Mesh => {
  const k = c.kit, [pitch, r, , flats, high] = c.arr("holder.bolt") as number[], foot = c.p("holder.bolt_z"), [, top] = c.arr("spool.flange") as Vec2, one = k.merge([k.translate(k.cylinder(r!, top - foot, { segments: rounds(c)[2] }), [0, 0, lid(c, foot)]), k.translate(hex(k, flats!, high!), [0, 0, lid(c, top) + c.p("look.gap")])]);
  return around(k, k.translate(one, [pitch!, 0, 0]), c.p("holder.bolt_count"));
};
/** One of the four leaves of a foil, its origin on the line it folds about, outwards along x. `edge` keeps it off its neighbours. */
export function leaf(c: Ctx, from = -TAU / 8, to = TAU / 8): Mesh {
  const [r, high, t] = c.arr("foil.dome") as Vec3, hinge = c.p("foil.hinge"), low = high * (1 - (hinge / r) ** 2), slit = c.p("foil.slit"), [out, round] = c.arr("foil.grid") as Vec2, first = slit * 2;
  return lattice(round, out, (i, j, s) => {
    const q = first + (r - first) * j / out, off = Math.asin(Math.min(1, slit / q)) * (from > -TAU / 8 || to < TAU / 8 ? .5 : 1), a = from + off + (to - from - 2 * off) * i / round;
    return [q * Math.cos(a) - hinge, q * Math.sin(a), high * (1 - (q / r) ** 2) - low + (s ? t : 0)];
  });
}
const rim = (c: Ctx): Mesh => { const [ri, ro, t] = c.arr("foil.rim") as Vec3, k = c.kit; return turned(k, [[ri, 0], [ro, 0], [ro, t], [ri, t]], rounds(c)[0]); };
/** Where a pipe is broken off in the drawing: its end follows a wave. */
const torn = (c: Ctx) => { const wave = c.p("run.wave"), z0 = lid(c, c.p("spool.run")), r = tube(c).ro; return (p: Vec3): Vec3 => [p[0] + wave * Math.sin((p[2] - z0) / r * TAU / 2), p[1], p[2]]; };
/** The piece of a pipe that ends on the tank, from the break on. */
const last = (c: Ctx, [x, y]: Vec2) => {
  const k = c.kit, { ro, ri, bend, steps } = tube(c), [, hand] = rounds(c), z = lid(c, c.p("spool.run")), foot = c.p("tank.top") + c.p("look.gap"), [thick, wide] = c.arr("tank.nozzle") as Vec2, [, b] = c.arr("run.cut") as Vec2;
  return [pipe(bends([[b, y, z], [x, y, z], [x, y, foot]], bend, steps), ro, ri, hand, { start: torn(c) }), k.translate(flange(c, k, ri, wide, thick, 1, hand), [x, y, foot])];
};

export const components: GroupModule["components"] = {
  C_standpipes(c) {
    const k = c.kit, [, hand] = rounds(c), { ro, ri } = tube(c), carrier = c.arr("stand.flange") as Vec2;
    return k.part("pipe_steel", ...stands(c).flatMap((x) => [turned(k, [[ri, lid(c, -c.p("stand.foot"))], [ro, lid(c, -c.p("stand.foot"))], [ro, lid(c, carrier[0])], [ri, lid(c, carrier[0])]], hand), plate(c, carrier)].map((m) => k.translate(m, [x, 0, 0]))));
  },
  C_standpipe_insulation(c) {
    const k = c.kit, [big, hand] = rounds(c), [ri, ro, z0, z1] = c.arr("wool.ring") as number[], t = c.p("wool.skin"), g = c.p("look.gap"), [r, q, a, b] = c.arr("wool.cable") as number[], n = c.p("wool.cable_count"), both = (m: Mesh) => stands(c).map((x) => k.translate(m, [x, 0, 0]));
    const wool = turned(k, [[ri!, lid(c, z0!)], [ro! - t - g, lid(c, z0!)], [ro! - t - g, lid(c, z1!)], [ri!, lid(c, z1!)]], big), skin = turned(k, [[ro! - t, lid(c, z0!)], [ro!, lid(c, z0!)], [ro!, lid(c, z1!)], [ro! - t, lid(c, z1!)]], big);
    const turn = (z: number) => turned(k, Array.from({ length: 6 }, (_, i): Vec2 => [r! + q! * Math.cos(i / 6 * TAU), z + q! * Math.sin(i / 6 * TAU)]), hand);
    return [k.part("wool", ...both(wool)), k.part("wool_skin", ...both(skin)), k.part("heating_cable", ...Array.from({ length: n }, (_, i) => both(turn(lid(c, a! + (b! - a!) * i / (n - 1))))).flat())];
  },
  C_first_seat: (c) => c.kit.part("holder_steel", c.kit.translate(plate(c, c.arr("holder.seat") as Vec2), [c.p("stand.first"), 0, 0])),
  C_first_ring: (c) => c.kit.part("holder_steel", c.kit.translate(plate(c, c.arr("holder.ring") as Vec2), [c.p("stand.first"), 0, 0])),
  C_first_bolts: (c) => c.kit.part("fastener", c.kit.translate(bolts(c), [c.p("stand.first"), 0, 0])),
  C_first_foil: (c) => c.kit.part("foil_metal", rim(c)),
  C_leaf_1: (c) => c.kit.part("foil_metal", leaf(c)), C_leaf_2: (c) => c.kit.part("foil_metal", leaf(c)), C_leaf_3: (c) => c.kit.part("foil_metal", leaf(c)), C_leaf_4: (c) => c.kit.part("foil_metal", leaf(c)),
  C_second_holder: (c) => [c.kit.part("holder_steel", ...(["holder.seat", "holder.ring"] as const).map((q) => c.kit.translate(plate(c, c.arr(q) as Vec2), [c.p("stand.second"), 0, 0]))), c.kit.part("fastener", c.kit.translate(bolts(c), [c.p("stand.second"), 0, 0]))],
  C_second_foil: (c) => { const k = c.kit, hinge = c.p("foil.hinge"), [r, high] = c.arr("foil.dome") as Vec2, low = high * (1 - (hinge / r) ** 2); return k.part("foil_metal", rim(c), ...[0, 1, 2, 3].map((i) => k.rotate(k.translate(leaf(c), [hinge, 0, low]), [0, 0, 1], i / 4 * TAU))); },
  C_first_spool(c) {
    const k = c.kit, { ro, ri, bend, steps } = tube(c), [, hand] = rounds(c), x = c.p("stand.first"), z = lid(c, c.p("spool.run")), end = c.p("spool.end"), [thick, wide] = c.arr("spool.end_flange") as Vec2, foot = c.arr("spool.flange") as Vec2;
    return k.part("pipe_steel", pipe(bends([[x, 0, lid(c, foot[0])], [x, 0, z], [end, 0, z]], bend, steps), ro, ri, hand), k.translate(plate(c, foot), [x, 0, 0]), aim(k, flange(c, k, ri, wide, thick, -1, hand), [end - thick, 0, z], [1, 0, 0]));
  },
  C_first_pipe(c) {
    const k = c.kit, { ro, ri } = tube(c), [, hand] = rounds(c), z = lid(c, c.p("spool.run")), from = c.p("spool.end") + c.p("look.gap"), [thick, wide] = c.arr("spool.end_flange") as Vec2, [a] = c.arr("run.cut") as Vec2;
    return k.part("pipe_steel", pipe([[from, 0, z], [a, 0, z]], ro, ri, hand, { end: torn(c) }), aim(k, flange(c, k, ri, wide, thick, 1, hand), [from, 0, z], [1, 0, 0]), ...last(c, c.arr("tank.first") as Vec2));
  },
  C_second_pipe(c) {
    const k = c.kit, { ro, ri, bend, steps } = tube(c), [, hand] = rounds(c), x = c.p("stand.second"), z = lid(c, c.p("spool.run")), foot = c.arr("spool.flange") as Vec2, [a] = c.arr("run.cut") as Vec2, to = c.arr("tank.second") as Vec2;
    return k.part("pipe_steel", pipe(bends([[x, 0, lid(c, foot[0])], [x, 0, z], [x + c.p("run.aside"), to[1], z], [a, to[1], z]], bend, steps), ro, ri, hand, { end: torn(c) }), k.translate(plate(c, foot), [x, 0, 0]), ...last(c, to));
  },
};
