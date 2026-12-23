// The yard the truck is shown in: level ground with room to tip, a loose heap against a wall, and a road over a low hill. Beyond it the hard floor goes on, level.
import { CELL, SIDE } from "../wheel-loading/yard.ts";
import type { Layout } from "./site.ts";

const HALF = SIDE * CELL / 2, WALL = 22, HEAP = 13, ROAD = -14.5;
/** The hill: half as long as it goes; half of its level top; metres in which the road bends from level to its full slope; half the road's width; how steep its sides are. */
const LONG = 22, TOP = 3, BEND = 6, WIDE = 4, SIDES = .25;

export function yard({ repose, heap, climb }: { repose: number; heap: number; climb: number }): Layout {
  /** Height of the road so far from the hill's foot: it bends up, goes straight, and bends level again. */
  const run = LONG - TOP, up = (d: number) => climb * (d <= 0 ? 0 : d < BEND ? d * d / (2 * BEND) : d < run - BEND ? d - BEND / 2 : run - BEND - Math.max(0, run - d) ** 2 / (2 * BEND)), steep = Math.tan(repose * Math.PI / 180);
  const floor = (x: number, y: number) => { const road = up(Math.min(run, LONG - Math.abs(x))); return road <= 0 ? 0 : Math.max(0, road - Math.max(0, Math.abs(y - ROAD) - WIDE) * SIDES); };
  const loose = (x: number, y: number) => x > WALL ? 0 : heap - (WALL - x) * steep - Math.max(0, Math.abs(y - HEAP) - 5) * steep;
  return {
    corner: [-HALF, -HALF], floor, loose,
    things: [{ id: "wall", is: "wall", at: { x: WALL + .3, y: HEAP, z: 0, yaw: 0, pitch: 0, roll: 0 }, boxes: [{ at: [0, 0, 1.25], size: [.6, 18, 2.5] }] }],
    starts: { loaded: { x: -14, y: -1, yaw: 0, load: 1 }, empty: { x: -14, y: -1, yaw: 0, load: 0 }, hill: { x: -12, y: ROAD, yaw: 0, load: 1 }, damp: { x: -14, y: -1, yaw: 0, load: 1, damp: true } },
  };
}
