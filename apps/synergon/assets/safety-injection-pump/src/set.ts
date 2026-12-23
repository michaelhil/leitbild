// What stands round the pump: the motor as an outline, the coupling, the frame, the pipes with the small return line, the check valve before the reactor, and the
// board of the control room. The check valve and the pipes are drawn about their own upright axis; everything on the shaft about the shaft.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Mesh, Part } from "../../../generator/kit.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import { TAU, aim } from "../../../generator/skin.ts";
import { cut, join, rod, solidOf } from "../../../generator/field.ts";
import { BIG, HAND, SMALL, X, Y, Z, along, heads, lathe, look, piece, slab, spindle } from "./lib/shapes.ts";

type Four = [number, number, number, number]; type Five = [number, number, number, number, number]; type Six = [number, number, number, number, number, number]; type Seven = [number, number, number, number, number, number, number];
/** Where the pipes to and from the pump stand, along the shaft. */
const upright = (c: Ctx) => ({ suction: c.arr("barrel.suction")[0]!, outlet: c.arr("barrel.outlet")[0]!, from: c.p("barrel.nozzle_top") + c.p("look.gap") });
/** The water in a pipe, as a lining behind the cut: the beads run before it. About z. */
const lining = (c: Ctx, r: number, z0: number, z1: number): Mesh => { const [thick, off] = c.arr("water.thin") as Vec2, ro = r - off, ri = ro - thick, a = off * 2 / ro; return piece(c.kit, [[ri, z0], [ri, z1]], [[ro, z0], [ro, z1]], a, TAU / 2 - a, HAND); };
const row = (c: Ctx, r: number, n: number, at: (i: number) => Vec3): Part => c.kit.part("bead", ...Array.from({ length: n }, (_, i) => c.kit.translate(c.kit.sphere(r, { segments: SMALL }), at(i))));

export const components: GroupModule["components"] = {
  // ---- the coupling
  C_coupling_half(c) { const { k, e } = look(c), [f, b, z, hole, hub, fl] = c.arr("coupling.half") as Six; return k.part("coupling_steel", spindle(k, [[hole, f], [fl, f, e], [fl, b, e], [hub, b], [hub, z, e], [hole, z]], HAND)); },
  C_coupling_spacer(c) {
    const { k, e } = look(c), [a, a1, b0, b, ri, ro, fl] = c.arr("coupling.spacer") as Seven, bolts = c.arr("coupling.bolts") as Vec3, n = c.p("coupling.bolt_count");
    return [k.part("coupling_steel", spindle(k, [[ri, a], [fl, a, e], [fl, a1, e], [ro, a1], [ro, b0], [fl, b0, e], [fl, b, e], [ri, b]], HAND)), k.part("fastener", along(k, k.merge(heads(k, n, bolts, a1), heads(k, n, bolts, b0 - bolts[2])))) ];
  },
  C_coupling_guard(c) {
    const { k } = look(c), [a, b, ro, ri, low] = c.arr("coupling.guard") as Five, n = SMALL, arc = (r: number) => Array.from({ length: n + 1 }, (_, i) => [r * Math.cos(i / n * TAU / 2), r * Math.sin(i / n * TAU / 2)] as Vec2);
    // an outline across the shaft (y, z), pushed along it
    const hood = k.extrude([[ro, low], ...arc(ro), [-ro, low], [-ri, low], ...arc(ri).reverse(), [ri, low]], b - a);
    return k.part("guard_paint", k.translate(aim(k, k.rotate(hood, Z, TAU / 4), [0, 0, 0], X), [a, 0, 0]));
  },

  // ---- the motor, as an outline: how one is made is shown at the coolant pump's motor of this library
  C_motor(c) {
    const { k, e, soft } = look(c), [a, b] = c.arr("motor.x") as Vec2, [ro, ri, end] = c.arr("motor.r") as Vec3, [s0, s1, bore, back] = c.arr("motor.stator") as Four, [out, wi, wo] = c.arr("motor.winding") as Vec3, shaft = c.arr("motor.rotor")[4]! + e, [c0, c1, co, ci] = c.arr("motor.cowl") as Four, [fh, ft] = c.arr("motor.fins") as Vec2, n = c.p("motor.fin_count"), [bx0, bx1, by, bz0, bz1] = c.arr("motor.box") as Five, [y0, y1, z0, z1] = c.arr("motor.feet") as Four;
    const shell = spindle(k, [[shaft, a], [ro, a, soft], [ro, b, soft], [shaft, b], [shaft, b - end], [ri, b - end], [ri, a + end], [shaft, a + end]]), cowl = spindle(k, [[0, c0], [co, c0, soft], [co, c1], [ci, c1], [ci, c0 + end], [0, c0 + end]]);
    // no rib where the feet and the box are
    const fins = Array.from({ length: n }, (_, i) => (i + 1 / 2) / n * TAU).filter((t) => Math.sin(t) > -Math.SQRT1_2 && !(Math.cos(t) < 0 && Math.abs(Math.sin(t)) < 1 / 2 + 1 / 4)).map((t) => k.rotate(slab(k, [a + soft * 2, ro - e, -ft / 2], [b - soft * 2, ro + fh, ft / 2]), X, t));
    const feet = (c.arr("motor.feet_x") as unknown as Vec2[]).flatMap(([p, q]) => [1, -1].map((s) => slab(k, [p, s > 0 ? y0 : -y1, z0], [q, s > 0 ? y1 : -y0, z1], e)));
    return [k.part("motor_paint", shell, cowl, slab(k, [bx0, by, bz0], [bx1, -ri, bz1], soft), ...fins, ...feet), k.part("stator_iron", spindle(k, [[bore, s0], [back, s0], [back, s1], [bore, s1]])), k.part("copper", spindle(k, [[wi, s0 - out, soft], [wo, s0 - out, soft], [wo, s0 - e / 2], [wi, s0 - e / 2]]), spindle(k, [[wi, s1 + e / 2], [wo, s1 + e / 2], [wo, s1 + out, soft], [wi, s1 + out, soft]]))];
  },
  C_motor_rotor(c) {
    const { k, e, soft } = look(c), [x0, x1, r, thick, thin] = c.arr("motor.rotor") as Five, [a, b] = c.arr("motor.x") as Vec2, end = c.arr("motor.r")[2]!, [h0, h1, h2, hub, fl] = c.arr("coupling.motor_half") as Five;
    return [k.part("bright_steel", spindle(k, [[0, a - end], [thin, a - end, e], [thin, a + end * 2], [thick, a + end * 2], [thick, b - end * 2], [thin, b - end * 2], [thin, h2 - e], [0, h2 - e]], HAND)), k.part("rotor_iron", spindle(k, [[thick + e / 2, x0], [r, x0, soft], [r, x1, soft], [thick + e / 2, x1]])), k.part("coupling_steel", spindle(k, [[thin + e / 2, h0], [hub, h0, e], [hub, h1], [fl, h1, e], [fl, h2, e], [thin + e / 2, h2]], HAND))];
  },
  C_base_frame(c) {
    const { k, e, gap } = look(c), [a, b, y0, y1, high] = c.arr("frame.beam") as Five, wide = c.p("frame.wide"), low = -c.p("set.floor"), top = low + high, [p0, p1, pt] = c.arr("frame.pump_feet") as Vec3, [g0, g1, gt] = c.arr("frame.guard_post") as Vec3, [m0, m1, mt] = c.arr("motor.feet") as Vec3, both = (x0: number, x1: number, u: number, v: number, z: number) => [slab(k, [x0, u, top], [x1, v, z], e), slab(k, [x0, -v, top], [x1, -u, z], e)];
    return k.part("frame_paint", slab(k, [a, y0, low], [b, y1, top], e), slab(k, [a, -y1, low], [b, -y0, top], e), ...(c.arr("frame.across") as number[]).map((x: number) => slab(k, [x, -y0, low + e], [x + wide, y0, top - e])),
      ...(c.arr("barrel.lugs") as unknown as Vec2[]).flatMap(([p, q]) => both(p, q, p0, p1, pt)), ...(c.arr("motor.feet_x") as unknown as Vec2[]).flatMap(([p, q]) => both(p, q, m0, m1, mt - gap)), slab(k, [g0, -c.arr("coupling.guard")[2]!, top - e], [g1, c.arr("coupling.guard")[2]!, gt], e));
  },

  // ---- the pipes
  C_suction_pipe(c) { const { k } = look(c), [ro, ri, top] = c.arr("pipes.suction") as Vec3, { suction, from } = upright(c); return k.part("stainless", k.translate(lathe(k, [[ri, from], [ro, from], [ro, top], [ri, top]], HAND), [suction, 0, 0])); },
  C_outlet_pipe(c) {
    const { k, cell, fine, gap, soft, fillet } = look(c), [ro, ri, top] = c.arr("pipes.outlet") as Vec3, [bo, bi, end] = c.arr("pipes.back") as Vec3, h = c.p("pipes.back_at"), [z0, z1, thick, branch, reach] = c.arr("pipes.tee") as Five, z = c.arr("check.z"), { outlet: x, from } = upright(c), [vx0, , vx1] = c.arr("return_valve.x") as Vec3;
    const at = (m: Mesh) => k.translate(m, [x, 0, 0]), tube = (a: number, b: number) => at(lathe(k, [[ri, a], [ro, a], [ro, b], [ri, b]], HAND)), small = (a: number, b: number) => spindle(k, [[bi, a], [bo, a], [bo, b], [bi, b]], SMALL);
    const tee = solidOf(k, cut(join(fillet, rod([x, 0, z0], [x, 0, z1], thick, soft), rod([x, 0, h], [x + reach, 0, h], branch, soft)), 0, rod([x, 0, 0], [x, 0, z1 * 2], ri), rod([x, 0, h], [x + reach * 2, 0, h], bi)), { min: [x - thick, -thick, z0], max: [x + reach, thick, z1], cell: cell / 2, fine: fine / 2, crease: 40 });
    return k.part("stainless", tube(from, z0 - gap), tube(z1 + gap, z[0]! - gap), tube(z.at(-1)! + gap, top), tee, k.translate(k.merge(small(x + reach + gap, vx0 - gap), small(vx1 + gap, end)), [0, 0, h]));
  },
  C_check_valve(c) {
    const { k, e } = look(c), [z0, z1, z2, seat, z3, z4, z5] = c.arr("check.z") as Seven, [ro, ri, hole] = c.arr("check.r") as Vec3, [po, pi] = c.arr("pipes.outlet") as Vec2, [gi, go, g0, g1, arm] = c.arr("check.guide") as Five;
    const body = lathe(k, [[pi, z0], [po, z0], [ro, z1], [ro, z3], [po, z5], [pi, z5], [pi, z4], [ri, z3], [ri, seat], [hole, seat], [hole, z2], [pi, z1]], HAND);
    const ring = lathe(k, [[gi, seat + g0], [go, seat + g0], [go, seat + g1], [gi, seat + g1]], SMALL), arms = [0, 1, 2].map((i) => k.rotate(slab(k, [go - e, -e * 2, seat + g1 - (arm - g1)], [ri + e, e * 2, seat + g1]), Z, TAU / 4 + i * TAU / 3));
    return [k.part("cast_steel", k.translate(body, [upright(c).outlet, 0, 0])), k.part("bright_steel", k.translate(k.merge(ring, ...arms), [upright(c).outlet, 0, 0]))];
  },
  C_check_door(c) {
    const { k, e, gap } = look(c), seat = c.arr("check.z")[3]! + gap, [r, thick, sr, high] = c.arr("check.door") as Four;
    return k.part("door_red", k.translate(lathe(k, [[0, seat], [r, seat, e], [r, seat + thick, e], [sr, seat + thick], [sr, seat + high, e], [0, seat + high]], HAND), [upright(c).outlet, 0, 0]));
  },
  C_return_valve(c) {
    const { k, cell, fine, e, soft, fillet, gap } = look(c), [x0, x, x1] = c.arr("return_valve.x") as Vec3, [r, bore, neck] = c.arr("return_valve.body") as Vec3, [bo, bi] = c.arr("pipes.back") as Vec2, stem = c.arr("return_valve.plug")[2]!, [d0, dr, d1, arm] = c.arr("return_valve.drive") as Four, h = c.p("pipes.back_at");
    const body = solidOf(k, cut(join(fillet, rod([x0, 0, 0], [x1, 0, 0], bo), rod([x, 0, -r], [x, 0, neck], r, soft)), 0, rod([0, 0, 0], [x1 * 2, 0, 0], bi), rod([x, 0, -bi - e], [x, 0, neck - soft * 2], bore), rod([x, 0, 0], [x, 0, neck * 2], stem + gap)), { min: [x0, -r, -r], max: [x1, r, neck], cell: cell / 2, fine: fine / 2, crease: 40 });
    // the drive is one closed box with a hollow for the stem
    const drive = cut(join(soft, rod([x, 0, d0], [x, 0, d1], dr, soft), rod([x, 0, (d0 + d1) / 2], [x, arm + dr, (d0 + d1) / 2], dr - soft, soft)), 0, rod([x, 0, 0], [x, 0, d1 - soft * 2], stem + e)), post = lathe(k, [[stem + e, neck + gap], [r - soft, neck + gap], [r - soft, d0 - gap], [stem + e, d0 - gap]], HAND);
    return [k.part("cast_steel", k.translate(body, [0, 0, h]), k.translate(post, [x, 0, h])), k.part("drive_paint", k.translate(solidOf(k, drive, { min: [x - dr, -dr, d0], max: [x + dr, arm + dr, d1], cell: cell / 2, fine: fine / 2, crease: 40 }), [0, 0, h]))];
  },
  C_return_plug(c) {
    const { k, e } = look(c), [r, long, sr, top] = c.arr("return_valve.plug") as Four;
    return k.part("door_red", k.translate(lathe(k, [[0, -long], [r, -long, e], [r, long, e], [sr, long], [sr, top, e], [0, top]], HAND), [c.arr("return_valve.x")[1]!, 0, c.p("pipes.back_at")]));
  },

  // ---- the water in the pipes: a lining behind the cut, and beads that run before it
  C_pipe_water(c) {
    const { k, e } = look(c), { suction, outlet } = upright(c), [, si, st] = c.arr("pipes.suction") as Vec3, [, oi, ot] = c.arr("pipes.outlet") as Vec3, [, bi, end] = c.arr("pipes.back") as Vec3, z = c.arr("check.z"), h = c.p("pipes.back_at"), [vx0, , vx1] = c.arr("return_valve.x") as Vec3, flat = (a: number, b: number) => k.translate(along(k, lining(c, bi, a, b)), [0, 0, h]);
    return k.part("water", k.translate(lining(c, si, c.arr("barrel.r")[1]! + e * 2, st), [suction, 0, 0]), ...[[c.arr("barrel.r")[1]! + e * 2, h - bi], [h + bi, z[1]! - e], [z[5]! + e, ot]].map(([a, b]) => k.translate(lining(c, oi, a!, b!), [outlet, 0, 0])), flat(outlet + oi + e, vx0), flat(vx1, end));
  },
  C_beads_out(c) { const { outlet: x } = upright(c), [r, z, step] = c.arr("beads.out") as Vec3, z2 = c.p("beads.above"), [count, more] = c.arr("beads.count") as Vec2; return row(c, r, count + more, (i) => [x, 0, i < count ? z + i * step : z2 + (i - count) * step]); },
  C_beads_back(c) { const [r, x, step] = c.arr("beads.back") as Vec3, x2 = c.p("beads.behind"), h = c.p("pipes.back_at"), [, , count, more] = c.arr("beads.count") as Four; return row(c, r, count + more, (i) => [i < count ? x + i * step : x2 + (i - count) * step, 0, h]); },
  C_beads_in(c) { const { suction: x } = upright(c), [r, z, step] = c.arr("beads.intake") as Vec3; return row(c, r, c.arr("beads.count")[4]!, (i) => [x, 0, z - i * step]); },

  // ---- the board of the control room
  C_board(c) {
    const { k, e } = look(c), [x0, x1, y0, y1, z0, z1] = c.arr("board.box") as Six, [l0, l1, thick] = c.arr("board.legs") as Vec3, [lx, lz, lr, lout] = c.arr("board.lamp") as Four, [sx, nought, step] = c.arr("board.scale") as Vec3, [half, out, line] = c.arr("board.scale_wide") as Vec3, floor = -c.p("set.floor"), n = c.p("board.scale_top");
    const rim = aim(k, lathe(k, [[lr, 0], [lr + e * 4, 0], [lr + e * 4, lout, e], [lr, lout, e]], HAND), [lx, y0, lz], [0, -1, 0]);
    // every second line is long: 0, 2, 4 … MPa
    const lines = Array.from({ length: n + 1 }, (_, i) => { const w = i % 2 ? half : line; return slab(k, [sx - w, y0 - out - e / 2, nought + i * step - e / 2], [sx + w, y0 - out + e / 4, nought + i * step + e / 2]); });
    return [k.part("board_paint", slab(k, [x0, y0, z0], [x1, y1, z1], e), ...[l0, l1].map((x) => slab(k, [x - thick, y0 + e, floor], [x + thick, y1 - e, z0 + e]))), k.part("scale_white", slab(k, [sx - line - e, y0 - out, nought - e * 5], [sx + line + e, y0 + e, nought + n * step + e * 5])), k.part("ink", rim, ...lines)];
  },
  C_lamp_light(c) { const { k, e } = look(c), [x, z, r, out] = c.arr("board.lamp") as Four; return k.part("lamp_light", aim(k, lathe(k, [[0, e], [r - e, e], [r - e, out - e * 2, e * 2], [0, out - e * 2]], HAND), [x, c.arr("board.box")[2]!, z], [0, -1, 0])); },
  C_lamp_glass(c) { const { k, e } = look(c), [x, z, r, out] = c.arr("board.lamp") as Four; return k.part("lamp_off", aim(k, lathe(k, [[0, out - e], [r - e / 2, out - e], [r - e / 2, out, e / 2], [0, out]], HAND), [x, c.arr("board.box")[2]!, z], [0, -1, 0])); },
  C_pointer_pump: (c) => pointer(c, -1), C_pointer_reactor: (c) => pointer(c, 1),
};
/** A pointer beside the scale, its tip at nought: the pump's on the left, the reactor's on the right, with the small sign of each on it. */
function pointer(c: Ctx, side: 1 | -1): Part[] {
  const { k, e } = look(c), [away, long, high, thick] = c.arr("board.pointer") as Four, [sx, nought] = c.arr("board.scale") as Vec2, y0 = c.arr("board.box")[2]!, y = y0 - e, h = high / 2, r = high;
  const flat = (o: Vec2[], t: number) => k.rotate(k.extrude(o.map(([x, z]) => [side * x, z] as Vec2), t), X, TAU / 4), sign = (o: Vec2[]) => k.translate(flat(o, thick / 2), [sx, y - thick, nought]);
  const cx = away + long, circle = Array.from({ length: HAND }, (_, i) => [cx + r * Math.cos(i / HAND * TAU), r * Math.sin(i / HAND * TAU)] as Vec2), tank = Array.from({ length: HAND + 1 }, (_, i) => i / HAND * TAU).map((t) => [cx + r * Math.cos(t) * 3 / 4, r * Math.sin(t) * 3 / 4 + Math.sign(Math.sin(t)) * r / 2] as Vec2).filter((p, i, a) => i === 0 || Math.hypot(p[0] - a[i - 1]![0], p[1] - a[i - 1]![1]) > e / 4);
  const body = k.translate(flat([[away + line(c), 0], [away + line(c) + h, -h], [cx, -h], [cx, h], [away + line(c) + h, h]], thick), [sx, y, nought]), mark = side < 0 ? sign([[cx - r / 2, -r * 2 / 3], [cx + r * 2 / 3, 0], [cx - r / 2, r * 2 / 3]]) : sign([[cx - r / 3, -r / 2], [cx + r / 3, -r / 2], [cx + r / 3, r / 2], [cx - r / 3, r / 2]]);
  return [k.part(side < 0 ? "pointer_pump" : "pointer_reactor", body, k.translate(flat(side < 0 ? circle : tank, thick), [sx, y, nought])), k.part("scale_white", mark)];
}
const line = (c: Ctx) => c.arr("board.scale_wide")[2]!;
