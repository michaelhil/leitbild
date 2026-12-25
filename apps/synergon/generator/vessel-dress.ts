// What makes a tall vessel look built and not turned on a lathe: the weld beads between its courses, the pads under its nozzles and lugs,
// trunnions to lift it by, bolt chairs round a skirt and frames round its openings, the flat rings that carry lagging, a lagging panel of
// sheet, clips that hold a thin pipe to the wall, a saddle under a pipe, and a pipe end made ready to be welded on.
// What vessels share with other machines (flange, hold-down bolt, gusset, gland, one weld bead) is in machine-dress.ts. Every size and count
// comes in as an argument, in metres; none is written here, and no machine is named. Built about z, the vessel's axis, unless it says otherwise.
import type { Kit, Mesh } from "./kit.ts";
import type { Vec2, Vec3 } from "./math.ts";
import { arcBlock, lug } from "./lattice.ts";
import { holdDown } from "./machine-dress.ts";
import { TAU, aim, around, cellPlate, polar, ringOf, rounded, turned } from "./skin.ts";

const X: Vec3 = [1, 0, 0], Z: Vec3 = [0, 0, 1];

/** Weld beads round a vessel, one at each [radius, height]: `wide`, standing `proud` of the wall and as far in it. `seg` as the wall itself. Two
 *  thirds of the triangles of the bead in machine-dress.ts, for rounds of metres. */
export const girths = (k: Kit, at: readonly Vec2[], wide: number, proud: number, seg: number): Mesh => k.merge(at.map(([r, z]) => turned(k, [[r - proud, z - wide * 2 / 3], [r + proud, z - wide / 4], [r + proud, z + wide / 4], [r - proud, z + wide * 2 / 3]], seg)));

/** Upright weld beads on a wall of the radius `r`, where the plate of a course was closed: one for each [turn, from, to]. */
export const seams = (k: Kit, r: number, at: readonly (readonly [turn: number, z0: number, z1: number])[], wide: number, proud: number): Mesh => {
  const line: Vec2[] = [[r - proud, -wide / 2], [r, -wide / 2], [r + proud, -wide / 6], [r + proud, wide / 6], [r, wide / 2], [r - proud, wide / 2]];
  return k.merge(at.map(([turn, z0, z1]) => k.rotate(k.translate(k.extrude(line, z1 - z0), [0, 0, z0]), Z, turn)));
};

/** A pad welded on an upright round wall of the radius `wall`, at the angle `turn` and the height `z`: a plate `thick`, bent to the wall, from
 *  `r0` (what goes through it) out to `r1`, its rim broken by `edge`; `sunk` as far in the wall. */
export function wallPad(k: Kit, o: { wall: number; turn: number; z: number; r0: number; r1: number; thick: number; edge: number; sunk: number; seg: number }): Mesh {
  const { wall, r0, r1, thick, edge, sunk, seg } = o, r = [r0, r1 - edge, r1], up = [thick, thick, thick - edge];
  const plate = cellPlate(k, seg, 2, () => true, (i, j, s) => { const [y, z] = polar(r[j]!, i / seg * TAU, 0); return [Math.sqrt((wall + (s ? up[j]! : -sunk)) ** 2 - y * y), y, z]; }, true);
  return k.translate(k.rotate(plate, Z, o.turn), [0, 0, o.z]);
}
/** The same on a ball of the radius `ball`: about z, its middle in the middle of the ball. Aim it at where it sits. */
export function ballPad(k: Kit, o: { ball: number; r0: number; r1: number; thick: number; edge: number; sunk: number; seg: number }): Mesh {
  const { ball, r0, r1, thick, edge, sunk, seg } = o, n = 3, on = (lift: number, r: number): Vec2 => [r, Math.sqrt((ball + lift) ** 2 - r * r)], from = (a: number, b: number, i: number) => a + (b - a) * i / n;
  return turned(k, [...Array.from({ length: n + 1 }, (_, i) => on(-sunk, from(r0, r1, i))), on(thick - edge, r1), ...Array.from({ length: n + 1 }, (_, i) => on(thick, from(r1 - edge, r0, i)))], seg);
}

/** A trunnion to lift a vessel by, along x, its foot at x = 0: a stub of the radius `r`, `long`, and the lip at its end that keeps the sling on. */
export const trunnion = (k: Kit, o: { r: number; long: number; lip: number; rim: number; edge: number; sunk: number; seg: number }): Mesh =>
  k.rotate(turned(k, rounded([[0, -o.sunk], [o.r, -o.sunk], [o.r, o.long - o.lip, o.edge * 2], [o.rim, o.long - o.lip, o.edge], [o.rim, o.long, o.edge], [0, o.long]]), o.seg), [0, 1, 0], TAU / 4);

/** A plate with an eye for a shackle, standing on z = 0 and `sunk` below it, in the plane of x and z; `half` its half width, `hole` the radius of its eye. */
export const padEye = (k: Kit, half: number, high: number, hole: number, thick: number, sunk: number): Mesh => k.translate(lug(half, high + sunk, hole, thick, 32), [0, 0, -sunk]);

/** Bolt chairs round the foot of a skirt, standing on z = 0, which is the top of its foot ring: at each of `n` places two webs of plate against the
 *  skirt (radius `r`), `apart`, reaching `out` and `high`, and across them a plate through which the bolt pulls. Gives the painted plates
 *  and the bolts with their nuts apart, for two materials. `flats` and `nut`: the nut across its flats, and all that stands above the plate. */
export function boltChairs(k: Kit, o: { n: number; start: number; r: number; out: number; high: number; thick: number; apart: number; at: number; flats: number; nut: number; sunk: number }): { chairs: Mesh; bolts: Mesh } {
  const { n, start, r, out, high, thick, apart, at, flats, nut, sunk } = o, web = high - thick, low = r - sunk;
  // a web leans in towards its foot plate's edge, so that it does not end in a knife
  const outline: Vec2[] = [[low, 0], [r + out, 0], [r + out, web / 4], [r + out - thick, web], [low, web]], side = (y: number) => k.translate(k.rotate(k.extrude(outline, thick, { bevel: thick / 8 }), X, TAU / 4), [0, y + thick / 2, 0]);
  const top = k.translate(k.box(out + sunk, apart + 3 * thick, thick, { bevel: thick / 6 }), [r + (out - sunk) / 2, 0, web]);
  const bolt = k.merge(k.translate(k.cylinder(flats / 3, web, { segments: 12 }), [at, 0, 0]), k.translate(holdDown(k, flats, nut), [at, 0, high]));
  return { chairs: around(k, k.merge(side(-apart / 2), side(apart / 2), top), n, start), bolts: around(k, bolt, n, start) };
}

/** The welded frame round an opening in a round wall: the opening's middle, half its width (rad), its lower and upper edge; the frame `rim` wide,
 *  from the radius `r0` to `r1`. */
export function openingFrame(k: Kit, o: { turn: number; half: number; z0: number; z1: number; rim: number; r0: number; r1: number }): Mesh {
  const { turn: m, half, z0, z1, rim, r0, r1 } = o, side = rim / r1, wide = Math.max(4, Math.ceil(half / side));
  return k.merge(([[m - half - side, m + half + side, z1, z1 + rim, wide], [m - half - side, m + half + side, z0 - rim, z0, wide], [m - half - side, m - half, z0, z1, 1], [m + half, m + half + side, z0, z1, 1]] as const).map(([a0, a1, low, high, n]) => arcBlock(r0, r1, low, high, a0, a1, n)));
}

/** A flat ring round a wall of the radius `wall` on which lagging rests: `out` its outer edge off the wall, `off` its inner edge, `thick`; under it
 *  `n` cleats against the wall, `cleat` wide and high. Its upper face at z = 0. */
export function lagRing(k: Kit, o: { wall: number; off: number; out: number; thick: number; n: number; start: number; cleat: number; sunk: number; seg: number }): Mesh {
  const { wall, off, out, thick, n, start, cleat, sunk, seg } = o, leg = out * 2 / 3;
  const one = k.merge(k.translate(k.box(sunk + thick, cleat, cleat), [wall + (thick - sunk) / 2, 0, -thick - cleat]), k.translate(k.box(leg, cleat, thick), [wall + leg / 2, 0, -thick * 2]));
  return k.merge(ringOf(k, wall + off, wall + out, -thick, 0, seg), around(k, one, n, start));
}

/** A panel of lagging: a closed box of sheet between two radii, two angles and two heights, its edges folded up into a frame `rim` wide and
 *  `proud`, and `beads` ridges pressed across it so that the sheet does not drum. `n` facets round it. */
export function lagPanel(k: Kit, o: { r0: number; r1: number; a0: number; a1: number; z0: number; z1: number; rim: number; proud: number; beads: number; n: number }): Mesh {
  const { r0, r1, a0, a1, z0, z1, rim, proud, beads, n } = o, side = rim / r1, r = r1 + proud, low = r1 - proud, ridge = rim / 3;
  const across = (z: number, h: number, from: number, to: number) => arcBlock(low, r, z, z + h, from, to, n), up = (from: number) => arcBlock(low, r, z0 + rim, z1 - rim, from, from + side, 1);
  const bead = (z: number) => cellPlate(k, n, 2, () => true, (i, j, s) => polar(s && j === 1 ? r : s ? r1 : low, a0 + side * 2 + (a1 - a0 - side * 4) * i / n, z + (j - 1) * ridge));
  return k.merge(arcBlock(r0, r1, z0, z1, a0, a1, n), across(z0, rim, a0, a1), across(z1 - rim, rim, a0, a1), up(a0), up(a1 - side), Array.from({ length: beads }, (_, i) => bead(z0 + (z1 - z0) * (i + 1) / (beads + 1))));
}

/** A clip that holds a thin upright pipe off a wall: a flat bar along x from the wall (x = `wall`) to the pipe at x = `at`, and the band round
 *  the pipe, whose inside is `r`. `high` the bar and the band, `thick` both; its middle at z = 0. */
export const wallClip = (k: Kit, o: { wall: number; at: number; r: number; high: number; thick: number; sunk: number }): Mesh => {
  const { wall, at, r, high, thick, sunk } = o, end = at - r - thick / 2;
  return k.merge(k.translate(k.box(end - wall + sunk, thick, high, { bevel: thick / 6 }), [(end + wall - sunk) / 2, 0, -high / 2]), k.translate(ringOf(k, r, r + thick, -high / 2, high / 2, 16), [at, 0, 0]));
};

/** A saddle under a pipe that lies along y, the pipe's axis at z = 0: a wear plate bent to the pipe's radius `r`, webs under it, and a base plate down to
 *  `floor` (below the axis, so negative). `half` the half angle it holds, `wide` along the pipe, `thick` its plates. */
export function saddle(k: Kit, o: { r: number; half: number; wide: number; floor: number; thick: number; gap: number; seg: number }): Mesh {
  const { r, half, wide, floor, thick, gap, seg } = o, down = -TAU / 4, flat = (m: Mesh) => k.rotate(m, X, TAU / 4), ri = r + gap, ro = ri + thick, reach = ro * Math.sin(half);
  const wear = k.translate(flat(arcBlock(ri, ro, 0, wide, down - half, down + half, seg)), [0, wide / 2, 0]);
  const curve = Array.from({ length: seg + 1 }, (_, i): Vec2 => { const a = down + half - 2 * half * i / seg, q = ro - thick / 4; return [q * Math.cos(a), q * Math.sin(a)]; });
  const web = (y: number) => k.translate(flat(k.extrude([[-reach, floor + thick / 2], [reach, floor + thick / 2], ...curve], thick)), [0, y + thick / 2, 0]);
  return k.merge(wear, web(-wide / 4), web(wide / 4), k.translate(k.box(2 * reach + 4 * thick, wide * 3 / 2, thick, { bevel: thick / 6 }), [0, 0, floor]));
}

/** The end of a pipe made ready for a weld, about z from 0 to `long`: the wall sloped back by `slope` from a land of `land` at its bore, as a welder
 *  finds it. */
export function weldEnd(k: Kit, o: { bore: number; pipe: number; long: number; land: number; slope: number; seg: number }): Mesh {
  const { bore, pipe, long, land, slope, seg } = o;
  return turned(k, [[bore, 0], [pipe, 0], [pipe, long - (pipe - bore - land) * Math.tan(slope)], [bore + land, long], [bore, long]], seg);
}

/** What stands on a ball or a wall, built on z = 0, put at a point and turned so that its z looks along `out`; first turned about its own z by `roll`. */
export const stand = (k: Kit, m: Mesh, at: Vec3, out: Vec3, roll = 0): Mesh => aim(k, k.rotate(m, Z, roll), at, out);

/** A small shut-off valve on a thin pipe that leaves a wall along x: from x = 0 to `long`, a boss, the body `r` round the pipe `pipe`, and upright on
 *  it the bonnet, the spindle up to `high` and a wheel of the radius `wheel`. The body, and the wheel (the small part). */
export function rootValve(k: Kit, o: { pipe: number; r: number; long: number; high: number; wheel: number }): { body: Mesh; small: Mesh } {
  const { pipe, r, long, high, wheel } = o, slim = (pipe + r) / 2, lie = (m: Mesh) => k.rotate(m, [0, 1, 0], TAU / 4), mid = long * 3 / 5, rim = wheel / 6;
  const run = lie(turned(k, rounded([[pipe, 0], [r, 0], [r, long / 5, r / 6], [slim, long / 4], [slim, long * 2 / 5], [r, long * 2 / 5, r / 6], [r, long * 4 / 5, r / 6], [slim, long * 4 / 5], [slim, long], [pipe, long]]), 16));
  const bonnet = k.translate(k.merge(k.cylinder(slim, high * 3 / 5, { segments: 12, bevel: r / 8 }), k.translate(k.cylinder(slim / 3, high * 2 / 5, { segments: 10 }), [0, 0, high * 3 / 5])), [mid, 0, slim]);
  const wheels = k.translate(k.merge(ringOf(k, wheel - rim * 2, wheel, 0, rim, 20), ...[0, 1].map((i) => k.rotate(k.box(wheel * 2 - rim * 2, rim, rim * 2 / 3), Z, i * TAU / 4)), k.cylinder(slim / 2, rim * 3 / 2, { segments: 12 })), [mid, 0, slim + high - rim]);
  return { body: k.merge(run, bonnet), small: wheels };
}
