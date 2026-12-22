// The road where emergency vehicles are practised with: a level loop of two straights of 350 m and two bends of 50 m radius, and beside it a house with a yard and a hydrant.
// Data only; it knows no vehicle. Metres: x east, y north, the middle of the loop at nought. Nothing in it ever changes, so all runs share it.
import type { Field, World } from "../shared/simulation.ts";
import type { Box } from "./wheel-loading/yard.ts";

type Thing = World["things"][number];
export const ROAD = { straight: 350, radius: 50, wide: 8 } as const;
const PAINT = .02, HALF = ROAD.straight / 2, { radius: R, wide: W } = ROAD;
const one = (id: string, is: string, x: number, y: number, size: readonly [number, number, number], yaw = 0): Thing => ({ id, is, at: { x, y, z: 0, yaw, pitch: 0, roll: 0 }, boxes: [{ at: [0, 0, size[2] / 2], size }] });

// ---- what is paint on the ground, and nothing to run into
const PIECES = 24, along = Array.from({ length: PIECES }, (_, i) => (i + .5) / PIECES * Math.PI - Math.PI / 2), piece = 2 * (R + W / 2) * Math.tan(Math.PI / PIECES / 2);
const paint = [
  ...[-R, R].flatMap((y, i) => [one(`road-${i + 1}`, "road", 0, y, [ROAD.straight, W, PAINT]), ...[1, -1].map((s) => one(`line-${i + 1}-${s > 0 ? "left" : "right"}`, "line", 0, y + s * (W / 2 - .2), [ROAD.straight, .12, PAINT + .004]))]),
  ...[1, -1].flatMap((end) => along.map((a, i) => one(`bend-${end > 0 ? "east" : "west"}-${i + 1}`, "road", end * (HALF + R * Math.cos(a)), R * Math.sin(a), [W, piece, PAINT], end * a))),
  one("stop-line", "line", 120, -R, [.4, W - .6, PAINT + .004]), one("yard", "road", 0, R - W / 2 - 9, [44, 18, PAINT]),
];
// ---- what stands there
const HOUSE = one("house", "house", 6, 20, [16, 9, 6.5]), HYDRANTS = [{ x: -19, y: 43 }] as const;
const things: readonly Thing[] = [...paint, HOUSE, ...HYDRANTS.map(({ x, y }, i) => one(`hydrant-${i + 1}`, "hydrant", x, y, [.3, .3, .9]))];
/** Something that can be touched, as a box. */
const solid = (t: Thing): Box => { const { size: [l, w, h] } = t.boxes[0]!; return { x: t.at.x, y: t.at.y, yaw: t.at.yaw, a: l / 2, b: w / 2, lo: 0, hi: h }; };
const CELL = 4, LONG = 130, WIDE = 80, ground: Field = { long: LONG, wide: WIDE, cell: CELL, step: .01, changed: 0, heights: new Int32Array(LONG * WIDE) };

/** What a vehicle can run into there; where water is to be had; where runs begin: on the south straight, and in the yard before the house. */
export const SOLIDS: readonly Box[] = things.filter((t) => !paint.includes(t)).map(solid);
export { HYDRANTS };
export const BEGIN = { road: { x: -160, y: -R, yaw: 0 }, yard: { x: -4, y: 36, yaw: 0 } } as const;
/** The same as a world to be drawn, with what a run adds to it. */
export const world = (more: World["things"] = []): World => ({ fields: [{ id: "ground", field: ground, at: { x: -LONG * CELL / 2, y: -WIDE * CELL / 2, z: 0, yaw: 0, pitch: 0, roll: 0 } }], things: more.length ? [...things, ...more] : things, falling: [] });
