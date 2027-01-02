import { isDeepStrictEqual } from "node:util";
import { check, Refusal } from "../shared/schema.ts";
import { AIM_LIMBS, AIM_TARGETS, type PersonAims } from "../shared/person-aims.ts";
import { limitViolation, type JointValue } from "../shared/pose.ts";
import { doorClearance, footprint } from "../shared/room-geometry.ts";
import { clean, NEXT_DOOR_DEPTH, nullWithoutRule, openingLabel, resizeRoom, ROOM_RULES, roomShape, roomWalls, shapeProblems, wallWords, type RoomPatch } from "../shared/room-shape.ts";
import { inNames, inPlaces, roomHolding, SOURCES, viewScene, withRoom, type RoomView } from "../shared/scene-reader.ts";
import { FLOOR, PART_ID, plain, PART_ID_MAX, reserved, ROOM, wallId, type RoomPart, type SceneConnection, type TrayPart } from "../shared/scene.ts";
import { ends, IDENTITY, relative, tree, type At } from "@shared/components/place";

import { answers } from "./scene-answers.ts";
import type { Written } from "../shared/scene-reader.ts";
import { faults, SCENE, type Scene } from "@shared/components/scene";
import { writtenFaults } from "@shared/components/written";
import { changed } from "@shared/components/changed";
import { formProblems } from "../shared/scene-rules.ts";
import { catalogBuilds, type SceneView, type ViewAsset } from "../shared/scene-view.ts";
import { assetThing, cableWay, cablingIn, draftOf, firstRoom, foldedIds, held, idOfKey, insertAt, isAsset, keyOf, linkOf, ownAims, poseOf, setPose, spotOf, takeAway, trayClash, writeContent, writeLighting, writePerson, writtenOf,
  type Draft, type OpenThing } from "./scene-edit.ts";
import { cameOrWent, inTheWay, isBack, standing, takeBack, undoable as free, wayBack, type Back } from "./scene-back.ts";
import { operatorFields,type OperatorPatch } from "../shared/room-person.ts";
import { roomCommands } from "../shared/room-commands.ts";
import { releaseOf, hasRole, ROOM_PEOPLE_MAX, STANDING, SEATED, seatedAt, roomPoint, effectiveLighting, DEFAULT_LIGHTING, LIGHTING_LIMITS,
  type RoomLighting, type RoomCatalog, type RoomDimensions, type AssetPlace, type RoomPerson, type RoomPoint, type RoomPort, type RoomRef, type RoomRelease,
  type RoomTarget, type SitAims, type StandAims, type StandHand, type StandPoints, type StandSpot } from "../shared/room.ts";
import { deskOf, sitAround, type SitSource } from "../shared/room-sit.ts";
import { chairFindings, MEASURED_FROM, REPORT_BY, REPORT_PARTS, standFindings, stationFindings, type Findings, type Solved } from "../shared/person-report.ts";
import rawScene from "../assets/manikin/params/runtime-scene.toml";
import { stripRuntime } from "../shared/runtime-params.ts";
import { appRunId, contentShapeOk, LIVE_PATTERNS, distribute, embeddable, frameAddress, leastHighOf, LIVE, orderScreens, pagedViews, SCREEN_ROLE, screenWhy, sessionOk, validateContent,
  type ContentContext, type ContentSource, type LiveApp, type LiveItem, type RunRef, type SceneContent, type SeenReport, type Show, type SurfaceInfo } from "../shared/room-content.ts";
import { newKey, sourceSession } from "../shared/run-name.ts";
import { DESIGN, DESIGN_STATUSES, ROOM_OBJECT, decisionState, designCounts, designObjects, designOf, designStatus, keptOf, prevOf, settled, validDay, type DesignPrev, type DesignState, type DesignStatus } from "../shared/room-design.ts";
import { CABLE_TYPES, CABLING, CABLING_DEMOS, CABLING_RULES, cablingErrors, cableNumbers, compatible, freeFor, nextCableId, oneLine, planConnections, portOf, resolveCabling,
  socketsOf, systemOf, defaultCable, type Cabling, type CablingWait, type CablingWorld, type DemoCabling, type PortEnd } from "../shared/room-cabling.ts";
import { loadLiveApps } from "./live-apps.ts";
import { cleanName } from "./names.ts";
import { kindName } from "../shared/scene-words.ts";
import { buildingAt } from "../shared/building.ts";
import { beyondWall, freePlace, outsideGrounds, outsideRooms, overlapped } from "./room-place.ts";

export const ROOM_HISTORY = 200;
/** A stored scene keeps at most this much undo history, and always at least the newest HISTORY_KEEP edits, so that its
 *  own history never locks it (campaign B1, 2026-12-02). An entry holds what its edit changed, not the whole block it is in. */
export const HISTORY_BYTES = 512 * 1024, HISTORY_KEEP = 20;
export class RoomError extends Error {
  constructor(public code: string, message: string, public hint: string, public candidates?: unknown[], public details?: Record<string, unknown>) { super(message); }
  wire() { return { code: this.code, message: this.message, hint: this.hint, ...(this.candidates ? { candidates: this.candidates } : {}), ...(this.details ? { details: this.details } : {}) }; }
}
const invalid = (message: string) => new RoomError("invalid_args", message, "Use discover or the command's argument schema.");
/** When an edit was stored (UTC, ISO 8601) and the release whose server stored it. Only the store writes it (SceneStore.save). It
 *  is a record for people: undo, the order of edits and the check of versions never read it. An edit stored by a
 *  release before the stamp has none, and is told without: not recorded. */
export interface Stamp { at?: string; release?: string }
/** One edit in the undo history: its key (and keys, when it touches several) and the way back from it (server/scene-back.ts). */
interface Change extends Stamp { version: number; command: string; key: string; keys?:string[]; back?: Back; undoes?: number; cleared?: Cleared }
/** Why the undo history ends (owner, 2026-12-10): the library of a new release changed something in the scene (a name, a limit,
 *  something gone), so no edit before it can be undone. On its own entry (`builds.current`), the history's first: when, and
 *  what the scene used that its components no longer have, a line for each (server/scene-today.ts). */
interface Cleared { at: string; lost?: string[]; note: string }
/** What history.list and a refused undo say of a history cleared because the library of today took or changed something. */
export const HISTORY_CLEARED = "Undo history cleared: the library of today changed something this scene uses.";
/** The round that cleared the history, if it did. */
const clearedBy = (record: RoomRecord) => record.history.find(e => e.key === "builds" && e.cleared !== undefined);
/** A scene's record: the scene as it is arranged and what is told about it (what is stored, in the one form of every program),
 *  and its undo history. Readers take its view (sceneView). */
export interface RoomRecord extends Written { history: Change[]; historyStart?: number }
const views = new WeakMap<Scene, { told: Written["told"]; releases: readonly RoomRelease[]; view: SceneView }>();
/** Where a scene's assets and people are in the room, as `state` answers it (`placed`): the view's assets (room x, y, the
 *  unwrapped yaw, the build of today of their release, their parent and path in the tree) and people, in walk order. */
export const placedOf = (v: SceneView) => ({ assets: v.assets, people: v.people });
/** The view of a committed scene on this installation, cached by what is arranged and told (a committed record is never
 *  changed in place; a command builds its draft's view fresh, draftView). Readers must not change what it holds. */
export function sceneView({ arranged, told }: Written, catalog: Pick<RoomCatalog, "releases">): SceneView {
  const hit = views.get(arranged);
  if (hit?.told === told && hit.releases === catalog.releases) return hit.view;
  const v = viewScene(arranged, told, catalogBuilds(catalog.releases));
  views.set(arranged, { told, releases: catalog.releases, view: v });
  return v;
}
/** A placed asset as replies give it: in room coordinates, without its place in the tree; a copy. */
const bare = ({ parent: _p, path: _q, ...i }: ViewAsset): AssetPlace => ({ ...i, pose: { ...i.pose } });
/** The view of a scene that is not a committed record's (a version's, a package's, one the library of today changed), built
 *  fresh. */
export const draftView = ({ arranged, told }: Written, catalog: Pick<RoomCatalog, "releases">): SceneView => viewScene(arranged, told, catalogBuilds(catalog.releases));
/** The view of a command's copy of its scene, built fresh every time it is read (DESIGN-v6 section 6). */
const copyView = (d: Draft, catalog: Pick<RoomCatalog, "releases">): SceneView => viewScene(d.arranged, d.told, catalogBuilds(catalog.releases));
/** A record of a scene. */
export function recordOf({ arranged, told }: Written, history: Change[], historyStart?: number): RoomRecord {
  return { arranged, told, history, ...(historyStart !== undefined && { historyStart }) };
}
export interface RoomWire { id: string; args?: unknown; expectedVersion?: unknown }
/** What a new scene starts with: nothing, the demo (a control room), or the small two-station room. */
export type RoomTemplate = "demo" | "small" | "empty";
/** The empty room (a box with a door and a window, nothing in it) as a first send: needs no library. */
export function emptyRoom(id: string, name: string): Written {
  const { arranged, told } = newRoom(id, name, { releases: [] } as unknown as RoomCatalog, "empty");
  return { arranged, told };
}
/** A scene of things and people on open ground, without a room (scenes/standing.ts). */
export function openScene(id: string, name: string, assets: readonly AssetPlace[], people: readonly RoomPerson[] = []): RoomRecord {
  const d = draftOf({ arranged: { format: SCENE, id, label: name, conditions: {}, parts: {} }, told: { version: 0 } });
  for (const i of assets) d.arranged.parts[i.id] = assetThing(releaseOf(i.release), i.label, { pos: [i.x, i.y, i.z ?? 0], turn: i.yaw, frame: FLOOR }, { ...i.pose });
  for (const p of people) writePerson(d.arranged, p);
  return recordOf(writtenOf(d), []);
}
export function newRoom(id: string, name: string, catalog: RoomCatalog, template: RoomTemplate = "empty"): RoomRecord {
  const E = SCENE_NUMBERS.empty_room;
  const f: Furnished = template === "small" ? smallRoom(catalog) : template === "demo" ? controlRoom(catalog)
    : { room: boxRoom(E.size, E.height, E.door, E.window), assets: [], people: [] };
  // the room and its walls first, the assets, then the trays at the end of the root, the cables as connections and the
  // raised floor on the room
  if (f.cabling?.raised_floor) f.room.raised_floor = { void: f.cabling.raised_floor.void };
  const bare: Scene = { format: SCENE, id, label: name, conditions: {}, parts: { [ROOM]: { is: ROOM, at: { pos: [0, 0, 0] } } } };
  const d = draftOf({ arranged: withRoom(bare, ROOM, f.room), told: { version: 0 } });
  for (const i of f.assets) d.arranged.parts[i.id] = assetThing(releaseOf(i.release), i.label, { pos: [i.x, i.y, i.z ?? 0], turn: i.yaw, frame: FLOOR }, { ...i.pose });
  for (const [tray, t] of Object.entries(f.cabling?.trays ?? {})) d.arranged.parts[tray] = cableWay(structuredClone(t));
  const links = Object.entries(f.cabling?.connections ?? {});
  if (links.length) d.arranged.connections = Object.fromEntries(links.map(([w, c]) => [w, linkOf(structuredClone(c))]));
  if (f.lighting) writeLighting(d, structuredClone(f.lighting));
  if (template === "demo") for (const [id, label, desk, seat] of demoWorkstations()) workstationOf(d.arranged.parts, id, label, desk, seat);
  // each seated person in its seat and the standing ones at the root (writePerson)
  for (const p of f.people) writePerson(d.arranged, p);
  return recordOf(writtenOf(d), []);
}
/** What a template furnishes, before it is written into a scene: the room part, the placed assets and the people in the
 *  view's shapes, the cabling in the cabling layer's words (planConnections works on it), and the lighting when not the
 *  default. */
interface Furnished { room: RoomPart; assets: AssetPlace[]; people: RoomPerson[]; cabling?: Cabling; lighting?: RoomLighting }
/** A room part with a wall part for each side of its outline (wall-0 … wall-<n-1>, counter-clockwise from the first
 *  corner; the rectangle's from the south-west), no openings yet. */
function bareRoom(width: number, depth: number, height: number, outline?: [number, number][]): RoomPart {
  const room: RoomPart = { kind: "room", width, depth, height, ...(outline && { outline }), parts: {} };
  for (const w of roomWalls(room)) room.parts[wallId(w.index)] = { kind: "wall" };
  return room;
}
/** A door or window put on a wall of a room part, `from` metres along it from its first corner, rounded as stored. */
function putOpening(room: RoomPart, kind: "door" | "window", wall: number, from: number, width: number) {
  (room.parts[wallId(wall)]!.parts ??= {})[kind + "-1"] = { kind, at: { pos: [clean(from), 0, 0] }, width: clean(from + width - from) };
}
/** A rectangular room (the empty and the small room): the door on the south wall (wall-0) and the window on the north wall
 *  (wall-2), each given as [offset east of the west corner, width]; the north wall runs from the east corner. */
function boxRoom([width, depth]: [number, number], height: number, [doorAt, doorWidth]: [number, number], [windowAt, windowWidth]: [number, number]): RoomPart {
  const room = bareRoom(width, depth, height);
  putOpening(room, "door", 0, doorAt, doorWidth);
  putOpening(room, "window", 2, roomWalls(room)[2]!.length - windowAt - windowWidth, windowWidth);
  return room;
}
/** The demo's workstations: each operator desk and the supervisor's desk with its chair (DESIGN-v6 section 1). */
const demoWorkstations = () => [["workstation-a", "Workstation A", "desk-a", "chair-a"], ["workstation-b", "Workstation B", "desk-b", "chair-b"],
  ["workstation-s", "Supervisor's workstation", SUPERVISOR_DESK, "chair-s"]] as const;
/** A desk and its chair at the root made one workstation, in the desk's place among the root's parts: the workstation
 *  where the desk stands (its place and turn), the desk at its origin, the chair where it stood, taken into the
 *  workstation's frame by the inverse of compose (DESIGN-v6 section 1, m1). Nothing when the room lacks either (a library
 *  without them). */
function workstationOf(parts: Record<string, OpenThing>, id: string, label: string, deskId: string, seatId: string) {
  const d = parts[deskId], c = parts[seatId];
  if (!d || !c || !isAsset(d) || !isAsset(c)) return;
  const [deskAt, seatAt] = [d.at, c.at] as At[], at = { pos: deskAt!.pos, turn: deskAt!.turn ?? 0 };
  const local = relative(at, { pos: seatAt!.pos, turn: seatAt!.turn ?? 0 });
  const ws: OpenThing = { is: "workstation", label, at: { pos: [at.pos[0], at.pos[1], 0], turn: at.turn }, parts: {
    [deskId]: { ...d, at: { pos: [0, 0, 0], frame: FLOOR } },
    [seatId]: { ...c, at: { pos: [local.pos[0], local.pos[1], 0], turn: local.turn, frame: FLOOR } },
  } };
  delete parts[seatId];
  insertAt(parts, id, ws, Object.keys(parts).indexOf(deskId));
  delete parts[deskId];
}
// The furnished rooms find what they place by its roles (assets/library.toml), never by an asset's name: the first current
// edition that states the role, in the library's order (the editions table, server/room-library.ts).
const current = (catalog: RoomCatalog, ...roles: string[]) => catalog.releases.find(r => roles.every(role => hasRole(r, role)));
/** A desk's front edge: a workstation's seat is placed by it. */
const EDGE = "D_desk_front_edge";
/** The operator desk a room or a workstation takes: the first current desk with the role operator, else the first desk;
 *  for a workstation (`edge`), only a desk with a front edge. */
function operatorDesk(catalog: RoomCatalog, edge = false) {
  const desks = catalog.releases.filter(r => hasRole(r, "desk") && (!edge || r.members.some(m => m.id === EDGE)));
  return desks.find(r => hasRole(r, "operator")) ?? desks[0];
}
/** The first wall display whose mounting height can be set (the joint the rooms set). */
const adjustable = (walls: RoomRelease[]) => walls.find(r => r.joints.some(j => j.id === "J_mount_height"));
/** What both furnished rooms need, found as they find it: a station, a freestanding display and the wall displays. A new
 *  installation opens with the demo only when the library has them (server/room-api.ts). */
export function demoParts(catalog: RoomCatalog) {
  const station = current(catalog, "station"), display = current(catalog, "display", "freestanding");
  const walls = catalog.releases.filter(r => hasRole(r, "display") && hasRole(r, "wall-mounted"));
  return station && display && walls.length ? { station, display, walls } : undefined;
}
/** A plain chair: the role seat, and no station (a station is a seat with its own binding, and never a room's chair). */
const plainChair = (catalog: RoomCatalog) => catalog.releases.find(r => hasRole(r, "seat") && !hasRole(r, "station"));
/** The furnished rooms' part ids that are spelled like an asset: fixed words, as stored scenes, the agents' scripts and
 *  the wiki know them, whatever asset is placed there. Plain strings only: the name test exempts this one constant. */
const INSTANCE_IDS = {
  wall: "wall-display", supervisorDesk: "supervisor-desk", rack: "equipment-rack", board: "distribution-board", floorBox: "floor-box",
} as const;
const { wall: WALL, supervisorDesk: SUPERVISOR_DESK, rack: RACK, board: BOARD, floorBox: FLOOR_BOX } = INSTANCE_IDS;
const missingRelease = () => new RoomError("missing_release", "The room demo needs a station, freestanding display and wall display.", "Create an empty room or install the missing releases.");

/** The small room (the demo until 2026-12-01): 8 × 6 m, two stations facing a wall display, a freestanding display and
 *  an operator desk. */
function smallRoom(catalog: RoomCatalog): Furnished {
  const parts = demoParts(catalog);
  if (!parts) throw missingRelease();
  const { station, display, walls } = parts, adjustableWall = adjustable(walls), wall = adjustableWall ?? walls[0]!;
  const P = SCENE_NUMBERS.small_room.place, Q = SCENE_NUMBERS.small_room.pose, E = SCENE_NUMBERS.empty_room;
  const scene: Furnished = { room: boxRoom(E.size, E.height, E.door, P.window), assets: [], people: [] };
  // The station monitors sit below the shared wall screen's sightlines from both seats.
  const stationPose: AssetPlace["pose"] = station.joints.some(j => j.id === "J_mon_height") ? { J_mon_height: Q.station_monitor_height } : {};
  const wallPose: AssetPlace["pose"] = adjustableWall ? { J_mount_height: Q.wall_mount_height } : {};
  for (const [id, label, release, [x, y, yaw], pose] of [
    ["station-a", "Station A", station.id, P.station_a, stationPose],
    ["station-b", "Station B", station.id, P.station_b, stationPose],
    ["display-a", "Freestanding display", display.id, P.display_a, {}],
    // the wall display's back on the north wall
    [WALL, "Wall display", wall.id, [P.wall_display[0], P.wall_display[1] - wall.footprint.max[0], P.wall_display[2]], wallPose],
  ] as const) scene.assets.push({ id, label, release, x, y, yaw, pose: { ...pose } });
  // An operator desk, when the library has one: back to the east wall, clear of the door and of both stations.
  const desk = operatorDesk(catalog);
  if (desk) scene.assets.push({ id: "desk-a", label: "Operator desk", release: desk.id, x: P.desk_a[0], y: P.desk_a[1], yaw: P.desk_a[2], pose: {} });
  if (station.seat && station.people && catalog.defaultPerson) scene.people = smallRoomPeople(scene.assets, catalog, station, !!desk);
  scene.cabling = demoCabling(scene.assets, catalog, CABLING_DEMOS.small, [RACK, "station-a", "station-b", "desk-a", "display-a", WALL]);
  return scene;
}

type Placed = [number, number, number];
const SCENE_NUMBERS = stripRuntime(rawScene) as {
  workstation: { seat_setback: number };
  empty_room: { size: [number, number]; height: number; door: [number, number]; window: [number, number] };
  small_room: Record<"standing_1" | "standing_2", { at: [number, number]; heading: number }> & {
    place: { window: [number, number] } & Record<"station_a" | "station_b" | "display_a" | "wall_display" | "desk_a", Placed>;
    pose: { station_monitor_height: number; wall_mount_height: number } };
  demo: { room: { size: [number, number]; height: number; outline: [number, number][]; door: [number, number]; lights: [number, number] };
    place: Record<"supervisor_desk" | "wall_display" | "desk_a" | "desk_b" | "station_a" | "station_b" | "display_a" | "chair_a" | "chair_b" | "chair_s", Placed>;
    pose: { supervisor_desk_height: number; station_monitor_height: number; chair_s_height: number; chair_a_height: number; chair_b_height: number } } & Record<"standing_1" | "standing_2", { at: [number, number]; heading: number }>;
};

/** The demo: a control room laid out by the supervisor's clock (runtime-scene.toml [demo.*]). An eight-walled room with a
 *  central double door in its rear wall and no window; the wall display (the video wall, when the library has it) on the
 *  head wall; the supervisor desk in the middle; an operator desk at 10 and at 2 o'clock; two rigs at 4 o'clock facing
 *  forward; a freestanding briefing display; a task chair at each desk. Parts the library lacks are left out. */
function controlRoom(catalog: RoomCatalog): Furnished {
  const parts = demoParts(catalog);
  if (!parts) throw missingRelease();
  // the head wall takes a tiled display when the library has one
  const { station, display, walls } = parts, wall = current(catalog, "display", "tiled") ?? adjustable(walls) ?? walls[0]!;
  const N = SCENE_NUMBERS.demo, P = N.place;
  // the double door on the rear wall (wall-0), no window
  const room = bareRoom(N.room.size[0], N.room.size[1], N.room.height, N.room.outline.map(([x, y]) => [x, y]));
  putOpening(room, "door", 0, N.room.door[0], N.room.door[1]);
  const scene: Furnished = { room, assets: [], people: [],
    lighting: { ...structuredClone(DEFAULT_LIGHTING), ceiling: { ...DEFAULT_LIGHTING.ceiling, countX: N.room.lights[0], countY: N.room.lights[1] } } };
  const put = (id: string, label: string, release: RoomRelease, [x, y, yaw]: Placed, pose: AssetPlace["pose"] = {}) => scene.assets.push({ id, label, release: release.id, x, y, yaw, pose: { ...pose } });
  // a joint the release has, set within its limits
  const posed = (release: RoomRelease, joint: string, value: number): AssetPlace["pose"] => {
    const j = release.joints.find(x => x.id === joint);
    return j ? { [joint]: Math.max(j.lower, Math.min(j.upper, value)) } : {};
  };
  // The rigs' monitors sit below the wall display's sightlines from both seats.
  const stationPose = posed(station, "J_mon_height", N.pose.station_monitor_height);
  put("station-a", "Station A", station, P.station_a, stationPose);
  put("station-b", "Station B", station, P.station_b, stationPose);
  put("display-a", "Freestanding display", display, P.display_a);
  // the wall display's back on the head wall
  put(WALL, "Wall display", wall, [P.wall_display[0], P.wall_display[1] - wall.footprint.max[0], P.wall_display[2]]);
  const desk = current(catalog, "desk", "operator"), supervisor = current(catalog, "desk", "supervisor"), chair = plainChair(catalog);
  if (desk) { put("desk-a", "Operator desk A", desk, P.desk_a); put("desk-b", "Operator desk B", desk, P.desk_b); }
  if (supervisor) put(SUPERVISOR_DESK, "Supervisor desk", supervisor, P.supervisor_desk, posed(supervisor, "J_desk_height", N.pose.supervisor_desk_height));
  if (chair && desk) { put("chair-a", "Chair, desk A", chair, P.chair_a, posed(chair, "J_seat_height", N.pose.chair_a_height)); put("chair-b", "Chair, desk B", chair, P.chair_b, posed(chair, "J_seat_height", N.pose.chair_b_height)); }
  if (chair && supervisor) put("chair-s", "Supervisor's chair", chair, P.chair_s, posed(chair, "J_seat_height", N.pose.chair_s_height));
  // people sit in the chairs only when the chair can be sat in (an earlier build that lacks what the chair binding reads cannot)
  const seats = !!chair?.seat;
  if (station.seat && station.people && catalog.defaultPerson) scene.people = controlRoomPeople(catalog, station, seats && !!desk, seats && !!supervisor);
  scene.cabling = demoCabling(scene.assets, catalog, CABLING_DEMOS.demo, [RACK, "station-a", "station-b", "desk-a", "desk-b", SUPERVISOR_DESK, "display-a", WALL]);
  return scene;
}

const TRAYS = [["data_tray", "Data tray", ["data", "video"]], ["power_tray", "Power tray", ["power"]],
  ["data_tray_north", "Data tray, north branch", ["data", "video"]], ["power_tray_north", "Power tray, north branch", ["power"]],
  ["data_tray_south", "Data tray, south branch", ["data", "video"]], ["power_tray_south", "Power tray, south branch", ["power"]]] as const;
/** A furnished scene's cabling, when the library has the cabling equipment (by the roles power-distribution, rack and floor-outlet): a raised floor, the rack and the board on the
 *  west wall, floor boxes by the assets, a data tray and a power tray under the floor (in the control room with a branch
 *  north and south), and the cables the planner (layer.connect) makes for each asset and then each floor box. The wall
 *  display's video runs over HDBaseT; the other displays' stay HDMI cords, of which the far ones are too long (the
 *  problem an agent is shown fixing). With branches, an installed cable runs along the spine and the branch nearest its far end.
 *  Numbers: runtime-cabling.toml [demo.cabling] and [small_room.cabling]. Adds the equipment to the assets. */
function demoCabling(assets: AssetPlace[], catalog: RoomCatalog, D: DemoCabling, devices: string[]): Cabling | undefined {
  const board = current(catalog, "power-distribution"), rack = current(catalog, "rack"), box = current(catalog, "floor-outlet");
  if (!board || !rack || !box) return undefined;
  assets.push(
    { id: RACK, label: "Equipment rack", release: rack.id, x: D.rack[0], y: D.rack[1], yaw: D.rack[2], pose: {} },
    { id: BOARD, label: "Distribution board", release: board.id, x: D.board[0], y: D.board[1], yaw: D.board[2], pose: {} },
    ...D.boxes.map(([x, y], k) => ({ id: FLOOR_BOX + "-" + (k + 1), label: "Floor box " + (k + 1), release: box.id, x, y, yaw: 0, pose: {} })));
  const layer: Cabling = { raised_floor: { void: D.void }, trays: {}, connections: {} };
  TRAYS.filter(([key]) => D[key]).forEach(([key, label, carries], k) => {
    layer.trays["T" + (k + 1)] = { kind: "tray", way: "tray", label, points: D[key]!.map(([x, y]) => [x, y, D.tray_level] as RoomPoint), section: [...D.tray_section], carries: [...carries] };
  });
  const world = cablingWorld(assets, catalog), plan = (id: string) => Object.assign(layer.connections, planConnections(assets, world, layer.connections, id).connections);
  for (const id of devices) if (assets.some(i => i.id === id)) plan(id);
  for (const c of Object.values(layer.connections)) if (c.b.part === WALL && c.carrier === "video-hdmi") c.carrier = "video-hdbaset";
  for (const i of assets) if (i.release === box.id) plan(i.id);
  const paths = Object.entries(layer.trays), away = (points: RoomPoint[], x: number, y: number) => {
    let best = Infinity;
    for (let k = 0; k + 1 < points.length; k++) {
      const a = points[k]!, b = points[k + 1]!, dx = b[0] - a[0], dy = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy || 1)));
      best = Math.min(best, Math.hypot(x - a[0] - t * dx, y - a[1] - t * dy));
    }
    return best;
  };
  // with branches, every installed cable is told its trays: the spine, and the branch nearest its far end if that is nearer
  // (left to itself a cable takes the one tray that makes it shortest, and leaves it for a long run straight across the void)
  const source = new Set<string>([RACK, BOARD]);
  if (paths.length > 2) for (const l of Object.values(layer.connections)) {
    const type = CABLE_TYPES[l.carrier];
    if (type?.install !== "fixed") continue;
    const outward = !source.has(l.b.part), far = assets.find(i => i.id === (outward ? l.b : l.a).part);
    const carriers = paths.filter(([, p]) => p.carries?.includes(type.system));
    if (!far || !carriers.length) continue;
    const spine = carriers[0]![0], nearest = carriers.reduce((best, c) => away(c[1].points, far.x, far.y) < away(best[1].points, far.x, far.y) - 1e-9 ? c : best)[0];
    l.via = nearest === spine ? [spine] : outward ? [spine, nearest] : [nearest, spine];
  }
  return layer;
}

type Stander = (key: "standing_1" | "standing_2", aims: StandAims) => StandSpot;
/** The people of the small room: the operator in Station A (the default person), a second operator in Station B and, when
 *  the library has a desk, two people standing at the desk's front, one pointing at its left big screen and looking at it,
 *  the other looking at the screen pointed at (a conversation about what it shows). Positions and headings: runtime-scene.toml [small_room.*]. */
function smallRoomPeople(assets: AssetPlace[], catalog: RoomCatalog, station: RoomRelease, desk: boolean): RoomPerson[] {
  // every person of the demo in the light skin tone (the owner's choice, 2026-11-29); varied by sex, body and what they wear
  const base = { ...catalog.defaultPerson!({ release: station.id }), tone: "light" };
  const as = (patch: OperatorPatch) => catalog.configureOperator ? catalog.configureOperator({ release: station.id }, base, patch) : structuredClone(base);
  const people: RoomPerson[] = [{ id: "operator-a", label: "Operator A", seat: "station-a", state: structuredClone(base) }];
  if (assets.some(i => i.id === "station-b")) people.push({ id: "operator-b", label: "Operator B", seat: "station-b", state: as({ preset: "P5 woman", tone: "light", glasses: false }) });
  if (desk) {
    const screen: RoomTarget = { part: "desk-a", member: "S_big_screen_L" };
    const stand = (key: "standing_1" | "standing_2", aims: StandAims): StandSpot => { const d = SCENE_NUMBERS.small_room[key]; return { x: d.at[0], y: d.at[1], heading: d.heading, release: station.id, aims }; };
    people.push(
      { id: "standing-1", label: "Standing person 1", stand: stand("standing_1", { look: screen, right_hand: { mode: "point", target: screen } }), state: { ...as({ preset: "P50 man", tone: "light", glasses: false, headset: false }), posture: STANDING } },
      { id: "standing-2", label: "Standing person 2", stand: stand("standing_2", { look: screen }), state: { ...as({ preset: "Median woman", sex: "female", tone: "light", glasses: false, headset: false }), posture: STANDING } });
  }
  return people;
}
/** The people of the control room: an operator in each rig; the supervisor seated in the task chair at the supervisor
 *  desk, hands at its keyboard, looking at the wall display; an operator seated at each operator desk, hands at its
 *  keyboard, looking at the screen in front (`deskSeats`, `supervisorSeat`: the library has the chairs and those desks); two people in
 *  front of the wall display, one pointing at it, both looking at it. Positions and headings: runtime-scene.toml [demo.*]. */
function controlRoomPeople(catalog: RoomCatalog, station: RoomRelease, deskSeats: boolean, supervisorSeat: boolean): RoomPerson[] {
  const base = { ...catalog.defaultPerson!({ release: station.id }), tone: "light" };
  const as = (patch: OperatorPatch) => catalog.configureOperator ? catalog.configureOperator({ release: station.id }, base, patch) : structuredClone(base);
  const stand: Stander = (key, aims) => { const d = SCENE_NUMBERS.demo[key]; return { x: d.at[0], y: d.at[1], heading: d.heading, release: station.id, aims }; };
  const standing = (patch: OperatorPatch) => ({ ...as({ tone: "light", glasses: false, headset: false, ...patch }), posture: STANDING });
  const wall: RoomTarget = { part: WALL, member: "S_screen" };
  const people: RoomPerson[] = [
    { id: "operator-a", label: "Operator A", seat: "station-a", state: structuredClone(base) },
    { id: "operator-b", label: "Operator B", seat: "station-b", state: as({ preset: "P5 woman", tone: "light", glasses: false }) }];
  const seated = (patch: OperatorPatch) => ({ ...as({ tone: "light", glasses: false, headset: false, ...patch }), posture: SEATED });
  if (supervisorSeat) people.push({ id: "supervisor", label: "Supervisor", seat: "chair-s", sit: { release: station.id, aims: { look: wall } }, state: seated({ preset: "P95 man", glasses: true }) });
  if (deskSeats) people.push(
    { id: "operator-c", label: "Operator C", seat: "chair-b", sit: { release: station.id }, state: seated({ preset: "Median woman", sex: "female" }) },
    // Operator D watches the right big screen with one hand at the keyboard and one in the lap, so the two desk operators do not sit alike
    { id: "operator-d", label: "Operator D", seat: "chair-a", sit: { release: station.id, aims: { look: { part: "desk-a", member: "S_big_screen_R" }, left_hand: { mode: "lap" } } }, state: seated({ preset: "P50 man" }) });
  people.push(
    { id: "standing-1", label: "Standing person 1", stand: stand("standing_1", { look: wall, right_hand: { mode: "point", target: wall } }), state: standing({ preset: "P50 man" }) },
    { id: "standing-2", label: "Standing person 2", stand: stand("standing_2", { look: wall }), state: standing({ preset: "P50 man", glasses: true }) });
  return people;
}

/** An entry without a way back this release can read (an earlier release's) is kept, so that the history stays contiguous, and
 *  is never offered. */
const validHistoryEntry = (entry: Change, version: number): boolean => !!entry && entry.version === version && typeof entry.key === "string" &&
  (entry.keys === undefined || (Array.isArray(entry.keys) && entry.keys.every(k => typeof k === "string")));
/** scene.reset's history key (DESIGN-v6 §10): the parts it reset are the entry's keys. */
const POSES = "poses";
const layerKey = (layer: string) => "layer/" + layer;
/** Design mode keeps one history key per object, so that its undo entries stay small and edits of different objects never meet. */
const DESIGN_PREFIX = layerKey(DESIGN) + "/", designKey = (object: string) => DESIGN_PREFIX + object;

/** A stored scene: the form (what is arranged and what is told) and its undo history. What the library says of it is not
 *  asked here: the store reads it with the library of today (server/scene-today.ts), which takes out what a component no
 *  longer has. */
export function parseRoom(text: string): RoomRecord {
  let raw: { arranged?: unknown; told?: unknown; history?: Change[]; historyStart?: number } | null;
  // a file without a record, or no JSON at all, is reported, never thrown on (REVIEW-D m3)
  try { raw = JSON.parse(text); } catch { raw = null; }
  const malformed = () => new RoomError("invalid_scene", "The stored room or its history is incomplete.", "Recover a complete copy of this scene.");
  // the form alone
  if (raw?.arranged === undefined) throw new RoomError("unsupported_format", "Unsupported stored scene format. Expected " + SCENE + ".", "Open a scene made by this release of Synergon.");
  // A cable, a tray's name or a picture whose thing has gone waits for it; until changes take them along that is no fault.
  const wrong = faults(raw.arranged).filter(f => f.code !== "no-part");
  if (wrong.length) throw new RoomError("invalid_scene", "The stored scene is not well formed: " + wrong.slice(0, 3).map(f => f.text).join("; ") + ".", "Recover a complete copy of this scene.");
  const { arranged } = raw as unknown as Written, told = (plain(raw.told) ? raw.told : {}) as Written["told"];
  const version = plain(raw.told) ? told.version : undefined, history = raw.history, start = raw.historyStart ?? 0;
  if (typeof arranged.id !== "string" || typeof arranged.label !== "string" || !Number.isSafeInteger(version) || version! < 0 || !Array.isArray(history) ||
    !Number.isSafeInteger(start) || start < 0 || start > version! || history.length !== Math.min(version! - start, ROOM_HISTORY) ||
    history.some((entry, n) => !validHistoryEntry(entry, version! - history.length + n + 1)))
    throw malformed();
  const form = formProblems(arranged), seen = form.length ? undefined : viewScene(arranged, told, () => undefined), rooms = seen?.rooms ?? [], problems = form.length ? form : roomProblems(rooms);
  if (problems.length) throw new RoomError("invalid_scene", "The stored scene is not a well-formed scene of parts: " + problems.slice(0, 3).join("; ") + ".", "Recover a complete copy of this scene.");
  if (seen?.lighting !== undefined) try { validateLighting(seen.lighting, rooms[0]?.room.height ?? Infinity, rooms[0]?.room); }
  catch (e) { throw new RoomError("invalid_scene", "Invalid scene lighting: " + (e instanceof Error ? e.message : String(e)), "Recover a complete copy of this scene."); }
  return recordOf({ arranged, told }, history as Change[], raw.historyStart);
}
function releaseFor(catalog: RoomCatalog, pin: string) {
  const r = catalog.releases.find(r => r.id === pin);
  if (!r) throw new RoomError("missing_release", "Exact release is not installed: " + pin, "Read the installed pins with discover. Supply the exact pin.");
  return r;
}
const fold = (s: string) => s.toLowerCase().replace(/[-_]+/g, " ").trim();
function describe(i: AssetPlace) { return { id: i.id, label: i.label, release: i.release }; }
function getAsset(scene: SceneView, catalog: RoomCatalog, name: string) {
  const exact = scene.assets.find(i => i.id === name);
  if (exact) return exact;
  const q = fold(name);
  let found = scene.assets.filter(i => fold(i.label) === q);
  if (!found.length) found = scene.assets.filter(i => {
    const r = releaseFor(catalog, i.release);
    return [i.id, i.label, r.asset, r.label, r.kind].some(s => fold(s).includes(q));
  });
  if (found.length === 1) return found[0];
  if (found.length > 1) throw new RoomError("ambiguous", "More than one part matches " + name + ".", "Choose a part by its exact ID.", found.map(describe));
  const ws = workstationIn(scene, name);
  if (ws) throw new RoomError("workstation", ws.id + " is a workstation: name its " + ws.assets.map(i => i.id).join(" or ") + ".", "discover {\"part\": \"" + ws.id + "\"} lists its desk, seat and person.");
  throw new RoomError("unknown_part", "No part matches " + name + ".", "Read state or discover for the parts' ids.");
}
/** A workstation named by its id or its label, with the assets it holds (desk and seat), or undefined. */
function workstationIn(scene: SceneView, name: string) {
  const q = fold(name), x = [...scene.tree.parts.values()].find(p => p.is === "workstation" && (p.id === name || fold(p.id) === q || fold(p.label ?? "") === q));
  return x && { id: x.id, label: x.label ?? x.id, pose: x.pose, assets: scene.assets.filter(i => i.parent === x.id) };
}
const floor = { id: "floor", label: "Floor anchor", kind: "datum" as const };
const members = (r: RoomRelease) => [floor, ...r.members.filter(m => m.id !== floor.id)];
function memberOf(r: RoomRelease, name: string, joints = false) {
  const items = joints ? r.joints.map(j => ({ id: j.id, label: j.label ?? j.id })) : members(r);
  const exact = items.find(m => m.id === name);
  if (exact) return exact.id;
  const q = fold(name), hits = items.filter(m => fold(m.label).includes(q) || fold(m.id).includes(q));
  if (hits.length === 1) return hits[0].id;
  if (hits.length > 1) throw new RoomError("ambiguous", "Several members match " + name + ".", "Choose the exact member ID within this part.", hits);
  throw new RoomError("unknown_member", "No " + (joints ? "joint" : "member") + " matches " + name + " on " + r.label + ".", "Use discover with part to list local IDs.");
}

/** A setting beyond its joint's travel, refused with how far the joint can go from where it is now (F1 of the step 5
 *  rehearsal), for every revolute and prismatic joint: "The lowest setting is −0.095 m, 2.0 cm below the current one." A ball
 *  joint, or a value that is no number, is left to problem's words. `current`: the stored setting (absent: neutral). */
function beyondLimit(r: RoomRelease, id: string, value: JointValue, current: JointValue | undefined): RoomError | undefined {
  const j = r.joints.find(x => x.id === id);
  if (!j || (j.locked && !j.assumed) || j.type === "ball" || typeof value !== "number" || !Number.isFinite(value)) return undefined;
  const low = value < j.lower, end = low ? j.lower : j.upper, now = typeof current === "number" ? current : typeof j.neutral === "number" ? j.neutral : 0;
  if (!low && value <= j.upper) return undefined;
  const minus = (s: string) => s.replace(/^-/, "\u2212"), turn = j.type === "revolute";
  const setting = turn ? minus((end * 180 / Math.PI).toFixed(1)) + "° (" + minus(String(end)) + " rad)" : minus(String(end)) + " m";
  const gap = Math.abs(end - now), apart = turn ? (gap * 180 / Math.PI).toFixed(1) + "°" : (gap * 100).toFixed(1) + " cm";
  const where = gap < 1e-9 ? "the current one" : apart + " " + (end < now ? "below" : "above") + " the current one";
  return new RoomError("invalid_args", id + ": " + value + " is beyond its travel. The " + (low ? "lowest" : "highest") + " setting is " + setting + ", " + where + ".",
    "Say so, and ask before using the end of travel; discover lists each adjustment's range.");
}
function problem(r: RoomRelease, id: string, value: JointValue): string | null {
  const j = r.joints.find(j => j.id === id);
  if (!j) return "missing joint";
  if (j.locked && !j.assumed) return "locked joint";
  if (j.type === "ball" ? !Array.isArray(value) || value.length !== 3 || !value.every(Number.isFinite) : !Number.isFinite(value))
    return "expected " + (j.type === "ball" ? "three finite angles" : "a finite number");
  const choices = j.setting?.choices;
  if (choices && !choices.some(([, v]) => v === value)) return "one of " + choices.map(([name, v]) => v + " (" + name + ")").join(", ");
  return limitViolation({ ...j, axis: null }, value);
}
export function validateAsset(scene: Pick<SceneView, "people">, catalog: RoomCatalog, i: AssetPlace) {
  const r = releaseFor(catalog, i.release);
  const problems = Object.entries(i.pose).map(([k, v]) => {
    const why = problem(r, k, v);
    return why ? k + " (" + why + ")" : null;
  }).filter(Boolean);
  const occupant = seatedAt(scene, i.id);
  if (occupant && !r.seat) problems.push("occupied seat on " + i.id);
  if (occupant?.state.aims) {
    const a = occupant.state.aims;
    const targets = [a.look, ...AIM_LIMBS.map(limb => {
      const aim = a[limb];
      return aim && "target" in aim ? aim.target : undefined;
    })];
    for (const t of targets) if (t && !r.members.some(m => m.id === t)) problems.push("person aim at " + t);
  }
  if (problems.length) throw new RoomError("incompatible", problems.join(", "), "Clear the listed pose values with pose.set value null, or clear/rebind the seated person or their named aims with person.set.");
}
/** Whether a seat's release can seat a person, the one rule (REVIEW-D-3 m-2): `validatePeople` and undo's check of a
 *  restored seat (REVIEW-D-2 m-c) both go by it. `chair`: the person names the release that draws it (a chair's person). */
function seatFault(host: RoomRelease | undefined, chair: boolean): "no seat" | "a chair without a release" | "a station with a chair's aims" | undefined {
  if (!host?.seat) return "no seat";
  if (!host.people && !chair) return "a chair without a release";
  if (host.people && chair) return "a station with a chair's aims";
  return undefined;
}
/** Every person of a scene against the scene and the installed library: a seat at an existing station with a seat (one person
 *  each), a standing spot on the floor of the room with an installed release that has person packages. Throws `incompatible`
 *  with the problems. A standing person's aim at something the scene no longer has waits (resolvedTarget: undefined). */
export function validatePeople(scene: { rooms: readonly Pick<RoomView, "pose" | "room">[]; assets: readonly AssetPlace[]; people: readonly RoomPerson[] }, catalog: RoomCatalog) {
  const problems: string[] = [], seats = new Set<string>();
  if (scene.people.length > ROOM_PEOPLE_MAX) problems.push("more than " + ROOM_PEOPLE_MAX + " people");
  for (const p of scene.people) {
    if (p.seat !== undefined) {
      const i = scene.assets.find(x => x.id === p.seat);
      if (!i) problems.push(p.id + " sits at " + p.seat + ", which is not in the scene");
      else {
        // a plain chair carries no person packages: its person names the release that has them (sit)
        const fault = seatFault(catalog.releases.find(x => x.id === i.release), !!p.sit);
        if (fault === "no seat") problems.push(p.id + " sits at " + i.label + ", which has no seat");
        else if (fault === "a chair without a release") problems.push(p.id + " sits in " + i.label + ", a chair, without the release whose person packages draw it");
        else if (fault) problems.push(p.id + " sits at " + i.label + ", a station, with a chair's aims");
        else if (p.sit && !catalog.releases.find(x => x.id === p.sit!.release)?.people) problems.push(p.id + " needs the person packages of " + p.sit.release + ", which is not installed");
        if (p.sit?.aims?.look && "person" in p.sit.aims.look && p.sit.aims.look.person === p.id) problems.push(p.id + " looks at itself");
      }
      if (seats.has(p.seat)) problems.push("two people at " + p.seat);
      seats.add(p.seat);
      continue;
    }
    const st = p.stand!;
    // in a scene without a room one stands on the grounds of a building, as a thing does (refuseOutside)
    if (!roomHolding(scene.rooms, st.x, st.y) && (scene.rooms.length || outsideGrounds(placedIn(scene.assets, catalog), st))) problems.push(p.id + " stands outside " + (scene.rooms.length > 1 ? "every room" : "the room"));
    if (!catalog.releases.find(x => x.id === st.release)?.people) problems.push(p.id + " needs the person packages of " + st.release + ", which is not installed");
    // an aim at an asset, member or person the scene no longer has waits (the person looks ahead, the hand rests) and comes
    // back with Undo, as a removed asset's screen content does
    if (st.aims?.look && "person" in st.aims.look && st.aims.look.person === p.id) problems.push(p.id + " looks at itself");
  }
  if (problems.length) throw new RoomError("incompatible", problems.join("; "), "Move or remove the people concerned with person.set or person.remove, or clear their aims (aims {\"look\": null}).");
}
/** A person by id, else by a unique label (folded), else the person seated at a named station. */
function getPerson(scene: SceneView, catalog: RoomCatalog, name: string): RoomPerson {
  const exact = scene.people.find(p => p.id === name);
  if (exact) return exact;
  const q = fold(name), byLabel = scene.people.filter(p => fold(p.label) === q || fold(p.id) === q);
  if (byLabel.length === 1) return byLabel[0];
  if (byLabel.length > 1) throw new RoomError("ambiguous", "More than one person matches " + name + ".", "Choose a person by its id.", byLabel.map(p => ({ id: p.id, label: p.label })));
  const i = scene.assets.find(x => x.id === name) ?? scene.assets.find(x => fold(x.label) === q), seated = i && seatedAt(scene, i.id);
  if (seated) return seated;
  throw new RoomError("unknown_person", "No person matches " + name + ".", "Read state: scene.people lists every person with its id.", scene.people.map(p => ({ id: p.id, label: p.label })));
}
/** The release whose person packages a person uses (its station's, or the standing person's own). */
const personRelease = (scene: SceneView, p: RoomPerson) => p.stand ? p.stand.release : p.sit ? p.sit.release : scene.assets.find(i => i.id === p.seat)!.release;
/** The release a new standing person takes its person packages from: the scene's first station with a seat, else the
 *  library's first. */
function peopleRelease(scene: SceneView, catalog: RoomCatalog): string | undefined {
  const own = scene.assets.map(i => catalog.releases.find(r => r.id === i.release)).find(r => r?.people);
  return own?.id ?? catalog.releases.find(r => r.people)?.id;
}
/** Where a person seated at a station stands up: beside the station, facing as it faces (a starting spot for stand). */
function seatSpot(scene: SceneView, catalog: RoomCatalog, seat: string) {
  const i = getAsset(scene, catalog, seat), r = releaseFor(catalog, i.release), [x, y] = roomPoint(i, [r.footprint.min[0] - 0.4, (r.footprint.min[1] + r.footprint.max[1]) / 2, 0]);
  return { x, y, ...(i.z !== undefined && { z: i.z }), heading: i.yaw };
}
/** A target's room point: a member's frame origin, an S_ screen's centre, or a person's eyes in its pose without aims. */
function targetPoint(scene: SceneView, catalog: RoomCatalog, t: RoomTarget): RoomPoint | undefined {
  if ("person" in t) { const p = scene.people.find(q => q.id === t.person); return p ? baseEye(scene, catalog, p) : undefined; }
  const i = scene.assets.find(x => x.id === t.part), r = i && catalog.releases.find(x => x.id === i.release);
  if (!i || !r?.members.some(m => m.id === t.member)) return undefined;
  const centre = surfacesOf(catalog, i).find(s => s.screen === t.member)?.centre;
  return centre ? roomPoint(i, centre) : located(scene, catalog, { part: i.id, member: t.member }).point;
}
function standPoints(scene: SceneView, catalog: RoomCatalog, st: StandSpot): StandPoints {
  const a = st.aims ?? {}, hand = (h: StandHand | undefined) => h?.mode === "point" ? targetPoint(scene, catalog, h.target) : undefined;
  const look = a.look && targetPoint(scene, catalog, a.look), left = hand(a.left_hand), right = hand(a.right_hand);
  return { ...(look ? { look } : {}), ...(left ? { left } : {}), ...(right ? { right } : {}) };
}
/** The catalogue as the chair resolver reads it (shared/room-sit.ts): each placed asset's description and node tree, and
 *  the other people's eyes in their poses without aims. */
function sitSource(scene: SceneView, catalog: RoomCatalog, self: string): SitSource {
  return { asset: i => catalog.asset?.(i), eyes: id => { const p = scene.people.find(q => q.id === id); return p && p.id !== self ? baseEye(scene, catalog, p) : undefined; } };
}
/** What a move of one of a workstation's assets alone parted (F5 of the step 5 rehearsal): each seat of the workstation that
 *  stood at its desk before (shared/room-sit.ts deskOf, the chair binding's own rule) and no longer does, said in words. */
function leftBehind(before: SceneView, after: SceneView, catalog: RoomCatalog, workstation: string): string[] {
  const src = sitSource(before, catalog, "");
  return after.assets.filter(i => i.parent === workstation && catalog.releases.find(r => r.id === i.release)?.seat).flatMap(seat => {
    const was = before.byId.get(seat.id), desk = was && deskOf(before.assets, src, was);
    if (!desk || before.byId.get(desk.id)?.parent !== workstation || deskOf(after.assets, src, seat)?.id === desk.id) return [];
    const person = seatedAt(after, seat.id);
    return [seat.id + " is no longer at " + desk.id + (person ? ", so " + person.label + " no longer sits at it" : "") + ". Move " + workstation + " to move the desk and its seat together."];
  });
}
/** The eyes of a person on a chair in the room: the chair binding with the scene around the chair resolved. */
function chairEyeInRoom(scene: SceneView, catalog: RoomCatalog, p: RoomPerson, aims: SitAims | undefined): RoomPoint {
  if (!catalog.chairEye) throw new RoomError("no_person", "This installation cannot measure a person on a chair.", "Install a station release with person packages.");
  const chair = getAsset(scene, catalog, p.seat!);
  return roomPoint(chair, catalog.chairEye(chair, p.sit!.release, p.state, sitAround(scene.assets, sitSource(scene, catalog, p.id), chair, aims)));
}
function baseEye(scene: SceneView, catalog: RoomCatalog, p: RoomPerson): RoomPoint {
  if (p.stand) return catalog.standEye!(p.stand, p.state, {});
  if (p.sit) return chairEyeInRoom(scene, catalog, p, { left_hand: { mode: "armrest" }, right_hand: { mode: "armrest" } });
  const host = getAsset(scene, catalog, p.seat!);
  return roomPoint(host, catalog.eye!(host, { ...p.state, aims: undefined }));
}
/** A person's eyes' midpoint in the room, as the page draws them (seated: the operating solve; standing: the standing solve). */
function personEye(scene: SceneView, catalog: RoomCatalog, p: RoomPerson): RoomPoint {
  if (p.stand) {
    if (!catalog.standEye) throw new RoomError("no_person", "This installation cannot measure a standing person.", "Install a station release with person packages.");
    return catalog.standEye(p.stand, p.state, standPoints(scene, catalog, p.stand));
  }
  if (p.sit) return chairEyeInRoom(scene, catalog, p, p.sit.aims);
  if (!catalog.eye) throw new RoomError("no_person", "This installation cannot measure a seated person.", "Install a station release with person packages.");
  if (p.state.posture !== "operating") throw new RoomError("unsupported_posture", "The eye of a seated person is solved in the operating posture only.", "Set posture operating with person.set, or measure a standing person.");
  const host = getAsset(scene, catalog, p.seat!);
  return roomPoint(host, catalog.eye(host, p.state));
}

/** What one person sees, reaches and has room for, where it sits or stands (shared/person-report.ts): every number from the
 *  solve the page draws, each group with its source, and the groups nothing computes there with the reason. */
function personReport(scene: SceneView, catalog: RoomCatalog, p: RoomPerson, what: string, numbers: boolean) {
  const host = p.seat ? getAsset(scene, catalog, p.seat) : undefined, aims = p.sit ? p.sit.aims ?? {} : {};
  const label = (i: AssetPlace, member: string) => releaseFor(catalog, i.release).members.find(m => m.id === member)?.label ?? member;
  const nameOf = (target: string) => {
    const [first, member] = target.split("/"), i = scene.assets.find(x => x.id === first);
    if (first === "@person") return scene.people.find(q => q.id === member)?.label ?? member!;
    return i && member ? i.label + ": " + label(i, member) : i ? i.label : host ? label(host, target) : target;
  };
  const none = (why: string) => ({ not_applicable: Object.fromEntries((what === "all" ? REPORT_PARTS : [what]).map(part => [part, why])), notes: [] as string[], lines: [why] });
  const round = (point: RoomPoint) => point.map(x => Math.round(x * 1e4) / 1e4);
  let solved: Solved | undefined, eye: RoomPoint | undefined, found: Findings | ReturnType<typeof none> = none("This installation has no person packages to measure this person with."), frame: string | undefined;
  if (p.stand) {
    if (catalog.standReport && catalog.standEye) {
      const points = standPoints(scene, catalog, p.stand), r = catalog.standReport(p.stand, p.state, points);
      solved = r; eye = catalog.standEye(p.stand, p.state, points); found = standFindings(r, what);
    }
  } else if (p.sit) {
    if (catalog.chairSeat) {
      const r = catalog.chairSeat(host!, p.sit.release, p.state, sitAround(scene.assets, sitSource(scene, catalog, p.id), host!, aims));
      solved = r; eye = personEye(scene, catalog, p); found = chairFindings(r, what, nameOf, Object.keys(aims));
    }
  } else if (catalog.stationReport && catalog.eye) {
    const r = catalog.stationReport(host!, p.state);
    solved = r; eye = roomPoint(host!, catalog.eye(host!, p.state)); found = stationFindings(r, what, nameOf);
    frame = "points in eye and aims: the station's own model frame, metres: x forward (toward its main monitor), y to the operator's left, z up, origin at the centre of the deck's top; eye_in_room_m: the room";
    if (p.state.posture !== "operating") found.notes = ["The person is shown in the posture " + p.state.posture + "; these numbers are for the operating posture (a library posture is drawn by the browser and not measured).", ...found.notes];
  }
  const { lines, notes, not_applicable, ...parts } = found, at = p.stand ? "standing at " + p.stand.x + ", " + p.stand.y : "in " + host!.label;
  return { person: p.id, label: p.label, where: p.stand ? { standing: { x: p.stand.x, y: p.stand.y, heading: p.stand.heading } } : { seated: host!.id, as: p.sit ? "task chair" : "station" },
    text: [p.label + ", " + at + ":", ...(notes[0]?.startsWith("The person is shown") ? ["Note: " + notes[0]] : []), ...lines].join("\n"),
    ...(solved ? { body: { preset: p.state.preset, sex: p.state.sex, stature_mm: p.state.body.stature, mass_kg: p.state.body.mass, package: solved.package, baked_person: solved.baked_person }, pose: solved.pose } : {}),
    ...(eye ? { eye_in_room_m: round(eye) } : {}), not_applicable, notes, ...(numbers ? { numbers: { ...parts, ...(frame ? { frame } : {}) } } : {}) };
}

const COLOUR = /^#[0-9a-fA-F]{6}$/;
export function validateLighting(l: RoomLighting, roomHeight: number, box?: { width: number; depth: number }) {
  const { count, intensity, spread, cct, height } = LIGHTING_LIMITS, c = l.ceiling;
  const within = (v: unknown, [lo, hi]: readonly [number, number]) => typeof v === "number" && Number.isFinite(v) && v >= lo && v <= hi;
  const bool = (v: unknown) => typeof v === "boolean", colour = (v: unknown) => v === null || (typeof v === "string" && COLOUR.test(v));
  if (c && c.at !== undefined && c.at !== null) {
    const [lo, hi] = LIGHTING_LIMITS.at, ok = Array.isArray(c.at) && c.at.length >= lo && c.at.length <= hi && c.at.every(p => Array.isArray(p) && p.length === 2 && p.every(n => typeof n === "number" && Number.isFinite(n)));
    if (!ok) throw invalid("Ceiling lights: at is " + lo + " to " + hi + " positions [x, y] in metres (finite numbers), or null for the even grid.");
    const bad = box && c.at.find(([x, y]) => x < 0 || y < 0 || x > box.width || y > box.depth);
    if (bad) throw invalid("Ceiling light at " + bad[0] + ", " + bad[1] + " is outside the room: x 0 to " + box!.width + ", y 0 to " + box!.depth + " m.");
  }
  if (!c || !bool(c.on) || ![c.countX, c.countY].every(n => Number.isInteger(n) && within(n, count)))
    throw invalid("Ceiling lights: countX and countY are whole numbers from " + count[0] + " to " + count[1] + ".");
  if (c.height !== null && !within(c.height, [height, roomHeight])) throw invalid("Ceiling light height is between " + height + " m and the room height (" + roomHeight + " m), or null.");
  if (!within(c.intensity, intensity) || !within(c.spread, spread) || !within(c.cct, cct) || !colour(c.colour))
    throw invalid("Ceiling lights: intensity 0–3, spread 0–1, cct 2200–8000 K, colour #rrggbb or null.");
  if (!l.screens || !bool(l.screens.on) || !within(l.screens.intensity, intensity)) throw invalid("Screens: on and intensity 0–3.");
  if (!l.lamps || !bool(l.lamps.on) || !within(l.lamps.intensity, intensity) || !colour(l.lamps.colour)) throw invalid("Lamps: on, intensity 0–3, colour #rrggbb or null.");
  for (const o of Object.values(l.parts ?? {})) {
    if (!o || (o.on !== undefined && !bool(o.on)) || (o.intensity !== undefined && !within(o.intensity, intensity)) || (o.colour !== undefined && !colour(o.colour)))
      throw invalid("An asset's lamps: on, intensity 0–3, colour #rrggbb or null.");
  }
}
/** The things of a scene with their releases, those that are installed. */
const placedIn = (assets: readonly AssetPlace[], catalog: RoomCatalog) => assets.flatMap(asset => { const release = catalog.releases.find(x => x.id === asset.release); return release ? [{ asset, release }] : []; });
/** Refuses a place where no part of the asset is in any room (a mistyped number, or a drag far past a wall) nor on the grounds of a
 *  building; each room judges it in its own frame. A building stands where it is put. Partly outside is allowed: an asset may stand in a doorway or be dragged along a wall. */
function refuseOutside({ rooms, assets }: Pick<SceneView, "rooms" | "assets">, catalog: RoomCatalog, i: AssetPlace, r: RoomRelease) {
  if (r.kind === "building") return;
  const placed = placedIn(assets, catalog);
  if (i.z && !buildingAt(placed, i.x, i.y, i.z)) throw new RoomError("no_floor", i.label + " would stand " + i.z + " m from the ground, and no building is there.", "Only in a building does a thing stand at another height: give z only there, between its lowest floor and its roof.");
  if (!outsideRooms(rooms, i, r) || !outsideGrounds(placed, i)) return;
  const [one] = rooms, box = (v: RoomView) => "x " + v.floor.box[0] + " to " + v.floor.box[2] + ", y " + v.floor.box[1] + " to " + v.floor.box[3];
  if (!one) throw new RoomError("outside_room", i.label + " would stand outside the scene's rooms at x " + i.x + ", y " + i.y + ": the scene has no room, and no building near it.", "A scene without a room or a building has no floor to stand on.");
  if (rooms.length === 1) throw new RoomError("outside_room", i.label + " would stand wholly outside the room at x " + i.x + ", y " + i.y + ".",
    "The room is " + one.room.width + " m wide (x 0 to " + one.room.width + ") and " + one.room.depth + " m deep (y 0 to " + one.room.depth + "). Choose a place inside it, or enlarge the room with room.set.");
  throw new RoomError("outside_room", i.label + " would stand wholly outside every room at x " + i.x + ", y " + i.y + ".",
    "The rooms' floors (their boxes): " + rooms.map((v, k) => roomNameOf(v, k) + " " + box(v)).join("; ") + ". Choose a place inside one of them.");
}
/** The rooms as state and discover list them: each one's id, name, place, size and box in the scene's metres, and its walls
 *  in the order of its corners, named by the scene's compass, with the room each shared one joins it to. */
const roomList = (scene: SceneView) => scene.rooms.map((r, k) => ({
  id: r.id, label: roomNameOf(r, k), at: { pos: r.pose.pos, turn: r.pose.turn }, width: r.room.width, depth: r.room.depth, height: r.room.height, box: r.floor.box,
  walls: r.floor.walls.map(w => { const share = r.shares.find(x => x.wall === w.id); return { id: w.id, side: w.name, length: w.length, ...(share && { shared: share.room }) }; }),
}));
/** The room a command names (`room`, its id): the only one when it names none; with several and none named, or a room the
 *  scene does not have, refused with the rooms there are. */
function roomNamed(scene: SceneView, id: string | undefined, what = "Name the room with room"): RoomView {
  const list = scene.rooms.map((r, k) => r.id + " (" + roomNameOf(r, k) + ")").join(", ");
  if (!scene.rooms.length) throw new RoomError("no_room", "The scene has no room.", "A scene without a room has no size, walls or ceiling to change.");
  if (id === undefined) { if (scene.rooms.length === 1) return scene.rooms[0]!; throw invalid("The scene has several rooms: " + list + ". " + what + ": its id."); }
  const r = scene.rooms.find(x => x.id === id);
  if (!r) throw new RoomError("unknown_room", "The scene has no room " + id + "; its rooms are " + list + ".", "Name a room by its id (state and discover list them).");
  return r;
}
function located(scene: SceneView, c: RoomCatalog, ref: RoomRef) {
  const i = getAsset(scene, c, ref.part), r = releaseFor(c, i.release), member = memberOf(r, ref.member);
  const local: RoomPoint = member === "floor" ? [0, 0, 0] : c.point(i, member);
  return { part: i.id, member, point: roomPoint(i, local) };
}
type Located = ReturnType<typeof located>;
function distance(from: Located, to: Located) {
  return { from, to, metres: Math.hypot(...from.point.map((n, k) => to.point[k] - n)) };
}
function discover(scene: SceneView, c: RoomCatalog, args: { query?: string; part?: string }) {
  const q = fold(args.query ?? ""), matches = (...names: string[]) => names.some(s => fold(s).includes(q));
  // a workstation: its desk and seat, each as a part would be, and what it is made of
  const exact = args.part !== undefined && scene.byId.has(args.part), ws = args.part !== undefined && !exact ? workstationIn(scene, args.part) : undefined;
  const items = ws ? ws.assets : args.part ? [getAsset(scene, c, args.part)] : scene.assets;
  const workstation = ws && (() => {
    const role = (pred: (r: RoomRelease) => boolean) => ws.assets.find(i => pred(releaseFor(c, i.release)))?.id;
    const seat = role(r => !!r.seat), person = seat !== undefined ? seatedAt(scene, seat) : undefined;
    return { id: ws.id, label: ws.label, ...(ws.pose && { placement: { x: ws.pose.pos[0], y: ws.pose.pos[1], yaw: ws.pose.turn } }),
      desk: role(r => hasRole(r, "desk")) ?? null, seat: seat ?? null, person: person ? { id: person.id, label: person.label } : null };
  })();
  const parts = items.flatMap(i => {
    const r = releaseFor(c, i.release);
    const selectedMembers = args.part || q ? members(r).filter(m => matches(m.id, m.label)).map(m => ({ ...m, part: i.id })) : [];
    if (!args.part && q && !matches(i.id, i.label, r.asset, r.label, r.kind) && !selectedMembers.length) return [];
    const placement={x:i.x,y:i.y,...(i.z !== undefined && {z:i.z}),yaw:i.yaw};
    const base={...describe(i),kind:r.kind,placement};
    if (!args.part && !q) return [base];
    const controls=new Set(selectedMembers.flatMap(m=>"controls" in m ? m.controls ?? [] : []));
    const matched=r.joints.filter(j=>matches(j.id,j.label ?? "") || controls.has(j.id));
    const axes=args.part && matched.length ? c.jointAxesInRoom?.(i,matched) : undefined;
    const joints=matched.map(j=>({...j,value:i.pose[j.id] ?? j.neutral,...(axes?.[j.id] ? {axisRoom:axes[j.id]} : {})}));
    return [{...base,frame:r.frame,footprintRoom:footprint(i,r).vertices,members:selectedMembers,joints}];
  });
  const releases=c.releases.filter(r=>!q || matches(r.id,r.asset,r.label,r.kind))
    .map(({id,asset,label,version,kind,variant,footprint})=>({id,asset,label,version,kind,variant,...(q || args.part ? {footprint} : {})}));
  return {version:scene.version,...(!args.part ? {rooms:roomList(scene),problems:scene.problems} : {}),...(workstation && {workstation}),parts,releases,commands:roomCommands.map(s=>s.id)};
}

type AimTarget = string | { part: string; member: string } | { person: string };
type AimPatch = { look?: AimTarget | null; left_hand?: { mode: string; target?: AimTarget } | null; right_hand?: { mode: string; target?: AimTarget } | null;
  left_foot?: PersonAims["left_foot"] | null; right_foot?: PersonAims["right_foot"] | null };
/** A seated person's aims: member ids of its own station (a target may be given as {part, member} of that station). */
function editAims(person: RoomPerson, patch: AimPatch, release: RoomRelease, host: AssetPlace) {
  const aims = person.state.aims ?? {};
  const target = (given: AimTarget) => {
    if (typeof given !== "string" && "person" in given) throw invalid("A seated person aims at parts of its own station; another person is a target for standing people only.");
    if (typeof given !== "string" && given.part !== host.id && fold(given.part) !== fold(host.label)) throw invalid("A seated person aims at parts of its own station (" + host.id + ").");
    const name = typeof given === "string" ? given : given.member;
    const id = memberOf(release, name);
    if (id === "floor" || release.joints.some(j => j.id === id)) throw invalid("A person aim needs a part or datum on the host.");
    return id;
  };
  if (patch.look === null) delete aims.look;
  else if (patch.look !== undefined) aims.look = target(patch.look);
  for (const k of AIM_LIMBS) {
    const aim = patch[k];
    if (aim === undefined) continue;
    if (aim === null) delete aims[k];
    else if (aim.mode === "armrest" || aim.mode === "lap") throw invalid("At a station a hand grips its joystick (null), rests (rest, on a member if named), points at or touches a member of the station; armrest and lap are for a person on a chair.");
    else Object.assign(aims, { [k]: "target" in aim && aim.target !== undefined ? { ...aim, target: target(aim.target as AimTarget) } : aim });
  }
  if (Object.keys(aims).length) person.state.aims = aims as PersonAims;
  else delete person.state.aims;
}
/** A standing person's aims: a look target and pointing hands, each a member of a placed asset or another person. */
function editStandAims(scene: SceneView, catalog: RoomCatalog, person: RoomPerson, patch: AimPatch) {
  const st = person.stand!, aims: StandAims = { ...st.aims };
  if (patch.left_foot !== undefined || patch.right_foot !== undefined) throw invalid("A standing person's feet stay on the floor; foot targets are for seated people.");
  const target = (given: AimTarget): RoomTarget => {
    if (typeof given === "string") {
      const p = scene.people.find(q => q.id === given || fold(q.label) === fold(given));
      if (p) return { person: p.id };
      throw invalid("A standing person's target is {\"part\", \"member\"} or {\"person\"}: " + given + " is neither a person nor qualified by a part.");
    }
    if ("person" in given) { const p = getPerson(scene, catalog, given.person); if (p.id === person.id) throw invalid("A person cannot aim at itself."); return { person: p.id }; }
    const i = getAsset(scene, catalog, given.part), member = memberOf(releaseFor(catalog, i.release), given.member);
    if (member === "floor") throw invalid("A standing person aims at a part, screen or datum, not the floor anchor.");
    return { part: i.id, member };
  };
  if (patch.look === null) delete aims.look; else if (patch.look !== undefined) aims.look = target(patch.look);
  for (const k of ["left_hand", "right_hand"] as const) {
    const h = patch[k];
    if (h === undefined) continue;
    // a standing hand at rest hangs at the side: a target with it is refused, never dropped unseen (REVIEW-D-3 m-5)
    if (h !== null && h.mode === "rest" && h.target !== undefined) throw invalid("A standing person's resting hand hangs at the side and takes no target: {\"mode\": \"rest\"}, or {\"mode\": \"point\", \"target\": …} to point.");
    if (h === null || h.mode === "rest") delete aims[k];
    else if (h.mode === "point" && h.target !== undefined) aims[k] = { mode: "point", target: target(h.target) };
    else throw invalid("A standing person's hand is {\"mode\": \"rest\"} or {\"mode\": \"point\", \"target\": …}.");
  }
  if (Object.keys(aims).length) st.aims = aims; else delete st.aims;
}

/** The aims of a person on a chair: a gaze target (a member of a placed asset, or a person) and the hands (on the armrest,
 *  in the lap, resting on, pointing at or touching a member of a placed asset). The feet stay on the floor. */
function editSitAims(scene: SceneView, catalog: RoomCatalog, person: RoomPerson, patch: AimPatch) {
  const sit = person.sit!, aims: SitAims = { ...sit.aims };
  if (patch.left_foot !== undefined || patch.right_foot !== undefined) throw invalid("A person on a chair keeps its feet on the floor; foot targets are for the seat of a station.");
  const member = (given: AimTarget): RoomRef => {
    if (typeof given === "string" || "person" in given) throw invalid("A target of a person on a chair is {\"part\", \"member\"} (a part, screen or reference point of a placed asset); a person is a target for the gaze only.");
    const i = getAsset(scene, catalog, given.part), id = memberOf(releaseFor(catalog, i.release), given.member);
    if (id === "floor" || releaseFor(catalog, i.release).joints.some(j => j.id === id)) throw invalid("A person's aim needs a part, screen or reference point, not the floor anchor or a joint.");
    return { part: i.id, member: id };
  };
  if (patch.look === null) delete aims.look;
  else if (patch.look !== undefined) {
    const given = patch.look, named = typeof given === "string" ? scene.people.find(q => q.id === given || fold(q.label) === fold(given)) : undefined;
    if (typeof given === "string" && !named) throw invalid("A gaze target is {\"part\", \"member\"} or {\"person\"}: " + given + " is neither a person nor qualified by a part.");
    const who = named ?? (typeof given !== "string" && "person" in given ? getPerson(scene, catalog, given.person) : undefined);
    if (who?.id === person.id) throw invalid("A person cannot aim at itself.");
    aims.look = who ? { person: who.id } : member(given);
  }
  for (const k of ["left_hand", "right_hand"] as const) {
    const h = patch[k];
    if (h === undefined) continue;
    if (h === null) delete aims[k];
    else if (h.mode === "armrest" || h.mode === "lap") aims[k] = { mode: h.mode };
    else if ((h.mode === "rest" || h.mode === "point" || h.mode === "touch") && h.target !== undefined) aims[k] = { mode: h.mode, target: member(h.target) };
    else if (h.mode === "rest") delete aims[k];                                           // rest without a target: where it sensibly can (the default)
    else throw invalid("A hand of a person on a chair is {\"mode\": \"armrest\"}, {\"mode\": \"lap\"}, {\"mode\": \"rest\" | \"point\" | \"touch\", \"target\": {\"part\", \"member\"}}, or null for the default (on the desk the chair stands at, else the armrest).");
  }
  if (Object.keys(aims).length) sit.aims = aims; else delete sit.aims;
}

const undoable = (record: RoomRecord) => free(record.history);
/** Whether the scene has an edit that Undo would take back (sent with every live event, so that viewers need not ask). */
export const canUndo = (record: RoomRecord) => standing(record.history).length > 0;
/** A record as it is stored: its JSON text, with the oldest undo entries dropped beyond the limits above. `historyStart`
 *  moves with them (version minus entries kept): without it this release and every earlier one refuse the scene. */
export function storedRecord(record: RoomRecord): { record: RoomRecord; text: string } {
  const entries = record.history.map(e => JSON.stringify(e));
  let bytes = 0, from = entries.length;
  while (from > 0 && ((bytes += Buffer.byteLength(entries[from - 1]!)) <= HISTORY_BYTES || entries.length - from < HISTORY_KEEP)) from--;
  const kept: RoomRecord = from ? { ...record, history: record.history.slice(from), historyStart: record.told.version - (entries.length - from) } : record;
  // what is stored is the scene in the one form of every program, and what is told about it
  const head = { arranged: kept.arranged, told: kept.told, ...(kept.historyStart !== undefined && { historyStart: kept.historyStart }) };
  // the entries' texts are used again: a scene with a long history is written out once, not twice
  return { record: kept, text: JSON.stringify(head).slice(0, -1) + ",\"history\":[" + entries.slice(from).join(",") + "]}" };
}
function guard(record: RoomRecord, expected: unknown, keys: string[]) {
  if (expected === undefined) return;
  if (typeof expected !== "number" || !Number.isSafeInteger(expected) || expected < 0 || expected > record.told.version) throw invalid("expectedVersion must be a known non-negative scene version.");
  if (expected < record.told.version - record.history.length || record.history.some(e => e.version > expected && (e.keys ?? [e.key]).some(k=>keys.includes(k))))
    throw new RoomError("stale", "The selected object changed since version " + expected + ", or that version is outside retained history.", "Read state and repeat the intended change at its current version.");
}

// ---- information layers (layer.*; the cabling layer first, shared/room-cabling.ts) -------------------------------------
type LayerArgs = { layer?: string; part?: string; from?: string | { part: string; port?: string }; to?: string | { part: string; port?: string };
  carrier?: string; via?: string[]; room?: string; raised_floor?: { void: number } | null; trays?: Record<string, Omit<TrayPart, "kind"> | null>; connections?: Record<string, SceneConnection | null> };
const LAYERS = [CABLING];
function layerName(args: LayerArgs | undefined): string {
  const layer = args?.layer ?? CABLING;
  if (!LAYERS.includes(layer)) throw new RoomError("unknown_layer", "This installation has no layer " + layer + ".", "Layers: " + LAYERS.join(", ") + ".");
  return layer;
}
/** The library and the scene as the cabling derivation sees them: releases by placed asset, members in room coordinates. */
export function cablingWorld(assets: readonly AssetPlace[], catalog: RoomCatalog): CablingWorld {
  const byId = new Map(assets.map(i => [i.id, i]));
  return {
    release: id => { const i = byId.get(id); return i ? catalog.releases.find(r => r.id === i.release) : undefined; },
    point: (id, member) => { const i = byId.get(id)!; return roomPoint(i, catalog.point(i, member)); },
  };
}
/** Why each cable that waits for an end waits: the package's ends() over the scene's connections, each part answering from
 *  its locked release (DESIGN-v6 section 3). */
function cablingWaits(v: SceneView, catalog: RoomCatalog): Map<string, CablingWait> {
  const out = new Map<string, CablingWait>();
  for (const f of ends(v.tree, v.connections, answers(catalog).offer)) {
    const m = /^connections\.([^:]+): (a|b): (.*)$/.exec(f.text);
    if (m && !out.has(m[1]!)) out.set(m[1]!, { side: m[2] as "a" | "b", code: f.code, text: m[3]! });
  }
  return out;
}
/** The scene's cabling, everything derived (shared/room-cabling.ts). */
export const cablingView = (v: SceneView, catalog: RoomCatalog) => resolveCabling(v, cablingWorld(v.assets, catalog), cablingWaits(v, catalog));
const layerHint = "Read layer.list for the ports, trays, connections and cable types.";

// ---- design mode (design.*; shared/room-design.ts) ------------------------------------------------------------------------
type DesignArgs = { object: string; decisions?: string[]; to: "confirmed" | "deficient" | "na" | "delegated" | "open"; owner?: string; due?: string; note?: string; by?: string };
/** The object a design command names: "room", a placed asset by id or name, or the id of a removed one whose decisions are
 *  kept (to discard them). */
function designObject(scene: SceneView, catalog: RoomCatalog, name: string) {
  if (name === ROOM_OBJECT) return ROOM_OBJECT;
  if (!scene.byId.has(name) && designOf(scene.design)[name]) return name;
  return getAsset(scene, catalog, name).id;
}
function storeDesign(d: Draft, object: string, states: Record<string, DesignState> | null) {
  const block: Record<string, unknown> = { ...d.told.design };
  if (states) block[object] = states; else delete block[object];
  if (Object.keys(block).length) d.told.design = block; else delete d.told.design;
}
function designList(scene: SceneView, catalog: RoomCatalog, part?: string) {
  const only = part === undefined ? undefined : designObject(scene, catalog, part), stored = designOf(scene.design);
  const statuses = Object.fromEntries(DESIGN_STATUSES.map(s => [s, 0])) as Record<DesignStatus, number>;
  const all = designObjects(scene, catalog.releases), objects = all.filter(o => only === undefined || o.id === only).map(o => {
    const counts = designCounts(stored[o.id], o.decisions), status = designStatus(counts);
    statuses[status]++;
    return { id: o.id, label: o.label, kind: o.kind, status, counts,
      decisions: o.decisions.map(d => { const { basis: _, ...state } = { ...decisionState(stored[o.id], d) } as Record<string, unknown>; return { id: d.id, label: d.label, value: d.value, ...state }; }) };
  });
  // decisions kept for removed objects (Undo brings them back with the object; design.set {object, to: "open"} discards them)
  const removed = only !== undefined ? [] : Object.entries(stored).filter(([id]) => id !== ROOM_OBJECT && !scene.assets.some(i => i.id === id))
    .map(([id, states]) => ({ id, kept: Object.keys(states).length, unsettled: Object.values(states).filter(s => !settled(s)).length }));
  return { version: scene.version, statuses, objects, ...(removed.length ? { removed } : {}) };
}
const today = () => new Date().toISOString().slice(0, 10);
/** One edit of an object's decisions: each named decision (all of them when none are named) takes the state `to`. A decision
 *  keeps its note and whom it is assigned to (owner, due) through every state; `note`, `owner` and `due` given replace them
 *  ("" clears one). A state given again with nothing new keeps its date and who gave it. */
function designSet(scene: SceneView, catalog: RoomCatalog, object: string, args: DesignArgs): Record<string, DesignState> | null {
  const o = designObjects(scene, catalog.releases).find(x => x.id === object);
  if (!o && object !== ROOM_OBJECT && !scene.assets.some(i => i.id === object)) {
    // a removed object: its kept decisions can only be discarded
    if (args.to === "open" && args.decisions === undefined) return null;
    throw new RoomError("removed", object + " was removed; its decisions are kept for Undo.", "Discard them with design.set {\"object\": \"" + object + "\", \"to\": \"open\"}, or undo the removal.");
  }
  if (!o) throw new RoomError("release_missing", "The build of " + object + " is not installed here, so its properties are not known.", "Swap it for an installed build, or remove it.");
  const chosen = args.decisions === undefined ? o.decisions : args.decisions.map(k => {
    const hit = o.decisions.find(d => d.id === k);
    if (!hit) throw new RoomError("unknown_decision", o.label + " has no decision " + k + ".", "Read design.list for its decisions.");
    return hit;
  });
  if (args.due && !validDay(args.due)) throw invalid("due is a day, YYYY-MM-DD.");
  const stored = { ...designOf(scene.design)[object] }, at = today(), by = args.by?.trim() ? { by: args.by.trim() } : {};
  const given = (k: "note" | "owner" | "due") => args[k] === undefined ? undefined : args[k]!.trim();
  for (const d of chosen) {
    const was = stored[d.id], now = decisionState(stored, d);
    // what the decision keeps through its states, with what was given instead
    const kept: { note?: string; owner?: string; due?: string } = {};
    for (const k of ["note", "owner", "due"] as const) { const v = given(k) ?? was?.[k]; if (v) kept[k] = v; }
    const value = args.to === "confirmed" || args.to === "deficient" ? keptOf(d) : {};
    const next = { s: args.to, ...value, ...kept } as Record<string, unknown>;
    // the same state with nothing new: as it is (its date and who gave it); a decision changed since it was checked is not the
    // state it was given, and an unchecked one with nothing to keep is not stored
    const state = now.s === "open" && now.was !== undefined ? "changed" : now.s;
    if (state === args.to && (["note", "owner", "due"] as const).every(k => (now as Record<string, unknown>)[k] === kept[k])) continue;
    // the state it replaces is kept, one level, when the new one would lose something of it (another state, its value, a note
    // or an owner written over); else what that one kept
    const old = was as { value?: string; note?: string; owner?: string } | undefined;
    const differs = !!was && (was.s !== args.to || (old!.value !== undefined && old!.value !== next.value) || (!!old!.note && old!.note !== kept.note) || (!!old!.owner && old!.owner !== kept.owner));
    // (without the note, owner and due the new state keeps as they were: only what it lost)
    const prev = differs ? Object.fromEntries(Object.entries(prevOf(was!)).filter(([k, v]) => !(k in kept) || kept[k as keyof typeof kept] !== v)) as DesignPrev : was?.prev;
    stored[d.id] = { ...next, ...by, at, ...(prev ? { prev } : {}) } as DesignState;
  }
  return Object.keys(stored).length ? stored : null;
}
function layerList(scene: SceneView, catalog: RoomCatalog, args: LayerArgs = {}) {
  layerName(args);
  const view = cablingView(scene, catalog);
  const only = args.part !== undefined ? getAsset(scene, catalog, args.part).id : undefined;
  const mine = (e: { part: string }) => only === undefined || e.part === only;
  const connections = view.connections.filter(c => mine(c.a) || mine(c.b)), ids = new Set(connections.map(c => c.id));
  return { version: scene.version, layer: CABLING,
    equipment: catalog.releases.filter(r => r.layer === CABLING).map(r => ({ release: r.id, label: r.label,
      ports: (r.ports ?? []).map(p => ({ port: p.id, label: p.label, class: p.class, dir: p.dir, wiring: p.wiring, count: p.count, ...(p.rating !== undefined ? { rating: p.rating } : {}), ...(p.load !== undefined ? { load: p.load } : {}) })) })),
    cableTypes: Object.entries(CABLE_TYPES).map(([id, t]) => ({ carrier: id, ...t, od_mm: cableNumbers(id)?.od, max_m: cableNumbers(id)?.max || null })),
    rules: { fill_limit: CABLING_RULES.fill_limit, voltage: CABLING_RULES.voltage, continuous: CABLING_RULES.continuous },
    raised_floor: view.raised_floor, trays: view.trays,
    ports: view.ports.filter(mine).map(p => ({ ...p, free: p.connections.length === 0 })),
    connections, waiting: view.waiting.filter(id => only === undefined || ids.has(id)),
    problems: only === undefined ? view.problems : view.problems.filter(p => ids.has(p.subject) || p.subject.startsWith(only + "/")),
    totals: view.totals };
}
/** One end named by an agent: a part (id or name) and a port (exact socket, the port's id for its first free socket, or
 *  its label); the port may be left out for planning. */
function namedEnd(v: SceneView, catalog: RoomCatalog, connections: Record<string, SceneConnection>, given: LayerArgs["from"], install?: "fixed" | "cord"): { part: string; port?: string } {
  const end = typeof given === "string" ? { part: given } : given!;
  const i = getAsset(v, catalog, end.part), r = releaseFor(catalog, i.release);
  if (end.port === undefined) return { part: i.id };
  if (!r.ports?.length) throw new RoomError("no_ports", i.label + " has no ports.", "Read layer.list for the assets with ports.");
  if (portOf(r, end.port)) return { part: i.id, port: end.port };
  const q = fold(end.port), port = r.ports.find(p => p.id === end.port) ?? r.ports.find(p => fold(p.label) === q) ?? (() => {
    const hits = r.ports!.filter(p => fold(p.label).includes(q) || fold(p.id).includes(q));
    if (hits.length > 1) throw new RoomError("ambiguous", "Several ports of " + i.label + " match " + end.port + ".", layerHint, hits.map(p => ({ port: p.id, label: p.label })));
    return hits[0];
  })();
  if (!port) throw new RoomError("unknown_port", i.label + " has no port " + end.port + ".", "Read layer.list {\"part\": \"" + i.id + "\"} for its ports.");
  const socket = socketsOf(port).find(s => freeFor(connections, i.id, s, port, install ?? (port.wiring === "fixed" ? "fixed" : "cord"))) ?? socketsOf(port)[0]!;
  return { part: i.id, port: socket };
}
/** A connection a command would store: both ports exist, join (one system, directions that meet), match the carrier and
 *  are free (`connections`: the scene's, with or without this one). */
function checkConnection(v: SceneView, catalog: RoomCatalog, connections: Record<string, SceneConnection>, id: string, c: SceneConnection) {
  const world = cablingWorld(v.assets, catalog), type = CABLE_TYPES[c.carrier]!;
  const end = (e: PortEnd) => {
    const i = v.byId.get(e.part);
    if (!i) throw new RoomError("unknown_part", id + ": no asset " + e.part + " in the scene.", layerHint);
    const p = portOf(world.release(i.id), e.port);
    if (!p) throw new RoomError("unknown_port", id + ": " + i.label + " has no port " + e.port + ".", "Read layer.list {\"part\": \"" + i.id + "\"} for its ports.");
    return { i, p: p.port };
  };
  const a = end(c.a), b = end(c.b);
  if (a.i.id === b.i.id) throw new RoomError("incompatible", id + " would join two ports of " + a.i.label + ".", "Join ports of two assets.");
  if (!compatible(a.p, b.p)) throw new RoomError("incompatible", id + ": " + a.p.class + " (" + a.p.dir + ") and " + b.p.class + " (" + b.p.dir + ") do not join.", "Join ports of one system whose directions meet (in to out, both to both).");
  if (type.system !== systemOf(a.p.class)) throw new RoomError("incompatible", id + ": a " + type.label + " carries " + type.system + ", not " + systemOf(a.p.class) + ".", "Choose a carrier for " + systemOf(a.p.class) + " from layer.list cableTypes.");
  const others = Object.fromEntries(Object.entries(connections).filter(([k]) => k !== id));
  for (const [e, x] of [[c.a, a], [c.b, b]] as const)
    if (!freeFor(others, e.part, e.port, x.p, type.install))
      throw new RoomError("port_in_use", id + ": " + x.i.label + " " + e.port + " already has " + (x.p.wiring === "both" ? "a" + (type.install === "fixed" ? "n installed cable" : " cord") : "a cable") + ".", "Free it with layer.set {\"connections\": {\"<id>\": null}}, or choose another socket.");
}
/** layer.connect and layer.set, written into the copy's cable ways, connections and the first room's raised floor directly;
 *  the caller records the change under the layer's key. Everything is checked before anything is written: `admit` sees the
 *  ids of the trays layer.set writes, after the cabling's own checks (and may refuse one). */
function layerEdit(draft: Draft, catalog: RoomCatalog, wire: RoomWire, admit: (trays: string[]) => void) {
  const a = structuredClone(wire.args ?? {}) as LayerArgs;
  layerName(a);
  const v = copyView(draft, catalog), now = cablingIn(draft.arranged);
  if (wire.id === "layer.set") {
    // the raised floor is the first room's only: another room's is refused, and with several rooms a change of it names the
    // first; trays and connections are the scene's
    if (a.raised_floor !== undefined || a.room !== undefined) {
      const first = v.rooms[0], r = roomNamed(v, a.room, "The raised floor is the first room's, " + first?.id + ": name it with room");
      if (r !== first) throw new RoomError("first_room_only", "Only the first room, " + first!.id + " (" + roomNameOf(first!, 0) + "), has a raised floor; " + r.id + " (" + roomNameOf(r, v.rooms.indexOf(r)) + ") has none.", "Change the raised floor with room: " + first!.id + ", or leave room out with one room.");
    }
    const given = { trays: Object.entries(a.trays ?? {}), connections: Object.entries(a.connections ?? {}) };
    for (const [id, t] of given.trays) if (t === null && !Object.hasOwn(now.trays, id)) throw new RoomError("unknown_tray", "The cabling has no tray " + id + ".", layerHint);
    for (const [id, c] of given.connections) if (c === null && !Object.hasOwn(now.connections, id)) throw new RoomError("unknown_connection", "The cabling has no connection " + id + ".", layerHint);
    // what layer.set leaves (built without writing: an id is only an id once checked); a label is one line of text
    const merged = <T,>(base: Record<string, T>, over: [string, T | null][]) => { const named = new Set(over.map(([k]) => k));
      return Object.fromEntries([...Object.entries(base).filter(([k]) => !named.has(k)), ...over.filter((e): e is [string, T] => e[1] !== null)]) as Record<string, T>; };
    const trays = merged(now.trays, given.trays.map(([id, t]) => [id, t && trayOf(t)]));
    const connections = merged(now.connections, given.connections), removed = given.trays.filter(([, t]) => t === null).map(([k]) => k);
    const unrouted = Object.entries(connections).filter(([, c]) => c.via?.some(t => removed.includes(t))).map(([k]) => k);
    if (unrouted.length) throw new RoomError("tray_in_use", "Connections " + unrouted.join(", ") + " name a removed tray in via.", "Change or remove their via first (layer.set connections).");
    const raised_floor = a.raised_floor === undefined ? now.raised_floor : a.raised_floor ?? undefined;
    const errors = cablingErrors({ ...(raised_floor && { raised_floor }), trays, connections });
    if (errors.length) throw new RoomError("invalid_cabling", errors.slice(0, 6).join("; ") + ".", "Read layer.list; trays are {way, points, section, carries, label?}, connections {a: {part, port}, b: {part, port}, carrier, via?}.");
    for (const [id, c] of given.connections) if (c !== null) checkConnection(v, catalog, connections, id, c);
    admit(given.trays.filter(([, t]) => t !== null).map(([k]) => k));
    // written into the tree: a tray kept in its place, a new one at the end of the root, a removed one gone
    const room = firstRoom(draft.arranged), parts = draft.arranged.parts;
    if (room) { const { raised_floor: _, ...set } = room.set ?? {}; room.set = { ...set, ...(raised_floor && { raised_floor }) }; }
    for (const [id] of given.trays) { if (Object.hasOwn(trays, id)) parts[id] = cableWay(trays[id]!); else delete parts[id]; }
    const stored = { ...draft.arranged.connections };
    for (const [id] of given.connections) { if (Object.hasOwn(connections, id)) stored[id] = linkOf(connections[id]!); else delete stored[id]; }
    if (Object.keys(stored).length) draft.arranged.connections = stored; else delete draft.arranged.connections;
    return { cabling: summary(copyView(draft, catalog), catalog) };
  }
  // layer.connect: one connection between two named ports, or every unconnected port of an asset (optionally only to `to`)
  if (a.from === undefined) throw invalid("Give from: an asset, or {part, port}.");
  if (a.via?.some(t => !now.trays[t])) throw new RoomError("unknown_tray", "The cabling has no tray " + a.via!.find(t => !now.trays[t]) + ".", layerHint);
  if (a.carrier !== undefined && !CABLE_TYPES[a.carrier]) throw new RoomError("unknown_cable_type", "No cable type " + a.carrier + ".", "Carriers (cable types): " + Object.keys(CABLE_TYPES).join(", ") + ".");
  const install = a.carrier ? CABLE_TYPES[a.carrier]!.install : undefined;
  const from = namedEnd(v, catalog, now.connections, a.from, install), to = a.to === undefined ? undefined : namedEnd(v, catalog, now.connections, a.to, install);
  let made: Record<string, SceneConnection>, skipped: { port: string; why: string }[] = [];
  if (from.port !== undefined && to?.port !== undefined) {
    const world = cablingWorld(v.assets, catalog), pa = portOf(world.release(from.part), from.port)!.port;
    const carrier = a.carrier ?? defaultCableFor(pa, world.release(from.part)!, world.release(to.part)!);
    const pb = portOf(world.release(to.part), to.port)!.port;
    // a is the source, b the consumer
    const [src, dst] = pa.dir === "in" || pb.dir === "out" ? [to as PortEnd, from as PortEnd] : [from as PortEnd, to as PortEnd];
    const c: SceneConnection = { a: src, b: dst, carrier, ...(a.via?.length ? { via: a.via } : {}) };
    const id = nextCableId(now.connections);
    checkConnection(v, catalog, now.connections, id, c);
    made = { [id]: c };
  } else {
    if (from.port !== undefined) throw invalid("With a port in from, name the port in to as well (or leave both ports out to plan).");
    const world = cablingWorld(v.assets, catalog);
    unplannable(world, from.part, to?.part);
    const plan = planConnections(v.assets, world, now.connections, from.part, to?.part);
    made = plan.connections; skipped = plan.skipped;
    for (const c of Object.values(made)) { if (a.carrier && CABLE_TYPES[a.carrier]!.system === CABLE_TYPES[c.carrier]!.system) c.carrier = a.carrier; if (a.via?.length && CABLE_TYPES[c.carrier]!.install === "fixed") c.via = a.via; }
  }
  if (Object.keys(made).length) draft.arranged.connections = { ...draft.arranged.connections, ...Object.fromEntries(Object.entries(made).map(([id, c]) => [id, linkOf(c)])) };
  const after = copyView(draft, catalog), view = cablingView(after, catalog);
  return { connected: view.connections.filter(c => Object.hasOwn(made, c.id)), skipped, problems: view.problems.filter(p => Object.hasOwn(made, p.subject)), cabling: summary(after, catalog) };
}
/** Refuses a plan that could connect nothing, with the reason (F6 of the step 5 rehearsal): an asset with no ports, or a
 *  `to` that is no cabling equipment (a plan joins an asset to floor boxes, boards and racks; two devices are joined port to
 *  port). For a device as `to`, it says which of its ports `from` has nothing for ("no video output"), and offers a pair
 *  that does join. */
function unplannable(world: CablingWorld, from: string, to: string | undefined) {
  const a = world.release(from), dirWord = (d: RoomPort["dir"]) => d === "in" ? "output" : d === "out" ? "input" : "port";
  if (!a?.ports?.length) throw new RoomError("no_ports", from + " has no ports to connect.", "Read layer.list for the assets with ports.");
  const b = to === undefined ? undefined : world.release(to);
  if (to === undefined || b?.layer) return;
  const mine = a.ports, theirs = b?.ports ?? [], pairs = mine.flatMap(p => theirs.filter(q => compatible(p, q)).map(q => ({ from: p, to: q })));
  const lacking = [...new Set(theirs.filter(q => !mine.some(p => compatible(p, q))).map(q => systemOf(q.class) + " " + dirWord(q.dir)))];
  const none = lacking.length ? from + " has no " + lacking.join(" or ") + " for " + to + ". " : "";
  if (!pairs.length) throw new RoomError("incompatible", none.trim() || to + " has no ports to connect.", "Read layer.list {\"part\": \"" + to + "\"} for what feeds its ports (displays take video from the equipment rack's outputs).");
  const e = pairs[0]!;
  throw new RoomError("not_equipment", none + to + " is no cabling equipment: an asset alone is connected to floor boxes, boards and racks; to join two devices, name a port at both ends.",
    "For example layer.connect {\"from\": {\"part\": \"" + from + "\", \"port\": \"" + e.from.id + "\"}, \"to\": {\"part\": \"" + to + "\", \"port\": \"" + e.to.id + "\"}}.");
}
/** A tray part of layer.set's tray: its label as one line (dropped when nothing is left of it). */
function trayOf(t: Omit<TrayPart, "kind">): TrayPart {
  const label = typeof t.label === "string" ? oneLine(t.label) : t.label;
  return { kind: "tray", way: t.way, ...(label !== undefined && label !== "" && { label }), points: t.points, section: t.section, carries: t.carries };
}
/** The default cable between two ports: installed when both assets are cabling equipment, else a cord. */
function defaultCableFor(p: RoomPort, a: RoomRelease, b: RoomRelease): string {
  const install = a.layer && b.layer && p.wiring !== "cord" ? "fixed" : "cord";
  const id = defaultCable(systemOf(p.class), install, p.class.split(".").slice(1).join("."));
  if (!id) throw new RoomError("unknown_cable_type", "No cable type for " + p.class + ".", "Cable types: " + Object.keys(CABLE_TYPES).join(", ") + ".");
  return id;
}
/** A short account of the cabling after an edit: counts, metres and the problems' codes. */
function summary(scene: SceneView, catalog: RoomCatalog) {
  const v = cablingView(scene, catalog);
  return { connections: v.connections.length, metres: Math.round(v.connections.reduce((s, c) => s + (c.length.order ?? c.length.total), 0) * 10) / 10,
    problems: v.problems.map(p => p.code + " " + p.subject) };
}

// ---- live screen content (content.*) ---------------------------------------------------------------------------

/** What the open viewers of one scene report, by their private stream token (server memory only, never stored).
 *  `name` is the token's public alias shown in content.list (the token itself is never shown). */
export type SeenStore = Map<string, { reports: Record<string, SeenReport>; at: number; name: string }>;
export interface ContentCtx { content: ContentContext; seen: SeenStore }
let defaultCtx: ContentCtx | undefined;
/** Without a context (tests, tools): the committed settings, a local installation, no viewers. */
const fallbackCtx = () => defaultCtx ??= { content: { apps: loadLiveApps(), mode: "local", self: "http://127.0.0.1" }, seen: new Map() };

const EDITS = new Set(["content.show", "content.move", "content.clear", "content.restart", "content.set", "simulation.start", "simulation.stop"]);
const plainObject = (x: unknown): x is Record<string, unknown> => !!x && typeof x === "object" && !Array.isArray(x);
const contentHint = "Read content.list for the apps, items, views, sources and offered screens.";
/** The scene's block as commands edit it: a malformed stored block counts as empty, malformed shows are dropped,
 *  sources of a kind this release does not know are kept as they are. */
function editable(scene: { content?: unknown }): SceneContent {
  const c: SceneContent = { sources: {}, shows: {} };
  if (!contentShapeOk(scene.content)) return c;
  const stored = structuredClone(scene.content!) as unknown as { sources: Record<string, unknown>; shows: Record<string, unknown> };
  for (const [id, s] of Object.entries(stored.sources)) if (plainObject(s)) c.sources[id] = s as unknown as ContentSource;
  for (const [part, screens] of Object.entries(stored.shows)) {
    if (!plainObject(screens)) continue;
    for (const [screen, show] of Object.entries(screens))
      if (plainObject(show) && typeof show.source === "string") (c.shows[part] ??= {})[screen] = show as unknown as Show;
  }
  return c;
}
const readable = (scene: { content?: unknown }): SceneContent => contentShapeOk(scene.content) ? editable(scene) : { sources: {}, shows: {} };
function allShows(c: SceneContent) {
  return Object.entries(c.shows).flatMap(([part, screens]) => Object.entries(screens).map(([screen, show]) => ({ part, screen, show })));
}
/** Removes the sources no show uses; returns their ids. */
function pruneSources(c: SceneContent) {
  const used = new Set(allShows(c).map(s => s.show.source));
  const removed = Object.keys(c.sources).filter(id => !used.has(id));
  for (const id of removed) delete c.sources[id];
  return removed;
}
/** Why a source of content cannot take an id, a part id of the scene: another part has it (ignoring case), it is the room's
 *  own, or a removed object's design decisions are kept under it; nothing when it can. */
function sourceClash(d: Draft, id: string): string | undefined {
  const k = id.toLowerCase(), other = [...tree(d.arranged.parts).parts.values()].find(x => !SOURCES.has(x.is ?? "") && x.id.toLowerCase() === k);
  if (other) return "the scene already has a part " + other.id;
  if (reserved(id)) return id + " is the room's own id";
  if (d.told.design && Object.hasOwn(d.told.design, id)) return "design decisions of a removed object " + id + " are kept";
}
/** A new source's id from a stem (an item's id, "page"): the stem, else the stem numbered from 2, kept to the source id's
 *  pattern and length; never one of the block's sources nor an id sourceClash refuses. */
function newSourceId(d: Draft, c: SceneContent, stem: string) {
  const base = LIVE_PATTERNS.source.test(stem) ? stem : ("source-" + stem).slice(0, 32);
  for (let n = 1; ; n++) {
    const id = n === 1 ? base : base.slice(0, 31 - String(n).length) + "-" + n;
    if (!c.sources[id] && !sourceClash(d, id)) return id;
  }
}
/** The block written into the command's copy (writeContent); what it holds afterwards, or nothing. */
function store(draft: Draft, c: SceneContent): SceneContent | undefined {
  for (const [part, screens] of Object.entries(c.shows)) if (!Object.keys(screens).length) delete c.shows[part];
  if (!contentShapeOk(c)) throw new RoomError("too_many", "The scene's content block would exceed " + LIVE.maxContentBytes + " bytes.", "Clear content you no longer need with content.clear.");
  for (const id of Object.keys(c.sources)) {
    const why = sourceClash(draft, id);
    if (why) throw new RoomError("duplicate_part", "A source cannot be named " + id + ": " + why + ".", "Name the source otherwise: a source is a part of the scene, and its id a part id.");
  }
  const kept = Object.keys(c.sources).length || Object.keys(c.shows).length ? c : undefined;
  writeContent(draft, kept);
  return kept;
}
/**
 * The run of a new source, or of a restart. An item worked out from a key draws one, or joins the session `join` names.
 * A started item (`starts`) has its session named by its app, and this server calls no app: the room's page starts it
 * there (viewer/src/app-start.ts), or an agent does, and `join` brings the name.
 */
function freshRun(app: LiveApp, item: LiveItem, join: string | undefined): RunRef {
  if (join === undefined) {
    if (!item.starts) return { key: newKey() };
    throw new RoomError("needs_session", item.label + " is started at " + app.label + ", which names its session; this server calls no app.",
      "In the viewer press Start new, which starts it there. As an agent, start the scenario " + item.id + " at " + app.origin + " as its own guide says, open its displays and make the role /" + SCREEN_ROLE + " that only sees, then send the session's name as join.");
  }
  if (!sessionOk(item, join)) throw invalid(item.starts
    ? "join is the session " + app.label + " named: four groups of four signs, as content.list gives it for another room's source."
    : "join is a session of the app: scene- and a lower-case v4 uuid (content.list gives a source's session).");
  return { session: join };
}
function itemOf(ctx: ContentCtx, s: ContentSource | undefined): { app: LiveApp; item: LiveItem } | null {
  if (!s || s.kind !== "app") return null;
  const app = ctx.content.apps.apps.find(a => a.id === s.app), item = app?.items.find(i => i.id === s.item);
  return app && item ? { app, item } : null;
}
/** The app session of an app source (what another room joins with), or null. */
const appSessionOf = (scene: { id: string }, s: ContentSource | undefined) => s?.kind === "app" ? sourceSession(scene.id, s.run) : null;
/** The app-side run id of a source (§3.6), or null (a page, or an item this installation no longer offers). */
function runIdOf(scene: { id: string }, ctx: ContentCtx, s: ContentSource | undefined) {
  const found = itemOf(ctx, s), name = appSessionOf(scene, s);
  return found && name ? appRunId(found.item, name) : null;
}
const surfacesOf = (catalog: RoomCatalog, i: AssetPlace): SurfaceInfo[] => catalog.surfaces?.(i) ?? [];
const screenMembers = (r: RoomRelease) => r.members.filter(m => m.id.startsWith("S_"));
/** A screen of one placed asset: its S_ members only (exact id, else a unique label or id match). */
function screenOf(i: AssetPlace, r: RoomRelease, name: string) {
  const items = screenMembers(r).map(m => ({ id: m.id, label: m.label.replace(/\s*:\s*lit area$/i, "") }));
  const exact = items.find(m => m.id === name);
  if (exact) return exact.id;
  const q = fold(name), hits = items.filter(m => fold(m.label) === q);
  const near = hits.length ? hits : items.filter(m => fold(m.label).includes(q) || fold(m.id).includes(q));
  if (near.length === 1) return near[0].id;
  if (near.length > 1) throw new RoomError("ambiguous", "Several screens of " + i.label + " match " + name + ".", "Choose the exact S_ id from content.list.", near);
  throw new RoomError("unknown_screen", "No screen of " + i.label + " matches " + name + ".", items.length ? "Read content.list {\"part\": \"" + i.id + "\"} for its screens." : i.label + " has no screens.");
}
function notOffered(i: AssetPlace, screen: string, why: string) {
  return new RoomError("not_offered", screen + " on " + i.label + " cannot show content: " + why + ".", "Choose a screen that faces the operator; content.list says which screens are offered.");
}
/** A named screen that can show content, or a refusal with its reason. */
function offeredScreen(scene: SceneView, catalog: RoomCatalog, ref: { part: string; screen: string }) {
  const i = getAsset(scene, catalog, ref.part), r = releaseFor(catalog, i.release), screen = screenOf(i, r, ref.screen);
  const surface = surfacesOf(catalog, i).find(s => s.screen === screen);
  const why = surface ? screenWhy(surface) : "not a screen with its own geometry";
  if (why) throw notOffered(i, screen, why);
  return { asset: i, screen };
}
/** Shows on an S_ member the part's model does not have: after a swap to a release without that screen. */
function waitingShows(scene: SceneView, catalog: RoomCatalog, c: SceneContent) {
  return allShows(c).filter(({ part, screen }) => {
    const i = scene.assets.find(x => x.id === part), r = i && catalog.releases.find(x => x.id === i.release);
    return !r || !screenMembers(r).some(m => m.id === screen);
  }).map(({ part, screen, show }) => ({ part, screen, source: show.source }));
}
const round = (n: number) => Math.round(n * 1000) / 1000;

function contentList(scene: SceneView, catalog: RoomCatalog, ctx: ContentCtx, part?: string) {
  const c = readable(scene), now = Date.now();
  let items = scene.assets, only: string | undefined;
  if (part !== undefined) { const i = getAsset(scene, catalog, part); items = [i]; only = i.id; }
  const fresh = [...ctx.seen.values()].filter(v => now - v.at < LIVE.seenTtlMs);
  const uses = (id: string) => allShows(c).filter(s => s.show.source === id).length;
  const screens = items.flatMap(i => surfacesOf(catalog, i).map(s => {
    const why = screenWhy(s), show = c.shows[i.id]?.[s.screen], key = i.id + "/" + s.screen;
    return { part: i.id, screen: s.screen, label: s.label, size: s.size.map(round), flat: s.flat,
      facing: s.facing[2] > LIVE.facingUpLimit ? "up" : "operator", offered: !why, ...(why ? { why } : {}),
      shows: show ? { source: show.source, ...(show.view !== undefined ? { view: show.view } : {}) } : null,
      seen: fresh.filter(v => v.reports[key]).map(v => ({ viewer: v.name, ...v.reports[key], at: new Date(v.at).toISOString().replace(/\.\d{3}Z$/, "Z") })) };
  }));
  const sources = Object.entries(c.sources).map(([id, s]) => {
    const n = uses(id);
    if (s.kind === "app") return { id, kind: s.kind, app: s.app, item: s.item, label: s.label, run: runIdOf(scene, ctx, s), session: appSessionOf(scene, s), screens: n };
    if (s.kind === "page") return { id, kind: s.kind, url: s.url, label: s.label, screens: n };
    return { id, kind: String((s as { kind?: unknown }).kind), label: String((s as { label?: unknown }).label ?? id), screens: n };
  });
  const waiting = waitingShows(scene, catalog, c).filter(w => only === undefined || w.part === only);
  const { apps, publicSites, trustedSites = [] } = ctx.content.apps;
  return { version: scene.version, mode: ctx.content.mode, viewers: ctx.seen.size,
    apps: apps.map(({ id, label, origin, items, lettingIn, messages }) => ({ id, label, origin, items, ...(lettingIn && messages ? { lettingIn, messages } : {}) })), publicSites, trustedSites, sources, screens, waiting };
}

type ContentArgs = { part?: string; screen?: string; item?: string; app?: string; url?: string; source?: string; view?: string; join?: string;
  from: { part: string; screen: string }; to: { part: string; screen: string }; content: unknown };

/** The content edits, on the command's copy and its view. Returns the reply; the command is recorded under key "content". */
function contentEdit(draft: Draft, v: SceneView, catalog: RoomCatalog, wire: RoomWire, ctx: ContentCtx): unknown {
  const a = (wire.args ?? {}) as ContentArgs, c = editable(v), scene = draft.arranged;
  const unknownSource = (id: string) => new RoomError("unknown_source", "The scene has no content source " + id + ".", contentHint);
  switch (wire.id) {
    case "content.show": {
      if ([a.item, a.url, a.source].filter(v => v !== undefined).length !== 1) throw invalid("Give one of item, url or source.");
      if (a.view !== undefined && a.screen === undefined) throw invalid("A view goes with a screen; without screen an item's views are distributed over the asset's screens.");
      const i = getAsset(v, catalog, a.part!), screens = surfacesOf(catalog, i);
      const target = a.screen !== undefined ? offeredScreen(v, catalog, { part: i.id, screen: a.screen }).screen : undefined;
      if (!orderScreens(screens).length)
        throw new RoomError("no_screens", i.label + " has no screen that can show content (only screens facing the operator can).", "Choose another asset; content.list lists the offered screens.");
      let id: string;
      if (a.item !== undefined) {
        const apps = ctx.content.apps.apps.filter(x => a.app === undefined || x.id === a.app);
        if (a.app !== undefined && !apps.length) throw new RoomError("unknown_app", "This installation has no app " + a.app + ".", contentHint);
        const found = apps.flatMap(app => app.items.filter(it => it.id === a.item).map(item => ({ app, item })));
        if (found.length > 1) throw new RoomError("ambiguous", "Several apps offer the item " + a.item + ".", "Name the app.", found.map(f => ({ app: f.app.id, item: f.item.id, label: f.item.label })));
        if (!found.length) throw new RoomError("unknown_item", "No app of this installation offers the item " + a.item + ".", contentHint,
          ctx.content.apps.apps.flatMap(app => app.items.map(it => ({ app: app.id, item: it.id, label: it.label }))));
        const { app, item } = found[0];
        id = Object.keys(c.sources).find(k => { const s = c.sources[k]; return s.kind === "app" && s.app === app.id && s.item === item.id; }) ?? "";
        if (!id) {
          id = newSourceId(draft, c, item.id);
          c.sources[id] = { kind: "app", app: app.id, item: item.id, label: item.label, run: freshRun(app, item, a.join) };
        } else if (a.join !== undefined) throw invalid("join starts a source; " + item.label + " already runs in this scene (content.restart gives it another session).");
      } else if (a.url !== undefined) {
        const { mode, self, apps } = ctx.content;
        const checked = frameAddress(embeddable(a.url), { mode, self, apps: apps.apps, publicSites: apps.publicSites, typed: false });
        if (!checked.ok) throw new RoomError("address_refused", "The address is refused: " + checked.why + ".", mode === "public"
          ? "On the public site only these sites are allowed: " + apps.publicSites.join(", ") + " (YouTube and Vimeo links become their players)."
          : "Use a complete https address (YouTube and Vimeo links become their players).");
        id = Object.keys(c.sources).find(k => { const s = c.sources[k]; return s.kind === "page" && s.url === checked.href; }) ?? "";
        if (!id) {
          id = newSourceId(draft, c, "page");
          c.sources[id] = { kind: "page", url: checked.href, label: new URL(checked.href).hostname };
        }
      } else {
        id = a.source!;
        if (!c.sources[id]) throw unknownSource(id);
      }
      const source = c.sources[id];
      const assigned: { part: string; screen: string; view?: string; previous: Show | null }[] = [];
      const skipped: { part: string; screen: string; why: string }[] = [];
      let unplaced: string[] = [];
      const put = (screen: string, view?: string) => {
        const shows = c.shows[i.id] ??= {}, previous = shows[screen] ?? null;
        shows[screen] = { source: id, ...(view !== undefined ? { view } : {}) };
        assigned.push({ part: i.id, screen, ...(view !== undefined ? { view } : {}), previous });
      };
      if (source.kind === "app") {
        const found = itemOf(ctx, source);
        if (!found) throw new RoomError("unknown_item", "This installation no longer offers " + source.app + " › " + source.item + ".", "Clear the source with content.clear, or show another item.");
        const views = pagedViews(found.item).map(v => v.id), shownBy = allShows(c).filter(s => s.show.source === id);
        if (target !== undefined) {
          if (a.view !== undefined && !views.includes(a.view))
            throw new RoomError("unknown_view", found.item.label + " has no view " + a.view + (found.item.views.some(x => x.id === a.view) ? " with a page at " + found.app.label : "") + ".", "Choose one of its views.", pagedViews(found.item));
          const elsewhere = new Set(shownBy.filter(s => !(s.part === i.id && s.screen === target)).map(s => s.show.view));
          put(target, a.view ?? views.find(v => !elsewhere.has(v)) ?? views[0]);
        } else {
          const plan = distribute(screens, views, shownBy.filter(s => s.part !== i.id).map(s => s.show.view!), leastHighOf(found.item));
          for (const p of plan.assigned) put(p.screen, p.view);
          skipped.push(...plan.skipped.map(s => ({ part: i.id, ...s })));
          unplaced = plan.unplaced;
        }
      } else if (source.kind === "page") {
        if (a.view !== undefined) throw invalid("A web page takes no view.");
        // a page without a named screen goes to the largest flat screen (most pages send no pictures, which a curved
        // screen needs), else the largest
        const order = orderScreens(screens);
        put(target ?? (order.find(s => s.flat) ?? order[0]).screen);
      } else throw new RoomError("unsupported_source", "The source " + id + " is of a kind this installation cannot show.", "Clear it with content.clear, or replace the block with content.set.");
      pruneSources(c); store(draft, c);
      const run = runIdOf(scene, ctx, source);
      return { source: id, ...(run ? { run } : {}), assigned, skipped, unplaced };
    }
    case "content.move": {
      const from = offeredScreen(v, catalog, a.from), to = offeredScreen(v, catalog, a.to);
      if (from.asset.id === to.asset.id && from.screen === to.screen) throw invalid("from and to are the same screen.");
      const x = c.shows[from.asset.id]?.[from.screen], y = c.shows[to.asset.id]?.[to.screen];
      if (!x && !y) throw new RoomError("nothing_to_move", "Neither screen shows any content.", contentHint);
      const set = (where: typeof from, show: Show | undefined) => {
        const shows = c.shows[where.asset.id] ??= {};
        if (show) shows[where.screen] = show; else delete shows[where.screen];
      };
      set(to, x); set(from, y); store(draft, c);
      return { from: { part: from.asset.id, screen: from.screen, shows: y ?? null }, to: { part: to.asset.id, screen: to.screen, shows: x ?? null } };
    }
    case "content.clear": {
      if (a.part === undefined && a.source === undefined) throw invalid(a.screen === undefined ? "Give part (and screen), or source." : "A screen needs its part.");
      let part: string | undefined, screen: string | undefined;
      if (a.part !== undefined) {
        const gone = c.shows[a.part] && !v.assets.some(i => i.id === a.part);
        const i = gone ? undefined : getAsset(v, catalog, a.part);
        part = i?.id ?? a.part;
        if (a.screen !== undefined) {
          screen = i ? screenOf(i, releaseFor(catalog, i.release), a.screen) : a.screen;
          if (!i && !c.shows[part]?.[screen]) throw new RoomError("unknown_screen", a.part + " has no waiting show on " + a.screen + ".", contentHint);
        }
      }
      if (a.source !== undefined && !c.sources[a.source]) throw unknownSource(a.source);
      const cleared = allShows(c).filter(s => (part === undefined || s.part === part) && (screen === undefined || s.screen === screen) &&
        (a.source === undefined || s.show.source === a.source)).map(({ part, screen }) => ({ part, screen }));
      for (const s of cleared) delete c.shows[s.part][s.screen];
      const removedSources = pruneSources(c); store(draft, c);
      return { cleared, removedSources };
    }
    case "content.restart": {
      const s = c.sources[a.source!];
      if (!s) throw unknownSource(a.source!);
      if (s.kind !== "app") throw invalid("Only an app source has a run to restart; " + a.source + " is a " + String(s.kind) + ".");
      const previous = runIdOf(scene, ctx, s), found = itemOf(ctx, s);
      if (found?.item.starts || a.join !== undefined) {
        if (!found) throw new RoomError("unknown_item", "This installation no longer offers " + s.app + " › " + s.item + ".", "Clear the source with content.clear, or show another item.");
        const run = freshRun(found.app, found.item, a.join);
        if ("session" in run && run.session === (s.run as { session?: string } | undefined)?.session) throw invalid("join is the session " + a.source + " already shows; a restart needs a fresh one.");
        s.run = run;
      } else {
        let key = newKey();
        while (key === (s.run as { key?: string } | undefined)?.key) key = newKey();
        s.run = { key };
      }
      store(draft, c);
      return { source: a.source, run: runIdOf(scene, ctx, s), previous };
    }
    case "content.set": {
      let next: SceneContent;
      try { next = validateContent(a.content, ctx.content); }
      catch (e) { if (e instanceof Refusal) throw new RoomError(e.code, e.message, e.hint); throw e; }
      for (const { part, screen } of allShows(next)) {
        const i = v.assets.find(x => x.id === part), surface = i && surfacesOf(catalog, i).find(s => s.screen === screen);
        // what a screen shows is its asset's setting: a screen of an asset the scene does not hold shows nothing anywhere
        if (!i) throw new RoomError("unknown_part", "The scene has no asset " + part + " to show " + screen + " on.", contentHint);
        const why = surface && screenWhy(surface);
        if (why) throw notOffered(i, screen, why);
      }
      return { content: store(draft, next) ?? null, waiting: waitingShows(v, catalog, next) };
    }
    case "simulation.start": return simulationStart(draft, v, catalog, c, a, ctx);
    case "simulation.stop": {
      // an app that is offered no more can still be stopped where a scene holds it
      if (a.app !== undefined && !ctx.content.apps.apps.some(x => x.id === a.app) && !Object.values(c.sources).some(s => s.kind === "app" && s.app === a.app)) throw new RoomError("unknown_app", "This installation has no app " + a.app + ".", contentHint);
      const stopped = Object.keys(c.sources).filter(id => { const s = c.sources[id]; return s.kind === "app" && (a.app === undefined || s.app === a.app); });
      if (!stopped.length) throw new RoomError("nothing_to_stop", a.app === undefined ? "The scene runs no simulation." : "The scene runs no simulation of " + a.app + ".", contentHint);
      const cleared = allShows(c).filter(s => stopped.includes(s.show.source)).map(({ part, screen }) => ({ part, screen }));
      for (const s of cleared) delete c.shows[s.part][s.screen];
      for (const id of stopped) delete c.sources[id];
      store(draft, c);
      return { stopped, cleared };
    }
  }
  throw invalid("Unsupported content command");
}

/**
 * simulation.start: one item of an app on the scene's screens, as one source (a fresh run, or the named run joined),
 * replacing the app's earlier sources. Each offered screen that showed a view of this app keeps that view when the item
 * has it; otherwise it takes the simulation layout's view for that screen (live-apps.json `demo`), when the item has it;
 * the views still unplaced then go over the remaining free screens, asset by asset, as content.show distributes them.
 * Screens beyond the item's views keep their built-in pictures. Web pages, other apps' views and screens the layout
 * names for another app are left as they are.
 */
function simulationStart(draft: Draft, v: SceneView, catalog: RoomCatalog, c: SceneContent, a: ContentArgs, ctx: ContentCtx) {
  const app = ctx.content.apps.apps.find(x => x.id === a.app);
  if (!app) throw new RoomError("unknown_app", "This installation has no app " + a.app + ".", contentHint);
  const item = app.items.find(i => i.id === a.item);
  if (!item) throw new RoomError("unknown_item", app.label + " offers no item " + a.item + ".", contentHint, app.items.map(i => ({ item: i.id, label: i.label })));
  const run = freshRun(app, item, a.join);
  // the app's earlier sources go; the views their screens showed are remembered
  const earlier = new Set(Object.keys(c.sources).filter(id => { const s = c.sources[id]; return s.kind === "app" && s.app === app.id; }));
  const before = new Map<string, string>();
  for (const { part, screen, show } of allShows(c)) if (earlier.has(show.source)) {
    if (show.view) before.set(part + "/" + screen, show.view);
    delete c.shows[part][screen];
  }
  for (const id of earlier) delete c.sources[id];
  const id = newSourceId(draft, c, item.id);
  c.sources[id] = { kind: "app", app: app.id, item: item.id, label: item.label, run };
  const views = pagedViews(item).map(v => v.id), has = (v: string | undefined): v is string => v !== undefined && views.includes(v);
  const layout = new Map<string, { app: string; view: string }>((ctx.content.apps.demo ?? []).map(e => [e.part + "/" + e.screen, e]));
  const assigned: { part: string; screen: string; view: string }[] = [], used = new Set<string>(), free = new Map<string, SurfaceInfo[]>();
  const put = (part: string, screen: string, view: string) => {
    (c.shows[part] ??= {})[screen] = { source: id, view }; assigned.push({ part, screen, view }); used.add(view);
  };
  // first the views the screens showed, then the layout's (which may show a view twice, as a desk and the wall), then the rest spread asset by asset
  const screens = v.assets.flatMap(i => orderScreens(surfacesOf(catalog, i)).map(s => ({ i, s, k: i.id + "/" + s.screen })))
    .filter(x => !screenWhy(x.s) && !c.shows[x.i.id]?.[x.s.screen]);         // offered, and not a page nor another app's view
  for (const { i, s, k } of screens) { const was = before.get(k); if (has(was)) put(i.id, s.screen, was); }
  for (const { i, s, k } of screens) {
    if (c.shows[i.id]?.[s.screen]) continue;
    const was = before.get(k), planned = layout.get(k);
    if (planned?.app === app.id && has(planned.view)) put(i.id, s.screen, planned.view);
    else if (was !== undefined || !planned || planned.app === app.id) (free.get(i.id) ?? free.set(i.id, []).get(i.id)!).push(s);
  }
  for (const [part, screens] of free) for (const p of distribute(screens, views, used, leastHighOf(item)).assigned) put(part, p.screen, p.view);
  store(draft, c);
  const cleared = [...before.keys()].filter(k => !assigned.some(x => x.part + "/" + x.screen === k)).map(k => { const [part, screen] = k.split("/"); return { part: part!, screen: screen! }; });
  return { source: id, run: runIdOf(draft.arranged, ctx, c.sources[id]), session: appSessionOf(draft.arranged, c.sources[id]), assigned, cleared };
}

type Args = {
  allowAssumed?: boolean; part: string; member: string; x?: number; y?: number; z?: number; yaw?: number; label?: string; release: string;
  values:Record<string,JointValue|null>; pose?: Record<string, JointValue>; value: JointValue | null; aims?: AimPatch;
  person?: string; seat?: string; stand?: { x?: number; y?: number; heading?: number }; door?: string;
  version?: number; from: RoomRef; to: RoomRef; query?: string;
};

// ---- parts of the tree (parts.*, workstation.add; DESIGN-v6 sections 1 and 7) --------------------------------------------
const partKey = (id: string) => "part/" + id;
/** Which floor a part added without a place is looked for on, in words: a free place is looked for in the first room only. */
const freeFloor = (scene: Pick<SceneView, "rooms">) => !scene.rooms.length ? "The scene has no room, so no free place" : scene.rooms.length > 1 ? "The first room has no free place" : "The room has no free place";
const labelOf = (t: OpenThing, id: string) => t.label ?? id;
/** A thing named by an agent: its exact id, else a workstation by its label, else a person by its label, else an asset as
 *  getAsset finds it. */
function partNamed(scene: { parts: Draft["arranged"]["parts"] }, v: SceneView, catalog: RoomCatalog, name: string) {
  const exact = spotOf(scene, name);
  if (exact) return exact;
  const q = fold(name), stations = [...tree(scene.parts).parts.values()].filter(x => x.is === "workstation" && (fold(x.label ?? "") === q || fold(x.id) === q));
  if (stations.length === 1) return spotOf(scene, stations[0]!.id)!;
  const person = v.people.filter(p => fold(p.label) === q);
  if (person.length === 1) return spotOf(scene, person[0]!.id)!;
  return spotOf(scene, getAsset(v, catalog, name).id)!;
}
/** The assets a workstation holds, for a refusal that names them. */
const assetsOf = (t: OpenThing) => held(t).filter(h => isAsset(h.thing)).map(h => h.id);
function notWorkstation(t: OpenThing, id: string, what: string) {
  if (t.is === "workstation") throw new RoomError("workstation", labelOf(t, id) + " is a workstation: " + what + " one of its assets (" + assetsOf(t).join(", ") + ").", "Name the desk or the seat by its id.");
}
/** parts.* edits assets, workstations and the sources of what screens show (the content commands are names for the latter);
 *  the rooms, their walls and openings, trays and people have their own commands. */
function onlyParts(t: OpenThing, id: string, command: string) {
  if (t.is === "person") throw new RoomError("person", id + " is a person: " + (command === "parts.remove" ? "remove a person with person.remove" : "move a person with person.set (seat or stand)") + ".", "person.remove {\"person\": \"" + id + "\"} or person.set.");
  if (t.is === "cable-way") throw new RoomError("tray", id + " is a cable tray: trays are written with layer.set.", "layer.set {\"paths\": {\"" + id + "\": …}}.");
  if (t.is === "room" || t.is === "wall" || t.is === "door" || t.is === "window") throw new RoomError("room", id + " is part of the room: change it with room.set.", "room.set {width, depth, height, outline, walls, openings}.");
}
/** The build a use of a release takes: the release's build of today (catalogBuilds), whatever build `given` names. `given`:
 *  a build pin or a release id ("desk", "wall-display@3"). */
function useOf(catalog: RoomCatalog, given: string): { build: RoomRelease; release: string } {
  const release = releaseOf(given) || given, b = catalogBuilds(catalog.releases)(release), r = catalog.releases.find(x => x.id === b);
  if (!r) throw new RoomError("missing_release", "Exact release is not installed: " + given, "Read the installed releases with discover. Supply a pin, or a release id such as desk or desk@2 (the first edition is unsaid).");
  return { build: r, release };
}
/** Who looks at or reaches for one of these things, and with what: it goes with the thing, and the default is theirs again. */
function aimedAt(d: Draft, ids: ReadonlySet<string>): { person: string; aim: string }[] {
  const at = (t: unknown) => plain(t) && [AIM_TARGETS.ref, AIM_TARGETS.person].some(s => ids.has(t[s.fields[0]] as string));
  return [...tree(d.arranged.parts).parts.values()].flatMap(({ id, is, part, parent }) => { const aims = is === "person" ? ownAims(part, parent) : undefined; return !ids.has(id) && plain(aims)
    ? [...(at(aims.look) ? ["look"] : []), ...AIM_LIMBS.filter(l => plain(aims[l]) && at((aims[l] as { target?: unknown }).target)).map(l => l.replace("_", " "))].map(aim => ({ person: id, aim })) : []; });
}
/** An unused id from a stem: the stem and its suffix, else with a number (from `from`), the stem cut so that the whole keeps
 *  to the id rule's length (the suffix kept, REVIEW-D-2 m-f); never one of the scene's ids (ignoring case), one of `also`
 *  (ids being made in the same edit), a reserved one, one that came or went in the history (`seen`), or one
 *  whose removed object's design decisions are kept. */
function freeId(d: Draft, seen: ReadonlySet<string>, stem: string, o: { numbered?: boolean; from?: number; suffix?: string; also?: string[] } = {}) {
  const taken = foldedIds(d.arranged), suffix = o.suffix ?? "", also = new Set((o.also ?? []).map(x => x.toLowerCase())), design = d.told.design;
  const base = PART_ID.test((stem + suffix).slice(0, PART_ID_MAX)) ? stem : "part";
  const fit = (n: string) => base.slice(0, PART_ID_MAX - suffix.length - n.length) + suffix + n;
  const free = (id: string) => { const k = id.toLowerCase(); return !taken.has(k) && !also.has(k) && !seen.has(k) && !reserved(id) && !(design && Object.hasOwn(design, id)); };
  if (!o.numbered && free(fit(""))) return fit("");
  for (let n = o.from ?? 1; ; n++) if (free(fit("-" + n))) return fit("-" + n);
}
/** A new part's id as given: the one rule for ids, unused in the scene ignoring case, not reserved,
 *  not a removed object's kept design decisions. */
function newId(d: Draft, id: string) {
  if (!PART_ID.test(id) || reserved(id)) throw invalid(id + ": a part's id is a letter, then letters, digits, hyphens or underscores, at most " + PART_ID_MAX + " in all (not room or wall-<n>).");
  if (foldedIds(d.arranged).has(id.toLowerCase())) throw new RoomError("duplicate_part", "The scene already has a part " + id + " (ids are unique ignoring case).", "Choose an unused id or omit it.");
  // a removed object's design decisions are kept for its Undo: a new object never takes them over
  if (d.told.design && Object.hasOwn(d.told.design, id)) throw new RoomError("duplicate_part", "Design decisions of a removed object " + id + " are kept.", "Choose another id, or discard them with design.set {\"object\": \"" + id + "\", \"to\": \"open\"}.");
  return id;
}
/** What waits for a thing that has gone, or for a port or a view it does not offer (a cable, a tray's name, a picture): no fault
 *  of the scene; the cabling and the screens say so (REVIEW-D-2). */
const WAITING = new Set(["no-part", "no-port", "bad-socket", "no-view"]);
/** What is wrong with each room's shape (shapeProblems), judged on its walls and openings as the reader gives them: a door in
 *  a wall it shares counts as its own. With several rooms each problem names its room. */
function roomProblems(rooms: readonly RoomView[]): string[] {
  return rooms.flatMap((r, k) => shapeProblems(r.room, { walls: r.walls, openings: r.openings, outer: [] }).map(p => rooms.length > 1 ? roomNameOf(r, k) + ": " + p : p));
}
/** A room's name in words: its label, else "Room" for the first and "Room 2" … for the others (as the page names them). */
const roomNameOf = (r: Pick<RoomView, "label">, k: number) => r.label ?? (k === 0 ? "Room" : "Room " + (k + 1));
/** The history key of a room's edits: "room" for the first room's id, room/<id> for another's. */
const roomKey = (id: string) => id === ROOM ? ROOM : ROOM + "/" + id;
/** The scene's tree after an edit, against the form's rules, what the library of today offers (the package's faults) and
 *  every room's shape (m-c: every edit, room.set included). */
function checkTree(d: Draft, catalog: RoomCatalog) {
  const w = writtenOf(d), form = formProblems(w.arranged), problems = form.length ? form
    : [...new Set([...faults(w.arranged, answers(catalog)).filter(f => !WAITING.has(f.code)).map(f => f.text), ...roomProblems(viewScene(w.arranged, w.told, catalogBuilds(catalog.releases)).rooms)])];
  if (problems.length) throw new RoomError("invalid_scene", "The scene would break its rules: " + problems.slice(0, 3).join("; ") + ".", "Read state; change the edit so that the scene stays well formed.");
}

/** A candidate record is isolated from its source. The store publishes it only after a successful commit. */
export function roomCommand(record: RoomRecord, catalog: RoomCatalog, wire: RoomWire, liveConnections = 0, ctx: ContentCtx = fallbackCtx()) {
  const spec = roomCommands.find(s => s.id === wire.id);
  if (!spec) throw new RoomError("unknown_command", "Unknown room command " + String(wire.id) + ".", "Use discover to list room commands.");
  const args = wire.args === undefined ? {} : wire.args;
  const unruled = wire.id === "room.set" ? nullWithoutRule(args) : null;
  if (unruled) throw invalid(unruled);
  // a whole record is checked whole, by wholeFaults: the schema only says it is one
  const err = wire.id === "scene.write" ? (plainObject(args) && Object.keys(args).length === 1 && plainObject(args.record) ? null : "args is {record: {arranged, told}}") : check(spec.inputSchema, args);
  if (err) throw invalid(err);
  const a = args as Args, scene = sceneView(record, catalog);
  const reply = (result: unknown, next = record) => ({ record: next, result, recorded: next === record ? null : next.told.version, live: false });
  switch (wire.id) {
    // the scene as stored, in the form (arranged and told, as the Read GET /api/scenes/<id> gives it), and where its assets and people are in
    // the room (DESIGN-v6 section 6): a flat list for agents
    case "state": return reply({ arranged: record.arranged, told: record.told, rooms: roomList(scene), problems: scene.problems, placed: placedOf(scene), undoable: undoable(record).map(e => e.version) });
    case "history.list": {
      const by = clearedBy(record);
      return reply({entries:record.history.slice().reverse().map(({version,command,key,undoes,at,release})=>({version,command,key,undoes,at,release})), ...(by && { cleared: { version: by.version, ...by.cleared } })});
    }
    case "discover": return reply({ ...discover(scene, catalog, a), liveConnections });
    case "content.list": return reply(contentList(scene, catalog, ctx, a.part));
    case "layer.list": return reply(layerList(scene, catalog, wire.args as LayerArgs));
    case "design.list": return reply(designList(scene, catalog, a.part));
    case "measure.distance": return reply(distance(located(scene, catalog, a.from), located(scene, catalog, a.to)));

    case "measure.clearance": {
      // to the named door; without one, to every door of every room, the nearest door's result first (DESIGN-v6 section 5): a
      // door between two rooms once, as the room that draws its wall has it; doors and assets alike in the scene's metres
      const several = scene.rooms.length > 1, doors = scene.rooms.flatMap((r, k) => r.floor.openings.filter(o => o.kind === "door" && r.own.includes(o.wall.id)).map(door => ({ door, r, k })));
      const named = a.door === undefined ? doors : doors.filter(o => o.door.id === a.door);
      if (!named.length) throw new RoomError("unknown_door", (several ? "The scene has no door " : "The room has no door ") + a.door + "; its doors are " + (doors.map(o => o.door.id).join(", ") || "none") + ".", "Name a door by its id, or leave door out.");
      const s = partNamed(record.arranged, scene, catalog, a.part);
      notWorkstation(s.thing, s.id, "measure");
      onlyParts(s.thing, s.id, wire.id);
      const asset = getAsset(scene, catalog, s.id), each = named.map(({ door, r, k }) => ({ door: door.id, name: openingLabel(door), wall: wallWords(door.wall, r.floor.walls), ...(several && { room: roomNameOf(r, k) }), ...doorClearance(door, scene.assets, asset, catalog.releases) }));
      const nearest = each.reduce((best, c) => c.metres < best.metres ? c : best);
      return reply(a.door === undefined ? { ...nearest, doors: each } : nearest);
    }
    case "person.options": {
      // for a person (its package), for a station's seat, or for the library's first station with people
      const who = a.person !== undefined ? getPerson(scene, catalog, a.person) : undefined;
      const seat = a.seat !== undefined ? getAsset(scene, catalog, a.seat) : undefined;
      const chair = seat && !releaseFor(catalog, seat.release).people;                       // a plain chair: the packages come from a station release
      if (chair && !releaseFor(catalog, seat.release).seat) throw invalid(seat.label + " has no seat for a person: choose a station, or a chair a person can be seated in.");
      const release = who ? personRelease(scene, who) : seat && !chair ? seat.release : (seat && seatedAt(scene, seat.id)?.sit?.release) ?? peopleRelease(scene, catalog);
      if (!catalog.operatorOptions || !release || !catalog.releases.find(r => r.id === release)?.people) throw invalid("Choose a person, or a station with an installed operator package.");
      const prior = who?.state ?? (seat && seatedAt(scene, seat.id)?.state) ?? catalog.defaultPerson?.({ release });
      if (!prior) throw invalid("The station has no supported operator.");
      const options = wire.args as Pick<OperatorPatch,"sex">, out = catalog.operatorOptions({ release }, { ...prior, sex: options.sex ?? prior.sex });
      return reply(who?.stand ? { ...out, postures: [STANDING] } : who?.sit || (!who && chair) ? { ...out, postures: [SEATED] } : out);
    }
    case "person.report": {
      const { person: names, what = "all", numbers = false } = args as { person?: string | string[]; what?: string; numbers?: boolean };
      const who = names === undefined ? scene.people : [...new Set([names].flat().map(name => getPerson(scene, catalog, name)))];
      if (!who.length) throw new RoomError("no_person", "No person in this scene.", "Add a person with person.add.");
      const people = who.map(p => personReport(scene, catalog, p, what, numbers)), kinds = new Set(people.map(p => "as" in p.where ? p.where.as : "standing"));
      return reply({ people, measured_from: Object.fromEntries(Object.entries(MEASURED_FROM).filter(([kind]) => kinds.has(kind))), computed_by: REPORT_BY });
    }
    case "person.measure": {
      const who = a.person !== undefined ? getPerson(scene, catalog, a.person) : scene.people.length === 1 ? scene.people[0] : undefined;
      if (!who) throw new RoomError(scene.people.length ? "ambiguous" : "no_person", scene.people.length ? "Name the person to measure." : "No person in this scene.",
        scene.people.length ? "Give person: one of the ids in scene.people." : "Add a person with person.add.", scene.people.map(p => ({ id: p.id, label: p.label })));
      const eye = personEye(scene, catalog, who);
      const from = { part: who.seat ?? who.id, member: "eye", person: who.id, point: eye };
      return reply(distance(from as Located, located(scene, catalog, a.to)));
    }
  }

  if (wire.id === "scene.write") return sceneWrite(record, catalog, wire, ctx, reply);
  // Every edit changes a copy of what is arranged and told, and reads it through its view, built fresh each time (dv); the
  // way back is worked out from the scenes before and after (scene-back.ts).
  let draft = draftOf(record);
  const was: Written = { arranged: record.arranged, told: record.told }, dv = () => copyView(draft, catalog);
  let key: string, undoes: number | undefined;
  let result: unknown, keys:string[] | undefined;
  if (wire.id === "undo") {
    const options = undoable(record), target = a.version === undefined ? options[0] : options.find(e => e.version === a.version);
    if (!target) {
      // why, in words (F8 of the step 5 rehearsal): a round before which nothing is kept; an undo named (there is no redo);
      // nothing left at all; or an edit that is not (or no longer) offered
      const by = clearedBy(record), noRedo = "There is no redo: to redo, make the edit again.";
      if (by?.cleared && !options.length) throw new RoomError("undo_unavailable", "Nothing to undo. " + HISTORY_CLEARED, "Edits made from now on can be undone again; history.list says when the round was.");
      const named = a.version === undefined ? undefined : record.history.find(e => e.version === a.version);
      if (named?.undoes !== undefined) throw new RoomError("undo_unavailable", "Version " + a.version + " is an undo (of version " + named.undoes + "): an undo cannot be undone.", noRedo);
      if (!options.length) throw new RoomError("undo_unavailable", "Nothing to undo: no edit in the kept history is left to undo.", noRedo);
      const open = standing(record.history).find(e => e.version === a.version), first = open && inTheWay(record.history, open);
      if (first) throw new RoomError("undo_unavailable", "Undo version " + first.version + " (" + first.command + " " + idOfKey(first.key) + ") first: it came later, and version " + a.version + " (" + open.command + ") cannot be taken back from under it.", "Undo version " + first.version + ", then this one. Read state for the list of undoable versions.");
      throw new RoomError("undo_unavailable", "The edit is outside retained history or already undone.", "Read state for the list of undoable versions.");
    }
    key = target.key; undoes = target.version; keys = target.keys;
    guard(record, wire.expectedVersion, keys ?? [key]);
    try { draft = draftOf(takeBack(record, target.back)); }
    catch (e) { throw new RoomError("undo_unavailable", "The scene no longer holds what this edit changed: " + (e instanceof Error ? e.message : String(e)) + ".", "Read state for what the scene holds now."); }
    // rule 7 on undo: never a workstation without an asset (DESIGN-v7 m5)
    for (const x of tree(draft.arranged.parts).parts.values()) if (x.is === "workstation" && !assetsOf(spotOf(draft.arranged, x.id)!.thing).length)
      throw new RoomError("occupied", "Undo would leave " + (x.label ?? x.id) + " without an asset.", "Undo the edits of its assets first, or remove the workstation.");
    checkTree(draft, catalog);
    const f = dv();
    for (const item of f.assets) validateAsset(f, catalog, item);
    validatePeople(f, catalog);
    // the builds restored assets are placed on (a restored part takes today's build of its release)
    const placed = target.back.touched.whole.flatMap(id => { const i = f.byId.get(id); return i ? [{ part: id, build: i.release }] : []; });
    result = { undone: undoes, ...(placed.length && { placed }) };
  } else if (EDITS.has(wire.id)) {
    if (wire.id === "content.set" && wire.expectedVersion === undefined) throw invalid("content.set needs expectedVersion");
    key = "content"; guard(record, wire.expectedVersion, [key]);
    const v = dv();
    result = contentEdit(draft, v, catalog, wire, ctx);
  } else if (wire.id === "layer.connect" || wire.id === "layer.set") {
    const layer = layerName(wire.args as LayerArgs);
    key = layerKey(layer); guard(record, wire.expectedVersion, [key]);
    result = layerEdit(draft, catalog, wire, trays => {
      // a new tray takes no id another thing holds
      const clash = trayClash(draft.arranged, trays);
      if (clash) throw new RoomError("duplicate_part", "The scene already has a part " + clash.id + ": the tray " + clash.tray + " needs an id of its own (ids are unique ignoring case).", "Choose another tray id.");
    });
    checkTree(draft, catalog);
  } else if (wire.id === "design.set") {
    const object = designObject(scene, catalog, (wire.args as DesignArgs).object);
    key = designKey(object);
    guard(record, wire.expectedVersion, object === ROOM_OBJECT ? ["room", layerKey(CABLING)] : [partKey(object)]);
    storeDesign(draft, object, designSet(scene, catalog, object, wire.args as DesignArgs));
    // a removed object's decisions discarded: it is no object of the list any more
    const after = dv();
    result = designList(after, catalog, object === ROOM_OBJECT || after.byId.has(object) ? object : undefined).objects.find(o => o.id === object) ?? { id: object, discarded: true };
  } else if (wire.id === "scene.reset") {
    const items = a.part ? [getAsset(scene, catalog, a.part)] : scene.assets;
    guard(record, wire.expectedVersion, items.map(i => partKey(i.id)));
    const changed = items.filter(i => Object.keys(i.pose).length);
    keys = changed.map(i => partKey(i.id)); key = POSES;
    for (const i of changed) setPose(spotOf(draft.arranged, i.id)!.thing, {});
    result = { reset: changed.map(i => i.id) };
  } else if (wire.id === "lighting.set") {
    key = "lighting"; guard(record, wire.expectedVersion, [key]);
    type Patch = { ceiling?: Partial<RoomLighting["ceiling"]>; screens?: Partial<RoomLighting["screens"]>; lamps?: { on?: boolean | null; intensity?: number | null; colour?: string | null }; part?: string; room?: string };
    const { room: named, ...patch } = wire.args as Patch, next = structuredClone(effectiveLighting(scene)), [first] = scene.rooms;
    // the ceiling lights are the first room's only: another room's are refused, and with several rooms a change of them names
    // the first; screens and lamps are the scene's
    if (patch.ceiling !== undefined || named !== undefined) {
      const r = roomNamed(scene, named, "The ceiling lights are the first room's, " + first?.id + " (" + (first && roomNameOf(first, 0)) + "): name it with room");
      if (r !== first) throw new RoomError("first_room_only", "Only the first room, " + first!.id + " (" + roomNameOf(first!, 0) + "), has ceiling lights; " + r.id + " (" + roomNameOf(r, scene.rooms.indexOf(r)) + ") has none.", "Change the ceiling lights with room: " + first!.id + ", or leave room out with one room.");
    }
    Object.assign(next.ceiling, patch.ceiling ?? {}); Object.assign(next.screens, patch.screens ?? {});
    if (patch.part !== undefined) {
      const item = getAsset(scene, catalog, patch.part), own = { ...next.parts?.[item.id] } as Record<string, unknown>;
      for (const [k, v] of Object.entries(patch.lamps ?? {})) { if (v === null) delete own[k]; else own[k] = v; }
      const parts = { ...next.parts };
      if (Object.keys(own).length) parts[item.id] = own; else delete parts[item.id];
      if (Object.keys(parts).length) next.parts = parts; else delete next.parts;
    } else if (patch.lamps) {
      if (patch.lamps.on === null || patch.lamps.intensity === null) throw invalid("Without part, lamps.on and lamps.intensity need values; only colour may be null.");
      Object.assign(next.lamps, patch.lamps);
    }
    validateLighting(next, first?.room.height ?? Infinity, first?.room);
    writeLighting(draft, next); result = { lighting: next };
    // A live value (a simulation's): stored and sent to every viewer, but no revision and no undo entry.
    if ((wire.args as { live?: boolean }).live) return { record: isDeepStrictEqual(scene.lighting ?? null, next) ? record : recordOf(writtenOf(draft), record.history, record.historyStart), result, recorded: null, live: true };
  } else if (wire.id === "room.set") {
    const { room: named, label, ...patch } = wire.args as RoomPatch & { room?: string; label?: string | null };
    const v = roomNamed(scene, named), k = scene.rooms.indexOf(v), name = roomNameOf(v, k);
    key = roomKey(v.id); guard(record, wire.expectedVersion, [key]);
    // a room that shares a wall keeps its size (no move along: the two sides of the wall would part)
    const sizing = (["width", "depth", "height", "outline"] as const).filter(f => patch[f] !== undefined);
    if (sizing.length && v.shares.length) {
      const by = [...new Set(v.shares.map(s => s.room))].map(id => { const j = scene.rooms.findIndex(r => r.id === id); return id + " (" + roomNameOf(scene.rooms[j]!, j) + ")"; });
      throw new RoomError("shared_wall", name + " shares " + v.shares.map(s => s.wall).join(", ") + " with " + by.join(" and ") + ": its " + sizing.join(", ") + " cannot change while it does.", "Change its walls' thickness, doors and windows, or its name; its size stays.");
    }
    // nor does the thickness of a wall it shares (the other room's floor starts at its far face)
    const thick = Object.keys(patch.walls ?? {}).filter(w => v.shares.some(s => s.wall === w));
    if (thick.length) {
      const by = [...new Set(v.shares.filter(s => thick.includes(s.wall)).map(s => s.room))];
      throw new RoomError("shared_wall", "The thickness of " + thick.join(", ") + " cannot change while " + name + " shares it with " + by.map(id => { const j = scene.rooms.findIndex(r => r.id === id); return id + " (" + roomNameOf(scene.rooms[j]!, j) + ")"; }).join(" and ") + ".", "Change the thickness of the room's other walls.");
    }
    // the doors and windows of a wall it shares are changed from the room that draws it
    const drawer =(wall: string) => v.shares.find(s => s.wall === wall && !v.own.includes(wall))?.room;
    for (const [id, o] of Object.entries(patch.openings ?? {})) {
      const on = v.openings.find(x => x.id === id)?.wall.id, to = o?.wall, other = (on !== undefined && drawer(on)) || (to !== undefined && drawer(to));
      if (other) throw new RoomError("shared_wall", id + ": the doors and windows of " + (on !== undefined && drawer(on) ? on : to) + " are " + other + "'s, the room that draws the wall.", "Change them with room.set {room: \"" + other + "\"}.");
    }
    const placed = inPlaces(v, patch);
    if ("problem" in placed) throw invalid(placed.problem);
    const resized = resizeRoom(v.room, placed.patch);
    if ("problem" in resized) throw invalid(inNames(v, resized.problem));
    draft.arranged = withRoom(draft.arranged, v.id, resized.room, cameOrWent(record.history));
    let called = v.label;
    if (label !== undefined) {
      try { called = label === null ? undefined : cleanName(label); } catch (e) { throw invalid(String(e)); }
      const t = draft.arranged.parts[v.id]!;
      if (called === undefined) delete t.label; else t.label = called;
    }
    const hung = scene.lighting?.ceiling.height;
    if (k === 0 && typeof hung === "number" && hung > resized.room.height) throw invalid("The ceiling lights hang at " + hung + " m, above the new room height. Lower them first with lighting.set, or set their height to null (under the ceiling).");
    checkTree(draft, catalog);
    const after = dv(), now = after.rooms.find(r => r.id === v.id)!;
    validatePeople(after, catalog);
    // the room as it stands now, its walls by their names
    const { label: _, ...size } = resized.room, room = { ...size, ...(called !== undefined && { label: called }), parts: Object.fromEntries(Object.values(resized.room.parts ?? {}).map((w, j) => [now.walls[j]?.id ?? wallId(j), w])) };
    result = { ...(scene.rooms.length > 1 && { id: v.id }), room, ...(resized.dropped.length && { dropped: resized.dropped.map(d => inNames(v, d)) }) };
  } else if (wire.id === "room.add") {
    // a room beyond a wall: it shares the wall (the room that draws it keeps it, with its doors), with a door in it
    const { beyond, depth = NEXT_DOOR_DEPTH, label } = wire.args as { beyond: string; depth?: number; label?: string };
    if (!scene.rooms.length) throw new RoomError("no_room", "The scene has no room to add one beyond.", "A scene without a room has no wall to add a room beyond.");
    const holder = scene.rooms.find(r => r.own.includes(beyond)), walls = scene.rooms.flatMap((r, k) => r.floor.walls.map(w => w.id + " (" + roomNameOf(r, k) + ", " + w.name + ")"));
    if (!holder) throw new RoomError("unknown_wall", "The scene has no wall " + beyond + "; its walls are " + walls.join(", ") + ".", "Name a wall by its id (state and discover list each room's walls).");
    const joined = holder.shares.find(s => s.wall === beyond);
    if (joined) throw new RoomError("shared_wall", beyond + " joins " + holder.id + " and " + joined.room + " already: a wall is shared by two rooms at most.", "Add the room beyond another outer wall.");
    if (!(Number.isFinite(depth) && depth >= ROOM_RULES.outline_side)) throw invalid("A room's depth is at least " + ROOM_RULES.outline_side + " m.");
    const seen = cameOrWent(record.history), id = freeId(draft, seen, ROOM, { numbered: true, from: 2 });
    keys = [roomKey(id), roomKey(holder.id)]; key = keys[0]!;
    guard(record, wire.expectedVersion, keys);
    const w = holder.floor.walls.find(x => x.id === beyond)!, at = beyondWall(holder, w, depth), over = overlapped(scene.rooms, at.corners);
    if (over) { const j = scene.rooms.indexOf(over); throw new RoomError("overlap", "A room " + at.width + " × " + at.depth + " m beyond " + beyond + " would overlap " + over.id + " (" + roomNameOf(over, j) + ").", "Add it beyond another wall, or give a smaller depth."); }
    let called: string | undefined;
    try { called = label === undefined ? undefined : cleanName(label); } catch (e) { throw invalid(String(e)); }
    // its door, in the shared wall, placed from the holder's side as room.set places a door without an offset (unless the
    // wall has one); then the room, its other walls under names of their own
    let door = holder.openings.find(o => o.kind === "door" && o.wall.id === beyond)?.id;
    if (door === undefined) {
      door = freeId(draft, seen, "door", { numbered: true });
      const placed = inPlaces(holder, { openings: { [door]: { kind: "door", wall: beyond } } }), resized = "problem" in placed ? placed : resizeRoom(holder.room, placed.patch);
      if ("problem" in resized) throw new RoomError("no_door", "A door does not fit " + beyond + ": " + inNames(holder, resized.problem), "Add the room beyond a longer wall.");
      draft.arranged = withRoom(draft.arranged, holder.id, resized.room, seen);
    }
    const parts = draft.arranged.parts, taken = new Set([...Object.keys(parts), ...seen].map(x => x.toLowerCase())), names: string[] = [];
    for (let n = 0, k = 0; k < 4; k++) {
      if (k === at.side) { names.push(beyond); continue; }
      while (taken.has(wallId(n))) n++;
      taken.add(wallId(n)); names.push(wallId(n));
    }
    // (no ceiling lights: they are the first room's alone)
    parts[id] = { is: ROOM, ...(called !== undefined && { label: called }), at: { pos: at.pos, ...(at.turn !== 0 && { turn: at.turn }) },
      set: { width: at.width, depth: at.depth, height: holder.room.height, wall_thickness: w.thickness, walls: names.map(to => ({ to })) } };
    // the shared wall keeps the thickness it has, its own from now on (neither room's all-walls thickness moves it)
    const shared = parts[beyond]!;
    shared.set = { ...shared.set, thickness: w.thickness };
    for (const n of names) if (n !== beyond) parts[n] = { is: "wall" };
    checkTree(draft, catalog);
    const after = dv();
    if (after.problems.length) throw new RoomError("invalid_scene", "The new room would not meet its neighbour: " + after.problems.join("; ") + ".", "Read state and discover; this is a fault of Synergon, not of the change.");
    result = { room: roomList(after).find(r => r.id === id), door };
  } else if (wire.id === "person.add" || wire.id === "person.set" || wire.id === "person.remove") {
    // the scene before the edit, read through its view; the person is a copy, put into the tree when it is done
    const v0 = dv(), supplied = wire.args as OperatorPatch & { label?: string };
    const patch = Object.fromEntries(Object.keys(operatorFields).filter(k => Object.hasOwn(supplied, k)).map(k => [k, supplied[k as keyof OperatorPatch]])) as OperatorPatch;
    let person: RoomPerson, addRelease: string | undefined;
    if (wire.id === "person.add") {
      if ((a.seat === undefined) === (a.stand === undefined)) throw invalid("Give seat (a station) or stand ({x, y, heading}), not both.");
      if (v0.people.length >= ROOM_PEOPLE_MAX) throw new RoomError("too_many", "A scene holds at most " + ROOM_PEOPLE_MAX + " people.", "Remove a person first with person.remove.");
      // a person's id by the rule of every part's (the command's schema holds it to PERSON_ID too, until piece E)
      const id = a.person !== undefined ? newId(draft, a.person) : freeId(draft, cameOrWent(record.history), "person", { numbered: true, from: v0.people.length + 1 });
      const seatRelease = a.seat !== undefined ? releaseFor(catalog, getAsset(v0, catalog, a.seat).release) : undefined;
      const release = addRelease = seatRelease?.people ? seatRelease.id : peopleRelease(v0, catalog);
      if (!release || !catalog.defaultPerson) throw new RoomError("incompatible", "No installed station release has person packages.", "Install a station release with its operator package.");
      let label: string;
      try { label = cleanName(supplied.label, seatRelease?.people ? "Operator" : seatRelease ? "Seated person" : "Standing person"); } catch (e) { throw invalid(String(e)); }
      person = { id, label, state: structuredClone(catalog.defaultPerson({ release })) };
      if (a.stand !== undefined) person.state = { ...person.state, glasses: false, headset: false, posture: STANDING };
    } else {
      if (a.person === undefined) throw invalid("Name the person (its id from scene.people).");
      person = structuredClone(getPerson(v0, catalog, a.person));
      if (wire.id === "person.remove" && (a.seat !== undefined || a.stand !== undefined || a.aims || Object.keys(patch).length)) throw invalid("person.remove takes only person.");
    }
    key = "person/" + person.id;
    const seatHost = wire.id !== "person.remove" && a.seat !== undefined ? getAsset(v0, catalog, a.seat) : undefined;
    guard(record, wire.expectedVersion, seatHost ? [key, partKey(seatHost.id)] : [key]);
    if (wire.id !== "person.remove") {
      if (supplied.label !== undefined) try { person.label = cleanName(supplied.label, person.label); } catch (e) { throw invalid(String(e)); }
      if (a.seat !== undefined && a.stand !== undefined) throw invalid("Give seat or stand, not both.");
      // where: a seat at a station, or a spot on the floor (a partial stand moves a standing person)
      if (seatHost) {
        const other = seatedAt(v0, seatHost.id);
        if (other && other.id !== person.id) throw new RoomError("occupied", other.label + " already sits at " + seatHost.label + ".", "Move that person first, or choose another station.");
        const hostRelease = releaseFor(catalog, seatHost.release);
        if (!hostRelease.seat || !catalog.defaultPerson) throw new RoomError("incompatible", seatHost.label + " has no seat for a person.", "Select a station, or a chair a person can be seated in.");
        if (hostRelease.people) {
          // a station: the operating posture on its own grips, pedals and screens
          if (person.stand || person.sit) { delete person.stand; delete person.sit; person.state = { ...person.state, posture: "operating" }; delete person.state.aims; }
          else if (person.seat !== seatHost.id) delete person.state.aims;                     // the old station's ids mean nothing here
        } else {
          // a plain chair: the person keeps the release whose packages draw it; its aims start afresh at another chair
          const packages = person.sit?.release ?? person.stand?.release ?? (person.seat !== undefined ? personRelease(v0, person) : addRelease!);
          if (!person.sit || person.seat !== seatHost.id) person.sit = { release: packages };
          delete person.stand; delete person.state.aims;
          person.state = { ...person.state, posture: SEATED, ...(wire.id === "person.add" ? { glasses: false, headset: false } : {}) };
        }
        person.seat = seatHost.id;
      } else if (a.stand !== undefined) {
        const was = person.stand, from = was ?? (person.seat ? seatSpot(v0, catalog, person.seat) : undefined);
        const x = a.stand.x ?? from?.x, y = a.stand.y ?? from?.y, heading = a.stand.heading ?? from?.heading ?? 0;
        if (x === undefined || y === undefined) throw invalid("A standing spot needs x and y (metres east and north).");
        person.stand = { x, y, ...(from?.z !== undefined && { z: from.z }), heading, release: was?.release ?? (person.seat !== undefined ? personRelease(v0, person) : addRelease!), ...(was?.aims ? { aims: was.aims } : {}) };
        if (person.seat !== undefined) { delete person.seat; delete person.sit; delete person.state.aims; person.state = { ...person.state, posture: STANDING }; }
      }
      const release = personRelease(v0, person);
      if (Object.keys(patch).length) {
        if (!catalog.configureOperator) throw invalid("This release has no configurable operator package.");
        if (person.stand && patch.posture !== undefined && patch.posture !== STANDING) throw invalid("A standing person has the posture standing; seat it at a station (seat) for the seated postures.");
        const { posture, ...look } = patch;
        if (person.sit && patch.posture !== undefined && patch.posture !== SEATED) throw invalid("A person on a chair has the posture seated; seat it at a station (seat) for the operating posture, or stand it on the floor (stand).");
        try { person.state = catalog.configureOperator({ release }, person.state, person.stand || person.sit ? look : patch); }
        catch (e) { if (e instanceof Refusal) throw new RoomError(e.code, e.message, e.hint); throw e; }
        if (person.stand) person.state.posture = STANDING;
        else if (person.sit) person.state.posture = SEATED;
        else if (posture === SEATED) throw invalid("The posture seated is a chair's; a station's postures are operating and the library's.");
        else if (posture === STANDING) throw invalid("A seated person's postures are operating and the library's; give stand to stand the person on the floor.");
      }
      if (a.aims) {
        if (person.stand) editStandAims(v0, catalog, person, a.aims);
        else if (person.sit) editSitAims(v0, catalog, person, a.aims);
        else {
          if (person.state.posture !== "operating") throw invalid("Gaze and limb targets of a seated person require the operating posture.");
          const host = getAsset(v0, catalog, person.seat!);
          editAims(person, a.aims, releaseFor(catalog, host.release), host);
        }
      }
    }
    // into the tree: the person in its seat or standing at the root
    const aims = wire.id === "person.remove" ? aimedAt(draft, new Set([person.id])) : [];
    if (wire.id === "person.remove") takeAway(draft, person.id);
    else writePerson(draft.arranged, person);
    checkTree(draft, catalog);
    const after = dv();
    if (wire.id !== "person.remove" && person.seat !== undefined) validateAsset(after, catalog, getAsset(after, catalog, person.seat));
    validatePeople(after, catalog);
    result = { person: wire.id === "person.remove" ? { id: person.id, removed: true } : after.people.find(p => p.id === person.id), ...(aims.length && { aims: { removed: aims } }) };
  } else if (wire.id === "parts.add") {
    const use = useOf(catalog, a.release), r = use.build;
    const id = a.part !== undefined ? newId(draft, a.part) : freeId(draft, cameOrWent(record.history), r.asset, { numbered: true });
    key = partKey(id); guard(record, wire.expectedVersion, [key]);
    if (!a.allowAssumed && Object.keys(a.pose ?? {}).some(id=>r.joints.some(j=>j.id===id && j.locked && j.assumed)))
      throw invalid("Set allowAssumed to use this modeled adjustment.");
    let label: string;
    try { label = cleanName(a.label, r.label); } catch (e) { throw invalid(String(e)); }
    const now = dv(), pose: AssetPlace["pose"] = {};
    for (const [name, val] of Object.entries(a.pose ?? {})) pose[memberOf(r, name, true)] = val;
    validateAsset(now, catalog, { id, label, release: r.id, x: 0, y: 0, yaw: 0, pose });
    const spot = a.x !== undefined && a.y !== undefined ? { x: a.x, y: a.y, yaw: a.yaw ?? 0 } : freePlace(now, catalog, r, { x: a.x, y: a.y, yaw: a.yaw, pose });
    if (!spot) throw new RoomError("no_free_place", freeFloor(now) + " for " + label + (a.x !== undefined ? " at x " + a.x : a.y !== undefined ? " at y " + a.y : "") + ".",
      "Give x and y to place it all the same, move or remove something, or enlarge the room with room.set.");
    const item: AssetPlace = { id, label, release: r.id, ...spot, ...(a.z && { z: a.z }), pose };
    refuseOutside(now, catalog, item, r);
    draft.arranged.parts[id] = assetThing(use.release, label, { pos: [item.x, item.y, item.z ?? 0], turn: item.yaw, frame: FLOOR }, item.pose);
    checkTree(draft, catalog);
    result = { part: bare(dv().byId.get(id)!), build: r.id };
  } else if (wire.id === "workstation.add") {
    const W = wire.args as { part?: string; desk?: string; seat?: string; label?: string; x?: number; y?: number; yaw?: number };
    const deskGiven = W.desk ?? operatorDesk(catalog, true)?.id;
    const seatGiven = W.seat ?? plainChair(catalog)?.id;
    if (!deskGiven || !seatGiven) throw new RoomError("missing_release", "This installation has no " + (!deskGiven ? "desk with a front edge (" + EDGE + ")" : "seat") + " for a workstation.", "Install one, or place assets one by one with parts.add.");
    const desk = useOf(catalog, deskGiven), seat = useOf(catalog, seatGiven);
    if (!hasRole(desk.build, "desk") || !desk.build.members.some(m => m.id === EDGE)) throw invalid(desk.build.label + " is no desk with a front edge (" + EDGE + "): a workstation's seat is placed by it.");
    if (!seat.build.seat) throw invalid(seat.build.label + " has no seat for a person.");
    const seen = cameOrWent(record.history), id = W.part !== undefined ? newId(draft, W.part) : freeId(draft, seen, "workstation", { numbered: true });
    const deskId = freeId(draft, seen, id, { suffix: "-desk", also: [id] }), seatId = freeId(draft, seen, id, { suffix: "-seat", also: [id, deskId] });
    keys = [partKey(id), partKey(deskId), partKey(seatId)]; key = keys[0]!;
    guard(record, wire.expectedVersion, keys);
    let label: string;
    try { label = cleanName(W.label, "Workstation " + id.replace(/^workstation-/, "")); } catch (e) { throw invalid(String(e)); }
    // the desk at the workstation's origin; the seat's swivel axis [workstation] seat_setback behind the desk's front edge,
    // facing the desk: a desk's x axis points from its user to its screens, so behind is -x
    const edge = catalog.point({ id: deskId, label: "", release: desk.build.id, x: 0, y: 0, yaw: 0, pose: {} }, EDGE);
    const seatAt: [number, number] = [clean(edge[0] - SCENE_NUMBERS.workstation.seat_setback), clean(edge[1])];
    // without x and y, a free place for the desk and its seat together: the box around both footprints in the workstation's
    // frame, placed as one asset would be (freePlace); a given x, y or yaw is kept
    let spot = W.x !== undefined && W.y !== undefined ? { x: W.x, y: W.y, yaw: W.yaw ?? 0 } : null;
    if (!spot) {
      const d = desk.build.footprint, s = seat.build.footprint;
      const box = { min: [Math.min(d.min[0], s.min[0] + seatAt[0]), Math.min(d.min[1], s.min[1] + seatAt[1])], max: [Math.max(d.max[0], s.max[0] + seatAt[0]), Math.max(d.max[1], s.max[1] + seatAt[1])] };
      spot = freePlace(dv(), catalog, { ...desk.build, footprint: box as typeof d }, { x: W.x, y: W.y, yaw: W.yaw });
      if (!spot) throw new RoomError("no_free_place", freeFloor(scene) + " for " + label + ".", "Give x and y to place it all the same, move or remove something, or enlarge the room with room.set.");
    }
    draft.arranged.parts[id] = { is: "workstation", label, at: { pos: [spot.x, spot.y, 0], turn: spot.yaw }, parts: {
      // each named by its kind and the workstation (shared/scene-words.ts kindName): "Desk, Workstation 1", "Task chair, Workstation 1"
      [deskId]: assetThing(desk.release, kindName(desk.build) + ", " + label, { pos: [0, 0, 0], frame: FLOOR }, {}),
      [seatId]: assetThing(seat.release, kindName(seat.build) + ", " + label, { pos: [seatAt[0], seatAt[1], 0], frame: FLOOR }, {}),
    } };
    checkTree(draft, catalog);
    const now = dv(), placed = [deskId, seatId].map(p => bare(now.byId.get(p)!));
    for (const item of placed) { refuseOutside(now, catalog, item, releaseFor(catalog, item.release)); validateAsset(now, catalog, item); }
    result = { workstation: { id, label }, parts: placed };
  } else if (wire.id === "parts.move" || wire.id === "parts.swap" || wire.id === "parts.remove") {
    const s = partNamed(draft.arranged, scene, catalog, a.part), id = s.id;
    onlyParts(s.thing, id, wire.id);
    key = partKey(id); guard(record, wire.expectedVersion, [key]);
    if (wire.id === "parts.move") {
      if (!s.thing.at) throw new RoomError("no_place", id + " has no place of its own to move.", "Move what holds it, or name a part placed in the room.");
      // places in and out are room coordinates; a thing inside another is placed relative to it
      const t = tree(draft.arranged.parts), x = t.parts.get(id)!, cur = x.pose!, parentPose = x.parent === undefined ? IDENTITY : t.parts.get(x.parent)!.pose!;
      const target = { pos: [a.x ?? cur.pos[0], a.y ?? cur.pos[1], a.z ?? cur.pos[2]] as [number, number, number], turn: a.yaw ?? cur.turn };
      const local = x.parent === undefined ? target : relative(parentPose, target);
      s.thing.at = { ...s.thing.at as At, pos: [local.pos[0], local.pos[1], local.pos[2]], turn: local.turn };
      const now = dv(), moved = [id, ...held(s.thing).map(h => h.id)].flatMap(p => { const i = now.byId.get(p); return i ? [bare(i)] : []; });
      for (const item of moved) refuseOutside(now, catalog, item, releaseFor(catalog, item.release));
      checkTree(draft, catalog);
      validatePeople(now, catalog);
      const parted = x.parent !== undefined && spotOf(draft.arranged, x.parent)?.thing.is === "workstation" ? leftBehind(scene, now, catalog, x.parent) : [];
      result = s.thing.is === "workstation" ? { workstation: { id, at: target }, parts: moved } : { part: moved[0], ...(parted.length && { warnings: parted }) };
    } else if (wire.id === "parts.swap") {
      notWorkstation(s.thing, id, "swap");
      if (!isAsset(s.thing)) throw new RoomError("not_asset", id + " is no asset: an asset is swapped for another release of its component.", "Name an asset by its id.");
      const old = scene.byId.get(id)!, r = releaseFor(catalog, old.release), use = useOf(catalog, a.release);
      for (const joint of Object.keys(poseOf(s.thing))) {
        const was = r.joints.find(j => j.id === joint), next = use.build.joints.find(j => j.id === joint);
        if (was && next && was.type !== next.type) throw new RoomError("incompatible", joint + " changes joint type on the new release.", "Clear this setting with pose.set value null before swapping.");
      }
      // another release is another thing in the same place: its way back takes it out and puts the one before back
      s.thing.is = use.release;
      checkTree(draft, catalog);
      const now = dv(), item = now.byId.get(id)!;
      validateAsset(now, catalog, item); validatePeople(now, catalog);
      result = { part: bare(item), build: use.build.id };
    } else {
      // a part goes with everything it holds; a workstation's last asset takes the workstation with it (rule 7)
      const parent = s.parent === undefined ? undefined : spotOf(draft.arranged, s.parent);
      const root = parent && parent.thing.is === "workstation" && assetsOf(parent.thing).length === 1 ? parent : s;
      const gone = [{ id: root.id, key: keyOf(root.id, root.thing), thing: root.thing }, ...held(root.thing)];
      keys = gone.map(g => g.key); key = keys[0]!;
      guard(record, wire.expectedVersion, keys);
      const people = gone.filter(g => g.thing.is === "person").map(g => ({ id: g.id, label: labelOf(g.thing, g.id) }));
      // the pictures on its screens go with it, and so do those of it on other screens (a source's)
      const ids = new Set(gone.map(g => g.id)), shows = allShows(readable(dv())), screenOf = ({ part, screen }: { part: string; screen: string }) => ({ part, screen });
      const shown = shows.filter(s => ids.has(s.part)).map(screenOf), showing = shows.filter(s => !ids.has(s.part) && ids.has(s.show.source)).map(screenOf);
      const cables = Object.entries(draft.arranged.connections ?? {}).filter(([, k]) => ids.has(k.a.part) || ids.has(k.b.part)).map(([w]) => w);
      const aims = aimedAt(draft, ids);
      takeAway(draft, root.id);
      // the run told of a part goes with it, and the runs with the last (its design decisions are kept)
      const runs = draft.told.runs;
      if (runs) { for (const g of gone) delete runs[g.id]; if (!Object.keys(runs).length) delete draft.told.runs; }
      if (shown.length) { const c = editable(dv()); pruneSources(c); store(draft, c); }
      checkTree(draft, catalog);
      validatePeople(dv(), catalog);
      result = { part: { id, removed: true }, removed: gone.filter(g => g.thing.is !== "person").map(g => g.id), ...(people.length && { people }),
        ...((shown.length || showing.length) && { content: { removed: [...shown, ...showing] } }), ...(cables.length && { layer: { cabling: { removed: cables } } }), ...(aims.length && { aims: { removed: aims } }) };
    }
    // What the new model has no screen or socket for waits, until the asset is swapped back or it is pointed elsewhere.
    if (wire.id === "parts.swap") {
      const now = dv(), waiting = waitingShows(now, catalog, readable(now)).filter(w => w.part === id).map(({ part, screen }) => ({ part, screen }));
      if (waiting.length) result = { ...(result as object), content: { waiting } };
      const cables = cablingView(now, catalog).waiting;
      if (cables.length) result = { ...(result as object), layer: { cabling: { waiting: cables } } };
    }
    if (wire.id === "parts.remove") {
      // its design decisions are kept; design.list lists them under removed
      const now = dv(), kept = (result as { removed: string[] }).removed.flatMap(g => { const k = designOf(now.design)[g]; return k ? [k] : []; });
      if (kept.length) result = { ...(result as object), design: { kept: kept.reduce((n, k) => n + Object.keys(k).length, 0), unsettled: kept.reduce((n, k) => n + Object.values(k).filter(x => !settled(x)).length, 0) } };
    }
  } else if (wire.id === "pose.set" || wire.id === "pose.apply") {
    const named = spotOf(draft.arranged, a.part);
    if (named) notWorkstation(named.thing, named.id, "adjust");
    const i = bare(getAsset(scene, catalog, a.part)), r = releaseFor(catalog, i.release);
    key = partKey(i.id); guard(record, wire.expectedVersion, [key]);
    const changes = wire.id === "pose.set" ? { [a.member]: a.value } : a.values;
    for (const [member, value] of Object.entries(changes)) {
      const id = memberOf(r, member, true);
      if (value === null) { delete i.pose[id]; continue; }
      const joint = r.joints.find(j => j.id === id);
      if (joint?.locked && joint.assumed && !a.allowAssumed) throw invalid("Set allowAssumed to use " + id + ".");
      const why = problem(r, id, value);
      if (why) throw beyondLimit(r, id, value, i.pose[id]) ?? invalid(id + ": " + why);
      i.pose[id] = value;
    }
    if (Object.keys(changes).some(m => r.joints.find(j => j.id === memberOf(r, m, true))?.setting)) refuseOutside(scene, catalog, i, r);
    setPose(spotOf(draft.arranged, i.id)!.thing, i.pose);
    validatePeople(dv(), catalog);
    result = { part: i };
  } else throw invalid("Unsupported edit");
  const now = writtenOf(draft);
  if (isDeepStrictEqual(was, now)) return reply(result);
  const version = record.told.version + 1, next: Written = { arranged: now.arranged, told: { ...now.told, version } };
  const change: Change = { command: wire.id, version, key, ...(keys && (keys.length > 1 || keys[0] !== key) && { keys }), back: wayBack(next, record), ...(undoes !== undefined && { undoes }) };
  return reply(result, recordOf(next, [...record.history, change].slice(-ROOM_HISTORY), record.historyStart));
}

/** The words of what is told about a scene: its version and Synergon's texts (shared/scene-reader.ts Texts). */
const TOLD_WORDS = ["version", "design", "runs", "notes"];
/** Everything wrong with a whole record sent to be stored in place of `record` (scene.write), each with its code, at once: its
 *  shape and what is told; its id and `from`, which stay the scene's own; the form and the library's faults; the rooms' shapes;
 *  then, on the scene as the library reads it, every asset's place and joints, the people, the lighting and the screens'
 *  content, as the commands check each of them. */
export function wholeFaults(record: RoomRecord, sent: unknown, catalog: RoomCatalog, ctx: ContentCtx): { text: string; code?: string }[] {
  const out: { text: string; code?: string }[] = [], add = (code: string, text: string) => void out.push({ text, code });
  for (const f of writtenFaults(sent, answers(catalog))) if (!WAITING.has(f.code)) add(f.code, f.text);
  if (!plainObject(sent) || !plainObject(sent.arranged) || !plainObject(sent.told)) return out;
  const { arranged, told } = sent as unknown as Written;
  for (const k of Object.keys(told)) if (!TOLD_WORDS.includes(k)) add("unknown-key", "told: \"" + k + "\" is not a word here; the words are " + TOLD_WORDS.join(", "));
  if (arranged.id !== record.arranged.id) add("bad-id", "arranged.id: is " + JSON.stringify(record.arranged.id) + ", the scene's own id");
  if (!isDeepStrictEqual(arranged.from, record.arranged.from)) add("bad-from", "arranged.from: is as it was read (" + JSON.stringify(record.arranged.from ?? null) + "); only the site writes it");
  if (out.length) return out;
  const form = formProblems(arranged);
  for (const text of form.length ? form : roomProblems(viewScene(arranged, told, catalogBuilds(catalog.releases)).rooms)) add("invalid_scene", text);
  if (out.length) return out;
  const v = draftView({ arranged, told }, catalog), each = (run: () => void) => { try { run(); } catch (e) {
    if (e instanceof RoomError) add(e.code, e.message); else if (e instanceof Refusal) add(e.code, e.message); else throw e; } };
  for (const i of v.assets) each(() => { const r = releaseFor(catalog, i.release); refuseOutside(v, catalog, i, r); validateAsset(v, catalog, i); });
  each(() => validatePeople(v, catalog));
  if (v.lighting) each(() => { try { validateLighting(v.lighting!, v.rooms[0]?.room.height ?? Infinity, v.rooms[0]?.room); } catch (e) { throw e instanceof RoomError ? e : new RoomError("invalid_args", String(e), ""); } });
  if (v.content) each(() => void validateContent(v.content, ctx.content));
  return out;
}
/** A site's things that none of this site's library plays: the other site's scene, sent here. */
function otherSite(arranged: unknown, catalog: RoomCatalog, ctx: ContentCtx): RoomError | null {
  if (!plainObject(arranged) || !plainObject(arranged.parts)) return null;
  const names = answers(catalog).names, kinds: string[] = [];
  const walk = (parts: Record<string, unknown>) => { for (const t of Object.values(parts)) if (plainObject(t)) { kinds.push(String(t.is)); if (plainObject(t.parts)) walk(t.parts); } };
  walk(arranged.parts);
  if (!kinds.length || kinds.some(is => names?.(is) !== undefined)) return null;
  const site = ctx.content.apps.otherSite;
  return new RoomError("other_site", "This site plays none of these things (" + [...new Set(kinds)].slice(0, 8).join(", ") + "): ask " + site + " for a new scene and send the file there.",
    "POST " + site + "/api/scenes {} gives a scene there.", undefined, { site });
}
/** scene.write: the whole record, refused with every fault at once, stored as one undoable edit at the next version; the
 *  same version when it changes nothing. It answers what changed (packages/components changed.ts). `expectedVersion` is
 *  the version it was read at. */
function sceneWrite(record: RoomRecord, catalog: RoomCatalog, wire: RoomWire, ctx: ContentCtx,
  reply: (result: unknown, next?: RoomRecord) => { record: RoomRecord; result: unknown; recorded: number | null; live: boolean }) {
  const now = record.told.version, sent = (wire.args as { record?: unknown }).record;
  if (wire.expectedVersion !== now) throw new RoomError("version", "Scene " + record.arranged.id + " is at version " + now + ": read it again, edit again, send again.", "GET /api/scenes/" + record.arranged.id + " reads it.", undefined, { version: now });
  const elsewhere = otherSite(plainObject(sent) ? sent.arranged : undefined, catalog, ctx);
  if (elsewhere) throw elsewhere;
  const found = wholeFaults(record, sent, catalog, ctx);
  if (found.length) throw new RoomError("faults", "The scene is not stored: " + found.length + (found.length === 1 ? " fault" : " faults") + " (error.details.faults lists them): " + found[0]!.text, "Change the file so that none is left, and send it again.", undefined, { faults: found });
  const { arranged, told } = sent as unknown as Written, was: Written = { arranged: record.arranged, told: record.told };
  if (isDeepStrictEqual({ arranged, told: { ...told, version: now } }, was)) return reply({ scene: record.arranged.id, version: now, changes: { came: [], gone: [], other: [] } });
  const version = now + 1, next: Written = { arranged, told: { ...told, version } }, changes = changed(was, next);
  // the first send of a new scene has nothing before it to go back to
  if (!Object.keys(record.arranged.parts).length && record.arranged.label === "" && now === 0) return reply({ scene: arranged.id, version, changes }, recordOf(next, [], version));
  const change: Change = { command: "scene.write", version, key: "scene", back: wayBack(next, record) };
  return reply({ scene: arranged.id, version, changes }, recordOf(next, [...record.history, change].slice(-ROOM_HISTORY), record.historyStart));
}
