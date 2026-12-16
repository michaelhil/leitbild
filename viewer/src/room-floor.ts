// The rooms of a scene on its floor, as the page names and finds them. Each room's floor, walls and openings in the
// scene's metres, and which walls it draws and shares, are the reader's (shared/scene-reader.ts, RoomView).
import type { RoomView } from "../../shared/scene-reader.ts";

/** A room's name where people read it: its label, else "Room" for the first and "Room 2" … for the others. */
export const roomName = (r: Pick<RoomView, "label">, k: number) => r.label ?? (k === 0 ? "Room" : "Room " + (k + 1));
/** The box round every room's floor (a scene without a room: a metre square at the origin). */
export function floorBox(rooms: readonly RoomView[]): [number, number, number, number] {
  if (!rooms.length) return [0, 0, 1, 1];
  const box = rooms.map(r => r.floor.box);
  return [Math.min(...box.map(b => b[0])), Math.min(...box.map(b => b[1])), Math.max(...box.map(b => b[2])), Math.max(...box.map(b => b[3]))];
}
