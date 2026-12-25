// The water where vessels are practised with: open water, four marks to steer round, and a quay to lie alongside. Data only; it knows no vessel.
// A ship and a boat get the same exercise at their own size, so no place here is in metres: places are in legs (whoever sails says how long a leg is for
// his vessel: room for it to turn and to stop), and what has to fit a hull is in its lengths. East and north of the first mark's line, which runs north.
import type { Field, World } from "../shared/simulation.ts";

type Thing = World["things"][number];
export const WATER = {
  /** The marks in the order they are rounded, legs east and north: a square, every turn to starboard. A mark is rounded within `near` legs of it. */
  marks: [[0, 1], [1, 1], [1, 0], [0, 0]], near: .15,
  /** The quay, up and to port of the last mark, so that a vessel that has rounded it has room to come onto the quay's line: the middle of its face, legs; the way a vessel heads that lies along it port side to, degrees true (its face looks to the right of that); the length of its
   *  face and how far back it goes, in lengths; how high it stands, as a share of a length and at most in metres. */
  quay: { at: [-.6, 1.4], heads: 0, long: 4, deep: 1.5, high: [.15, 3] },
  /** Alongside is: no faster than this, m/s; within so many degrees of the quay's line; the hull no further off its face than so many of its own widths.
   *  A vessel that has touched the quay has come `clear` of it at so many of its widths. */
  alongside: { still: .1, turned: 10, off: 1, clear: .1 },
  /** Where runs begin, at rest: on the open water, legs and the heading, degrees true; off the quay, lengths beside its face and before its middle, heading as it will lie. */
  begin: { open: { at: [0, -.25], heads: 0 }, quay: { beside: 2, before: 5 } },
  /** The wind, for whatever sails: where it blows from, degrees true, and m/s. */
  wind: { from: 250, speed: 7 },
  /** The water: from where to where it is laid out, legs, and into how many squares each way. Land lies round it at twice that distance. */
  reach: { from: [-1.7, -1.1], wide: 3.6, squares: 40 },
  /** A mark's float and its pole, as shares of a length: across and high. */
  mark: { float: [.12, .05], pole: [.03, .3] },
} as const;

/** The practice water for a vessel of this length, m, with legs of so many metres: the world to be drawn, the marks, the quay's outline and where its face lies, and
 *  where runs begin; metres east and north. */
export function water(leg: number, length: number) {
  const { quay: q, mark, reach, begin } = WATER, rad = q.heads * Math.PI / 180, along = [Math.sin(rad), Math.cos(rad)] as const, out = [along[1], -along[0]] as const;      // along the face, and out over the water
  const face = { east: q.at[0] * leg, north: q.at[1] * leg }, long = q.long * length, deep = q.deep * length, high = Math.min(q.high[0] * length, q.high[1]), sunk = high;
  const corner = (a: number, o: number) => ({ east: face.east + a * along[0] + o * out[0], north: face.north + a * along[1] + o * out[1] });
  const marks = WATER.marks.map(([e, n]) => ({ east: e * leg, north: n * leg })), flat = { z: 0, pitch: 0, roll: 0 };
  const things: Thing[] = [
    ...marks.map((m, i): Thing => ({ id: `mark-${i + 1}`, is: "buoy", at: { x: m.east, y: m.north, yaw: 0, ...flat }, boxes: [{ at: [0, 0, mark.float[1] * length / 4], size: [mark.float[0] * length, mark.float[0] * length, mark.float[1] * length] }, { at: [0, 0, mark.pole[1] * length / 2], size: [mark.pole[0] * length, mark.pole[0] * length, mark.pole[1] * length] }] })),
    // the quay's own x looks out over the water, its y along its face
    { id: "quay", is: "quay", at: { x: face.east, y: face.north, yaw: -rad, ...flat }, boxes: [{ at: [-deep / 2, 0, (high - sunk) / 2], size: [deep, long, high + sunk] }] },
  ];
  const cell = reach.wide * leg / reach.squares, field: Field = { long: reach.squares, wide: reach.squares, cell, step: .01, changed: 0, heights: new Int32Array(reach.squares * reach.squares) };
  const world: World = { water: true, fields: [{ id: "water", field, at: { x: reach.from[0] * leg, y: reach.from[1] * leg, yaw: 0, ...flat } }], things, falling: [] };
  return {
    world, marks, near: WATER.near * leg, quay: { face, heads: q.heads, long, outline: [corner(-long / 2, 0), corner(long / 2, 0), corner(long / 2, -deep), corner(-long / 2, -deep)] },
    begin: { open: { east: begin.open.at[0] * leg, north: begin.open.at[1] * leg, heads: begin.open.heads }, quay: { ...corner(-begin.quay.before * length, begin.quay.beside * length), heads: q.heads } },
  };
}
