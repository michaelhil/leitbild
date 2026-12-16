// Arms, pads, motors, propellers and the lamps under the arms. What stands at all four places is drawn once, along x from the crossing, and turned to each.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Mesh, Part } from "../../../generator/kit.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import { insideOf, propeller, spoked, type Station } from "../../../generator/rotor.ts";
import { hex, pierced, ringOf, rounded, turned } from "../../../generator/skin.ts";

const BLACK = "rotor_black", EIGHTH = Math.PI / 4;
const far = (c: Ctx) => c.p("arms.spacing") / 2, under = (c: Ctx) => c.p("plates.low") + c.p("plates.thick"), over = (c: Ctx) => under(c) + c.p("arms.thick");
/** To one corner of the cross: 0 left front, 1 left rear, 2 right rear, 3 right front. */
const corner = (c: Ctx, m: Mesh, i: number): Mesh => c.kit.rotate(m, [0, 0, 1], (2 * i + 1) * EIGHTH), cross = (c: Ctx, m: Mesh): Mesh[] => [0, 1, 2, 3].map((i) => corner(c, m, i));
/** Round a point on x, from one angle below x through straight ahead to the same above. */
const arc = (x: number, r: number, half: number, n: number): Vec2[] => Array.from({ length: n + 1 }, (_, i) => { const a = half * ((2 * i) / n - 1); return [x + r * Math.cos(a), r * Math.sin(a)]; });

/** Arms, and on each the flat cover over its wires with the band that ties it down. */
function arms(c: Ctx): Part[] {
  const k = c.kit, w = c.p("arms.width") / 2, r = c.p("arms.end"), from = c.p("arms.from"), outline: Vec2[] = [[from, -w], ...arc(far(c), r, Math.PI - Math.asin(w / r), c.p("arms.corners")), [from, w]];
  const [, a, b] = c.arr("run.bare") as Vec3, [cw, ch] = c.arr("run.cover") as Vec2, [at, band, t, gap] = c.arr("run.tie") as [number, number, number, number], high = c.p("arms.thick") + ch, edge = c.p("fine.edge");
  // the band lies round arm and cover: drawn as [aside, up], pushed along the arm
  const ring = (by: number) => k.roundedRectOutline(2 * (w + by), high + 2 * by, by, 2), tie = k.translate(k.rotate(k.rotate(pierced(k, ring(gap + t), [ring(gap)], band), [0, 0, 1], Math.PI / 2), [0, 1, 0], Math.PI / 2), [at - band / 2, 0, under(c) + high / 2]);
  return [k.part("carbon_black", ...cross(c, tie), ...cross(c, k.translate(k.extrude(outline, c.p("arms.thick"), { bevel: edge }), [0, 0, under(c)]))), k.part("shell_paint", ...cross(c, k.translate(k.box(b - a, cw, ch, { bevel: edge }), [(a + b) / 2, 0, over(c)])))];
}
/** Drops, their points toward the body. The machine stands on them. */
function pads(c: Ctx): Part {
  const k = c.kit, [r, point] = c.arr("pad.size") as Vec2, at = far(c);
  // in their picture each has a quarter of the width, half way round it and back, and its whole height
  const soiled = (m: Mesh, i: number): Mesh => ({ ...m, uvs: Array.from({ length: m.positions.length / 3 }, (_, n) => [(i + Math.atan2(Math.abs(m.positions[3 * n + 1]!), m.positions[3 * n]! - at) / Math.PI) / 4, 1 - m.positions[3 * n + 2]! / under(c)]).flat() });
  const pad = k.extrude([...arc(at, r, Math.PI - Math.acos(r / point), c.p("arms.corners")), [at - point, 0]], under(c), { bevel: 2 * c.p("fine.edge") });
  return k.part("pads_used", ...[0, 1, 2, 3].map((i) => corner(c, soiled(pad, i), i)));
}
/** A motor on its seat. */
const engine = (c: Ctx) => { const [radius, high, fr, fh, gap, corner, hollow] = c.arr("motor.size") as [number, number, number, number, number, number, number], corners = (3 * c.p("arms.corners")) / 2; return { radius, corners, ...spoked(c.kit, { radius, high, foot: [fr, fh], gap, corner, hollow, corners }, insideOf(c)) }; };
/** What stands still of the motors, with the wires that come out of the body and go in under them. */
function motors(c: Ctx): Part[] {
  const k = c.kit, { still, copper } = engine(c), put = (x: Mesh) => k.translate(x, [far(c), 0, over(c)]);
  const [wr, apart] = c.arr("run.wire") as Vec2, [a, b, d, e] = c.arr("run.bare") as [number, number, number, number], wire = (from: number, to: number, y: number) => k.tubePath([[from, y, over(c) + wr], [to, y, over(c) + wr]], wr, { segments: 8 }), wires = [-apart, 0, apart].flatMap((y) => [wire(a, b, y), wire(d, e, y)]);
  return [k.part(BLACK, ...cross(c, put(k.merge(...still))), ...cross(c, k.merge(...wires))), k.part("copper", ...cross(c, put(copper)))];
}

/** What turns of one: the spoked bell with its dark rings, its bright ring and the bright edge of its rim. */
function bell(c: Ctx): Part[] {
  const k = c.kit, { radius, corners, bell: turning, edge } = engine(c), [low, next, wide, out] = c.arr("motor.rings") as [number, number, number, number], [bl, bw, bo] = c.arr("motor.bright") as Vec3, put = (x: Mesh, z = 0) => k.translate(x, [0, 0, over(c) + z]), ring = (z: number, h: number, o: number) => put(ringOf(k, radius - o, radius + o, 0, h, corners), z);
  return [k.part(BLACK, ...turning.map((m) => put(m)), ...Array.from({ length: c.p("motor.ring_count") }, (_, i) => ring(low + i * next, wide, out))), k.part("bare_alu", ring(bl, bw, bo), put(edge))];
}

/** Three blades on a moulded hub that stands on the motor, a nut on top; the disc at nought. */
function rotor(c: Ctx): Part[] {
  const k = c.kit, list = (key: string) => c.arr("rotor." + key) as number[], bolt = c.p("rotor.root"), reach = c.p("rotor.diameter") / 2 - bolt, [chord, thick, behind] = ["chord", "thick", "behind"].map(list) as [number[], number[], number[]];
  const way = c.id.endsWith("left") === c.id.includes("front") ? 1 : -1, stations = list("out").map((s, i): Station => [s * reach, chord[i]!, thick[i]!, behind[i]!]);
  const { blades, tips } = propeller(k, { stations, pitch: list("pitch"), bolt, off: list("off"), hang: 0, tip: c.p("rotor.tip"), way, points: c.p("rotor.points"), soft: c.p("rotor.soft") });
  const [r, top, round] = c.arr("rotor.hub") as Vec3, low = over(c) + (c.arr("motor.size") as number[])[1]! - c.p("rotor.plane"), [flats, high] = c.arr("rotor.nut") as Vec2;
  return [k.part(BLACK, ...blades, turned(k, rounded([[0, low], [r, low, round], [r, top, round], [0, top]], false, 0), c.p("arms.corners"))), k.part("bare_alu", k.translate(hex(k, flats, high), [0, 0, top])), k.part("blade_yellow", ...tips)];
}

/** A strip under each arm, red at the left front, green at the right, white behind, and one white flash on the aerial's holder. */
function lamps(c: Ctx): Part[] {
  const k = c.kit, [at, long, wide, thick] = c.arr("lamps.strip") as [number, number, number, number], [x, r, high] = c.arr("lamps.flash") as Vec3, edge = c.p("fine.edge"), strip = k.translate(k.box(long, wide, thick, { bevel: edge }), [at, 0, under(c) - thick]);
  const flash = k.translate(k.cylinder(r, high, { segments: c.p("arms.corners"), bevel: 2 * edge }), [x, 0, c.p("plates.top") + c.p("plates.thick") + (c.arr("aerial.holder") as number[])[3]!]);
  return [k.part("lamp_red", corner(c, strip, 0)), k.part("lamp_green", corner(c, strip, 3)), k.part("lamp_white", corner(c, strip, 1), corner(c, strip, 2), flash)];
}

const four = ["front_left", "front_right", "rear_left", "rear_right"];
export const components: GroupModule["components"] = { C_arm: arms, C_pad: pads, C_motor: motors, C_lamps: lamps, ...Object.fromEntries(four.flatMap((at) => [["C_rotor_" + at, rotor], ["C_bell_" + at, bell]])) };
