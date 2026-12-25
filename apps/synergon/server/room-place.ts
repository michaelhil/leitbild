// Where a placed asset may stand: a footprint wholly outside every room is refused (an asset went to x = 400 m without a
// word, agents review M-11), and an asset added without a position goes to a free place in the first room instead of the
// corner (0, 0). Where a room added beyond a wall would overlap another.
import { footprint } from "../shared/room-geometry.ts";
import { buildings } from "../shared/building.ts";
import { clean, insideRoom, roomOutline, type ShapeWall, type XY } from "../shared/room-shape.ts";
import type { RoomCatalog, AssetPlace, RoomRelease } from "../shared/room.ts";
import type { RoomPart } from "../shared/scene.ts";
import type { SceneView } from "../shared/scene-view.ts";
import { inRoomFrame, type RoomView } from "../shared/scene-reader.ts";

/** Where one stands; `pose`: a model whose size is set is as large as that says. */
type Place = { x: number; y: number; yaw: number; pose?: AssetPlace["pose"] };
const plan = (p: Place, release: RoomRelease): XY[] => footprint(p as AssetPlace, release).vertices;
const edges = (p: XY[]) => p.map((a, i) => [a, p[(i + 1) % p.length]!] as const);
const cross = (a: XY, b: XY, c: XY) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
/** Is a point in a convex outline (either turning sense)? */
const within = (p: XY, shape: XY[]) => { const s = edges(shape).map(([a, b]) => cross(a, b, p)); return s.every(v => v >= 0) || s.every(v => v <= 0); };

/** True when no part of the footprint is in the room (one that only touches or straddles a wall is not outside). */
export function outsideRoom(room: Pick<RoomPart, "width" | "depth" | "outline">, placed: Place, release: RoomRelease): boolean {
  const shape = plan(placed, release), outline = roomOutline(room);
  if (shape.some(([x, y]) => insideRoom(room, x, y)) || outline.some(p => within(p, shape))) return false;
  return !edges(shape).some(([a, b]) => edges(outline).some(([c, d]) => cross(a, b, c) * cross(a, b, d) < 0 && cross(c, d, a) * cross(c, d, b) < 0));
}
/** True when no part of the footprint (placed in the scene's metres) is in any room: each room judges it in its own frame. */
export const outsideRooms = (rooms: readonly Pick<RoomView, "pose" | "room">[], placed: Place, release: RoomRelease) =>
  rooms.every(r => outsideRoom(r.room, { ...inRoomFrame(r, placed.x, placed.y, placed.yaw), pose: placed.pose }, release));
/** How far from a building something may stand, metres: beyond it a place is a slip of the keyboard. */
const GROUNDS = 60;
/** True when a thing stands beside the scene's buildings, not on their grounds either (a scene without a building has none). */
export function outsideGrounds(placed: readonly { asset: AssetPlace; release: RoomRelease }[], at: { x: number; y: number }): boolean {
  return buildings(placed).every(({ asset, release }) => { const v = footprint(asset, release).vertices, xs = v.map(p => p[0]), ys = v.map(p => p[1]);
    return at.x < Math.min(...xs) - GROUNDS || at.x > Math.max(...xs) + GROUNDS || at.y < Math.min(...ys) - GROUNDS || at.y > Math.max(...ys) + GROUNDS; });
}
/** Where a room added beyond a wall of another stands (room.add): its wall `side` (counter-clockwise from its first corner)
 *  lies on the wall's outer face and runs the other way, so the two sides meet; it is as long as the wall and `depth` deep,
 *  turned as its neighbour when the wall runs along the neighbour's sides (else its first wall is the shared one). `wall` is
 *  in the scene's metres (RoomView.floor); the corners come out in them too. */
export function beyondWall(holder: Pick<RoomView, "pose">, wall: Pick<ShapeWall, "a" | "b" | "along" | "inward" | "length" | "thickness">, depth: number) {
  const angle = Math.atan2(-wall.along[1], -wall.along[0]) * 180 / Math.PI, quarter = (angle - (holder.pose.turn ?? 0)) / 90;
  const side = Math.abs(quarter - Math.round(quarter)) < 1e-9 ? ((Math.round(quarter) % 4) + 4) % 4 : 0;
  const whole = clean((((angle - 90 * side) % 360) + 360) % 360) % 360, turn = clean(whole > 180 ? whole - 360 : whole) || 0;
  const r = turn * Math.PI / 180, c = Math.cos(r), s = Math.sin(r), turned = ([x, y]: XY): XY => [c * x - s * y, s * x + c * y];
  const [width, deep] = side % 2 ? [clean(depth), clean(wall.length)] : [clean(wall.length), clean(depth)];
  const box: XY[] = [[0, 0], [width, 0], [width, deep], [0, deep]], corner = turned(box[side]!);
  const start: XY = [wall.b[0] - wall.thickness * wall.inward[0], wall.b[1] - wall.thickness * wall.inward[1]], pos: XY = [clean(start[0] - corner[0]), clean(start[1] - corner[1])];
  return { pos: [pos[0], pos[1], 0] as [number, number, number], turn, width, depth: deep, side, corners: box.map(p => { const q = turned(p); return [clean(pos[0] + q[0]), clean(pos[1] + q[1])] as XY; }) };
}
/** The first room whose floor a new room's floor (its corners in the scene's metres, a convex outline) would cover: the two
 *  floors cross, or a corner of one lies inside the other. Floors that only touch along a wall or at a corner do not. */
export function overlapped<R extends Pick<RoomView, "pose" | "room" | "floor">>(rooms: readonly R[], corners: XY[]): R | undefined {
  const tol = 1e-6, mid = corners.reduce<XY>((m, p) => [m[0] + p[0] / corners.length, m[1] + p[1] / corners.length], [0, 0]);
  // the new floor drawn in by a millimetre, so that a shared wall's line or corner is not taken for an overlap
  const inner = corners.map(([x, y]) => { const d = Math.hypot(mid[0] - x, mid[1] - y) || 1; return [x + (mid[0] - x) / d * 1e-3, y + (mid[1] - y) / d * 1e-3] as XY; });
  return rooms.find(r => {
    const theirs = r.floor.outline, inside = (p: XY) => { const q = inRoomFrame(r, p[0], p[1]); return insideRoom(r.room, q.x, q.y, 0); };
    if (inner.some(inside) || theirs.some(p => within(p, inner))) return true;
    return edges(inner).some(([a, b]) => edges(theirs).some(([c, d]) => cross(a, b, c) * cross(a, b, d) < -tol && cross(c, d, a) * cross(c, d, b) < -tol));
  });
}

/** Do two convex outlines come closer than `gap` metres? (separating axes; corners count a little wider than they are) */
function near(a: XY[], b: XY[], gap: number): boolean {
  for (const shape of [a, b]) for (const [p, q] of edges(shape)) {
    const l = Math.hypot(q[0] - p[0], q[1] - p[1]);
    if (l < 1e-9) continue;
    const n: XY = [(q[1] - p[1]) / l, (p[0] - q[0]) / l], along = (s: XY[]) => s.map(v => v[0] * n[0] + v[1] * n[1]);
    const u = along(a), v = along(b);
    if (Math.max(...u) + gap <= Math.min(...v) + 1e-9 || Math.max(...v) + gap <= Math.min(...u) + 1e-9) return false;
  }
  return true;
}

/** Clear of the next asset, metres; the depth kept free before each door; the half side of a standing person's square. */
const GAP = 0.15, DOOR = 0.9, PERSON = 0.3;
/** A free place for a new asset: the one nearest the room's middle where its footprint is inside the room, GAP clear of
 *  every other, off the standing people and not before any door. A given x, y or yaw is kept. An asset that hangs on a
 *  wall goes to a wall without an opening there, its back to it. Null: the room has no such place. */
export function freePlace(scene: Pick<SceneView, "room" | "walls" | "openings" | "assets" | "people">, catalog: RoomCatalog, release: RoomRelease, given: Partial<Place>): { x: number; y: number; yaw: number } | null {
  // the first room's floor (it stands at the scene's origin); a scene without a room has none
  if (!scene.room) return null;
  const { room } = scene, taken: XY[][] = scene.assets.flatMap(i => { const r = catalog.releases.find(x => x.id === i.release); return r ? [plan(i, r)] : []; });
  for (const p of scene.people) if (p.stand) { const { x, y } = p.stand; taken.push([[x - PERSON, y - PERSON], [x + PERSON, y - PERSON], [x + PERSON, y + PERSON], [x - PERSON, y + PERSON]]); }
  // each door's approach: the doorway and the floor DOOR metres in front of it
  const approaches = scene.openings.filter(o => o.kind === "door").map(door => {
    const inward = ([x, y]: XY): XY => [x + door.wall.inward[0] * DOOR, y + door.wall.inward[1] * DOOR];
    return [door.a, door.b, inward(door.b), inward(door.a)] as XY[];
  });
  const fits = (p: { x: number; y: number; yaw: number }) => {
    const shape = plan({ ...p, pose: given.pose }, release);
    if (!shape.every(([x, y]) => insideRoom(room, x, y, 1e-6)) || approaches.some(approach => near(shape, approach, 0))) return false;
    // a room that turns inwards: a wall may cut a footprint whose corners are all inside
    if (edges(shape).some(([a, b]) => edges(roomOutline(room)).some(([c, d]) => cross(a, b, c) * cross(a, b, d) < -1e-9 && cross(c, d, a) * cross(c, d, b) < -1e-9))) return false;
    return taken.every(t => !near(shape, t, GAP));
  };
  const round = (n: number) => Math.round(n * 100) / 100;
  if (release.variant === "wall" && given.x === undefined && given.y === undefined) {
    const { min, max } = release.footprint, half = (max[1] - min[1]) / 2, middle = (max[1] + min[1]) / 2;
    for (const w of [...scene.walls].sort((a, b) => b.length - a.length)) {
      const yaw = round(Math.atan2(-w.inward[1], -w.inward[0]) * 180 / Math.PI);       // its back (+x) to the wall
      if (given.yaw !== undefined && Math.abs(((given.yaw - yaw) % 360 + 540) % 360 - 180) > 1) continue;
      for (let k = 0; k * 0.1 <= w.length / 2 - half; k++) for (const s of k ? [k * 0.1, -k * 0.1] : [0]) {
        const at = w.length / 2 + s;
        if (scene.openings.some(o => o.wall.index === w.index && o.from < at + half && o.to > at - half)) continue;
        // a millimetre off the wall, so that rounding never puts the back through it
        const c = Math.cos(yaw * Math.PI / 180), t = Math.sin(yaw * Math.PI / 180), off = max[0] + 0.001;
        const x = w.a[0] + w.along[0] * at + w.inward[0] * off + t * middle, y = w.a[1] + w.along[1] * at + w.inward[1] * off - c * middle;
        const p = { x: Math.round(x * 1000) / 1000, y: Math.round(y * 1000) / 1000, yaw: given.yaw ?? yaw };
        if (fits(p)) return p;
      }
    }
    return null;
  }
  // a grid of at most about 60 × 60 places, the nearest to the middle of the room first
  const yaw = given.yaw ?? 0, step = Math.max(0.1, room.width / 60, room.depth / 60), shape = plan({ x: 0, y: 0, yaw, pose: given.pose }, release);
  const [cx, cy] = [0, 1].map(k => (Math.min(...shape.map(p => p[k]!)) + Math.max(...shape.map(p => p[k]!))) / 2) as XY;   // the footprint's middle from its floor anchor
  const line = (fixed: number | undefined, size: number, offset: number) => fixed !== undefined ? [fixed] :
    Array.from({ length: Math.floor(size / step) + 1 }, (_, i) => round(size / 2 - offset + (i % 2 ? -1 : 1) * Math.ceil(i / 2) * step));
  const places = line(given.x, room.width, cx).flatMap(x => line(given.y, room.depth, cy).map(y => ({ x, y, yaw, d: Math.hypot(x + cx - room.width / 2, y + cy - room.depth / 2) })));
  places.sort((a, b) => a.d - b.d);
  const found = places.find(fits);
  return found ? { x: found.x, y: found.y, yaw } : null;
}
