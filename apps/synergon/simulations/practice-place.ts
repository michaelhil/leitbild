// The place where unmanned machines are practised with: one field, the same for all of them, and what stands on it. Data, and one function for the height
// of the ground; it knows no machine. Metres: x east, y north, z up, the pad in the middle at 0. Nothing in it ever changes, so all runs share it.
import type { Field, World } from "../shared/simulation.ts";
import type { Box } from "./wheel-loading/yard.ts";

/** Something that can be touched and looked at, as a box that stands square to the field (yaw 0), and what it belongs to. `overlap` of the loader's yard says how deep another box is in it. */
export interface Solid extends Box { id: string; is: string }
/** All that a machine knows of where it is: read live, never copied. */
export interface Where { high(x: number, y: number): number; solids: readonly Solid[] }

// ---- the ground
/** The field's side; its squares: half a metre, for with a whole one the sides of the ditch would be so gentle that anything drives through it; the steps of its heights. */
const SIDE = 200, CELL = .5, STEP = .01, LONG = SIDE / CELL, rise = (degrees: number) => Math.tan(degrees * Math.PI / 180);
interface Mound { high: number; west: number; east: number; south: number; north: number; /** How much each side rises in a metre. */ sides: readonly [west: number, east: number, south: number, north: number] }
/** The ledge: a ridge, flat on top for 12 m, 50 degrees steep towards the pad and at its ends, and so steep behind (43) that nothing drives up there either. */
const RIDGE: Mound = { high: 12, west: -50, east: 50, south: 45, north: 80, sides: [rise(50), rise(50), rise(50), 12 / (80 - 45 - 12 - 12 / rise(50))] };
/** Three slopes to drive: 15 degrees towards the pad, 25 on both ends, 35 behind. */
const BANK: Mound = { high: 4, west: 30, east: 60, south: -60, north: -20, sides: [rise(15), rise(35), rise(25), rise(25)] };
/** 2 m wide, with a crossing of 4 m. */
const DITCH = { x: -25, half: 1, south: -45, north: 35, deep: .6, crossing: 2 };
const mound = (m: Mound, x: number, y: number) => Math.max(0, Math.min(m.high, (x - m.west) * m.sides[0], (m.east - x) * m.sides[1], (y - m.south) * m.sides[2], (m.north - y) * m.sides[3]));
const ditch = (x: number, y: number) => Math.abs(x - DITCH.x) < DITCH.half && y > DITCH.south && y < DITCH.north && Math.abs(y) > DITCH.crossing ? DITCH.deep : 0;
const middle = (i: number) => (i + .5) * CELL - SIDE / 2;
const field: Field = { long: LONG, wide: LONG, cell: CELL, step: STEP, changed: 0, heights: Int32Array.from({ length: LONG * LONG }, (_, i) => { const x = middle(i % LONG), y = middle(Math.floor(i / LONG)); return Math.round((mound(RIDGE, x, y) + mound(BANK, x, y) - ditch(x, y)) / STEP); }) };
/** How high the ground lies at a point: straight between the middles of the squares, as it is drawn; 0 beside the field. */
export function high(x: number, y: number) {
  const a = (x + SIDE / 2) / CELL - .5, b = (y + SIDE / 2) / CELL - .5, i = Math.floor(a), j = Math.floor(b); if (i < 0 || j < 0 || i >= LONG - 1 || j >= LONG - 1) return 0;
  const h = field.heights, k = j * LONG + i, u = a - i, w = b - j; return ((h[k]! * (1 - u) + h[k + 1]! * u) * (1 - w) + (h[k + LONG]! * (1 - u) + h[k + LONG + 1]! * u) * w) * STEP;
}

// ---- what stands on it
type Thing = World["things"][number]; type Boxes = Thing["boxes"];
/** A thing on the ground at a point; its boxes by middle and size. */
export const stands = (id: string, is: string, x: number, y: number, boxes: Boxes): Thing => ({ id, is, at: { x, y, z: high(x, y), yaw: 0, pitch: 0, roll: 0 }, boxes });
const one = (long: number, wide: number, tall: number): Boxes => [{ at: [0, 0, tall / 2], size: [long, wide, tall] }];
/** Where machines begin and come home to; it is paint on the ground, and nothing to run into. Where loads stand that nobody carries. */
export const PAD = { x: 0, y: 0, side: 4 }, LOADS = { x: 5, y: 4 };
/** The dark room: its middle; 8 by 6 by 3 m inside, walls of 0.2; the way in is a hole of 0.8 by 0.8 in the east wall, 1 m up. */
export const ROOM = { x: -55, y: -35, long: 8, wide: 6, tall: 3, wall: .2, hole: .8, sill: 1 };
function room(): Thing {
  const { x, y, long: l, wide: w, tall: h, wall: t, hole: o, sill: s } = ROOM, east = (l + t) / 2, beside = w / 2 + t - o / 2, pillar = [.4, .4, h] as const;
  return stands("room", "room", x, y, [
    { at: [-east, 0, h / 2], size: [t, w + 2 * t, h] }, { at: [0, (w + t) / 2, h / 2], size: [l, t, h] }, { at: [0, -(w + t) / 2, h / 2], size: [l, t, h] }, { at: [0, 0, h + t / 2], size: [l + 2 * t, w + 2 * t, t] },
    { at: [east, (o + beside) / 2, h / 2], size: [t, beside, h] }, { at: [east, -(o + beside) / 2, h / 2], size: [t, beside, h] }, { at: [east, 0, s / 2], size: [t, o, s] }, { at: [east, 0, (s + o + h) / 2], size: [t, o, h - s - o] },
    { at: [-1.5, 1.1, h / 2], size: pillar }, { at: [1.5, -1.1, h / 2], size: pillar }]);
}
/** Three wires one above the other between two masts, each held off its mast by an insulator of 0.7 m on the side of the pad. */
const WIRE = { x: 70, south: -15, north: 45, mast: 14, thick: .35, heights: [13, 12, 11], insulator: .7 }, OFF = WIRE.thick / 2 + WIRE.insulator;
/** The lorry the loader fills: frame, floor and sides of its body, and last its cab, as the picture of a lorry wants them. */
const LORRY: Boxes = [{ at: [0, 0, 1.175], size: [6.04, 2.84, .55] }, { at: [0, 1.36, 2.2], size: [6.04, .12, 1.5] }, { at: [0, -1.36, 2.2], size: [6.04, .12, 1.5] }, { at: [2.96, 0, 2.2], size: [.12, 2.6, 1.5] }, { at: [-2.96, 0, 2.2], size: [.12, 2.6, 1.5] }, { at: [4.3, 0, 1.9], size: [2, 2.6, 2.2] }];
const standing: readonly Thing[] = [
  room(), stands("mark", "mark", ROOM.x - ROOM.long / 2 + .01, ROOM.y, [{ at: [0, 0, 1.5], size: [.02, .5, .5] }]),
  ...[WIRE.south, WIRE.north].flatMap((y, m) => [stands(`mast-${m + 1}`, "mast", WIRE.x, y, one(WIRE.thick, WIRE.thick, WIRE.mast)),
    ...WIRE.heights.map((z, i) => stands(`insulator-${m * 3 + i + 1}`, "insulator", WIRE.x, y, [{ at: [-(WIRE.thick + WIRE.insulator) / 2, 0, z], size: [WIRE.insulator, .14, .14] }]))]),
  stands("wire", "wire", WIRE.x - OFF, (WIRE.south + WIRE.north) / 2, WIRE.heights.map((z) => ({ at: [0, 0, z], size: [.03, WIRE.north - WIRE.south, .03] }))),
  stands("lorry", "lorry", 12, -10, LORRY),
  // to be found: one behind the ridge, one behind the bank, one in the far corner
  ...([[8, 90], [88, -78], [-82, 62]] as const).map(([x, y], i) => stands(`crate-${i + 1}`, "crate", x, y, one(.8, .8, .8))),
];
/** The boxes of a thing in the metres of the field. */
export const solid = (t: Thing): Solid[] => t.boxes.map(({ at: [x, y, z], size: [l, w, h] }) => ({ id: t.id, is: t.is, x: t.at.x + x, y: t.at.y + y, yaw: 0, a: l / 2, b: w / 2, lo: t.at.z + z - h / 2, hi: t.at.z + z + h / 2 }));
const things = [stands("pad", "pad", PAD.x, PAD.y, one(PAD.side, PAD.side, .02)), ...standing];

/** What a run stands in unless it is told otherwise. */
export const PLACE: Where = { high, solids: standing.flatMap(solid) };
/** The same as a world to be drawn, with what a run adds to it: the loads that nobody carries. */
export const world = (more: World["things"] = []): World => ({ fields: [{ id: "ground", field, at: { x: -SIDE / 2, y: -SIDE / 2, z: 0, yaw: 0, pitch: 0, roll: 0 } }], things: more.length ? [...things, ...more] : things, falling: [] });
