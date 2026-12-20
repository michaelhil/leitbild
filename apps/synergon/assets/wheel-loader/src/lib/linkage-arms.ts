// Boom, crank and links. Each is drawn round the pin it turns about; their outlines are laid on the fitted pins.
import type { Ctx } from "../../../../generator/assemble.ts";
import type { Mesh } from "../../../../generator/kit.ts";
import { bends } from "../../../../generator/skin.ts";
import type { Vec2, Vec3 } from "../../../../shared/math.ts";
import { both, laid, pin, round as hull, strip } from "./plain.ts";
import { circle, collar, halfHeaded, headed, panel, ring, roundedBar, shape, toward, turnedAcross } from "./linkage-shapes.ts";

const O: Vec2 = [0, 0];
export const bore = (c: Ctx, key = "links.pin") => c.arr(key)[0]! + c.p("links.play");
/** A plate that grows out of a round tube: of the outline only what lies outside the tube, closed along it. */
function grown(o: Vec2[], at: Vec2, r: number, steps: number): Vec2[] {
  const off = (p: Vec2) => Math.hypot(p[0] - at[0], p[1] - at[1]) - r, n = o.length, first = o.findIndex((p, i) => off(p) > 0 && off(o[(i + n - 1) % n]!) <= 0);
  const meet = (a: Vec2, b: Vec2): Vec2 => { let s = 0, t = 1; for (let i = 0; i < 40; i++) { const m = (s + t) / 2; if (off([a[0] + (b[0] - a[0]) * m, a[1] + (b[1] - a[1]) * m]) > 0) s = m; else t = m; } return [a[0] + (b[0] - a[0]) * s, a[1] + (b[1] - a[1]) * s]; };
  const free: Vec2[] = []; let i = first; while (off(o[i % n]!) > 0) free.push(o[i++ % n]!);
  const start = meet(free[0]!, o[(first + n - 1) % n]!), end = meet(free.at(-1)!, o[i % n]!), angle = (p: Vec2) => Math.atan2(p[1] - at[1], p[0] - at[0]), a = angle(end), turn = Math.atan2(Math.sin(angle(start) - a), Math.cos(angle(start) - a));
  return [...free, ...Array.from({ length: steps + 1 }, (_, j): Vec2 => [at[0] + r * Math.cos(a + turn * j / steps), at[1] + r * Math.sin(a + turn * j / steps)]), start];
}

export function boom(c: Ctx): Mesh[] {
  const low = pin(c, "lift_on_boom", "boom_pivot"), hinge = pin(c, "hinge", "boom_pivot"), crank = pin(c, "crank_pivot", "boom_pivot"), guide = pin(c, "guide_on_boom", "boom_pivot"), [y0, y1] = c.arr("lanes.arm") as Vec2, n = c.p("links.sides"), hidden = c.p("links.sides_hidden");
  const lay = (o: Vec2[]) => laid(o, c.arr("boom.outline_pins") as Vec2[], [O, low, hinge]), l = Math.hypot(...hinge), u = [hinge[0] / l, hinge[1] / l], on = ([s, v]: number[]): Vec2 => [s! * u[0]! - v! * u[1]!, s! * u[1]! + v! * u[0]!];
  const holes = (c.arr("boom.holes") as Vec3[]).map(([s, v, r]) => circle(lay([[s, v]])[0]!, r, n)), arm = panel(c, lay(shape(c, c.arr("boom.outline"), c.p("boom.smooth"))), [...holes, circle(low, bore(c), hidden), circle(hinge, bore(c, "links.pin_small"), hidden)], y0, y1, c.p("boom.bevel"));
  const [hub, h0, h1] = c.arr("boom.boss") as Vec3, edge = c.p("boom.bevel"), knob = (a: number, b: number) => turnedAcross(c, O, [[0, a], [hub, a], [hub, b], [0, b]], n);
  // the tube widens into both arms
  const [ts, tv, r, wall] = c.arr("boom.tube") as number[], at = on([ts!, tv!]), [foot, thick, wide] = c.arr("boom.tube_foot") as Vec3, steps = c.p("links.edge_points") + 1, high = foot - r!, flare = Array.from({ length: steps + 1 }, (_, i): Vec2 => { const a = i / steps * Math.PI / 2; return [r! + high * (1 - Math.cos(a)), y0 - thick - wide * (1 - Math.sin(a))]; });
  const tube = turnedAcross(c, at, [[0, -y0], [foot, -y0], ...flare.map(([q, y]): Vec2 => [q, -y]).reverse(), ...flare, [foot, y0], [0, y0]], n), inside = c.kit.mirrorY(turnedAcross(c, at, [[0, -y0 + thick], [r! - wall!, -y0 + thick], [r! - wall!, y0 - thick], [0, y0 - thick]], hidden));
  const bracket = (to: Vec2, key: string) => {
    const [a, b, head, half, deep] = c.arr(key) as [number, number, number, number, number], o = grown(hull([[to[0], to[1], head], [at[0], at[1], half]], hidden), at, r! - deep, steps); return both(c, panel(c, o, [circle(to, bore(c), hidden)], a, b, edge));
  };
  const [w0, w1, z0, z1] = c.arr("boom.guide_web") as [number, number, number, number], side = c.arr("boom.guide_bracket")[0]!;
  return [...both(c, arm, knob(h0, y0), knob(y1, h1)), tube, { ...inside, normals: inside.normals.map((v) => -v), indices: inside.indices.map((_, i) => inside.indices[i % 3 === 1 ? i + 1 : i % 3 === 2 ? i - 1 : i]!) },
    ...bracket(crank, "boom.crank_bracket"), ...bracket(guide, "boom.guide_bracket"), panel(c, [[w0, z0], [w1, z0], [w1, z1], [w0, z1]].map(on), [], -side, side, edge)];
}

/** What comes out of the arms on the left: the lift cylinder's pin, and the left halves of the crank's and the guide lever's. */
export function armPins(c: Ctx): Mesh[] {
  const at = (name: string) => pin(c, name, "boom_pivot"), [gap, cheek] = c.arr("lift.fork") as Vec2;
  return [halfHeaded(c, at("crank_pivot"), c.arr("boom.crank_bracket")[1]!, "links.pin"), halfHeaded(c, at("guide_on_boom"), c.arr("boom.guide_bracket")[1]!, "links.pin"), c.kit.translate(headed(c, at("lift_on_boom"), gap + cheek, "links.pin"), [0, c.p("lanes.lift"), 0])];
}

/** Two plates on either side of the middle, each a web with a raised rim outside, with rings round their pins. */
export function bellCrank(c: Ctx): Mesh[] {
  const top = pin(c, "crank_top", "crank_pivot"), low = pin(c, "crank_low", "crank_pivot"), lay = (o: Vec2[]) => laid(o, c.arr("crank.outline_pins") as Vec2[], [O, top]), o = lay(shape(c, c.arr("crank.outline"))), [y0, y1] = c.arr("crank.plates") as Vec2, [deep, edge] = c.arr("crank.pocket_deep") as Vec2, [r, out, inner] = c.arr("crank.boss") as Vec3;
  const face = y1 + out, floor = y1 - deep, few = c.p("links.sides_hidden"), disc = (p: Vec2, q: number, hole: number) => collar(c, p, q, hole, inner, y0, 0, few), holes = [circle(O, bore(c), few), circle(top, bore(c), few), circle(low, bore(c, "crank.low_pin"), few)], pockets = ["upper", "lower"].map((w) => lay(shape(c, c.arr(`crank.pocket_${w}`))));
  // the rim is let into the web by its broken edge, so that their outer faces are one
  return [...both(c, panel(c, o, holes, y0, floor, 0), panel(c, o, [...pockets, ...holes], floor - edge, y1, edge), collar(c, top, r, bore(c), y1, face, edge / 2, c.p("links.sides")), disc(top, r, bore(c)), disc(low, c.p("crank.hub"), bore(c, "crank.low_pin"))),
    collar(c, O, c.p("crank.hub"), bore(c), -y0, y0, 0, few)];
}
/** The crank's two pins: the long link's at its top, the tilt cylinder's below. */
export function crankPins(c: Ctx): Mesh[] {
  const y1 = c.arr("crank.plates")[1]!; return [headed(c, pin(c, "crank_top", "crank_pivot"), y1 + c.arr("crank.boss")[1]!, "links.pin"), headed(c, pin(c, "crank_low", "crank_pivot"), y1, "crank.low_pin", c.p("links.sides_hidden"))];
}

export function longLink(c: Ctx): Mesh[] {
  const to = pin(c, "link_joint", "crank_top"), l = Math.hypot(...to), [r, edge] = c.arr("long_link.eye") as Vec2, m = c.p("lanes.middle"), n = c.p("links.sides"), at = (c.arr("long_link.bar") as number[][]).map(([x, ...e]) => [x! < 0 ? l + x! : x!, ...e]), mid = at[at.length / 2]!;
  const [places, [wide, thick]] = c.arr("long_link.clamps") as unknown as [number[], Vec2], bands = places.flatMap((x) => roundedBar(c, [x - wide / 2, x + wide / 2].map((q) => [q, mid[1]! + thick, mid[2]! + thick, mid[3]! + thick])));
  const [t, aside, sides] = c.arr("long_link.line") as Vec3, z = mid[1]! + t, way = bends([[at[1]![0]!, -aside, at[1]![1]! - t], [at[2]![0]!, -aside, at[1]![1]! + t], [at[3]![0]!, -aside, z], [l - at[3]![0]!, -aside, z], [l - at[2]![0]!, -aside, at[1]![1]! + t], [l - at[1]![0]!, -aside, at[1]![1]! - t]], 3 * t, 3);
  return [...toward(c, to, ring(c, O, r, bore(c), m, edge, n), ring(c, [l, 0], r, bore(c), m, edge, n), ...roundedBar(c, at, c.p("long_link.wall")), ...bands, c.kit.tubePath(way, t, { segments: sides }))];
}

/** How far aside the short link's bosses reach: its pins are headed there. */
const linkFace = (c: Ctx) => c.arr("front_link.cheeks")[1]! + c.arr("front_link.boss")[2]!;
/** The short link between long link, guide lever and bucket: two cheeks with a roof and a cross wall, a ring round each pin and a hub at the bucket's. */
export function frontLink(c: Ctx): Mesh[] {
  const mid = pin(c, "guide_joint", "link_joint"), end = pin(c, "bucket_link", "link_joint"), lay = (o: Vec2[]) => laid(o, c.arr("front_link.outline_pins") as Vec2[], [O, end]), [y0, y1, edge] = c.arr("front_link.cheeks") as Vec3, [r0, r1, , inner] = c.arr("front_link.boss") as [number, number, number, number], n = c.p("links.sides"), few = c.p("links.sides_hidden");
  const big = bore(c), small = bore(c, "links.pin_small"), t = c.p("front_link.roof_thick"), roof = (c.arr("front_link.roof") as Vec2[]).map(([s, v]): Vec2 => [s, v + t / 2]), [w0, w1, low, high] = c.arr("front_link.web") as [number, number, number, number], between = (p: Vec2[]) => panel(c, lay(p), [], -y0, y0);
  return [...both(c, panel(c, lay(shape(c, c.arr("front_link.outline"))), [circle(O, big, few), circle(mid, big, few), circle(end, small, few)], y0, y1, edge),
    ...([[O, r0], [mid, r1]] as [Vec2, number][]).flatMap(([p, r]) => [collar(c, p, r, big, y1, linkFace(c), 0, n), collar(c, p, r, big, inner, y0, 0, few)])),
    collar(c, end, small + t, small, -y0, y0, 0, few), between(strip(roof, -t)), between([[w0, low], [w1, low], [w1, high], [w0, high]])];
}

/** The pin at the front end of the long link or the guide lever, through the short link's cheeks; its third pin is the bucket's. */
export const linkPin = (c: Ctx, name: string, from: string): Mesh => headed(c, pin(c, name, from), linkFace(c), "links.pin");

export function guideLever(c: Ctx): Mesh[] {
  const to = pin(c, "guide_joint", "guide_on_boom"), l = Math.hypot(...to), [r, edge] = c.arr("guide_lever.eye") as Vec2, m = c.p("lanes.middle"), n = c.p("links.sides_hidden");      // both eyes lie between cheeks
  return [...toward(c, to, ring(c, O, r, bore(c), m, edge, n), ring(c, [l, 0], r, bore(c), m, edge, n), ...roundedBar(c, (c.arr("guide_lever.bar") as number[][]).map(([x, ...e]) => [x! < 0 ? l + x! : x!, ...e])))];
}
