// The three cylinders, each along x from its foot pin; a rod in its barrel's frame, drawn with the rod in.
import type { Ctx } from "../../../../generator/assemble.ts";
import { cut, join, rod as round } from "../../../../generator/field.ts";
import type { Mesh, Part } from "../../../../generator/kit.ts";
import { bends } from "../../../../generator/skin.ts";
import type { Vec2, Vec3 } from "../../../../shared/math.ts";
import { along, block, round as hull } from "./plain.ts";
import { bore } from "./linkage-arms.ts";
import { casting, headed, ring, sideways, turnedAlong } from "./linkage-shapes.ts";

const DARK = "arm_dark", ROD = "rod_bright", O: Vec2 = [0, 0];
const wall = (c: Ctx, what: string) => c.arr(`${what}.barrel`)[0]! - c.p(`${what}.bore`) / 2;
/** Half the width of the eye at a lift cylinder's foot. */
export const halfEye = (c: Ctx) => { const [a, b] = c.arr("lanes.lift_eye") as Vec2; return (b - a) / 2; };

export function barrel(c: Ctx, what: string, half: number): Part {
  const body = c.arr(`${what}.body`) as Vec2[], length = body.at(-1)![0], foot = c.p(`${what}.foot`), r = c.p(`${what}.eye`), rod = c.p(`${what}.rod`), hole = c.p(`${what}.bore`) / 2, t = wall(c, what), play = c.p("links.play");
  const m: Mesh[] = [turnedAlong(c, [[body[0]![0], 0], ...body, [length, rod + play], [length - 2 * t, rod + play], [length - 2 * t, hole], [foot + t, hole], [foot + t, 0]], c.p("links.sides_barrel")), ring(c, O, r, 0, half, r / 20, c.p("links.sides_hidden")), along(c, r / 2, body[0]![0], Math.min(half, body[0]![1]), c.p("links.sides_hidden"))];
  if (what !== "tilt") return c.kit.part(DARK, ...m);
  const [way, [pr, bend, sides], [fr, fh], [at, wide, over]] = c.arr("tilt.pipe") as unknown as [Vec2[], Vec3, Vec2, Vec3], z = way[1]![1];
  const flange = (x: number) => c.kit.translate(c.kit.cylinder(fr, fh, { segments: c.p("links.sides_hidden") }), [x, 0, body[1]![1] - play]);
  return c.kit.part(DARK, ...m, c.kit.tubePath(bends(way.map(([x, h]): Vec3 => [x, 0, h]), bend), pr, { segments: sides }), flange(way[0]![0]), flange(way.at(-1)![0]), block(c, at - wide / 2, at + wide / 2, -wide, wide, body[1]![1] - play, z + over, play));
}
export function tiltRod(c: Ctx): Part[] {
  const end = c.p("tilt.closed"), hole = bore(c, "crank.low_pin"), r = c.p("tilt.rod"), eye = c.p("tilt.eye"), m = c.p("lanes.middle");
  return [c.kit.part(ROD, along(c, c.p("tilt.foot") + 2 * wall(c, "tilt"), end - Math.max(hole, r) - c.p("links.play"), r, c.p("links.sides")), ring(c, [end, 0], eye, hole, m, eye / 20, c.p("links.sides")))];
}
/** A rod that ends in a dark casting with a cheek on each side of the arm's plate, and the pin through them. */
export function liftRod(c: Ctx): Part[] {
  const end = c.p("lift.closed"), [gap, cheek, back, front, high] = c.arr("lift.fork") as [number, number, number, number, number], [r, edge] = c.arr("lift.fork_eye") as Vec2, corner = cheek / 2, half = gap + cheek, rod = c.p("lift.rod");
  const o = hull([[end, 0, r], [end - back + corner, high - corner, corner], [end - back + corner, corner - high, corner]], c.p("links.sides")), body = cut(sideways(o, -half, half, edge), edge, sideways([[end - front, -1], [end + 1, -1], [end + 1, 1], [end - front, 1]], -gap, gap));
  return [c.kit.part(ROD, along(c, c.p("lift.foot") + 2 * wall(c, "lift"), end - back + edge, rod, c.p("links.sides"))),
    c.kit.part(DARK, casting(c, cut(join(edge, body, round([end - back - corner, 0, 0], [end - back + corner, 0, 0], rod + corner, edge)), 0, round([end, -1, 0], [end, 1, 0], bore(c))), o, half, "links.cast"), headed(c, [end, 0], half, "links.pin"))];
}
