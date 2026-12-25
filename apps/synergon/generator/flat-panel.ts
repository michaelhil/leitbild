// Flat displays and what carries them: a housing with a bezel round the screen and a rear shell with a bulge and vent ribs, a wall
// bracket of rails and arms, a column with a cable channel, a base plate on feet, the mounting head between a column and a set, and
// the joints between the tiles of a tiled wall. Every function returns closed solids with their faces outward. No sizes in here: every
// size and count is an argument. The frames are enclosure.ts's: a face looks toward -X, `a` across it (+Y), `b` up it (+Z).
import { extrude, merge, type Mesh } from "./kit.ts";
import type { Vec2 } from "./math.ts";
import { about, bars, boss, feet, plate, slab, turned, up, type Rect, type Step } from "./enclosure.ts";
import { softRect } from "./panels.ts";

export interface HousingSizes {
  /** corner radius of the housing seen from the front, and by how much its edges are broken */
  corner: number; bevel: number;
  /** from the housing's edge to the lit area, and how far the bezel stands in front of the face the lit area lies on */
  border: number; lip: number;
  /** how deep the bezel is, front to back, and how thick the set is at its edge (the rest of its thickness is the bulge) */
  front: number; edge: number;
  /** the bulge of the rear shell: drawn in from the edge by this, its sides sloping in by this more, its corner radius */
  bulge: [inset: number, slope: number, corner: number];
}
/** The housing of a flat set, its middle at the origin and the lit side toward -X: `bezel` is the frame round the screen with the face the
 *  lit area lies on, `shell` the rear cover with its bulge. The two meet in a plane. */
export function housing(width: number, height: number, thickness: number, s: HousingSizes, n = 3): { bezel: Mesh; shell: Mesh } {
  const rect = about(0, 0, width, height), face = thickness / 2, seam = face - s.front, back = face - s.edge, b = s.bevel, [inset, slope, round] = s.bulge;
  const bezel: Step[] = [[0, seam], [0, face + s.lip - b], [b, face + s.lip], [s.border - s.lip, face + s.lip], [s.border, face]];
  const shell: Step[] = [[0, seam], [0, back + b], [b, back], [inset, back, round], [inset + slope, -face + b, round], [inset + slope + b, -face, round]];
  return { bezel: slab(rect, s.corner, bezel, n), shell: slab(rect, s.corner, shell, n) };
}
/** The small plain plate in the middle of a housing's lower border, where a set carries its mark and its light: `size` is [width, height,
 *  how far it stands out of the bezel]. The housing is the one `housing` makes from the same sizes. */
export function mark(height: number, thickness: number, s: Pick<HousingSizes, "border" | "lip">, size: [width: number, height: number, proud: number], n = 2): Mesh {
  const [w, h, proud] = size, out = thickness / 2 + s.lip;
  return plate(about(0, (s.border - height) / 2, w, h), h / 3, out, out + proud, proud / 2, n);
}
/** Ribs on the rear of a set whose rear face is `out` behind its middle: `count` lying bars in the rectangle (given as seen from behind),
 *  standing `proud`. */
export const ribs = (rect: Rect, count: number, share: number, out: number, proud: number): Mesh => turned(bars(rect, count, share, out, out + proud, { bevel: proud / 3 }));
/** Round bolt heads on a rear face `out` behind the middle, at each [a, b] as seen from behind. */
export const bolts = (places: Vec2[], out: number, radius: number, proud: number, sides: number): Mesh => turned(merge(places.map(([a, b]) => boss(a, b, out, out + proud, radius, sides, proud / 3))));

/** A flat wall bracket, the wall at x = 0 and the set toward -X, its middle `level` above the origin: a plate on the wall, two rails
 *  across it, and two upright arms that hang on the rails and reach `depth` off the wall, where the set's rear is. */
export function wallBracket(level: number, depth: number, wall: [width: number, height: number, thickness: number], rail: [height: number, depth: number], arm: [width: number, height: number, apart: number], bevel: number): Mesh {
  const [w, h, t] = wall, [rh, rd] = rail, [aw, ah, apart] = arm, on = t + rd;
  return merge(plate(about(0, level, w, h), 2 * bevel, 0, t, bevel),
    ...[1, -1].map((side) => plate(about(0, level + side * (h - rh) / 2, w, rh), 0, t, on, bevel, 0)),
    ...[1, -1].map((side) => plate(about(side * apart / 2, level, aw, ah), 0, on, depth, bevel, 0)));
}
/** The head that holds a set on a column, toward -X: a plate against the set's rear (`far` off the origin) and, behind it, a narrower
 *  block back to the column's front (`near`). `plateSize` is [width, height, thickness]; the block is drawn in by `neck`. */
export function head(level: number, near: number, far: number, plateSize: [width: number, height: number, thickness: number], neck: number, bevel: number): Mesh {
  const [w, h, t] = plateSize, rect = about(0, level, w, h);
  return slab(rect, 2 * bevel, [[neck + bevel, near], [neck, near + bevel], [neck, far - t], [0, far - t], [0, far - bevel], [bevel, far]]);
}

/** An upright column standing on z = 0, `depth` along X and `width` across, with a channel down its rear (+X) face for the cords:
 *  `post` is the column, `cover` the strip that closes the channel from `open` above the column's foot upward, sunk a little below the rear
 *  face. Below `open` the channel is open: there the cords leave. */
export function column(depth: number, width: number, height: number, corner: number, bevel: number, channel: [width: number, depth: number, sink: number], open: number, n = 3): { post: Mesh; cover: Mesh } {
  const [cw, cd, sink] = channel, x = depth / 2, line = softRect(-x, -width / 2, x, width / 2, corner, n), at = 2 * (n + 1);
  const notch: Vec2[] = [[x, -cw / 2], [x - cd, -cw / 2], [x - cd, cw / 2], [x, cw / 2]];
  const cover = plate([-cw / 2, open, cw / 2, height - bevel], 0, x - cd, x - sink, 0, 0);
  return { post: extrude([...line.slice(0, at), ...notch, ...line.slice(at)], height, { bevel }), cover: turned(cover) };
}
/** A base plate on the floor, `depth` along X and `width` across, its top `height` above the floor: it stands on round feet, its
 *  corners are rounded and its upper rim is cut back by `chamfer`. `foot` is [radius, height, how far in from the plate's edges]. */
export function base(depth: number, width: number, height: number, corner: number, chamfer: number, foot: [radius: number, height: number, inset: number], sides: number, n = 4): { plate: Mesh; feet: Mesh } {
  const [fr, fh, fi] = foot, rect = about(0, 0, width, depth), low = Math.min(chamfer, (height - fh) / 4), x = depth / 2 - fi, y = width / 2 - fi;
  return { plate: up(slab(rect, corner, [[low, fh], [0, fh + low], [0, height - chamfer], [chamfer, height]], n)), feet: feet([[x, y], [x, -y], [-x, y], [-x, -y]], fr, fh, sides) };
}

/** The joints between the tiles of a tiled wall of `cols` by `rows`, its middle at the origin: lines `line` wide from `d0` out to `d1`. */
export function seams(width: number, height: number, cols: number, rows: number, line: number, d0: number, d1: number): Mesh {
  const upright = Array.from({ length: Math.round(cols) - 1 }, (_, i) => plate(about(((i + 1) / cols - 1 / 2) * width, 0, line, height), 0, d0, d1, 0, 0));
  const lying = Array.from({ length: Math.round(rows) - 1 }, (_, i) => plate(about(0, ((i + 1) / rows - 1 / 2) * height, width, line), 0, d0, d1, 0, 0));
  return merge(upright, lying);
}
export { about };
