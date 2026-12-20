// The yard the loader is shown in: level ground, a heap of gravel against a wall and a lorry, as high, wide and long as the loader's own values say (component.toml).
import { CELL, SIDE, type Layout, type Made, type Stand } from "./yard.ts";

/** The wall stands at the far end of the ground. The lorry stands to the left of the way in, at 60 degrees to it and its cab turned away from the heap, so that
 *  a loader goes back and forth in a V, some seven metres each way. */
const WALL = 20, WIDE = SIDE * CELL; export const LORRY: Stand = { x: 9.6, y: 9.1, yaw: Math.PI * 5 / 6 };

export function today({ repose, heap, heapWidth }: Made): Layout {
  const slope = Math.tan(repose * Math.PI / 180), foot = WALL - heap / slope - 2;
  return {
    corner: [WALL - WIDE, -WIDE / 2], floor: () => 0, loose: (x, y) => heap - Math.hypot(WALL - x, Math.max(0, Math.abs(y) - heapWidth / 2)) * slope, heaped: (x) => x >= foot, lorry: LORRY,
    things: [{ id: "wall", is: "wall", at: { x: WALL, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0 }, boxes: [{ at: [1.5, 0, 4], size: [3, WIDE, 8] }] }],
    starts: { yard: { x: -6, y: 0, yaw: 0, as: "parked" }, pile: { x: 6, y: 0, yaw: 0, as: "low" }, lorry: { x: LORRY.x - 9.1 * Math.sin(LORRY.yaw), y: LORRY.y + 9.1 * Math.cos(LORRY.yaw), yaw: LORRY.yaw - Math.PI / 2, as: "loaded" } },
  };
}
