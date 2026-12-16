// Several rooms, prototype (rooms-design.md): every room of a scene in the scene's own metres, its walls and openings
// brought out of its frame, each wall drawn once (by the first room that lists it, which holds its doors and windows).
import { roomOutline, type ShapeOpening, type ShapeWall, type XY } from "../../shared/room-shape.ts";
import type { RoomView } from "../../shared/scene-reader.ts";
import type { SceneView } from "../../shared/scene-view.ts";

export interface FloorRoom {
  id: string; name: string; view: RoomView;
  /** The floor's corners, the walls and the openings in scene metres. */
  outline: XY[]; walls: ShapeWall[]; openings: ShapeOpening[];
  /** The walls this room draws (those no earlier room lists) and their openings. */
  own: Set<string>;
  /** Other rooms and the walls this one shares with them. */
  shares: { room: string; wall: ShapeWall }[];
  box: [number, number, number, number];
}
export const roomName = (r: Pick<RoomView, "id" | "label">, k: number) => r.label ?? (k === 0 ? "Room" : "Room " + (k + 1));

export function floorRooms(scene: Pick<SceneView, "rooms">): FloorRoom[] {
  const seen = new Map<string, string>(), out: FloorRoom[] = [];
  scene.rooms.forEach((r, k) => {
    const turn = (r.pose.turn ?? 0) * Math.PI / 180, c = Math.cos(turn), s = Math.sin(turn), [px, py] = r.pose.pos;
    const at = (p: XY): XY => [px + c * p[0] - s * p[1], py + s * p[0] + c * p[1]], dir = (v: XY): XY => [c * v[0] - s * v[1], s * v[0] + c * v[1]];
    const walls = r.walls.map(w => ({ ...w, a: at(w.a), b: at(w.b), along: dir(w.along), inward: dir(w.inward) }));
    const byIndex = new Map(walls.map(w => [w.index, w]));
    const openings = r.openings.map(o => ({ ...o, a: at(o.a), b: at(o.b), wall: byIndex.get(o.wall.index) ?? o.wall }));
    const own = new Set<string>(), shares: FloorRoom["shares"] = [];
    for (const w of walls) { const first = seen.get(w.id); if (first === undefined) { seen.set(w.id, r.id); own.add(w.id); } else shares.push({ room: first, wall: w }); }
    const outline = roomOutline(r.room).map(at), xs = outline.map(p => p[0]), ys = outline.map(p => p[1]);
    out.push({ id: r.id, name: roomName(r, k), view: r, outline, walls, openings, own, shares, box: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] });
  });
  // a shared wall is told to both rooms
  for (const r of out) for (const s of [...r.shares]) { const o = out.find(x => x.id === s.room); const w = o?.walls.find(x => x.id === s.wall.id); if (o && w && !o.shares.some(x => x.room === r.id && x.wall.id === w.id)) o.shares.push({ room: r.id, wall: w }); }
  return out;
}
/** The room whose floor holds a point, if any. */
export function roomAt(rooms: readonly FloorRoom[], x: number, y: number): FloorRoom | undefined {
  return rooms.find(r => { let inside = false; const o = r.outline;
    for (let i = 0, j = o.length - 1; i < o.length; j = i++) { const [xi, yi] = o[i]!, [xj, yj] = o[j]!; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) inside = !inside; }
    return inside; });
}
/** The box around every room's floor. */
export function floorBox(rooms: readonly FloorRoom[]): [number, number, number, number] {
  if (!rooms.length) return [0, 0, 1, 1];
  return [Math.min(...rooms.map(r => r.box[0])), Math.min(...rooms.map(r => r.box[1])), Math.max(...rooms.map(r => r.box[2])), Math.max(...rooms.map(r => r.box[3]))];
}
