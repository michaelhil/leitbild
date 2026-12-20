// The main legs, each a flat spring with its wheel, and the nose leg with the wheel that steers. They are drawn down; folded they lie inside the body.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Mesh, Part } from "../../../generator/kit.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import { lamp } from "../../../generator/lens.ts";
import { aim, around, hex, rounded, turned } from "../../../generator/skin.ts";
import { inHinge } from "../../../generator/wing.ts";
import { onSide, x } from "./lib/place.ts";

const ALU = "bare_alu", RUBBER = "tyre_black";
/** Round the y axis, its middle at nought. */
function wheel(c: Ctx, radius: number, width: number): { tyre: Mesh; rim: Mesh } {
  const k = c.kit, segments = c.p("wheel.corners"), r = radius * c.p("wheel.rim"), soft = width * c.p("wheel.shoulder"), disc = width * c.p("wheel.disc"), upright = (m: Mesh) => k.rotate(m, [1, 0, 0], -Math.PI / 2);
  const [pitch, flats, high] = (c.arr("wheel.nut") as Vec3).map((q) => q * r) as Vec3, nuts = k.translate(around(k, k.translate(hex(k, flats, high), [pitch, 0, 0]), c.p("wheel.nuts")), [0, 0, disc / 2]);
  return { tyre: upright(turned(k, rounded([[r, -width / 2, soft / 2], [radius, -width / 2, soft], [radius, width / 2, soft], [r, width / 2, soft / 2]]), segments)), rim: upright(k.merge(nuts, k.rotate(nuts, [1, 0, 0], Math.PI), k.translate(k.cylinder(r, disc, { segments, bevel: disc / 5 }), [0, 0, -disc / 2]))) };
}
function main(c: Ctx): Part[] {
  const k = c.kit, [y, z] = c.arr("main.pin") as Vec2, [back, wy, wz] = c.arr("main.wheel") as Vec3, [a, b, la, lb] = c.arr("main.leg") as [number, number, number, number], far = Math.hypot(wy - y, wz - z), [dy, dz] = [(wy - y) / far, (wz - z) / far], [turn, rise] = c.arr("main.turns") as Vec2, inside = wy - c.p("main.inside"), [axle, long] = c.arr("wheel.axle") as Vec2;
  // a flat bar from the body's side to the inner end of the axle, both ends square to the line from pin to wheel
  const end = (py: number, pz: number, along: number, thick: number): Vec3[] => [[1, 1], [-1, 1], [-1, -1], [1, -1]].map(([i, j]) => [x(c, back) + (i! * along) / 2, py - (j! * thick * dz) / 2, pz + (j! * thick * dy) / 2]), from = c.p("main.starts");
  const bar = k.loft([end(y + dy * from, z + dz * from, a, b), end(inside, wz, la, lb)]), round = wheel(c, wz, c.p("main.width")), at = (m: Mesh) => k.translate(m, [x(c, back), wy, wz]), stub = k.translate(k.rotate(k.cylinder(axle, long, { segments: c.p("wheel.leg_corners") }), [1, 0, 0], Math.PI / 2), [x(c, back), wy, wz]);
  const own = (m: Mesh) => onSide(c, inHinge(k, m, { pos: [x(c, back), y, z], yaw: turn, rise }));
  // the brake's pipe on the outer side of the bar
  const [pr, off, share] = c.arr("main.pipe") as Vec3, beside = (py: number, pz: number, along: number, thick: number): Vec3 => [x(c, back) + share * along, py - dz * (thick / 2 + off), pz + dy * (thick / 2 + off)], pipe = k.tubePath([beside(y + dy * from, z + dz * from, a, b), beside(inside, wz, la, lb)], pr, { segments: c.p("wheel.leg_corners") / 2 });
  return [k.part(RUBBER, own(pipe)), k.part(ALU, own(bar), own(at(round.rim)), own(stub)), k.part(RUBBER, own(at(round.tyre)))];
}
/** From the pin to the wheel, seen from the pin. */
function line(c: Ctx) { const [pb, pz] = c.arr("nose.pin") as Vec2, [wb, wz] = c.arr("nose.wheel") as Vec2, to: Vec3 = [pb - wb, 0, wz - pz], far = Math.hypot(to[0], to[2]); return { far, at: (s: number): Vec3 => [(to[0] * s) / far, 0, (to[2] * s) / far] }; }
function nose(c: Ctx): Part[] {
  const k = c.kit, segments = c.p("wheel.leg_corners"), [r, from, end] = c.arr("nose.leg") as Vec3, [lr, long, up] = c.arr("nose.lamp") as Vec3, l = line(c), place = l.at(l.far - up), light = lamp(k, lr, r + long, segments), ahead = (m: Mesh) => aim(k, m, place, [1, 0, 0]);
  const [more, s0, s1] = c.arr("nose.sleeve") as Vec3;
  return [k.part(ALU, k.tubePath([l.at(s0), l.at(s1)], more * r, { segments }), k.tubePath([l.at(from), l.at(l.far - end)], r, { segments }), ahead(light.rings)), k.part("lamp_white", ahead(light.glass))];
}
/** Its frame stands in the middle of the wheel, z along the leg. */
function fork(c: Ctx): Part[] {
  const k = c.kit, segments = c.p("wheel.leg_corners"), [r, out, bridge, half] = c.arr("nose.fork") as [number, number, number, number], end = (c.arr("nose.leg") as Vec3)[2], radius = (c.arr("nose.wheel") as Vec2)[1], round = wheel(c, radius, c.p("nose.width")), gap = half / 8;
  const prong = k.translate(k.box(3 * half, 2 * half, bridge + 2 * half, { bevel: half / 2 }), [0, out, -2 * half]), other = k.mirrorY(prong), top = k.translate(k.box(3 * half, 2 * (out + half), 2 * half, { bevel: half / 2 }), [0, 0, bridge - half]), axle = k.translate(k.rotate(k.cylinder(half, 2 * out, { segments }), [1, 0, 0], -Math.PI / 2), [0, -out, 0]);
  return [k.part(ALU, prong, other, top, axle, round.rim, k.translate(k.cylinder(r, end - bridge - gap, { segments }), [0, 0, bridge])), k.part(RUBBER, round.tyre)];
}

export const components: GroupModule["components"] = { C_main_leg_left: main, C_main_leg_right: main, C_nose_leg: nose, C_nose_wheel: fork };
