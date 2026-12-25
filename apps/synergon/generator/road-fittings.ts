// What every vehicle on the road carries: number plates, mirrors, round lamps in their housings, and the dials before its driver. No sizes in here: every size and count is an argument.
// A flat thing is drawn lying on z = 0, upright along y, and put on a face with `faced`. A lamp's glass and its housing come apart, because a part that is switched on
// shines with all that belongs to it: the housing goes to the part that holds it.
import type { Kit, Mesh } from "./kit.ts";
import { lens } from "./lens.ts";
import type { Vec2, Vec3 } from "./math.ts";
import { softRect } from "./panels.ts";
import { ringOf } from "./skin.ts";

/** Sets what lies on z = 0 on a face that looks the way `out`, upright, its middle at a point of it. */
export const faced = (k: Kit, at: Vec3, out: Vec3) => (m: Mesh): Mesh => k.translate(k.rotate(k.rotate(m, [1, 0, 0], Math.PI / 2 - Math.atan2(out[2], Math.hypot(out[0], out[1]))), [0, 0, 1], Math.atan2(out[1], out[0]) + Math.PI / 2), at);

export interface NumberPlate { wide: number; high: number; /** How far the holder is seen round the plate. */ border: number; /** Of the holder, and how far the plate stands out of it. */ thick: number; lift: number; /** Rounding of the corners, and pieces of one. */ corner: number; pieces: number }
/** A number plate without a number: its dark holder and its pale field. */
export function numberPlate(k: Kit, p: NumberPlate): { holder: Mesh; field: Mesh } {
  const at = (w: number, h: number, r: number) => softRect(-w / 2, -h / 2, w / 2, h / 2, r, p.pieces);
  return { holder: k.extrude(at(p.wide + 2 * p.border, p.high + 2 * p.border, p.corner + p.border), p.thick), field: k.translate(k.extrude(at(p.wide, p.high, p.corner), p.thick / 2 + p.lift), [0, 0, p.thick / 2]) };
}

export interface Mirror { /** Middle of the glass. */ at: Vec3; wide: number; high: number; deep: number; /** Rounding of the corners, and how far the shell draws in toward its front. */ corner: number; bulge: number; /** How far from the glass its sides run straight. */ straight: number; /** How wide the shell's rim is, how far the glass stands out of it. */ rim: number; pane: number; /** Pieces of a corner, and of the shell from its straight sides to its front. */ pieces: number }
/** A mirror that looks back: a shell with a rounded front, and its glass. */
export function mirror(k: Kit, { at: [x, y, z], ...m }: Mirror): { shell: Mesh; glass: Mesh } {
  const ring = (by: number, ahead: number): Vec3[] => softRect(by - m.wide / 2, by - m.high / 2, m.wide / 2 - by, m.high / 2 - by, Math.max(m.corner - by, m.corner / 2), m.pieces).map(([a, b]): Vec3 => [x + ahead, y + a, z + b]);
  const turns = Array.from({ length: m.pieces + 1 }, (_, i) => i / m.pieces * Math.PI / 2);
  return { shell: k.loft([ring(0, 0), ...turns.map((q) => ring(m.bulge * (1 - Math.cos(q)), m.straight + (m.deep - m.straight) * Math.sin(q)))], { capStart: true, capEnd: true }), glass: k.loft([ring(m.rim, -m.pane), ring(m.rim, m.pane)], { capStart: true, capEnd: true }) };
}

export interface RoundLamp { radius: number; high: number; /** The rim's width, how far under it the glass begins, how far the glass's middle stands out. */ rim: number; deep: number; dome: number; /** The glass's radius as a share of the bowl's inside, and in how many steps the bowl goes down to it. */ glass: number; steps: number; corners: number }
/** A round lamp set into a front: its bright bowl and the glass in it. */
export function roundLamp(k: Kit, l: RoundLamp): { bowl: Mesh; glass: Mesh } {
  const { rings, glass } = lens(k, { ...l, glass: (l.radius - l.rim) * l.glass }); return { bowl: rings, glass };
}

export interface Dial { radius: number; /** Width of its bright rim, how far its face stands out, width of its hand. */ rim: number; raised: number; hand: number; /** Which way the hand points, in radians from upright. */ shows: number; /** How many marks its scale has, how far to each side of upright it goes, a long mark's length and width; every second one is shorter. */ marks: number; sweep: number; long: number; wide: number; corners: number }
/** A dial lying on z = 0, upright along x: its dark face, and in one the bright rim, the scale and the hand. */
export function dial(k: Kit, d: Dial): { face: Mesh; bright: Mesh[] } {
  const inner = d.radius - d.rim, bar = (from: number, to: number, wide: number, turn: number) => k.rotate(k.translate(k.box(to - from, wide, d.raised / 2), [(from + to) / 2, 0, d.raised]), [0, 0, 1], turn);
  return { face: k.cylinder(inner, d.raised, { segments: d.corners }), bright: [ringOf(k, inner, d.radius, 0, 2 * d.raised, d.corners), bar(0, inner - 1.5 * d.long, d.hand, d.shows), ...Array.from({ length: d.marks }, (_, i) => bar(inner - (i % 2 ? 0.8 : 1.2) * d.long, inner - 0.2 * d.long, d.wide, d.sweep * (2 * i / (d.marks - 1) - 1)))] };
}

/** The coloured hood of a warning light between [from, to] ahead, to the left and up: rounded seen from above, its upper edge broken. */
export const hood = (k: Kit, [a, b, c, d, e, f]: readonly [number, number, number, number, number, number], corner: number, bevel: number, pieces: number): Mesh => k.translate(k.extrude(softRect(a, c, b, d, corner, pieces) as Vec2[], f - e, { bevelTop: bevel }), [0, 0, e]);
