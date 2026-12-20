// The two belts, their frames and wheels, the drives, the flippers. What is drawn for the left side stands mirrored on the right.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Mesh, Part } from "../../../generator/kit.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import { aim, around, hex, pierced, rounded, turned } from "../../../generator/skin.ts";
import { soiled } from "./lib/used.ts";
import { band, loop, lugs, out, type Round } from "./lib/loop.ts";
import { aside, block, pair, wide } from "./lib/plain.ts";

const BLACK = "hull_black", RUBBER = "belt_rubber", WHEEL = "wheel_dark";
type Four = [number, number, number, number];
const middle = (c: Ctx) => c.p("track.middle") / 2;
/** The wheels that shape the belt, counter-clockwise: the last road wheel, the front wheel, the drive wheel. */
const ends = (c: Ctx): [Round, Round, Round] => [[(c.arr("track.roads") as number[])[0]!, ...(c.arr("track.road") as Vec2)], c.arr("track.front") as Vec3, [...(c.arr("track.drive") as Vec2), c.p("track.drive_radius")]];
/** Round an axis across the machine, from one place to another. */
const round = (c: Ctx, r: number, [x, z]: Vec2, from: number, to: number, segments: number): Mesh => { const k = c.kit; return k.translate(aside(k, k.cylinder(r, to - from, { segments, bevel: c.p("fine.edge") }), to), [x, 0, z]); };

function belts(c: Ctx): Part[] {
  const k = c.kit, [w, t] = c.arr("belt.size") as Vec2, line = loop(ends(c), c.p("track.step")), y = middle(c), outer = line(t);
  return [k.part(RUBBER, ...pair(k, band(outer, line(0), y - w / 2, y + w / 2))), k.part("lug_rubber", ...pair(k, ...lugs(k, outer, c.arr("belt.lug") as Four, c.p("belt.pitch"), [y - w / 4, y + w / 4])))];
}

/** One plate in the middle of the loop, with an arm to the last road wheel; every wheel is two dished discs beside it. */
function frames(c: Ctx): Part[] {
  const k = c.kit, y = middle(c), edge = c.p("fine.edge"), play = c.p("track.play"), step = 2 * c.p("track.step"), half = c.p("frame.plate") / 2, corners = c.arr("frame.corners") as Round[], arm = c.p("frame.arm"), [, rod, , segments] = c.arr("fine.corners") as Four;
  const [, front, drive] = ends(c), [z, r] = c.arr("track.road") as Vec2, roads = c.arr("track.roads") as number[], wheels: Round[] = [front, ...roads.map((x): Round => [x, z, r])], plate = loop(corners, step)(0), bar = loop([[roads[0]!, z, arm], [corners[0]![0], z, arm]], step)(0);
  const [from, t] = c.arr("frame.disc") as Vec2, [a, b, deep, h] = c.arr("frame.dish") as Four, [stands, axle] = c.arr("frame.hub") as Vec2, floor = t * (1 - deep);
  const disc = (R: number) => turned(k, rounded([[0, 0], [R, 0, edge], [R, t, edge], [a * R, t], [b * R, floor], [h * R, floor], [h * R, t + stands], [0, t + stands]], false), segments);
  const [share, flats, proud] = c.arr("frame.nuts") as Vec3, nuts = (R: number) => around(k, k.translate(hex(k, flats, proud), [share * R, 0, floor]), c.p("frame.nut_count"));
  const wheel = ([x, up, R]: Round) => { const one = disc(R - play); return [k.translate(k.rotate(nuts(R), [1, 0, 0], -Math.PI / 2), [x, y + from, up]), k.translate(k.rotate(one, [1, 0, 0], -Math.PI / 2), [x, y + from, up]), k.translate(k.rotate(one, [1, 0, 0], Math.PI / 2), [x, y - from, up]), round(c, axle, [x, up], y - from, y + from, rod)]; };
  // a roller hangs under the straight run from the front wheel back to the drive wheel
  const way = out(front, drive), small = c.p("track.roller"), under = (x: number) => front[1] + (front[2] - small - play - (x - front[0]) * Math.cos(way)) / Math.sin(way), reach = from + t / 2, rollers = (c.arr("track.rollers") as number[]).map((x) => round(c, small, [x, under(x)], y - reach, y + reach, 2 * rod));
  const [long, high] = c.arr("frame.bracket") as Vec2, hull = c.p("hull.half"), brackets = (c.arr("frame.brackets") as Vec2[]).map(([x, up]) => block(k, [x - long / 2, x + long / 2], [hull, y - half], [up - high / 2, up + high / 2], edge));
  const slots = (c.arr("frame.slots") as Four[]).map(([x, up, l, high]) => loop([[x - (l - high) / 2, up, high / 2], [x + (l - high) / 2, up, high / 2]], step)(0)), [bf, bh] = c.arr("frame.bolt") as Vec2, bolts = (c.arr("frame.bolts") as Vec2[]).map(([x, up]) => aim(k, hex(k, bf, bh), [x, y + half, up], [0, 1, 0]));
  return [k.part("hull_used", ...pair(k, aside(k, pierced(k, plate, slots, 2 * half, edge), y + half), wide(k, bar, y - half, y + half, edge), ...brackets).map(soiled(c))), k.part(WHEEL, ...pair(k, ...bolts, ...wheels.flatMap(wheel), ...rollers))];
}

/** Motor, gears and brake of each side in a flat drum on the hull. */
function drives(c: Ctx): Part {
  const k = c.kit, [r, deep] = c.arr("drive.unit") as Vec2, hull = c.p("hull.half"), [, , , segments] = c.arr("fine.corners") as Four;
  return k.part("hull_used", ...pair(k, round(c, r, c.arr("track.drive") as Vec2, hull, hull + deep, segments)).map(soiled(c)));
}
/** Drawn with its outer face to the left; the right one stands turned round. */
function driveWheel(c: Ctx): Part {
  const k = c.kit, [half, hub, stands] = c.arr("drive.wheel") as Vec3, r = c.p("track.drive_radius") - c.p("track.play"), [pitch, radius] = c.arr("drive.holes") as Vec2, [, , , segments] = c.arr("fine.corners") as Four;
  return k.part(WHEEL, k.rotate(turned(k, [[0, -half], [hub, -half], [r, -half], [r, half], [hub, half], [hub, half + stands], [0, half + stands]], segments, { holes: { count: c.p("drive.count"), pitch, radius } }), [1, 0, 0], -Math.PI / 2));
}

/** Both, lying level ahead, from the axis they swing on. */
function flippers(c: Ctx): Part[] {
  const k = c.kit, edge = c.p("fine.edge"), [far, tip] = c.arr("flipper.tip") as Vec2, line = loop([[0, 0, c.p("flipper.root")], [far, 0, tip]], c.p("track.step")), [from, to] = c.arr("flipper.across") as Vec2, [t, high] = c.arr("flipper.belt") as Vec2, [thick, gap] = c.arr("flipper.plate") as Vec2, [, rod, small] = c.arr("fine.corners") as Vec3;
  const y = (from + to) / 2, outer = line(t), [, foot, top] = c.arr("belt.lug") as Four, [hx, hl, hh] = c.arr("flipper.hole") as Vec3, face = y + thick / 2, [hub, up, pr, pl] = c.arr("flipper.pin") as Four;
  const plate = aside(k, pierced(k, line(-gap), [loop([-1, 1].map((e): Round => [hx + (e * (hl - hh)) / 2, 0, hh / 2]), 2 * c.p("track.step"))(0)], thick, edge), face), inner = middle(c) + (c.arr("frame.disc") as Vec2)[0] + (c.arr("frame.disc") as Vec2)[1] + (c.arr("frame.hub") as Vec2)[0];
  const [sr, sh] = c.arr("flipper.screw") as Vec2, [ring, n] = c.arr("flipper.ring") as Vec2, places = [...(c.arr("flipper.screws") as Vec2[]).flatMap(([x, z]): Vec2[] => [[x, z], [x, -z]]), ...Array.from({ length: n }, (_, i): Vec2 => [ring * Math.cos((2 * Math.PI * i) / n), ring * Math.sin((2 * Math.PI * i) / n)])], screws = places.map(([x, z]) => aim(k, k.cylinder(sr, sh, { segments: rod, bevel: sh / 3 }), [x, face, z], [0, 1, 0]));
  return [k.part("screw_steel", ...pair(k, ...screws)), k.part(RUBBER, ...pair(k, band(outer, line(0), from, to))), k.part("lug_rubber", ...pair(k, ...lugs(k, outer, [to - from - 2 * gap, foot, top, high], c.p("belt.pitch"), [y]))), k.part(BLACK, ...pair(k, plate, round(c, hub, [0, 0], inner, face + up, small))), k.part("hand_orange", ...pair(k, round(c, pr, [0, 0], face + up, face + up + pl, rod)))];
}

export const components: GroupModule["components"] = { C_track_belt: belts, C_side_frame: frames, C_drive_unit: drives, C_drive_wheel_left: driveWheel, C_drive_wheel_right: driveWheel, C_flipper: flippers };
