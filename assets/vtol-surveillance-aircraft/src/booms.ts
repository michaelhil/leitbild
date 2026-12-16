// The two booms with what sits on them: batteries, lift motors and their rotors, legs. A rotor is drawn once in its own frame, its disc at nought; so four are two
// meshes, one turning left and one turning right.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Mesh, Part } from "../../../generator/kit.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import { lamp } from "../../../generator/lens.ts";
import { clamp, insideOf, propeller, spoked, type Station } from "../../../generator/rotor.ts";
import { aim, ringOf } from "../../../generator/skin.ts";
import { isLeft, laid, pair, x } from "./lib/place.ts";

const CARBON = "carbon_black", BLACK = "rotor_black";

/** A tube, hollow in front where the battery slides in; the block on which the wing lies; the flat blocks under the motors. */
function booms(c: Ctx): Part[] {
  const k = c.kit, y = c.p("boom.out"), z = c.p("boom.high"), r = c.p("boom.radius"), segments = c.p("boom.corners"), [from, solid] = c.arr("boom.from") as Vec2, to = c.p("boom.to"), [fa, fb, wide, top] = c.arr("boom.fairing") as [number, number, number, number];
  const [low, high] = c.arr("motor.stand") as Vec2, across = 2 * (c.arr("motor.size") as number[])[0]!, round = c.p("boom.round");
  const stands = (c.arr("rotor.back") as Vec2).map((back) => k.translate(k.box(across, 2 * r, high - low, { bevel: (high - low) / 3 }), [x(c, back), y, z + low]));
  const left = [laid(c, ringOf(k, c.p("boom.inside"), r, 0, solid + round - from, segments), from, y, z), laid(c, k.cylinder(r, to - solid, { segments, bevel: round }), solid, y, z), k.translate(k.box(fb - fa, wide, top, { bevel: top / 4 }), [x(c, (fa + fb) / 2), y, z]), ...stands];
  const [st, sw, so] = c.arr("boom.strap") as Vec3; left.push(...(c.arr("rotor.back") as Vec2).flatMap((back) => [-so, so].map((d) => laid(c, ringOf(k, r - st, r + st, 0, sw, segments), back + d - sw / 2, y, z))));
  const light = lamp(k, c.p("boom.lamp"), c.p("boom.lamp"), c.p("boom.corners")), behind = (m: Mesh) => aim(k, m, [x(c, to), y, z], [-1, 0, 0]);
  return [k.part(CARBON, ...pair(k, ...left), behind(light.rings)), k.part("lamp_white", behind(light.glass))];
}
function batteries(c: Ctx): Part[] {
  const k = c.kit, y = c.p("boom.out"), z = c.p("boom.high"), segments = c.p("boom.corners"), bevel = c.p("battery.edge"), [r, rear, front, cap] = c.arr("battery.size") as [number, number, number, number], [wide, ahead, thick] = c.arr("battery.handle") as Vec3;
  const body = laid(c, k.cylinder(r, rear - front - cap / 2, { segments }), front + cap / 2, y, z), end = laid(c, k.cylinder(c.p("boom.radius"), cap, { segments, bevel }), front, y, z);
  return [k.part("battery_dark", ...pair(k, body, end)), k.part("hand_orange", ...pair(k, k.translate(k.box(ahead + bevel, wide, thick, { bevel: bevel / 2 }), [x(c, front) + (ahead - bevel) / 2, y, z - thick / 2])))];
}

const drum = (c: Ctx) => { const [radius, high, fr, fh, gap, corner, hollow] = c.arr("motor.size") as number[]; return spoked(c.kit, { radius: radius!, high: high!, foot: [fr!, fh!], gap: gap!, corner: corner!, hollow: hollow!, corners: c.p("motor.corners") }, insideOf(c)); };
/** Where a motor stands, above the ground. */
const base = (c: Ctx) => c.p("boom.high") + (c.arr("motor.stand") as Vec2)[1];
/** What of the motors stands still; their outsides turn with the rotors. */
function motors(c: Ctx): Part[] {
  const k = c.kit, { still, copper } = drum(c), each = (m: Mesh) => pair(k, ...(c.arr("rotor.back") as Vec2).map((back) => k.translate(m, [x(c, back), c.p("boom.out"), base(c)])));
  return [k.part("frame_black", ...each(k.merge(...still))), k.part("copper", ...each(copper))];
}
/** Two blades, their clamp and the spoked bell of the motor below. */
function rotor(c: Ctx): Part[] {
  const k = c.kit, bolt = c.p("rotor.bolt"), reach = c.p("rotor.diameter") / 2 - bolt, list = (key: string) => c.arr("rotor." + key) as number[], [chord, thick, behind] = ["chord", "thick", "behind"].map(list) as [number[], number[], number[]];
  // neighbours turn against each other
  const way = isLeft(c) === c.id.includes("front") ? 1 : -1, stations = list("out").map((s, i): Station => [s * reach, chord[i]!, thick[i]!, behind[i]!]), foot = base(c) - c.p("rotor.disc");
  const { blades, tips } = propeller(k, { stations, pitch: list("pitch"), bolt, off: list("off"), hang: c.p("rotor.hang"), tip: c.p("rotor.tip"), way, points: c.p("rotor.points"), soft: c.p("rotor.soft") });
  const [half, plate, under, over] = c.arr("clamp.plates") as [number, number, number, number], [nut, top, shaft] = c.arr("clamp.nut") as Vec3, high = (c.arr("motor.size") as number[])[1]!;
  const hub = clamp(k, { blades: blades.length, bolt, half, plate, under, over, head: c.arr("clamp.head") as Vec2, nut: [nut, top], shaft: [shaft, -foot - high], corners: c.p("clamp.corners") });
  const { bell, edge } = drum(c);
  return [k.part(BLACK, ...blades, ...hub, ...bell.map((m) => k.translate(m, [0, 0, foot]))), k.part("blade_yellow", ...tips), k.part("bare_alu", k.translate(edge, [0, 0, foot]))];
}

/** From the underside of a boom outwards to the tube on the ground. */
function legs(c: Ctx): Part[] {
  const k = c.kit, segments = c.p("legs.corners"), y = c.p("boom.out"), z = c.p("boom.high"), [out, r, from, to] = c.arr("legs.skid") as [number, number, number, number], [bend, up] = c.arr("legs.nose") as Vec2, long = Math.hypot(out - y, r - z), off = c.p("tail.off") / long;
  const struts = (c.arr("legs.back") as Vec2).map((back) => k.tubePath([[x(c, back), y + (out - y) * off, z + (r - z) * off], [x(c, back), out, r]], c.p("legs.radius"), { segments }));
  // a sleeve at each end of a leg
  const [sr, sl] = c.arr("legs.socket") as Vec2, sleeves = (c.arr("legs.back") as Vec2).flatMap((back) => { const way: Vec3 = [0, out - y, r - z], s = off, top: Vec3 = [x(c, back), y + (out - y) * s, z + (r - z) * s], low: Vec3 = [x(c, back), out, r]; return [aim(k, k.cylinder(sr, sl, { segments, bevel: sr / 5 }), top, way), aim(k, k.cylinder(sr, sl, { segments, bevel: sr / 5 }), low, way.map((v) => -v) as Vec3)]; });
  // where each point lies in their picture: along the machine, and as high as it stands above the ground
  const [span, high] = c.arr("legs.picture") as Vec2, soiled = (m: Mesh): Mesh => ({ ...m, uvs: Array.from({ length: m.positions.length / 3 }, (_, i) => [m.positions[3 * i]! / span + 1 / 2, 1 - m.positions[3 * i + 2]! / high]).flat() });
  return [k.part("legs_used", ...pair(k, ...sleeves, ...struts, k.tubePath([[x(c, from), out, r + up], [x(c, from + bend / 2), out, r + up / 4], [x(c, from + bend), out, r], [x(c, to), out, r]], r, { segments })).map(soiled))];
}

export const components: GroupModule["components"] = {
  C_boom: booms, C_lift_battery: batteries, C_lift_motor: motors, C_legs: legs,
  C_lift_rotor_front_left: rotor, C_lift_rotor_front_right: rotor, C_lift_rotor_rear_left: rotor, C_lift_rotor_rear_right: rotor,
};
