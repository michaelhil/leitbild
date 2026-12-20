// What stands between engine and wheels: axles with their brakes, shafts with their joints, the gearbox with converter and parking brake, the pumps.
import type { Ctx } from "../../../../generator/assemble.ts";
import type { Mesh } from "../../../../generator/kit.ts";
import { TAU, aim, polar, turned } from "../../../../generator/skin.ts";
import type { Vec2, Vec3 } from "../../../../shared/math.ts";
import { ahead, block, both, plate, round } from "./plain.ts";

/** A turned part that lies along a direction from a point. */
export const lying = (c: Ctx, profile: Vec2[], n: number, at: Vec3, way: Vec3): Mesh => aim(c.kit, turned(c.kit, profile, n), at, way);
/** A round body from a point along a way. */
export const rod = (c: Ctx, a: Vec3, way: Vec3, l: number, r: number, n: number): Mesh => aim(c.kit, c.kit.loft([0, l].map((z) => Array.from({ length: n }, (_, i) => polar(r, ((i + 0.5) / n) * TAU, z)))), a, way);
/** The inner skin of a hollow body: the same shape turned inside out. */
export const inside = (m: Mesh): Mesh => ({ ...m, normals: m.normals.map((v) => -v), indices: m.indices.map((_, i, a) => a[i - (i % 3) + 2 - (i % 3)]!) });
/** An outline as seen from in front [aside, height], drawn from one distance ahead to another. */
export const seen = (c: Ctx, o: Vec2[], x0: number, x1: number, bevel = 0): Mesh => c.kit.translate(c.kit.rotate(c.kit.extrude(o, x1 - x0, { bevel }), [1, 1, 1], TAU / 3), [x0, 0, 0]);
/** The same with a hollow in it, closed all round, its walls of one thickness. */
export function hollow(c: Ctx, o: Vec2[], x0: number, x1: number, wall: number, bevel = 0): Mesh {
  return c.kit.merge(seen(c, o, x0, x1, bevel), inside(seen(c, c.kit.offsetOutline(o, wall), x0 + wall, x1 - wall)));
}

/** An axle across the machine at its own middle; `way` is the side the shaft comes in from. */
export function axle(c: Ctx, front: boolean, way: number): Mesh[] {
  const k = c.kit, rows = c.arr("axle.housing") as number[][], drum = c.arr(front ? "axle.drum_front" : "axle.drum_rear") as Vec2[], [n, noseFaces] = c.arr("axle.faces") as Vec2, square = c.p("axle.square");
  const ring = ([y, x, up, down]: number[], side: number, power: number): Vec3[] => Array.from({ length: n }, (_, i) => { const a = ((i + 0.5) / n) * TAU, [u, v] = [Math.cos(a), Math.sin(a)].map((q) => Math.sign(q) * Math.abs(q) ** power) as Vec2; return [x! * u, side * y!, v * (v > 0 ? up! : down!)]; });
  const arm = (side: number) => [...rows.map((r) => ring(r, side, square)), ...drum.map(([r, y]) => ring([y, r, r, r], side, 1))];   // the casting and the drum of brake and last gears at its end are one skin
  const room = (c.arr("axle.hollow") as Vec2[]).flatMap(([r, y]): Vec2[] => [[r, y], [r, -y]]).sort((a, b) => a[1] - b[1]), parts = [k.merge(k.loft([...arm(-1).slice(1).reverse(), ...arm(1)]), inside(aim(k, k.loft(room.map(([r, y]) => Array.from({ length: PLAIN }, (_, i) => polar(r, (i / PLAIN) * TAU, y)))), [0, 0, 0], [0, 1, 0]))), lying(c, c.arr(front ? "axle.nose_front" : "axle.nose_rear") as Vec2[], noseFaces, [0, 0, 0], [way, 0, 0])];
  if (!front) return [...parts, lying(c, c.arr("axle.tail") as Vec2[], noseFaces, [0, 0, 0], [-way, 0, 0])];
  // the pads on which the front frame is bolted fast: a plate on ribs, the bolts between the ribs
  const [y0, y1, x, z0, z1] = c.arr("axle.pad") as number[], [ribs, t, foot] = c.arr("axle.pad_ribs") as Vec3, [flats, h, off] = c.arr("axle.pad_bolt") as Vec3, gap = (y1! - y0! - t) / (ribs - 1);
  return [...parts, ...both(c, block(c, -x!, x!, y0!, y1!, z0!, z1!), ...Array.from({ length: ribs }, (_, i) => plate(c, [[-x!, z0!], [-x! * foot, 0], [x! * foot, 0], [x!, z0!]], y0! + i * gap, y0! + i * gap + t)),
    ...Array.from({ length: ribs - 1 }, (_, i) => [-1, 1].map((s) => rod(c, [s * off, y0! + t / 2 + (i + 0.5) * gap, z0! - h], [0, 0, 1], h, flats / Math.sqrt(3), 6))).flat())];
}

/** A tube along x. */
const tube = (c: Ctx, from: number, l: number, r: number): Mesh => { const w = c.p("shaft.wall"); return c.kit.merge(rod(c, [from, 0, 0], [1, 0, 0], l, r, c.p("shaft.faces")), inside(rod(c, [from + w, 0, 0], [1, 0, 0], l - 2 * w, r - w, PLAIN + 2))); };
/** One half of a universal joint whose middle is the origin: the flange `way` along x and two arms that hold the cross above and below, or left and right. */
function yoke(c: Ctx, way: number, upright: boolean, size: number, fine: number): Mesh[] {
  const k = c.kit, [base, t, a, b, w, r] = (c.arr("joint.yoke") as number[]).map((v) => v * size), x0 = way * base!, arm = fine > PLAIN ? plate(c, round([[0, 0, w!], [x0, 0, w! * c.p("joint.foot")]], fine), a!, b!) : block(c, Math.min(-way * w!, x0), Math.max(-way * w!, x0), a!, b!, -w!, w!), arms = [arm, k.mirrorY(arm)].map((m) => upright ? k.rotate(m, [1, 0, 0], Math.PI / 2) : m);
  const cap = rod(c, [0, c.p("joint.cross_short") + c.p("joint.play"), 0], [0, 1, 0], (c.arr("joint.cross") as Vec2)[1] - c.p("joint.cross_short"), (c.arr("joint.cross") as Vec2)[0] + t! / 4, fine), caps = fine > PLAIN ? [cap, k.mirrorY(cap)].map((m) => upright ? k.rotate(m, [1, 0, 0], Math.PI / 2) : m) : [];
  return [...arms, ...caps, rod(c, [x0, 0, 0], [way, 0, 0], t!, r!, fine > PLAIN ? 2 * fine : fine + 2)];
}
/** The cross in the middle, with its four ends in the arms. */
const cross = (c: Ctx, size: number, fine: number): Mesh[] => { const [r, long] = (c.arr("joint.cross") as Vec2).map((v) => v * size) as Vec2, half = fine > PLAIN ? c.p("joint.cross_short") : long; return [rod(c, [0, -half, 0], [0, 1, 0], 2 * half, r, fine), rod(c, [0, 0, -half], [0, 0, 1], 2 * half, r, fine)]; };
/** Parts drawn along x from a point, sloping down by an angle. */
const sloped = (c: Ctx, at: Vec3, fall: number, parts: Mesh[]) => parts.map((m) => c.kit.translate(c.kit.rotate(m, [0, 1, 0], fall), at));
const FINE = 10, PLAIN = 6;

/** Gearbox to the joint between the frames, with the half joint that stays with the rear frame; and the short double joint to the rear axle. */
export function rearShafts(c: Ctx): Mesh[] {
  const k = c.kit, [high, low] = c.arr("shaft.level") as Vec2, [thin, sleeve] = c.arr("shaft.radius") as Vec2, slide = c.p("shaft.slip"), [x0, flange] = c.arr("shaft.middle") as Vec2, base = (c.arr("joint.yoke") as number[]), [a, b] = c.arr("shaft.rear") as Vec2, small = c.p("joint.small"), long = -x0 - base[0]!;
  const main = [...yoke(c, -1, true, 1, FINE), tube(c, x0, long - slide, thin), tube(c, x0 + long - slide, slide, sleeve), rod(c, [x0, 0, 0], [1, 0, 0], base[1]!, flange, 2 * PLAIN)];
  const fall = Math.atan2(high - low, b - a), l = Math.hypot(high - low, b - a), s = small * l, half = s * base[0]!, t = base[1]! * s;   // between the gearbox's rear flange and the axle: two joints back to back
  const near = half + t, far = l - near;
  return [...main.map((m) => k.translate(m, [0, 0, high])), ...sloped(c, [a, 0, low], -fall, [near, far].flatMap((x) => [...yoke(c, -1, x === near, s, PLAIN), ...yoke(c, 1, x !== near, s, PLAIN), ...cross(c, s, PLAIN)].map((m) => k.translate(m, [x, 0, 0]))))];
}
/** What turns with the front frame: the cross and the other half of the joint, the long shaft and the joint at the front axle. */
export function frontShaft(c: Ctx): Mesh[] {
  const k = c.kit, [high, low] = c.arr("shaft.level") as Vec2, [thin, sleeve] = c.arr("shaft.radius") as Vec2, base = (c.arr("joint.yoke") as number[])[0]!, end = c.p("shaft.front"), slide = c.p("shaft.slip"), fall = Math.atan2(high - low, end), l = Math.hypot(high - low, end);
  const at = (parts: Mesh[]) => parts.map((m) => k.translate(m, [l, 0, 0]));
  return sloped(c, [0, 0, high], fall, [...cross(c, 1, FINE), ...yoke(c, 1, false, 1, FINE), tube(c, base, slide, sleeve), tube(c, base + slide, l - 2 * base - slide, thin), ...at([...yoke(c, -1, false, 1, PLAIN), ...yoke(c, 1, true, 1, PLAIN), ...cross(c, 1, PLAIN)])]);
}

/** The gearbox: a hollow casing seen from in front as a drop, gears on three shafts, the converter's bell toward the engine, the parking brake on the shaft to the front. */
export function gearbox(c: Ctx): Mesh[] {
  const k = c.kit, o = round(c.arr("gearbox.outline") as unknown as Vec3[], c.p("gearbox.corner_faces")), [x0, x1] = (c.arr("gearbox.length") as Vec2).map((x) => ahead(c, x)) as Vec2, wall = c.p("gearbox.wall"), [seam, t, over] = c.arr("gearbox.seam") as Vec3, bell = c.arr("gearbox.converter") as Vec2[], [by, bz] = c.arr("gearbox.converter_at") as Vec2, n = c.p("gearbox.faces"), high = (c.arr("shaft.level") as Vec2)[0];
  const gears = (c.arr("gearbox.gears") as number[][]).flatMap(([y, z, r, g, from, w]) => [rod(c, [x0 + wall, y!, z!], [1, 0, 0], x1 - x0 - 2 * wall, r!, PLAIN), rod(c, [x0 + from!, y!, z!], [1, 0, 0], w!, g!, FINE + 2)]);
  const drive = round((c.arr("pumps.aside") as number[]).map((y): Vec3 => [y, c.p("pumps.level"), c.p("pumps.seat")]), PLAIN), [px0, px1] = c.arr("pumps.drive") as Vec2, [disc, dt, dx] = c.arr("gearbox.brake_disc") as Vec3, pad = c.arr("gearbox.brake_caliper") as number[], cans = c.arr("gearbox.filters") as number[][], foot = c.arr("gearbox.mount") as number[];
  return [hollow(c, o, x0, x1, wall, c.p("gearbox.bevel")), seen(c, k.offsetOutline(o, -over), x0 + seam, x0 + seam + t), ...gears, lying(c, bell, n, [x0, by, bz], [-1, 0, 0]), seen(c, drive, ahead(c, px0), ahead(c, px1)),
    rod(c, [x1, 0, high], [1, 0, 0], dx - dt / 2, disc / 3, PLAIN), rod(c, [x1 + dx - dt / 2, 0, high], [1, 0, 0], dt, disc, n), block(c, x1, x1 + pad[0]!, pad[1]!, pad[2]!, pad[3]!, pad[4]!),
    ...cans.map(([x, y, z, r, l]) => rod(c, [ahead(c, x!), y!, z!], [0, Math.sign(y!), 0], l!, r!, FINE)), ...both(c, block(c, ahead(c, foot[0]!), ahead(c, foot[1]!), foot[2]!, foot[3]!, foot[4]!, foot[5]!))];
}

/** The three pumps side by side on the gearbox's front: flange, housing, the controller on top. */
export function pumps(c: Ctx): Mesh[] {
  const x = ahead(c, (c.arr("pumps.drive") as Vec2)[1]), z = c.p("pumps.level"), [a, b, w, h] = c.arr("pumps.controller") as number[];
  return (c.arr("pumps.aside") as number[]).flatMap((y) => [lying(c, c.arr("pumps.profile") as Vec2[], FINE, [x, y, z], [1, 0, 0]), block(c, x + a!, x + b!, y - w!, y + w!, z, z + h!)]);
}
