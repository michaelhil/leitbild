// Boom, bell crank, links, bucket and their cylinders. Each is drawn round the pin it turns about; a cylinder along x from its foot pin.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Mesh, Part } from "../../../generator/kit.ts";
import type { Vec2 } from "../../../shared/math.ts";
import { along, barrel, both, eye, fitted, pin, plate, round, strip } from "./lib/plain.ts";

const DARK = "arm_dark", ROD = "rod_bright";
/** A link between pins: one plate in the middle, or a pair. */
const link = (c: Ctx, pins: Vec2[], radii: number[], pair: boolean): Mesh[] => {
  const o = round(pins.map((p, i) => [p[0], p[1], radii[i]!])), m = c.p("lanes.middle"), [a, b] = c.arr("lanes.pair") as Vec2; return pair ? both(c, plate(c, o, a, b)) : [plate(c, o, -m, m)];
};
const cylinder = (c: Ctx, what: string, half: number): Part[] => {
  const [outer, length] = c.arr(`${what}.barrel`) as Vec2, r = c.p(`${what}.eye`); return [c.kit.part(DARK, ...barrel(c, length, outer, c.p(`${what}.bore`) / 2, c.p(`${what}.rod`), eye(c, 0, r, half), r * 0.5))];
};
/** A rod in its barrel's frame: its eye where the pins are apart by the closed length, its piston end deep inside. */
const rod = (c: Ctx, what: string, half: number): Part[] => {
  const r = c.p(`${what}.eye`), end = c.p(`${what}.closed`), wall = c.arr(`${what}.barrel`)[0] - c.p(`${what}.bore`) / 2;
  return [c.kit.part(ROD, along(c, r * 0.5 + 2 * wall, end - r * 0.5, c.p(`${what}.rod`))), c.kit.part(DARK, eye(c, end, r, half))];
};
const halfEye = (c: Ctx) => { const [a, b] = c.arr("lanes.lift_eye") as Vec2; return (b - a) / 2; };

export const components: GroupModule["components"] = {
  C_boom(c) {
    const k = c.kit, o: Vec2 = [0, 0], hinge = pin(c, "hinge", "boom_pivot"), [y0, y1] = c.arr("lanes.arm") as Vec2, [b0, b1] = c.arr("lanes.bracket") as Vec2, [p0, p1] = c.arr("lanes.pair") as Vec2;
    const side = fitted([...c.arr("boom.outline"), ...c.arr("boom.outline_rear")] as Vec2[], c.arr("boom.outline_pins") as [Vec2, Vec2], [o, hinge]), l = Math.hypot(...hinge), u = [hinge[0] / l, hinge[1] / l];
    const on = ([s, v]: number[]): Vec2 => [s! * u[0]! - v! * u[1]!, s! * u[1]! + v! * u[0]!], tube = c.arr("boom.tube") as number[], front = c.arr("boom.front_tube") as number[], at = on(tube), ahead = on(front);
    const across = (p: Vec2, r: number) => k.translate(eye(c, 0, r, y0, 40), [p[0], 0, p[1]]), low = pin(c, "lift_on_boom", "boom_pivot"), inner = (c.arr("lanes.lift_eye") as Vec2)[1], gap = y0 - inner;
    return k.part(DARK, ...both(c, plate(c, side, y0, y1, gap / 20), plate(c, round([[low[0], low[1], c.p("boom.lug")]]), inner + gap / 20, y0),
      plate(c, round([[...pin(c, "crank_pivot", "boom_pivot"), c.arr("crank.round")[1]], [at[0], at[1], tube[2]! * 0.5]]), b0, b1), plate(c, round([[...pin(c, "guide_on_boom", "boom_pivot"), c.arr("guide_lever.round")[0]], [ahead[0], ahead[1], front[2]! * 0.5]]), p0, p1)),
      across(at, tube[2]!), across(ahead, front[2]!));
  },
  C_bell_crank: (c) => c.kit.part(DARK, ...link(c, [pin(c, "crank_low", "crank_pivot"), [0, 0], pin(c, "crank_top", "crank_pivot")], c.arr("crank.round"), true)),
  C_long_link: (c) => c.kit.part(DARK, ...link(c, [[0, 0], pin(c, "link_joint", "crank_top")], c.arr("long_link.round"), false)),
  C_front_link: (c) => c.kit.part(DARK, ...link(c, [[0, 0], pin(c, "guide_joint", "link_joint"), pin(c, "bucket_link", "link_joint")], c.arr("front_link.round"), true)),
  C_guide_lever: (c) => c.kit.part(DARK, ...link(c, [[0, 0], pin(c, "guide_joint", "guide_on_boom")], c.arr("guide_lever.round"), false)),
  C_bucket(c) {
    const [t, side] = c.arr("bucket.thickness") as Vec2, half = c.p("bucket.width") / 2, m = c.p("lanes.middle"), [, t1, t2, t3] = c.arr("lanes.tower") as number[], ear = c.arr("bucket.ear") as Vec2[];
    return c.kit.part("bucket_steel", plate(c, strip(c.arr("bucket.sheet"), -t), side - half, half - side), ...both(c, plate(c, c.arr("bucket.side"), half - side, half), plate(c, ear, t1! - 2 * t, t1!), plate(c, ear, t2!, t2! + (t3! - t2!))), plate(c, c.arr("bucket.link_ear"), -m, m));
  },
  C_cutting_edge(c) { const [a, b, t] = c.arr("cutting_edge.size") as number[], half = c.p("bucket.width") / 2, low = (c.arr("bucket.sheet") as Vec2[])[0]![1]; return c.kit.part("edge_steel", plate(c, [[a!, low], [b!, low], [b! - 2 * t!, low + t!], [a!, low + t!]], -half, half)); },
  C_lift_cylinder_left: (c) => cylinder(c, "lift", halfEye(c)), C_lift_cylinder_right: (c) => cylinder(c, "lift", halfEye(c)), C_tilt_cylinder: (c) => cylinder(c, "tilt", c.p("lanes.middle")),
  C_lift_cylinder_left_rod: (c) => rod(c, "lift", halfEye(c)), C_lift_cylinder_right_rod: (c) => rod(c, "lift", halfEye(c)), C_tilt_cylinder_rod: (c) => rod(c, "tilt", c.p("lanes.middle")),
};
