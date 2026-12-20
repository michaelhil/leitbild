// Motors and propellers. What stands still of the four motors is one part; each bell and each propeller turns and is a node of its own.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Mesh, Part } from "../../../generator/kit.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import { insideOf, propeller, spoked, type Station } from "../../../generator/rotor.ts";
import { ringOf, rounded, turned } from "../../../generator/skin.ts";

const BLACK = "rotor_black", round = (c: Ctx) => (c.arr("fine.corners") as Vec2)[1];

/** A motor on its seat: the crossed bars of its ring. */
function engine(c: Ctx) {
  const [radius, high, fr, fh, gap, corner, hollow] = c.arr("motor.size") as [number, number, number, number, number, number, number], [, up, thick] = c.arr("ring.bar") as Vec3, seat = c.p("ring.low") + up + thick;
  return { radius, put: (m: Mesh, x = 0, y = 0, z = 0) => c.kit.translate(m, [x, y, seat + z]), ...spoked(c.kit, { radius, high, foot: [fr, fh], gap, corner, hollow, corners: round(c) }, insideOf(c)) };
}
/** What stands still of the four. */
function motors(c: Ctx): Part[] {
  const k = c.kit, { still, copper, put } = engine(c), [x, y] = c.arr("ring.at") as Vec2, each = (m: Mesh) => [x, -x].flatMap((a) => [y, -y].map((b) => put(m, a, b)));
  return [k.part(BLACK, ...each(k.merge(...still))), k.part("copper", ...each(copper))];
}
/** What turns of one: the spoked bell with its two fine rings and the bright edge of its rim. */
function bell(c: Ctx): Part[] {
  const k = c.kit, { radius, bell: turning, edge, put } = engine(c), [low, next, wide, out] = c.arr("motor.rings") as [number, number, number, number];
  return [k.part(BLACK, ...turning.map((m) => put(m)), ...[low, low + next].map((z) => put(ringOf(k, radius - out, radius + out, 0, wide, round(c)), 0, 0, z))), k.part("bare_alu", put(edge))];
}

/** Three blades on a moulded hub, the disc at nought. */
function rotor(c: Ctx): Part {
  const k = c.kit, list = (key: string) => c.arr("rotor." + key) as number[], bolt = c.p("rotor.root"), reach = c.p("rotor.diameter") / 2 - bolt, [chord, thick, behind] = ["chord", "thick", "behind"].map(list) as [number[], number[], number[]];
  const way = c.id.endsWith("left") === c.id.includes("front") ? 1 : -1, stations = list("out").map((s, i): Station => [s * reach, chord[i]!, thick[i]!, behind[i]!]), [r, half, corner] = c.arr("rotor.hub") as Vec3;
  return k.part(BLACK, ...propeller(k, { stations, pitch: list("pitch"), bolt, off: list("off"), hang: 0, tip: 0, way, points: c.p("rotor.points"), soft: c.p("rotor.soft") }).blades, turned(k, rounded([[0, -half], [r, -half, corner], [r, half, corner], [0, half]], false, 0), round(c)));
}

const four = ["front_left", "front_right", "rear_left", "rear_right"];
export const components: GroupModule["components"] = { C_motor: motors, ...Object.fromEntries(four.flatMap((at) => [["C_rotor_" + at, rotor], ["C_bell_" + at, bell]])) };
