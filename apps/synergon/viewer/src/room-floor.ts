// The rooms of a scene on its floor, as the page names and finds them. Each room's floor, walls and openings in the
// scene's metres, and which walls it draws and shares, are the reader's (shared/scene-reader.ts, RoomView).
import type { RoomView } from "../../shared/scene-reader.ts";
import type { AssetPlace, RoomRelease } from "../../shared/room.ts";
import { footprint } from "../../shared/room-geometry.ts";
import { buildings } from "../../shared/building.ts";

/** A room's name where people read it: its label, else "Room" for the first and "Room 2" … for the others. */
export const roomName = (r: Pick<RoomView, "label">, k: number) => r.label ?? (k === 0 ? "Room" : "Room " + (k + 1));
/** The box round every room's floor (a scene without a room: a metre square at the origin). */
export function floorBox(rooms: readonly RoomView[]): [number, number, number, number] {
  if (!rooms.length) return [0, 0, 1, 1];
  const box = rooms.map(r => r.floor.box);
  return [Math.min(...box.map(b => b[0])), Math.min(...box.map(b => b[1])), Math.max(...box.map(b => b[2])), Math.max(...box.map(b => b[3]))];
}
/** The box round everything a scene's things may stand in, its rooms and its buildings: [west, south, low, east, north, top] in metres. */
export function placeBox(rooms: readonly RoomView[], placed: readonly { asset: AssetPlace; release: RoomRelease }[]): [number, number, number, number, number, number] {
  const built = buildings(placed), corners = built.flatMap(b => footprint(b.asset, b.release).vertices), [x0, y0, x1, y1] = rooms.length || !built.length ? floorBox(rooms) : [Infinity, Infinity, -Infinity, -Infinity];
  return [Math.min(x0, ...corners.map(p => p[0])), Math.min(y0, ...corners.map(p => p[1])), Math.min(0, ...built.map(b => (b.asset.z ?? 0) + b.release.inside!.min[2])),
    Math.max(x1, ...corners.map(p => p[0])), Math.max(y1, ...corners.map(p => p[1])), Math.max(0, ...built.map(b => (b.asset.z ?? 0) + b.release.inside!.max[2]))];
}
