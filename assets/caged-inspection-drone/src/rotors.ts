// Motors and propellers. The four motors stand still and are one part; each propeller turns and is a node of its own, drawn round its hub.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Part } from "../../../generator/kit.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import { motor, propeller, type Station } from "../../../generator/rotor.ts";
import { rounded, turned } from "../../../generator/skin.ts";

const BLACK = "rotor_black", round = (c: Ctx) => (c.arr("fine.corners") as Vec2)[1];

/** On the crossed bars of the rings. Their bells are round and plain, so they stand still; once they have spokes they have to turn. */
function motors(c: Ctx): Part {
  const k = c.kit, [radius, high, fr, fh, gap, corner, hollow] = c.arr("motor.size") as [number, number, number, number, number, number, number], [x, y] = c.arr("ring.at") as Vec2, [, up, thick] = c.arr("ring.bar") as Vec3;
  const m = motor(k, { radius, high, foot: [fr, fh], gap, corner, hollow, corners: round(c) }), [low, next, wide, out] = c.arr("motor.rings") as [number, number, number, number], one = k.merge(m.foot, m.bell, ...[low, low + next].map((z) => k.translate(k.cylinder(radius + out, wide, { segments: round(c), bevel: out / 2 }), [0, 0, z])));
  return k.part(BLACK, ...[x, -x].flatMap((a) => [y, -y].map((b) => k.translate(one, [a, b, c.p("ring.low") + up + thick]))));
}

/** Three blades on a moulded hub, the disc at nought. */
function rotor(c: Ctx): Part {
  const k = c.kit, list = (key: string) => c.arr("rotor." + key) as number[], bolt = c.p("rotor.root"), reach = c.p("rotor.diameter") / 2 - bolt, [chord, thick, behind] = ["chord", "thick", "behind"].map(list) as [number[], number[], number[]];
  const way = c.id.endsWith("left") === c.id.includes("front") ? 1 : -1, stations = list("out").map((s, i): Station => [s * reach, chord[i]!, thick[i]!, behind[i]!]), [r, half, corner] = c.arr("rotor.hub") as Vec3;
  return k.part(BLACK, ...propeller(k, { stations, pitch: list("pitch"), bolt, off: list("off"), hang: 0, tip: 0, way, points: c.p("rotor.points"), soft: c.p("rotor.soft") }).blades, turned(k, rounded([[0, -half], [r, -half, corner], [r, half, corner], [0, half]], false, 0), round(c)));
}

const four = ["front_left", "front_right", "rear_left", "rear_right"];
export const components: GroupModule["components"] = { C_motor: motors, ...Object.fromEntries(four.map((at) => ["C_rotor_" + at, rotor])) };
