// The rooms of a scene on its floor, as the page names and finds them. Each room's floor, walls and openings in the
// scene's metres, and which walls it draws and shares, are the reader's (shared/scene-reader.ts, RoomView).
import type { RoomView } from "../../shared/scene-reader.ts";

/** A room's name where people read it: its label, else "Room" for the first and "Room 2" … for the others. */
export const roomName = (r: Pick<RoomView, "label">, k: number) => r.label ?? (k === 0 ? "Room" : "Room " + (k + 1));
/** The room whose floor holds a point, if any. */
export function roomAt(rooms: readonly RoomView[], x: number, y: number): RoomView | undefined {
  return rooms.find(r => { let inside = false; const o = r.floor.outline;
    for (let i = 0, j = o.length - 1; i < o.length; j = i++) { const [xi, yi] = o[i]!, [xj, yj] = o[j]!; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) inside = !inside; }
    return inside; });
}
/** The box round every room's floor. */
export function floorBox(rooms: readonly RoomView[]): [number, number, number, number] {
  if (!rooms.length) return [0, 0, 1, 1];
  const box = rooms.map(r => r.floor.box);
  return [Math.min(...box.map(b => b[0])), Math.min(...box.map(b => b[1])), Math.max(...box.map(b => b[2])), Math.max(...box.map(b => b[3]))];
}
