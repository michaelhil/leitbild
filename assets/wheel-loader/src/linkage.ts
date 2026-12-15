// Boom, bell crank, links, bucket and their cylinders. Each is drawn round the pin it turns about; a cylinder along x from its foot pin.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Mesh, Part } from "../../../generator/kit.ts";
import type { Vec2 } from "../../../shared/math.ts";
import { along, barrel, block, both, eye, laid, pin, plate, round, strip } from "./lib/plain.ts";

const DARK = "arm_dark", ROD = "rod_bright";
/** A single link in the middle: a bar with an eye round each pin, as wide as the gap it stands in. */
const single = (c: Ctx, what: string, pins: Vec2[]): Mesh[] => {
  const radii = c.arr(`${what}.round`) as number[], t = c.p(`${what}.half`), m = c.p("lanes.middle"), bar = c.p(`${what}.bar`);
  return [plate(c, round(pins.map((p) => [p[0], p[1], bar])), -t, t), ...pins.map((p, i) => plate(c, round([[p[0], p[1], radii[i]!]]), -m, m))];
};
/** A link between pins as a pair of plates round the one in the middle. */
const twin = (c: Ctx, pins: Vec2[], radii: number[], lane: string): Mesh[] => both(c, plate(c, round(pins.map((p, i) => [p[0], p[1], radii[i]!])), ...(c.arr(lane) as Vec2)));
const cylinder = (c: Ctx, what: string, half: number): Part[] => {
  const [outer, length] = c.arr(`${what}.barrel`) as Vec2, r = c.p(`${what}.eye`); return [c.kit.part(DARK, ...barrel(c, length, outer, c.p(`${what}.bore`) / 2, c.p(`${what}.rod`), eye(c, 0, r, half), c.p(`${what}.foot`), half))];
};
/** A rod in its barrel's frame: its eye where the pins are apart by the closed length, its piston end deep inside, clear of its floor. */
const rod = (c: Ctx, what: string, half: number): Part[] => {
  const r = c.p(`${what}.eye`), end = c.p(`${what}.closed`), wall = c.arr(`${what}.barrel`)[0] - c.p(`${what}.bore`) / 2;
  return [c.kit.part(ROD, along(c, c.p(`${what}.foot`) + 2 * wall, end - r * 0.5, c.p(`${what}.rod`)), eye(c, end, r, half))];
};
/** A rod that ends in a fork: a cheek on each side of the arm's plate, on a foot behind the pin. */
const forked = (c: Ctx, what: string): Part[] => {
  const r = c.p(`${what}.eye`), end = c.p(`${what}.closed`), wall = c.arr(`${what}.barrel`)[0] - c.p(`${what}.bore`) / 2, [gap, cheek, a, b, h] = c.arr(`${what}.fork`) as [number, number, number, number, number], foot = end - a;
  return [c.kit.part(ROD, along(c, c.p(`${what}.foot`) + 2 * wall, foot, c.p(`${what}.rod`)), block(c, foot, end - b, -gap - cheek, gap + cheek, -h, h), ...both(c, plate(c, round([[end, 0, r], [foot + h, 0, h]]), gap, gap + cheek)))];
};
const halfEye = (c: Ctx) => { const [a, b] = c.arr("lanes.lift_eye") as Vec2; return (b - a) / 2; };

export const components: GroupModule["components"] = {
  C_boom(c) {
    const k = c.kit, o: Vec2 = [0, 0], low = pin(c, "lift_on_boom", "boom_pivot"), hinge = pin(c, "hinge", "boom_pivot"), [y0, y1] = c.arr("lanes.arm") as Vec2, [b0, b1] = c.arr("lanes.bracket") as Vec2, [p0, p1] = c.arr("lanes.pair") as Vec2;
    const side = laid([...c.arr("boom.outline"), ...c.arr("boom.outline_rear")] as Vec2[], c.arr("boom.outline_pins") as Vec2[], [o, low, hinge]), [hub, h0, h1] = c.arr("boom.boss") as [number, number, number], l = Math.hypot(...hinge), u = [hinge[0] / l, hinge[1] / l];
    const on = ([s, v]: number[]): Vec2 => [s! * u[0]! - v! * u[1]!, s! * u[1]! + v! * u[0]!], tube = c.arr("boom.tube") as number[], front = c.arr("boom.front_tube") as number[], at = on(tube), ahead = on(front);
    const across = (p: Vec2, r: number) => k.translate(k.rotate(k.tube(r, r - c.p("boom.tube_wall"), 2 * y0, { segments: 40 }), [1, 0, 0], Math.PI / 2), [p[0], y0, p[1]]);
    return k.part(DARK, ...both(c, plate(c, side, y0, y1, (y1 - y0) / 20), plate(c, round([[0, 0, hub]]), h0, y0), plate(c, round([[0, 0, hub]]), y1, h1),
      plate(c, round([[...pin(c, "crank_pivot", "boom_pivot"), c.arr("crank.round")[1]], [at[0], at[1], tube[2]! * 0.5]]), b0, b1), plate(c, round([[...pin(c, "guide_on_boom", "boom_pivot"), c.arr("guide_lever.round")[0]], [ahead[0], ahead[1], front[2]! * 0.5]]), p0, p1)),
      across(at, tube[2]!), across(ahead, front[2]!));
  },
  C_bell_crank: (c) => c.kit.part(DARK, ...twin(c, [pin(c, "crank_low", "crank_pivot"), [0, 0], pin(c, "crank_top", "crank_pivot")], c.arr("crank.round"), "crank.plates")),
  C_long_link: (c) => c.kit.part(DARK, ...single(c, "long_link", [[0, 0], pin(c, "link_joint", "crank_top")])),
  C_front_link(c) { const at: Vec2[] = [[0, 0], pin(c, "guide_joint", "link_joint"), pin(c, "bucket_link", "link_joint")], [r, out] = c.arr("front_link.pins") as Vec2, face = (c.arr("lanes.pair") as Vec2)[1]; return c.kit.part(DARK, ...twin(c, at, c.arr("front_link.round"), "lanes.pair"), ...both(c, ...at.slice(0, 2).map((p) => plate(c, round([[p[0], p[1], r]]), face, face + out)))); },
  C_guide_lever: (c) => c.kit.part(DARK, ...single(c, "guide_lever", [[0, 0], pin(c, "guide_joint", "guide_on_boom")])),
  C_bucket(c) {
    const [t, side] = c.arr("bucket.thickness") as Vec2, half = c.p("bucket.width") / 2, m = c.p("lanes.middle"), [e0, e1, e2, e3] = c.arr("bucket.ears") as number[], ear = c.arr("bucket.ear") as Vec2[], back = strip(c.arr("bucket.sheet"), -t / 2), lining = back.slice(back.length / 2).reverse();   // the sheet's inner half is scraped bare
    return [c.kit.part("edge_steel", plate(c, strip(lining, -t / 2), side - half, half - side)), c.kit.part(DARK, plate(c, back, side - half, half - side), ...both(c, plate(c, c.arr("bucket.side"), half - side, half), plate(c, ear, e0!, e1!), plate(c, ear, e2!, e3!)), plate(c, c.arr("bucket.link_ear"), -m, m))];
  },
  C_cutting_edge(c) { const [a, b, t] = c.arr("cutting_edge.size") as number[], half = c.p("bucket.width") / 2, low = (c.arr("bucket.sheet") as Vec2[])[0]![1]; return c.kit.part("edge_steel", plate(c, [[a!, low], [b!, low], [b! - t!, low + t!], [a!, low + t!]], -half, half)); },
  C_lift_cylinder_left: (c) => cylinder(c, "lift", halfEye(c)), C_lift_cylinder_right: (c) => cylinder(c, "lift", halfEye(c)), C_tilt_cylinder: (c) => cylinder(c, "tilt", c.p("lanes.middle")),
  C_lift_cylinder_left_rod: (c) => forked(c, "lift"), C_lift_cylinder_right_rod: (c) => forked(c, "lift"), C_tilt_cylinder_rod: (c) => rod(c, "tilt", c.p("lanes.middle")),
};
