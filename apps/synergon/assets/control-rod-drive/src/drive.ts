// The drive itself, about the axis of its rod: housing, poles, the two sets of latches, rod, the coils outside. Everything round the rod is its back half.
// Each set of latches is drawn open, about the height of its hinges: what is fixed to its pole, its ring, a latch about its hinge, a link about the ring's pin.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Mesh } from "../../../generator/kit.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import { type Corner, TAU, bends, eyePlate, hex, pipe, turned } from "../../../generator/skin.ts";
import { ROUND, SMALL, X, Y, Z, band, bay, broken, brokenEnd, half, halfBy, pin, swept, upright } from "./lib/shapes.ts";

/** Where the two latches stand that are drawn. */
const PLACES = [0, TAU / 3];
/** The iron of a set above its hinges with the sleeve round its ring, down to `foot`, and the ears that carry the latches. */
function body(c: Ctx, top: number, foot: number) {
  const k = c.kit, e = c.p("view.edge"), [pi, po, pz] = c.arr("gripper.pole") as Vec3, [ci, li, , lz] = c.arr("gripper.cage") as [number, number, number, number], [r0] = c.arr("gripper.latch"), eye = c.arr("gripper.latch")[4]!, [y0, y1, w] = c.arr("gripper.ears") as Vec3, d = c.arr("gripper.pins")[1]!, gap = c.p("view.gap");
  const outline: Corner[] = [[pi / 2, pz, e], [pi / 2, top, e], [po / 2, top, e], [po / 2, foot, e], [li / 2, foot, e], [li / 2, lz], [ci / 2, lz], [ci / 2, pz]];
  const plate: Vec2[] = [[r0! - w / 2, pz + e], [r0! - w / 2, pz], [r0! - eye / 2, -eye / 2], [r0! + eye / 2, -eye / 2], [r0! + w / 2, pz], [r0! + w / 2, pz + e]];
  const ear = (y: number) => upright(k, plate, y, y1 - y0);
  const hung = PLACES.map((a) => k.rotate(k.merge(ear(y0), ...(a ? [ear(-y1)] : []), pin(k, d, r0!, 0, c.arr("gripper.latch")[3]! / 2 + gap, y1), ...(a ? [pin(k, d, r0!, 0, -y1, -c.arr("gripper.latch")[3]! / 2 - gap)] : [])), Z, a));
  return { iron: half(c, outline), hung: k.translate(k.merge(hung), [0, gap, 0]) };
}
/** The iron ring that closes the latches: open where a latch stands, with a pin across each opening. */
function ring(c: Ctx): Mesh {
  const k = c.kit, [ri, ro, z, h] = c.arr("gripper.ring") as [number, number, number, number], a = c.arr("gripper.slot"), [x, pz] = c.arr("gripper.link"), d = c.arr("gripper.pins")[0]!, reach = x! * Math.sin(a[0]!) + c.p("view.edge"), behind = linkFront(c) + c.arr("gripper.link")[4]! + c.p("view.gap");
  const piece = (from: number, to: number) => swept(k, band(ri / 2, ro / 2, z, z + h, c.p("view.edge")), from, to, ROUND / 2);
  return k.merge(piece(a[0]!, a[1]!), piece(a[2]!, a[3]!), PLACES.map((at) => k.rotate(pin(k, d, x!, pz!, behind, reach), Z, at)));
}
/** The near face of a link: in front of its latch. */
const linkFront = (c: Ctx) => -c.arr("gripper.latch")[3]! / 2 - c.p("view.gap") - c.arr("gripper.link")[4]!;
/** A latch about its hinge, hanging, swung out as far as it goes: its body, and its hard tip. */
function latch(c: Ctx) {
  const k = c.kit, [r0, tz, w, t, eye] = c.arr("gripper.latch") as [number, number, number, number, number], [tip, flat, root, back] = c.arr("gripper.tooth") as [number, number, number, number], swing = c.p("gripper.swing");
  const u = w / 2, near = tip - r0, far = near + back, h = eye / 2, edge = (x: number) => flat + (root - flat) * (x - near) / (-u - near);
  const shape: Vec2[] = [[-u, h - u], [u - h, h], [h - u, h], [u, h - u], [u, tz - root], [-u, tz - root], [far, tz - edge(far)], [far, tz + edge(far)], [-u, tz + root]];
  const nose: Vec2[] = [[far, tz - edge(far)], [near, tz - flat], [near, tz + flat], [far, tz + edge(far)]];
  const out = (m: Mesh) => k.rotate(m, Y, -swing);
  return { arm: out(upright(k, shape, -t / 2, t)), nose: out(upright(k, nose, -t / 2, t)) };
}
/** A link about the ring's pin, with the heads of its two pins, as steep as it stands when the latches are open. */
function link(c: Ctx): Mesh {
  const k = c.kit, [x, , , w, t] = c.arr("gripper.link") as [number, number, number, number, number], r0 = c.arr("gripper.latch")[0]!, long = x - r0, u = w / 2, n = SMALL / 2;
  const end = (at: number, a: number): Vec2[] => Array.from({ length: n + 1 }, (_, i) => { const s = a + (i / n) * Math.PI; return [at + u * Math.cos(s), u * Math.sin(s)] as Vec2; });
  const head = (at: number) => pin(k, c.arr("gripper.pins")[0]!, at, 0, linkFront(c) - c.p("view.edge"), linkFront(c));
  return k.rotate(k.merge(upright(k, [...end(0, -Math.PI / 2), ...end(-long, Math.PI / 2)], linkFront(c), t), head(0), head(-long)), Y, c.p("gripper.tilt"));
}
const moving: GroupModule["components"] = Object.fromEntries(["stationary", "movable"].flatMap((set) => [
  [`C_${set}_ring`, (c: Ctx) => [c.kit.part("moving_iron", ring(c))]],
  ...PLACES.flatMap((_, i) => [
    [`C_${set}_latch_${i + 1}`, (c: Ctx) => { const l = latch(c); return [c.kit.part("latch_steel", l.arm), c.kit.part("hard_facing", l.nose)]; }],
    [`C_${set}_link_${i + 1}`, (c: Ctx) => [c.kit.part("bright_steel", link(c))]],
  ]),
]));

export const components: GroupModule["components"] = {
  ...moving,
  C_head_piece(c) {
    const k = c.kit, [w, back, z0, z1, front] = c.arr("head.plate") as [number, number, number, number, number], u = w / 2;
    return [k.part("head_steel", k.translate(eyePlate(k, [[u, -front], [u, back], [-u, back], [-u, -front]], [0, 0], c.arr("housing.outside")[0]! / 2 + c.p("view.gap") + c.p("view.back"), z1 - z0, ROUND, c.p("view.edge")), [0, 0, z0]))];
  },
  C_latch_housing(c) {
    const [ni, hi] = c.arr("housing.bore") as Vec2, [no, ho] = c.arr("housing.outside") as Vec2, [ld, lz] = c.arr("housing.ledge") as Vec2, [z0, floor, shoulder, narrow, top] = c.arr("housing.levels") as [number, number, number, number, number], [to, ti] = c.arr("tube.wall") as Vec2, e = c.p("view.edge");
    return [c.kit.part("stainless", half(c, [[ni / 2, z0], [ni / 2, floor], [hi / 2, floor, e], [hi / 2, shoulder, e], [ti / 2, narrow], [ti / 2, top], [to / 2, top], [to / 2, narrow], [ho / 2, shoulder, e], [ho / 2, 0], [ld / 2, 0, e], [ld / 2, lz, e], [no / 2, lz], [no / 2, z0]]))];
  },
  C_upper_tube(c) {
    const [o, i] = c.arr("tube.wall") as Vec2, [a, b, d, top, cap] = c.arr("tube.levels") as [number, number, number, number, number], g = c.p("view.gap");
    // a long piece is left out between the two that are drawn: their ends there are broken off in a wave, as a drawing breaks a shaft
    const tear = (t: number) => broken(t, c.p("view.waves"), c.p("view.broken"));
    return [c.kit.part("stainless", halfBy(c, (t) => band(i / 2, o / 2, a + g, b + tear(t))), halfBy(c, (t) => [[i / 2, d + tear(t)], [i / 2, top - cap], [g, top - cap], [g, top], [o / 2, top, cap / 2], [o / 2, d + tear(t)]]))];
  },
  C_magnet_poles(c) {
    const k = c.kit, e = c.p("view.edge"), g = c.p("view.gap"), hinge = c.arr("gripper.hinges"), [, , , low, high] = c.arr("gripper.pole"), [li, lo, lt] = c.arr("poles.lift") as Vec3, [si, so, sz] = c.arr("poles.stop") as Vec3, lip = c.arr("gripper.cage")[2]!, b = body(c, low!, c.arr("housing.levels")[1]! + g - hinge[0]!);
    const up: Vec3 = [0, 0, hinge[0]!];
    return [k.part("pole_iron", k.translate(b.iron, up), half(c, band(li / 2, lo / 2, hinge[1]! + high! + c.p("rod.pitch") + g, lt, e), band(si / 2, so / 2, sz, hinge[1]! + lip - g, e))), k.part("bright_steel", k.translate(b.hung, up))];
  },
  C_movable_pole(c) { const b = body(c, c.arr("gripper.pole")[4]!, c.arr("gripper.cage")[2]!); return [c.kit.part("moving_iron", b.iron), c.kit.part("bright_steel", b.hung)]; },
  C_drive_rod(c) {
    const [o, i] = c.arr("rod.across") as Vec2, pitch = c.p("rod.pitch"), [flat, bottom] = c.arr("rod.flat") as Vec2, [z0, z1] = c.arr("rod.levels") as Vec2, tooth = c.arr("gripper.hinges")[0]! + c.arr("gripper.latch")[1]!, e = c.p("view.edge"), at: Vec2[] = [[0, z0], [o / 2 - e, z0], [o / 2, z0 + e]];
    // a groove every step, one of them where the tooth of a stationary latch goes in
    // the rod goes on upwards through the tube: where the tube is broken off the rod is too, in the same wave, and not ended
    const deep = c.p("view.broken"), low = z1 - deep;
    for (let n = Math.ceil((z0 + pitch - tooth) / pitch); tooth + (n + 0.5) * pitch < low; n++) { const z = tooth + n * pitch, wide = (pitch - flat) / 2; at.push([o / 2, z - wide], [i / 2, z - bottom / 2], [i / 2, z + bottom / 2], [o / 2, z + wide]); }
    return [c.kit.part("rod_steel", turned(c.kit, [...at, [o / 2, low], [0, low]], ROUND), brokenEnd(c.kit, o / 2, low, z1, c.p("view.waves"), deep))];
  },
  /** A mark round the rod: it rides up while the rod goes out, because the grooves drawn here only move within one step. */
  C_rod_mark(c) {
    const r = c.arr("rod.across")[0]! / 2 + c.p("view.gap"), [z, high, t] = c.arr("rod.mark") as Vec3;
    return [c.kit.part("mark", turned(c.kit, [[r, z], [r + t, z], [r + t, z + high], [r, z + high]], ROUND))];
  },

  // ---- outside: the coils and their cables
  C_coil_stack(c) {
    const k = c.kit, [w, corner] = c.arr("stack.square") as Vec2, hole = c.p("stack.hole") / 2, top = c.p("stack.top"), z = c.arr("stack.rooms"), [bi, wi, wo, play] = c.arr("stack.winding") as [number, number, number, number], g = c.p("view.gap"), room = wo / 2 + play, back: Vec3 = [0, c.p("view.back"), 0], [x, y, bw, bd, bh] = c.arr("stack.box") as [number, number, number, number, number];
    const plate = (r: number, a: number, b: number) => bay(k, w, w / 2, corner, r, a, b, c.p("view.edge")), levels = [g, ...z, top], iron = levels.slice(1).map((b, i) => plate(i % 2 ? room : hole, levels[i]!, b));
    const coils = ["winding_stationary", "winding_movable", "winding_lift"].map((m, i) => k.part(m, half(c, band(wi / 2, wo / 2, z[2 * i]! + play, z[2 * i + 1]! - play, play))));
    return [k.part("coil_iron", k.translate(k.merge(iron), back)), ...coils, k.part("bobbin", half(c, ...[0, 1, 2].map((i) => band(bi / 2, wi / 2 - g, z[2 * i]! + g, z[2 * i + 1]! - g)))), k.part("box_paint", k.translate(k.box(bw, bd, bh, { bevel: play }), [x, y, top]))];
  },
  C_indicator_stack(c) {
    const [i, o] = c.arr("indicator.sleeve") as Vec2, [co, h] = c.arr("indicator.coil") as Vec2, low = c.arr("indicator.lower") as Vec2, high = c.arr("indicator.upper") as Vec2, first = c.p("indicator.first"), pitch = c.p("indicator.pitch"), g = c.p("view.gap"), e = c.p("view.edge");
    const at = Array.from({ length: Math.ceil((high[1] - first) / pitch) }, (_, n) => first + n * pitch).filter((z) => [low, high].some(([a, b]) => z - h / 2 > a && z + h / 2 < b));
    const tear = (t: number) => broken(t, c.p("view.waves"), c.p("view.broken"));
    return [c.kit.part("sleeve_steel", halfBy(c, (t) => band(i / 2, o / 2, low[0], low[1] + tear(t))), halfBy(c, (t) => band(i / 2, o / 2, high[0] + tear(t), high[1]))), c.kit.part("winding_indicator", half(c, ...at.map((z) => band(o / 2 + g, co / 2, z - h / 2, z + h / 2, e))))];
  },
  C_cables(c) {
    const k = c.kit, [pd, ph, d] = c.arr("cables.plug") as Vec3, [x, y] = c.arr("stack.box") as Vec2, base = c.p("stack.top") + c.arr("stack.box")[4]! + c.p("view.gap"), [end, up, r] = c.arr("cables.coil_way") as Vec3, [sy, long, on, sr] = c.arr("cables.signal") as [number, number, number, number], z = signalAt(c), plug = k.cylinder(pd / 2, ph, { segments: SMALL * 2, bevel: c.p("view.edge") });
    const cable = (path: Vec3[], round: number) => pipe(k, bends(path, round), d / 2, d / 4, SMALL), [flats, nut] = c.arr("cables.gland") as Vec2;
    return [
      k.part("bright_steel", k.translate(hex(k, flats, nut), [x, y, base + ph]), k.translate(k.rotate(hex(k, flats, nut), X, -Math.PI / 2), [0, sy + long, z]), k.translate(plug, [x, y, base]), k.translate(k.rotate(k.cylinder(pd / 2, long, { segments: SMALL * 2, bevel: c.p("view.edge") }), X, -Math.PI / 2), [0, sy, z])),
      k.part("cable", cable([[x, y, base + ph], [x, y, base + ph + up], [end, y, base + ph + up]], r), cable([[0, sy + long, z], [0, sy + long + on, z], [end, sy + long + on, z]], sr)),
    ];
  },
};
/** The height of the upper coil of the indicator, at which its connector stands. */
const signalAt = (c: Ctx) => { const first = c.p("indicator.first"), pitch = c.p("indicator.pitch"); return first + Math.floor((c.arr("indicator.upper")[1]! - first) / pitch) * pitch; };
