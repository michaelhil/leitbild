// Hull with the roots of the arms, lid with its handle, batteries, satellite aerials, legs, the white flash, and the parcel it can carry.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Mesh, Part } from "../../../generator/kit.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import { aim, bends, mix, turned } from "../../../generator/skin.ts";
import { cap } from "./lib/cap.ts";
import { type Five, type Four, both, pair, roof } from "./lib/plain.ts";

const BLACK = "frame_black";
const outline = (c: Ctx) => c.arr("hull.outline") as Vec2[], fine = (c: Ctx) => { const [steps, round] = c.arr("fine.corners") as Vec2; return { edge: c.p("fine.edge"), steps, round }; };

/** The tray: a floor, and round the batteries' room a wall that is as thick as the machine in front of it. */
function hull(c: Ctx): Part {
  const k = c.kit, whole = both(outline(c)), tail = whole[0]![0], [low, floor, top] = c.arr("hull.tray") as Vec3, [deep, half] = c.arr("hull.bay") as Vec2, { edge } = fine(c);
  const walls: Vec2[] = [...whole, [tail, -half], [deep, -half], [deep, half], [tail, half]];
  return k.part(BLACK, k.translate(k.extrude(whole, floor - low, { bevelBottom: edge }), [0, 0, low]), k.translate(k.extrude(walls, top - floor, { bevelTop: edge }), [0, 0, floor]), ...pair(k, ...root(c, 0), ...root(c, 1)));
}
/** Where an arm is hinged, in front (0) or behind (1): an ear over and one under its eye, the web between them, and a tongue that goes into the tray under the lid's edge. */
function root(c: Ctx, f: 0 | 1): Mesh[] {
  const k = c.kit, { edge } = fine(c), [x, y, z] = (c.arr("arms.hinge") as Vec3[])[f]!, [low, high, inner] = ["low", "high", "web"].map((key) => (c.arr("root." + key) as Vec2)[f]!) as Vec3;
  const half = c.arr("root.half") as Vec2[], [long, web] = half[0]!, gap = c.p("root.gap"), [top, deep] = c.arr("root.tongue") as Vec2, under = Math.max(low, (c.arr("hull.tray") as Vec3)[0]);
  const side: Vec2[] = [[long, inner - y], ...half], ear = [...side, ...side.map(([a, b]): Vec2 => [-a, b]).reverse()], plate = (from: number, to: number) => k.translate(k.extrude(ear, to - from, { bevel: edge }), [x, y, from]);
  const block = (from: number, to: number, a: number, b: number) => k.translate(k.box(2 * long, to - from, b - a, { bevel: edge }), [x, (from + to) / 2, a]);
  const [pr, ph] = c.arr("root.pin") as Vec2, [sx, sy, sr, sh] = c.arr("root.screw") as Four, { round } = fine(c), head = (r: number, h: number, a: number, b: number) => k.translate(k.cylinder(r, h, { segments: round / 2, bevel: h / 3 }), [x + a, y + b, high]);
  return [head(pr, ph, 0, 0), head(sr, sh, sx, sy), head(sr, sh, -sx, sy), plate(low, z - gap), plate(z + gap, high), block(inner, y + web, low, high), block(inner - deep, y + web, under, top)];
}

function lid(c: Ctx): Part[] {
  const k = c.kit, over = roof(c), { edge, steps, round } = fine(c), wall = c.p("lid.wall"), [r, bend, down] = c.arr("handle.grip") as Vec3, [front, back] = c.arr("handle.ends") as Vec2, z = c.p("handle.top") - r, end = z - down;
  const post = (x: number) => { const from = over(x) - wall / 2; return k.translate(k.cylinder(c.p("handle.post"), end + edge - from, { segments: round }), [x, 0, from]); };
  const [fr, fh] = c.arr("handle.foot") as Vec2, lean = (x: number) => Math.atan((over(x + edge) - over(x - edge)) / (2 * edge)), on = (m: Mesh, x: number, y: number) => k.translate(k.rotate(m, [0, 1, 0], -lean(x)), [x, y, over(x)]), [sr, sh] = c.arr("lid.screw") as Vec2;
  const [sl, sw, st] = c.arr("lid.slot") as Vec3, [last, next, aside] = c.arr("lid.slot_row") as Vec3, slot = k.rotate(k.extrude(k.obroundOutline(sl, sw, steps), st), [0, 0, 1], Math.PI / 2 - c.p("lid.slot_lean"));
  const dark = pair(k, ...(c.arr("lid.screws") as Vec2[]).map(([x, y]) => on(k.cylinder(sr, sh, { segments: round / 2 }), x, y)), ...Array.from({ length: c.p("lid.slot_count") }, (_, i) => on(slot, last + i * next, aside))), foot = k.cylinder(fr, fh, { segments: round, bevel: edge });
  return [k.part(BLACK, ...dark), k.part("shell_paint", on(foot, front, 0), on(foot, back, 0), cap(k, { half: outline(c), over: c.p("lid.over"), wall, edge: c.p("lid.edge"), low: c.p("lid.low"), roof: over }), post(front), post(back)),
    k.part("hand_orange", k.tubePath(bends([[front, 0, end], [front, 0, z], [back, 0, z], [back, 0, end]], bend, steps), r, { segments: round }))];
}

/** Two alike, side by side on the tray's floor; their ends with the pulls look out of the tail. */
function batteries(c: Ctx): Part[] {
  const k = c.kit, { edge, steps } = fine(c), [long, wide, high] = c.arr("battery.size") as Vec3, [d, w, h, up] = c.arr("battery.pull") as Four, tail = outline(c)[0]![0], floor = (c.arr("hull.tray") as Vec3)[1], y = (c.p("battery.apart") + wide) / 2;
  const [la, lz, next, ls, lt] = c.arr("battery.lamps") as Five, [all, lit] = c.arr("battery.lamp_count") as Vec2, [ba, bz, br, bt] = c.arr("battery.button") as Four, [gw, gh] = c.arr("battery.groove") as Vec2, lamps = (from: number, to: number) => Array.from({ length: to - from }, (_, i) => k.translate(k.box(lt, ls, ls), [-lt / 2, la, lz + (from + i) * next - ls / 2]));
  const line = (z: number) => k.translate(k.box(gh, wide - 4 * gw, gw), [-gh / 2, 0, z]), brick = [k.translate(k.roundedBox(long, wide, high, c.p("battery.corner"), { segments: steps, bevel: edge }), [long / 2, 0, 0]), line(gw), line(high - 2 * gw)], pull = [k.translate(k.box(d, w, h, { bevel: edge }), [edge - d / 2, 0, up - h / 2])];
  const two = (m: Mesh[]) => (c.arr("battery.out") as Vec2).flatMap((out, i) => m.map((one) => k.translate(one, [tail - out, i ? -y : y, floor])));
  return [k.part("battery_dark", ...two(brick)), k.part("hand_orange", ...two(pull)), k.part("gloss_black", ...two([...lamps(lit, all), aim(k, k.cylinder(br, bt, { segments: fine(c).round, bevel: bt / 3 }), [0, ba, bz], [-1, 0, 0])])), k.part("lamp_white", ...two(lamps(0, lit)))];
}

/** Each stands on the falling roof, its top level. */
function aerials(c: Ctx): Part {
  const k = c.kit, over = roof(c), [x, y] = c.arr("aerial.at") as Vec2, [r, high, cut] = c.arr("aerial.size") as Vec3, top = over(x) + high;
  const ring = (R: number, z: (x: number) => number) => k.circleOutline(R, fine(c).round).map(([a, b]): Vec3 => [x + a, y + b, z(x + a)]);
  return k.part(BLACK, ...pair(k, k.loft([ring(r, over), ring(r, () => top - cut), ring(r - cut, () => top)])));
}

/** Their upper ends are cut level, flush with the roots of the arms. */
/** Where each point of the legs lies in their picture: a quarter of its width for each leg, round it and back; its height is that above the ground. */
function soiled(c: Ctx, m: Mesh): Mesh {
  const [, end] = c.arr("leg.tube") as Vec2, feet = c.arr("leg.foot") as Vec2[], tops = c.arr("leg.top") as Vec2[], low = c.arr("root.low") as Vec2, [high, free] = c.arr("leg.picture") as Vec2, uvs: number[] = [];
  for (let i = 0; i < m.positions.length; i += 3) {
    const [px, py, z] = m.positions.slice(i, i + 3) as Vec3, f = px > 0 ? 0 : 1, up = Math.max(0, (z - end) / (low[f]! - end)), [ax, ay] = [0, 1].map((q) => mix(feet[f]![q]!, tops[f]![q]!, up)) as Vec2, round = (1 + Math.cos(Math.atan2(Math.abs(py) - ay, px - ax))) / 2;
    uvs.push((2 * f + (py > 0 ? 0 : 1) + free + (1 - 2 * free) * round) / 4, 1 - z / high);
  }
  return { ...m, uvs };
}
function legs(c: Ctx): Part {
  const k = c.kit, { round } = fine(c), [r, end] = c.arr("leg.tube") as Vec2, foot = turned(k, c.arr("leg.rubber") as Vec2[], round), feet = c.arr("leg.foot") as Vec2[], low = c.arr("root.low") as Vec2;
  const ring = ([x, y]: Vec2, z: number) => k.circleOutline(r, round).map(([a, b]): Vec3 => [x + a, y + b, z]);
  const [under, long, wide] = c.arr("leg.socket") as Vec3, socket = (top: Vec2, f: number) => { const way: Vec3 = [feet[f]![0] - top[0], feet[f]![1] - top[1], end - low[f]!], s = 1 / Math.hypot(...way); return aim(k, k.cylinder(wide, long, { segments: round, bevel: fine(c).edge }), [top[0] + way[0] * s * under, top[1] + way[1] * s * under, low[f]! + way[2] * s * under], way); };
  return k.part("leg_used", ...pair(k, ...(c.arr("leg.top") as Vec2[]).map(socket), ...(c.arr("leg.top") as Vec2[]).flatMap((top, f) => [k.loft([ring(feet[f]!, end), ring(top, low[f]!)]), k.translate(foot, [...feet[f]!, 0])])).map((m) => soiled(c, m)));
}

/** The flash on the lid; the other lamps are with the arms. */
const flash = (c: Ctx): Part => { const k = c.kit, x = c.p("lamps.flash"); return k.part("lamp_white", k.translate(turned(k, c.arr("lamps.dome") as Vec2[], fine(c).round), [x, 0, roof(c)(x)])); };

/** Drawn from the middle of its upper side, which meets the machine. */
function parcel(c: Ctx): Part[] {
  const k = c.kit, [long, wide, high] = c.arr("load.parcel") as Vec3, [band, t] = c.arr("load.strap") as Vec2, bevel = c.p("fine.edge");
  return [k.part("carton", k.translate(k.box(long, wide - 2 * t, high - 2 * t, { bevel }), [0, 0, t - high])), k.part("frame_black", k.translate(k.box(band, wide, high, { bevel }), [0, 0, -high]))];
}

export const components: GroupModule["components"] = { C_hull: hull, C_lid: lid, C_battery: batteries, C_position_aerial: aerials, C_leg: legs, C_lamps: flash, C_load_parcel: parcel };
