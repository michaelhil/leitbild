// The piece of a golf course where the golf cart is practised with: one field, gently rolling, with a path of fine stone in a closed loop round a fairway, two greens, a hollow of sand
// and a starter's hut. Data, and two functions for what lies at a point; it knows no vehicle. Metres: x east, y north, z up, the middle of the field at nought, its edges at height 0.
// Nothing in it ever changes, so all runs share it.
import { KINDS, type Field, type World } from "../shared/simulation.ts";
import type { Box } from "./wheel-loading/yard.ts";

type Thing = World["things"][number]; type Spot = readonly [x: number, y: number];
const CELL = .5, STEP = .01, LONG = 320, WIDE = 240, EAST = LONG * CELL / 2, NORTH = WIDE * CELL / 2;
/** From 0 at nought to 1 at one, without a corner at either end. */
const smooth = (t: number) => { const x = Math.max(0, Math.min(1, t)); return x * x * (3 - 2 * x); };

// ---- lines on the ground
/** A smooth line that a few points pull along: round and closed, or from the first to the last. */
function line(points: readonly Spot[], closed: boolean): Spot[] {
  const of = closed ? points : [points[0]!, points[0]!, ...points, points.at(-1)!, points.at(-1)!], n = of.length, spans = closed ? n : n - 3, PARTS = 48;
  return Array.from({ length: spans * PARTS + (closed ? 0 : 1) }, (_, k) => {
    const i = Math.floor(k / PARTS), t = k / PARTS - i, w = [(1 - t) ** 3, 3 * t ** 3 - 6 * t * t + 4, -3 * t ** 3 + 3 * t * t + 3 * t + 1, t ** 3], at = (axis: 0 | 1) => w.reduce((s, x, j) => s + x * of[(i + j) % n]![axis], 0) / 6; return [at(0), at(1)];
  });
}
const middle = (i: number, half: number) => (i + .5) * CELL - half;
/** How far each square is from a line, as far as `reach`; beyond it, `reach`. */
function away(spots: readonly Spot[], reach: number) {
  const out = new Float32Array(LONG * WIDE).fill(reach), r = Math.ceil(reach / CELL);
  for (const [x, y] of spots) { const a = Math.floor((x + EAST) / CELL), b = Math.floor((y + NORTH) / CELL); for (let j = Math.max(0, b - r); j <= Math.min(WIDE - 1, b + r); j++) for (let i = Math.max(0, a - r); i <= Math.min(LONG - 1, a + r); i++) { const d = Math.hypot(middle(i, EAST) - x, middle(j, NORTH) - y), k = j * LONG + i; if (d < out[k]!) out[k] = d; } }
  return out;
}
/** The middle of the path, a point every half metre or less, the way round that a run begins; and how wide it is. */
export const PATH: readonly Spot[] = line([[-66, -31], [-56, -31], [-44, -30.5], [-26, -34], [-6, -29], [14, -35], [36, -37], [55, -30], [62, -12], [52, 6], [59, 22], [47, 38], [26, 37], [10, 25], [-6, 33], [-24, 44], [-42, 43], [-55, 35], [-51, 24], [-50, 14], [-62, 8], [-67, -8], [-72, -22]], true), PATH_WIDE = 2.6;
/** The short grass that is played along, each with half its width: from the first tee to the first green, and on to the second. */
const FAIRWAYS = [{ along: line([[-46, -18], [-24, -17], [-2, -13], [20, -18], [34, -18]], false), half: 8 }, { along: line([[38, 4], [30, 20], [12, 11], [-8, 16], [-24, 18]], false), half: 7 }];
/** The greens, round, each with its flag a little off the middle. */
export const GREENS = [{ x: 40, y: -16, radius: 9, flag: [42, -14] }, { x: -34, y: 17, radius: 6.5, flag: [-35.5, 18.5] }] as const;
/** The hollow: a kidney, a bow of sand round the way to the first green; how deep, how far its slope reaches from its middle line, and how far the sand. */
export const HOLLOW = { along: Array.from({ length: 25 }, (_, i): Spot => { const a = (125 + i / 24 * 105) * Math.PI / 180; return [18 + 6.5 * Math.cos(a), 1 + 6.5 * Math.sin(a)]; }), deep: .35, slope: 5.6, sand: 4.9 } as const;
/** Where people stand and carts wait, beside the start: from corner to corner, of the path's stone. */
const PAVED = { west: -62, east: -50, south: -30, north: -23.4 };
/** The hut beside it: one room with a gable, its door to the paved spot, and a step before it under a flat roof on two posts. */
const HUT: Thing = { id: "hut", is: "house", at: { x: -56, y: -20.4, z: 0, yaw: 0, pitch: 0, roll: 0 }, boxes: [{ at: [0, 0, 1.6], size: [4.2, 2.8, 3.2] }, { at: [0, -2.1, .12], size: [4.4, 1.4, .24] }, { at: [0, -2.1, 2.36], size: [4.6, 1.7, .1] }, ...[-2, 2].map((x) => ({ at: [x, -2.65, 1.155] as const, size: [.1, .1, 2.31] as const }))] };

// ---- the ground
/** Low hills: the middle, how high, and how far they reach. */
const HILLS: readonly [x: number, y: number, high: number, reach: number][] = [[-3, 2, 1.2, 38], [40, -16, .5, 26], [-34, 17, .5, 26], [-52, 38, .85, 30], [38, 42, .85, 28], [68, -6, .8, 26], [-24, -52, .7, 26], [30, -48, -.45, 24], [-66, -2, .7, 24], [8, 46, .5, 22]];
/** Where it lies level: the middle, how far, and over how many metres it goes back to the hills. */
const LEVEL: readonly (readonly [x: number, y: number, far: number, over: number])[] = [...GREENS.map((g) => [g.x, g.y, g.radius + .5, 15] as const), [14, 2, 8, 20], [HUT.at.x, -25, 9, 14]];
const hills = (x: number, y: number) => HILLS.reduce((s, [a, b, high, reach]) => { const q = 1 - ((x - a) ** 2 + (y - b) ** 2) / reach ** 2; return q > 0 ? s + high * q * q : s; }, 0), levels = LEVEL.map(([x, y]) => hills(x, y));
const [onPath, bowl, ...onFairways] = [away(PATH, 2.5), away(HOLLOW.along, HOLLOW.slope), ...FAIRWAYS.map((f) => away(f.along, f.half + 1))];
const exact = new Float32Array(LONG * WIDE), heights = new Int32Array(LONG * WIDE), kinds = new Uint8Array(LONG * WIDE), as = Object.fromEntries(KINDS.map((k, i) => [k, i])) as Record<typeof KINDS[number], number>;
for (let j = 0, k = 0; j < WIDE; j++) for (let i = 0; i < LONG; i++, k++) {
  const x = middle(i, EAST), y = middle(j, NORTH), edge = Math.min(EAST - Math.abs(x), NORTH - Math.abs(y)) - CELL; let z = hills(x, y);
  LEVEL.forEach(([a, b, far, over], n) => { const d = Math.hypot(x - a, y - b); if (d < far + over) z += (levels[n]! - z) * .95 * (1 - smooth((d - far) / over)); });
  exact[k] = (z - HOLLOW.deep * (1 - smooth(bowl![k]! / HOLLOW.slope))) * smooth(edge / 16); heights[k] = Math.round(exact[k]! / STEP);
  const green = Math.min(...GREENS.map((g) => Math.hypot(x - g.x, y - g.y) - g.radius)), paved = x > PAVED.west && x < PAVED.east && y > PAVED.south && y < PAVED.north;
  kinds[k] = onPath![k]! < PATH_WIDE / 2 || paved ? as.path : bowl![k]! < HOLLOW.sand ? as.sand : green < 0 ? as.green : green < 2.5 || onPath![k]! < PATH_WIDE / 2 + .8 || onFairways.some((f, n) => f[k]! < FAIRWAYS[n]!.half) ? as.lawn : as.rough;
}
const field: Field = { long: LONG, wide: WIDE, cell: CELL, step: STEP, changed: 0, heights, kinds };
/** How high the ground lies at a point: straight between the middles of the squares, as it is drawn, but before the heights were rounded to whole steps, so that nothing trembles that drives over it; 0 beside the field. */
export function high(x: number, y: number) {
  const a = (x + EAST) / CELL - .5, b = (y + NORTH) / CELL - .5, i = Math.floor(a), j = Math.floor(b); if (i < 0 || j < 0 || i >= LONG - 1 || j >= WIDE - 1) return 0;
  const k = j * LONG + i, u = a - i, w = b - j; return (exact[k]! * (1 - u) + exact[k + 1]! * u) * (1 - w) + (exact[k + LONG]! * (1 - u) + exact[k + LONG + 1]! * u) * w;
}
/** What lies at a point, by its number in KINDS; long grass beside the field. */
export function kind(x: number, y: number) { const i = Math.floor((x + EAST) / CELL), j = Math.floor((y + NORTH) / CELL); return i < 0 || j < 0 || i >= LONG || j >= WIDE ? as.rough : kinds[j * LONG + i]!; }

// ---- what stands on it
const one = (id: string, is: string, x: number, y: number, size: readonly [number, number, number], yaw = 0): Thing => ({ id, is, at: { x, y, z: high(x, y), yaw, pitch: 0, roll: 0 }, boxes: [{ at: [0, 0, size[2] / 2], size }] });
const TREES: readonly Spot[] = [[-71, -42], [-38, -43], [2, -43], [47, -45], [71, -30], [70, 12], [36, 25], [60, 48], [12, 39], [-14, 27], [-33, 52], [-66, 38], [-64, 21], [-49, -2], [-14, 0], [51, -4]];
/** Low markers in pairs beside the path, where it bends, none straight ahead of the start: at so many hundredths of its length. */
const MARKED = [20, 30, 39, 47, 60, 71, 76, 85, 93], markers = MARKED.flatMap((c, i) => { const at = Math.round(c / 100 * PATH.length), [x, y] = PATH[at]!, [p, q] = PATH[(at + 1) % PATH.length]!, yaw = Math.atan2(q - y, p - x), off = PATH_WIDE / 2 + .45; return [1, -1].map((s) => one(`post-${i + 1}-${s > 0 ? "left" : "right"}`, "post", x - s * off * Math.sin(yaw), y + s * off * Math.cos(yaw), [.1, .1, .45], yaw)); });
const things: readonly Thing[] = [{ ...HUT, at: { ...HUT.at, z: high(HUT.at.x, HUT.at.y) } }, ...GREENS.map(({ flag: [x, y] }, i) => one(`flag-${i + 1}`, "flag", x, y, [.1, .1, 2.2])), ...TREES.map(([x, y], i) => one(`tree-${i + 1}`, "tree", x, y, [.35, .35, 5])), ...markers];

/** What a vehicle can run into there, all of it that stands. */
export const SOLIDS: readonly Box[] = things.flatMap(({ at: o, boxes }) => boxes.map(({ at: [x, y, z], size: [l, w, h] }) => ({ x: o.x + x * Math.cos(o.yaw) - y * Math.sin(o.yaw), y: o.y + x * Math.sin(o.yaw) + y * Math.cos(o.yaw), yaw: o.yaw, a: l / 2, b: w / 2, lo: o.z + z - h / 2, hi: o.z + z + h / 2 })));
/** On the path before the hut, along it: the first green lies ahead. */
export const BEGIN = { x: PATH[0]![0], y: PATH[0]![1], yaw: Math.atan2(PATH[1]![1] - PATH[0]![1], PATH[1]![0] - PATH[0]![0]) } as const;
/** The same as a world to be drawn. */
export const WORLD: World = { grass: true, fields: [{ id: "ground", field, at: { x: -EAST, y: -NORTH, z: 0, yaw: 0, pitch: 0, roll: 0 } }], things, falling: [] };
