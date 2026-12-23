// The driver's place, the same at both ends. What does not move is one part, so that it is few draws; the main handle and the needle of the speedometer are two more.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Mesh, Part } from "../../../generator/kit.ts";
import { pierced } from "../../../generator/skin.ts";
import { across, along, block, facing, list, middle, pair, wide, type Vec2, type Vec3 } from "./lib/plain.ts";
import { nose } from "./lib/shell.ts";

const box = (y: number, z: number, w: number, h: number): Vec2[] => [[y - w / 2, z - h / 2], [y + w / 2, z - h / 2], [y + w / 2, z + h / 2], [y - w / 2, z + h / 2]];
/** On the panel or the dial: a drawing [left, up], standing `out` toward the driver and `thick` deep. */
const sheet = (c: Ctx, o: Vec2[], out: number, thick = out): Mesh => facing(c.kit, c.kit.extrude(o, thick), -out);
/** Turned as the hand of a clock, for one who looks ahead. */
const clockwise = (c: Ctx, m: Mesh, angle: number) => c.kit.rotate(m, [1, 0, 0], angle);
/** Where a speed stands on the dial, from straight up. */
export const angleOf = (c: Ctx, speed: number) => c.p("dial.sweep") * (speed / c.p("dial.most") - 1 / 2);

/** A number as if printed: each figure a line of short strokes (params: dial.figures), upright, round the place given. */
function written(c: Ctx, value: number, [y, z]: Vec2, out: number, thick: number): Mesh[] {
  const [, high, wide_, pen, room] = c.arr("dial.number") as number[] as [number, number, number, number, number], figures = [...String(value)].map(Number), w = wide_ - pen, h = high - pen;
  return figures.flatMap((f, i) => {
    const drawn = list(c, "dial.figures").find((l) => l[0] === f)?.slice(1); if (!drawn) throw new Error(`dial.figures has no strokes for the figure ${f}`);
    const to = (i - (figures.length - 1) / 2) * (wide_ + room), points = Array.from({ length: drawn.length / 2 }, (_, n): Vec2 => [y - to - (drawn[2 * n]! - 1 / 2) * w, z + (drawn[2 * n + 1]! - 1 / 2) * h]);
    return points.slice(1).map((q, n) => { const p = points[n]!, long = Math.hypot(q[0] - p[0], q[1] - p[1]), [u, v] = [(q[0] - p[0]) / long * pen / 2, (q[1] - p[1]) / long * pen / 2], e = c.p("dial.overlap"); return sheet(c, [[p[0] - e * u - v, p[1] - e * v + u], [p[0] - e * u + v, p[1] - e * v - u], [q[0] + e * u + v, q[1] + e * v - u], [q[0] + e * u - v, q[1] + e * v + u]], out, thick); });
  });
}
/** Lines and numbers of the speedometer, round its middle. */
function scale(c: Ctx): Mesh[] {
  const [short, long, named] = c.arr("dial.step") as Vec3, [r1, a, b, thin, broad] = c.arr("dial.lines") as number[] as [number, number, number, number, number], proud = c.p("dial.proud"), out = (c.arr("dial.plate") as Vec3)[0] + proud, r = (c.arr("dial.number") as number[])[0]!;
  return Array.from({ length: Math.round(c.p("dial.most") / short) + 1 }, (_, i) => i * short).flatMap((v) => {
    const angle = angleOf(c, v), main = v % long === 0, r0 = main ? b : a, line = clockwise(c, sheet(c, box(0, (r0 + r1) / 2, main ? broad : thin, r1 - r0), out, proud), angle);
    return v % named ? [line] : [line, ...written(c, v, [-r * Math.sin(angle), r * Math.cos(angle)], out, proud)];
  });
}
/** A lever of the desk about its axle: rod and hub, and the grip that lies across in the hand. All in one colour, so that the one that moves is one draw. */
function lever(c: Ctx): Mesh[] {
  const k = c.kit, [long, r, hub, half] = c.arr("handle.stem") as number[] as [number, number, number, number], [thick, reach] = c.arr("handle.grip") as Vec2, segments = c.p("handle.corners"), lies = (radius: number, h: number, bevel = 0) => across(k, k.translate(k.cylinder(radius, 2 * h, { segments, bevel }), [0, 0, -h]));
  return [k.cylinder(r, long, { segments }), lies(hub, half), k.translate(lies(thick, reach, thick / 3), [0, 0, long])];
}
/** The two cheeks that a lever's hub turns between, from the desk up. */
const cheeks = (c: Ctx, axle: number) => { const [l, y0, y1, up] = c.arr("handle.gate") as number[] as [number, number, number, number]; return pair(c.kit, block(c.kit, [-l, l, y0, y1, c.arr("desk.high")[1]! - axle, up])); };

function cab(c: Ctx): Part[] {
  const k = c.kit, mid = middle(c, 1), n = nose(c, mid), grey: Mesh[] = [n.lining(false)], dark: Mesh[] = [n.lining(true)], desk: Mesh[] = [], black: Mesh[] = [], white: Mesh[] = [], yellow: Mesh[] = [], red: Mesh[] = [], blue: Mesh[] = [];
  const [under, top] = c.arr("desk.high") as Vec2, floor = c.p("floor.high"), on = ([a, b, y0, y1, h]: number[], from = 0) => along(k, mid, [a!, b!, y0!, y1!, top + from, top + h!]), side = (o: Vec2[], half: number) => wide(k, o.map(([s, z]): Vec2 => [mid - s, z]), -half, half);
  // the wall behind the driver and its door
  const [s, door, sill, head] = c.arr("cab.wall") as number[] as [number, number, number, number], plate = c.arr("shell.end_wall")[0] as number, gap = c.p("cab_door.gap"), [fw, fo] = c.arr("cab_door.frame") as Vec2, [go, g0, g1, g2, g3] = c.arr("cab_door.grip") as number[] as [number, number, number, number, number];
  const opening = (by: number): Vec2[] => box(0, (sill + head) / 2, 2 * (door + by), head - sill + 2 * by), at = mid - s, front = at + plate;
  grey.push(facing(k, pierced(k, n.across(s, floor), [opening(0)], plate), at), facing(k, k.extrude(opening(-gap), plate), at));
  dark.push(facing(k, pierced(k, box(0, (sill + head + fw) / 2, 2 * (door + fw), head - sill + fw), [box(0, (sill + head) / 2 + gap / 2, 2 * door, head - sill - gap)], fo), front), block(k, [front, front + go, g0, g1, g2, g3]));
  // a rail to hold on to at each side wall
  const [rf, r0, r1, rises, away, thin] = c.arr("cab_rail.line") as number[] as [number, number, number, number, number, number], inner = c.p("nose.skin"), post = Array.from({ length: rises + 1 }, (_, i) => n.at(rf, r0 + (r1 - r0) * i / rises, inner + away));
  dark.push(...pair(k, k.tubePath([n.at(rf, r0, inner), ...post, n.at(rf, r1, inner)], thin, { segments: c.p("cab_rail.corners") })));
  // the desk: a plate bent round the driver, what carries it, and what lies on it
  const [far, near] = c.arr("desk.edge") as Vec2, [b0, b1] = c.arr("desk.bend") as Vec2, half = c.p("desk.half"), pieces = c.p("desk.pieces"), sides = Array.from({ length: pieces + 1 }, (_, i) => 2 * i / pieces - 1), edge = (from: number, by: number) => sides.map((q): Vec2 => [mid - from - by * q * q, q * half]);
  desk.push(k.translate(k.extrude([...edge(near, b1).reverse(), ...edge(far, b0)], top - under), [0, 0, under]), ...list(c, "desk.foot").map((f) => along(k, mid, [...f, floor, under])), ...list(c, "desk.boxes").map((b) => on(b)));
  const [h0, h1, y0, y1, z0, z1] = c.arr("desk.handset") as number[] as [number, number, number, number, number, number];
  black.push(on([h0, h1, y0, y1, z1], z0), ...list(c, "desk.glasses").map((g) => on(g))); grey.push(on(c.arr("desk.paper") as number[]));
  // the panel: its middle with the dial, and two sides turned to the driver, each with a screen
  const foot = c.p("panel.foot"), lean = c.p("panel.lean"), long = c.p("panel.long"), [deep, more] = c.arr("panel.back") as Vec2, m = c.p("panel.middle"), w = c.p("panel.side"), turn = c.p("panel.turn"), up = long * Math.cos(lean), back = long * Math.sin(lean);
  const profile: Vec2[] = [[0, 0], [back, up], [back + deep, up], [back + deep + more, 0]], stands = (x: Mesh) => k.translate(x, [mid - foot, 0, top]), aside = (x: Mesh, way: number) => stands(k.translate(k.rotate(x, [0, 0, 1], way * turn), [0, way * m, 0])), leaning = (x: Mesh) => k.rotate(x, [0, 1, 0], lean);
  dark.push(stands(wide(k, profile, -m, m)));
  const [sy, sw, sh] = c.arr("panel.screen") as Vec3, [ring, rim, glass] = c.arr("panel.frame") as Vec3;
  for (const way of [1, -1]) {
    const y = way * sy, z = long / 2; dark.push(aside(wide(k, profile, way > 0 ? 0 : -w, way > 0 ? w : 0), way));
    grey.push(aside(leaning(facing(k, pierced(k, box(y, z, sw + 2 * ring, sh + 2 * ring), [box(y, z, sw, sh)], rim), -rim)), way)); black.push(aside(leaning(sheet(c, box(y, z, sw, sh), glass)), way));
  }
  const r = c.p("dial.radius"), [face, out, edged] = c.arr("dial.plate") as Vec3, segments = c.p("dial.corners"), dial = (x: Mesh) => stands(leaning(k.translate(x, [0, 0, long / 2])));
  grey.push(dial(facing(k, pierced(k, k.circleOutline(r, segments), [k.circleOutline(r - edged, segments)], out), -out))); black.push(dial(sheet(c, k.circleOutline(r - edged, segments), face))); white.push(...scale(c).map(dial));
  // the lever of the air brake, the cheeks of both levers, and the buttons
  const [as, ay, az] = c.arr("handle.air") as Vec3, [hs, hy, hz] = c.arr("handle.at") as Vec3, air = lever(c), put = (x: Mesh) => k.translate(k.rotate(x, [0, 1, 0], c.p("handle.air_lean")), [mid - as, ay, az]);
  red.push(...air.map(put)); dark.push(...cheeks(c, az).map((x) => k.translate(x, [mid - as, ay, az])), ...cheeks(c, hz).map((x) => k.translate(x, [mid - hs, hy, hz])));
  for (const [q, y, radius, h, which] of list(c, "button.places") as [number, number, number, number, number][]) [grey, white, yellow, red][which]!.push(k.translate(k.cylinder(radius, h, { segments: c.p("handle.corners"), bevel: c.p("button.edge") }), [mid - q, y, top]));
  // the chair and the pedal
  const [cw, bw, nw] = c.arr("chair.half") as Vec3, [ps, pr, plate0, plate1] = c.arr("chair.post") as number[] as [number, number, number, number], stood = (radius: number, h: number) => k.translate(k.cylinder(radius, h, { segments: c.p("handle.corners") }), [mid - ps, 0, floor]);
  blue.push(side(list<Vec2>(c, "chair.cushion"), cw), side(list<Vec2>(c, "chair.back"), bw), side(list<Vec2>(c, "chair.head"), nw));
  dark.push(...list(c, "chair.arms").flatMap((a) => pair(k, along(k, mid, a))), along(k, mid, c.arr("chair.neck") as number[]), stood(pr, list<Vec2>(c, "chair.cushion")[0]![1] - floor), stood(plate0, plate1));
  const [rest, pedal] = c.arr("pedal.half") as Vec2; dark.push(side(list<Vec2>(c, "pedal.rest"), rest)); grey.push(side(list<Vec2>(c, "pedal.plate"), pedal));
  return [k.part("cab_grey", ...grey), k.part("under_dark", ...dark), k.part("desk_grey", ...desk), k.part("screen_black", ...black), k.part("mark_white", ...white), k.part("door_yellow", ...yellow), k.part("lamp_red", ...red), k.part("seat_blue", ...blue)];
}
/** The needle, drawn where it lies at a standstill, about the middle of the dial. */
function needle(c: Ctx): Part {
  const [tip, tail, w0, w1, hub] = c.arr("dial.needle") as number[] as [number, number, number, number, number], [at, thick] = c.arr("dial.needle_at") as Vec2, lies = (o: Vec2[], more = 0) => sheet(c, o, at + thick + more, thick + more);
  return c.kit.part("door_yellow", clockwise(c, lies([[-w0, -tail], [w0, -tail], [w1, tip], [-w1, tip]]), angleOf(c, 0)), lies(c.kit.circleOutline(hub, c.p("handle.corners")), thick));
}
const handle = (c: Ctx): Part => c.kit.part("door_yellow", ...lever(c));
export const components: GroupModule["components"] = Object.fromEntries(["front", "rear"].flatMap((end) => [[`C_cab_${end}`, cab], [`C_cab_${end}_speed_needle`, needle], [`C_cab_${end}_handle`, handle]]));
