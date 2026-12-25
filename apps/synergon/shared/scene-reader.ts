// What readers take of a scene in the one form of every program (packages/components/src/scene.ts): its view (the shapes of
// shared/scene-view.ts), and beside it every room of the scene. A scene may hold none, one or several; "room", "walls" and
// "openings" are the first one's, for readers that know of one only.
import { behind, things, type Link, type Scene, type Settings, type Thing } from "@shared/components/scene";
import type { Told as PackageTold, Written as Stored } from "@shared/components/written";
import { compose, relative, type Placed, type Pose } from "@shared/components/place";
import { aimsOf } from "./person-aims.ts";
import type { JointValue } from "./pose.ts";
import type { PersonState } from "./person-state.ts";
import type { RoomPerson } from "./room.ts";
import type { SceneContent } from "./room-content.ts";
import { clean, generatedNumber, insideRoom, outlineProblem, roomOutline, roomShape, sideOf, type RoomPatch, type ShapeOpening, type ShapeWall, type XY } from "./room-shape.ts";
import { wallId, type OpeningPart, type RoomPart, type SceneConnection, type TrayPart, type WallPart } from "./scene.ts";
import type { SceneView, ViewAsset } from "./scene-view.ts";

type Raw = Record<string, any>;
/** Synergon's texts about a scene, kept beside it: its design decisions, which session of another scene plays on its
 *  screens (that belongs to what plays, not to what is arranged), and its notes: an open table of texts (author, brief,
 *  checks), which only a send changes (the Leitbild wiki's world/scenes-and-sessions.md, told.notes). */
export interface Texts { readonly design?: Record<string, unknown>; readonly runs?: Readonly<Record<string, unknown>>; readonly notes?: Readonly<Record<string, string>> }
/** What is told about a scene: how often it was edited (its version) and Synergon's texts. The scene's name is its
 *  arrangement's id and nowhere else (packages/components/src/written.ts). */
export type Told = PackageTold<Texts>;
/** A scene as it is written to disk: as arranged, and what is told about it. */
export type Written = Stored<Texts>;
/** One room of a scene. Its walls and openings are in its own frame, which stands at "pose" in the scene. A wall two rooms
 *  share is in both, under its one id, and so are the doors in it, each seen from its own side. */
export interface RoomView {
  id: string; label?: string; pose: Pose; room: RoomPart; walls: ShapeWall[]; openings: ShapeOpening[];
  /** The same in the scene's metres (x east, y north, the walls named by the scene's compass): the floor's corners and the
   *  box round them, the walls, the openings. */
  floor: { outline: XY[]; box: [number, number, number, number]; walls: ShapeWall[]; openings: ShapeOpening[] };
  /** The walls this room draws, with their doors and windows: those no room before it lists. */
  own: string[];
  /** Each wall it shares, with the other room. */
  shares: { wall: string; room: string }[];
}

/** The things a screen can show: a source of content is a part of the scene like any other, named by its id. */
export const SOURCES: ReadonlySet<string> = new Set(["another-scene", "web-page"]);
/** The components Synergon draws itself, from their settings and not from a model; every other thing is an asset. */
export const DRAWN = ["room", "wall", "door", "window", "workstation", "person", "cable-way", "another-scene", "web-page"] as const;
const NOT_ASSETS = new Set<string>(DRAWN);
const set = (p: Placed) => ((p.part as unknown as Thing).set ?? {}) as Raw, label = (p: Placed) => (p.part as unknown as Thing).label;
/** How far apart the two faces of a shared wall may lie, and how much its ends may miss each other, metres. */
const APART = 1, MEETS = 0.01;

/** A room with its walls, read as today's room part is, so that one rule gives every room its shape. */
function roomOf(p: Placed, all: ReadonlyMap<string, Placed>): { view: RoomView; names: string[] } {
  const { walls = [], ceiling: _, ...x } = set(p), names = (walls as { to: string }[]).map((w) => w.to);
  const opening = (id: string, t: Thing): [string, OpeningPart] => [id, { kind: t.is, ...(t.label !== undefined && { label: t.label }), at: t.at, ...t.set } as unknown as OpeningPart];
  const wall = (name: string): WallPart => { const t = all.get(name)?.part as unknown as Thing | undefined; return { kind: "wall", ...t?.set, ...(t?.parts && { parts: Object.fromEntries(Object.entries(t.parts).map(([id, o]) => opening(id, o))) }) } as WallPart; };
  const room = { kind: "room", ...(label(p) !== undefined && { label: label(p) }), ...x, parts: Object.fromEntries(names.map((n, k) => [wallId(k), wall(n)])) } as RoomPart;
  // A malformed outline gives no walls: whoever checks the scene says why.
  const shape = room.outline !== undefined && outlineProblem(room.outline, room.width, room.depth) ? { walls: [], openings: [] } : roomShape(room);
  for (const w of shape.walls) w.id = names[w.index] ?? w.id;
  const floor = { outline: [], box: [0, 0, 0, 0], walls: [], openings: [] } as RoomView["floor"];
  return { names, view: { id: p.id, ...(label(p) !== undefined && { label: label(p)! }), pose: p.pose!, room, walls: shape.walls, openings: shape.openings, floor, own: [], shares: [] } };
}
/** A room's floor, walls and openings brought out of its frame into the scene's. */
function floorOf(v: RoomView): RoomView["floor"] {
  const turn = ((v.pose.turn ?? 0) * Math.PI) / 180, c = Math.cos(turn), s = Math.sin(turn), [px, py] = v.pose.pos;
  const dir = (p: XY): XY => [clean(c * p[0] - s * p[1]), clean(s * p[0] + c * p[1])], at = (p: XY): XY => [clean(px + c * p[0] - s * p[1]), clean(py + s * p[0] + c * p[1])];
  const walls = v.walls.map((w) => { const inward = dir(w.inward); return { ...w, a: at(w.a), b: at(w.b), along: dir(w.along), inward, name: sideOf(inward) }; });
  const openings = v.openings.map((o) => ({ ...o, a: at(o.a), b: at(o.b), wall: walls.find((w) => w.index === o.wall.index) ?? o.wall }));
  const outline = (v.walls.length ? roomOutline(v.room) : []).map(at), xs = outline.map((p) => p[0]), ys = outline.map((p) => p[1]);
  return { outline, walls, openings, box: outline.length ? [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] : [px, py, px, py] };
}
/** A scene with its room `id` as `room` has it (as resizeRoom answers, shared/room-shape.ts): what roomOf reads, written back.
 *  Wall k of `room` is the room's k-th wall, under its name; a wall more (an outline with more corners) gets a name of its
 *  own, the next wall-<n> neither the scene nor `taken` (ids the undo history names) uses, and with fewer corners the last
 *  walls go with their doors and windows. A wall another room draws keeps its doors and windows: they are changed from that
 *  room. The ceiling's lights stay. A new scene, the old one unchanged. */
export function withRoom(scene: Scene, id: string, room: RoomPart, taken: Iterable<string> = []): Scene {
  const t = scene.parts[id]!, { walls = [], ceiling } = (t.set ?? {}) as Raw, { kind: _, label: __, parts: on = {}, ...size } = room;
  const opening = ({ kind, label, at, ...x }: OpeningPart): Thing => ({ is: kind, ...(label !== undefined && { label }), at, set: x } as unknown as Thing);
  const names = (walls as { to: string }[]).map((w) => w.to), used = new Set([...Object.keys(scene.parts), ...taken].map((k) => k.toLowerCase()));
  const by = drawnBy(Object.entries(scene.parts).filter(([, x]) => x.is === "room").map(([r, x]) => ({ id: r, walls: (((x.set ?? {}) as Raw).walls ?? []).map((w: { to: string }) => w.to) })));
  let n = 0;
  const fresh = () => { while (used.has(wallId(n))) n++; used.add(wallId(n)); return wallId(n); };
  const order = Object.keys(on).map((_, k) => names[k] ?? fresh());
  const parts: Record<string, Thing> = { ...scene.parts, [id]: { ...t, set: { ...size, walls: order.map((to) => ({ to })), ...(ceiling && { ceiling }) } as Settings } };
  for (const gone of names.slice(order.length)) if (by.get(gone) === id) delete parts[gone];
  order.forEach((to, k) => {
    const { kind: _k, parts: openings, ...x } = on[wallId(k)] ?? ({} as WallPart), { parts: held, ...wall } = parts[to] ?? ({ is: "wall" } as Thing);
    const theirs = by.has(to) && by.get(to) !== id;
    parts[to] = { ...wall, set: x as Settings, ...(theirs ? held && { parts: held } : openings && { parts: Object.fromEntries(Object.entries(openings).map(([o, p]) => [o, opening(p)])) }) };
  });
  return { ...scene, parts };
}
/** A room.set change as resizeRoom takes it: each wall named by its place in the room (wall-k, as RoomView.room holds the
 *  walls). A wall the room does not have is refused, with those it has, unless the change gives the room a new outline:
 *  then wall-k is the new outline's k-th wall. */
export function inPlaces(r: Pick<RoomView, "walls">, patch: RoomPatch): { patch: RoomPatch } | { problem: string } {
  const names = r.walls.map((w) => w.id), shaped = patch.outline !== undefined && patch.outline !== null;
  const place = (name: string) => { const k = names.indexOf(name); return k >= 0 ? wallId(k) : shaped ? name : undefined; };
  const named = [...Object.keys(patch.walls ?? {}).filter((w) => w !== "*"), ...Object.values(patch.openings ?? {}).flatMap((o) => (o?.wall !== undefined ? [o.wall] : []))];
  const unknown = named.find((w) => place(w) === undefined);
  if (unknown !== undefined) return { problem: "The room has no wall " + unknown + " (its walls are " + names.join(", ") + ")." };
  return { patch: {
    ...patch,
    ...(patch.walls && { walls: Object.fromEntries(Object.entries(patch.walls).map(([w, v]) => [w === "*" ? w : place(w)!, v])) }),
    ...(patch.openings && { openings: Object.fromEntries(Object.entries(patch.openings).map(([o, v]) => [o, v?.wall !== undefined ? { ...v, wall: place(v.wall)! } : v])) }),
  } };
}
/** resizeRoom's words for a room, its walls by their names again (wall-k is the room's k-th wall). */
export const inNames = (r: Pick<RoomView, "walls">, text: string) => text.replace(/\bwall-(\d+)\b/g, (w, k: string) => r.walls[Number(k)]?.id ?? w);
/** Where a point of the scene (x, y metres; a turn in degrees) is in a room's own frame. */
export function inRoomFrame(r: Pick<RoomView, "pose">, x: number, y: number, turn = 0): { x: number; y: number; yaw: number } {
  const p = relative(r.pose, { pos: [x, y, 0], turn });
  return { x: clean(p.pos[0]), y: clean(p.pos[1]), yaw: p.turn };
}
/** The first room, in the scene's order, whose floor holds a point of the scene (a wall's inner face counts as inside). */
export const roomHolding = <R extends Pick<RoomView, "pose" | "room">>(rooms: readonly R[], x: number, y: number): R | undefined =>
  rooms.find((r) => { const p = inRoomFrame(r, x, y); return insideRoom(r.room, p.x, p.y); });
/** An opening of a shared wall as the second room sees it: its two ends brought into that room's frame and along its wall. */
function fromBehind(o: ShapeOpening, owner: RoomView, other: RoomView, wall: ShapeWall): ShapeOpening {
  const here = (p: XY): XY => { const q = relative(other.pose, compose(owner.pose, { pos: [p[0], p[1], 0], turn: 0 })).pos; return [q[0], q[1]]; };
  const along = (p: XY) => clean((p[0] - wall.a[0]) * wall.along[0] + (p[1] - wall.a[1]) * wall.along[1]), ends = [along(here(o.a)), along(here(o.b))].sort((m, n) => m - n) as [number, number];
  const at = (s: number): XY => [wall.a[0] + wall.along[0] * s, wall.a[1] + wall.along[1] * s];
  return { ...o, wall, from: ends[0], to: ends[1], a: at(ends[0]), b: at(ends[1]) };
}
/** Whether two rooms' sides of one wall face each other: turned half round, close together, and over one stretch. */
function meets(a: RoomView, wa: ShapeWall, b: RoomView, wb: ShapeWall): boolean {
  const here = (p: XY) => relative(b.pose, compose(a.pose, { pos: [p[0], p[1], 0], turn: 0 })).pos, p = here(wa.a), q = here(wa.b);
  const along = (x: readonly number[]) => (x[0]! - wb.a[0]) * wb.along[0] + (x[1]! - wb.a[1]) * wb.along[1], off = (x: readonly number[]) => (x[0]! - wb.a[0]) * wb.inward[0] + (x[1]! - wb.a[1]) * wb.inward[1];
  return along(p) > along(q) && Math.abs(off(p) - off(q)) <= MEETS && off(p) <= MEETS && off(p) >= -APART && Math.min(along(p), wb.length) - Math.max(along(q), 0) > MEETS;
}
/** Which room draws each wall and holds its doors and windows: the first, in the scene's order, that lists it; a later one
 *  shares it. The one place this is said. */
export function drawnBy(rooms: readonly { id: string; walls: readonly string[] }[]): Map<string, string> {
  const by = new Map<string, string>();
  for (const r of rooms) for (const w of r.walls) if (!by.has(w)) by.set(w, r.id);
  return by;
}
/** Every room, in the scene's order; a room that shares a wall sees its doors and windows from behind. */
function roomsOf(all: ReadonlyMap<string, Placed>): { rooms: RoomView[]; problems: string[] } {
  const read = [...all.values()].filter((p) => p.is === "room" && p.pose).map((p) => roomOf(p, all)), problems: string[] = [];
  const by = drawnBy(read.map(({ view, names }) => ({ id: view.id, walls: names })));
  for (const { view, names } of read) names.forEach((name, k) => {
    const owner = read.find((r) => r.view.id === by.get(name))!, wall = view.walls[k], theirs = owner.view.walls[owner.names.indexOf(name)];
    if (owner.view === view) { view.own.push(name); return; }
    view.shares.push({ wall: name, room: owner.view.id }); owner.view.shares.push({ wall: name, room: view.id });
    if (!wall || !theirs) return;
    view.openings = view.openings.map((o) => o.wall === wall ? fromBehind(owner.view.openings.find((x) => x.id === o.id && x.wall === theirs)!, owner.view, view, wall) : o);
    // and so does the room as resizeRoom takes it (a door placed on another of its walls keeps clear of their swings)
    const held = view.room.parts?.[wallId(k)]?.parts;
    if (held) for (const o of view.openings) if (o.wall === wall && held[o.id]) held[o.id] = { ...held[o.id]!, at: { pos: [o.from, 0, 0] } };
    if (!meets(owner.view, theirs, view, wall)) problems.push(name + " is a wall of " + owner.view.id + " and of " + view.id + ", but their two sides do not meet");
  });
  // one name for a door or window wherever it is read: the generated ids numbered over the whole scene (ShapeOpening.number;
  // with one room, the room's numbers), so that a door between two rooms and the doors of each are told apart
  for (const kind of ["door", "window"] as const) {
    const ours = read.flatMap((r) => r.view.openings.filter((o) => o.kind === kind && o.label === undefined && generatedNumber(o.id, kind) !== undefined));
    const ids = [...new Set(ours.map((o) => o.id))].sort((p, q) => generatedNumber(p, kind)! - generatedNumber(q, kind)!);
    for (const o of ours) o.number = ids.indexOf(o.id) + 1;
  }
  for (const { view } of read) view.floor = floorOf(view);
  return { rooms: read.map((r) => r.view), problems };
}

/** The view of a scene. "build": the build a release a thing is ("desk", "desk@2") stands for here; a scene follows the
 *  library, so there is one. */
export function viewScene(scene: Scene, told: Told, build: (release: string) => string | undefined): SceneView {
  const t = things(scene), { rooms, problems } = roomsOf(t.parts);
  const release = (is: string) => build(is) ?? is;
  const assets: ViewAsset[] = [], seated: RoomPerson[] = [], standing: RoomPerson[] = [], trays: Record<string, TrayPart> = {}, sources: Raw = {}, lamps: Raw = {}, shows: Raw = {};
  const pictures = (on: Raw) => Object.fromEntries(Object.entries(on).map(([k, { to, view }]) => [k, { source: to, ...(view !== undefined && { view }) }]));
  for (const [id, p] of t.parts) {
    if (p.is === undefined) continue;
    // A kept setting ("dark desk") is read as the component it sets.
    const { is, set: x } = behind(scene, p.part as unknown as Thing) as { is: string; set: Raw };
    if (is === "person") {
      const { drawn_by, reaches, ...rest } = x, station = drawn_by === undefined ? p.parent : undefined, aims = reaches && { aims: aimsOf(reaches, station) as Raw };
      const state = { ...rest, preset: rest.preset ?? null, ...(station !== undefined && aims) }, drawn = drawn_by === undefined ? undefined : release(drawn_by);
      if (p.parent !== undefined) seated.push({ id, label: label(p), seat: p.parent, ...(drawn !== undefined && { sit: { release: drawn, ...aims } }), state: state as unknown as PersonState } as RoomPerson);
      else if (p.pose) standing.push({ id, label: label(p), stand: { x: p.pose.pos[0], y: p.pose.pos[1], ...(p.pose.pos[2] !== 0 && { z: p.pose.pos[2] }), heading: p.pose.turn, release: drawn ?? "", ...aims }, state: state as unknown as PersonState } as RoomPerson);
    } else if (is === "cable-way") trays[id] = { kind: "tray", ...(label(p) !== undefined && { label: label(p) }), ...x } as unknown as TrayPart;
    else if (SOURCES.has(is)) {
      const run = told.runs?.[id];
      sources[id] = { kind: is === "web-page" ? "page" : "app", label: label(p), ...x, ...(run !== undefined && { run }) };
    } else if (!NOT_ASSETS.has(is) && p.pose) {
      const { light, shows: on, ...pose } = x;
      if (light) lamps[id] = light;
      if (on) shows[id] = pictures(on as Raw);
      assets.push({ id, label: label(p) ?? id, release: release(is), x: p.pose.pos[0], y: p.pose.pos[1], ...(p.pose.pos[2] !== 0 && { z: p.pose.pos[2] }), yaw: p.pose.turn, pose: pose as Record<string, JointValue>, path: p.path, ...(p.parent !== undefined && { parent: p.parent }) });
    }
  }
  // the ceiling lights are the first room's only (lighting.set refuses them for another room); daylight, screens and lamps
  // are the scene's
  const first = rooms[0], ceiling = first && set(t.parts.get(first.id)!).ceiling, light = scene.conditions.light as Settings | undefined;
  const lighting = { ...(ceiling && { ceiling }), ...light, ...(Object.keys(lamps).length && { parts: lamps }) };
  const connections = Object.fromEntries(Object.entries(scene.connections ?? {}).map(([id, { by, ...k }]: [string, Link]) => [id, { ...k, carrier: by } as unknown as SceneConnection]));
  return {
    id: scene.id, name: scene.label, version: told.version, rooms, problems, room: first?.room, walls: first?.walls ?? [], openings: first?.openings ?? [],
    assets, people: [...seated, ...standing], trays, connections,
    ...(Object.keys(lighting).length > 0 && { lighting: lighting as unknown as NonNullable<SceneView["lighting"]> }), ...(Object.keys(sources).length + Object.keys(shows).length > 0 && { content: { sources, shows } as unknown as SceneContent }), ...(told.design && { design: told.design as Record<string, unknown> }),
    byId: new Map(assets.map((a) => [a.id, a])), tree: t,
  };
}
