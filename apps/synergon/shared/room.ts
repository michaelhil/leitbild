import type { OperatorOptions,OperatorPatch } from "./room-person.ts";
// The scene is Z-up. x grows east, y north, and positive yaw turns east towards north.
// Placement uses the release's declared floor anchor. Joint settings use metres/radians.
import type { PersonState } from "./person-state.ts";
import type { Follows, JointValue, JointType } from "./pose.ts";
import type { SurfaceInfo } from "./room-content.ts";
import type { ChairAround } from "../viewer/src/person/chair-binding.ts";
import type { ChairSeat, StandReport, StationReport } from "./person-report.ts";
import type { Manifest } from "./manifest.ts";
import type { KNode } from "./kinematics.ts";
import type { Release } from "@shared/components/release";
import { compose } from "@shared/components/place";
import type { Storey } from "./building.ts";

/** An opening in a wall. Without `wall`: the door on the south wall and the window on the north wall, the offset measured
 *  east from the west corner. With `wall` (a wall number of the outline, see shared/room-shape.ts): on that wall, the
 *  offset measured along it from its first point. */
export interface RoomOpening { offset: number; width: number; wall?: number;
  /** The opening's id in the scene of parts (TEMPORARY, the bridge, until the room panel reads the room's shape, piece G):
   *  what room.set names it by. */
  id?: string }
export interface RoomDimensions {
  /** the room's box in metres: an outline spans it exactly */
  width: number; depth: number; height: number;
  door: RoomOpening;
  /** null: a room without a window */
  window: RoomOpening | null;
  /** The room's outline when it is not the rectangle: its corners [x, y] counter-clockwise (shared/room-shape.ts). */
  outline?: [number, number][];
}
/** A placed asset in room coordinates: its part id, label, release, position, yaw and joint pose. z: the height its floor anchor
 *  stands or hangs at, in metres above the scene's ground; left out at 0, as for everything in a room. */
export interface AssetPlace {
  id: string;
  label: string;
  release: string;
  x: number; y: number; z?: number; yaw: number;
  pose: Record<string, JointValue>;
}
/** Where a standing person aims: a member of a placed asset (a screen's centre for an S_ screen) or another person (its eyes). */
export type RoomTarget = { part: string; member: string } | { person: string };
export type StandHand = { mode: "rest" } | { mode: "point"; target: RoomTarget };
export interface StandAims { look?: RoomTarget; left_hand?: StandHand; right_hand?: StandHand }
/** A standing person's targets resolved to room points (what the solver needs). */
export interface StandPoints { look?: RoomPoint; left?: RoomPoint; right?: RoomPoint }
/** A person standing on the room floor at x, y (east, north metres) facing heading (degrees, the yaw sense: 0 east, 90 north).
 *  release: the installed station release whose person package draws and measures this person (a dependency like an
 *  asset's release). */
export interface StandSpot { x: number; y: number; /** the height of the floor stood on, left out at 0 */ z?: number; heading: number; release: string; aims?: StandAims }
/** A hand of a person seated in a plain chair: on its armrest pad, in the lap, resting palm down on a member of a placed
 *  asset (a desk's keyboard or worktop), or pointing at or touching one. Without an aim it rests on the desk the chair stands
 *  at when that is within reach, else on its armrest. */
export type SitHand = { mode: "armrest" } | { mode: "lap" } | { mode: "rest" | "point" | "touch"; target: RoomRef };
export interface SitAims { look?: RoomTarget; left_hand?: SitHand; right_hand?: SitHand }
/** A person seated in a plain chair (a seat that carries no person packages; state.posture "seated"). release: the installed
 *  release whose person package draws and measures this person, as a standing person's. Its aims name members of other
 *  placed assets (and, for the gaze, people); the chair binding gets them resolved to points (shared/room-sit.ts). */
export interface SitSpot { release: string; aims?: SitAims }
/** One person of a scene: seated at a station (seat: its part id; state.aims are that station's member ids), seated in
 *  a plain chair (seat: the chair's part id, and sit), or standing (stand; state.posture "standing"). Exactly one of
 *  seat and stand; sit exactly when the seat is a chair. */
export interface RoomPerson { id: string; label: string; seat?: string; sit?: SitSpot; stand?: StandSpot; state: PersonState }
export const STANDING = "standing";
/** The posture of a person seated in a plain chair. */
export const SEATED = "seated";
/** The viewer's selection of a standing person (as a part id in its selection callbacks): this prefix and the id. */
export const PERSON_SELECTION = "@person/";
export const PERSON_ID = /^[a-z0-9][a-z0-9_-]{0,39}$/;
/** The person seated at a station, if any. */
export const seatedAt = (scene: { people: readonly RoomPerson[] }, part: string) => scene.people.find(p => p.seat === part);
/** The scene's first seated person: the one in the first seat in the room's order (the order its parts were added, as
 *  the object list shows it; a view lists the seated in their seats' order), among the seated people `which` keeps. The
 *  assessment reports this person, reads a display without its own operator from this person's eye, and the operator's
 *  view takes these eyes when nothing is focused or selected. */
export const firstSeated = (people: readonly RoomPerson[], which: (p: RoomPerson) => boolean = () => true) =>
  people.find(p => p.seat !== undefined && which(p));
/** The exact builds a scene depends on: its assets', and those whose person packages draw its standing people and its
 *  people on chairs. */
export function sceneReleases(assets: readonly { release: string }[], people: readonly RoomPerson[] = []): string[] {
  return [...new Set([...assets.map(i => i.release), ...people.flatMap(p => p.stand ? [p.stand.release] : p.sit ? [p.sit.release] : [])])];
}
/** Artificial lighting of a scene, shown when a viewer switches the lighting view on (daylight dimmed). Visual, not lux. */
export interface RoomLighting {
  /** A grid of ceiling lights: countX across the room (east), countY along it (north), at height metres above the floor
   *  (null: just under the ceiling). spread 0 is a narrow downlight, 1 a wide diffuse light. */
  ceiling: { on: boolean; countX: number; countY: number; height: number | null; intensity: number; spread: number; cct: number; colour: string | null;
    /** Light positions [x east, y north] in metres from the room's south-west corner; when a non-empty list, the lights stand
     *  there and countX and countY are ignored. null or absent: the even grid. */
    at?: [number, number][] | null };
  /** Lit screens of the assets also light their surroundings. intensity also sets how bright the screens glow. */
  screens: { on: boolean; intensity: number };
  /** The assets' own lamps (a desk's downlights and light strip). colour replaces the lamps' colour when set. */
  lamps: { on: boolean; intensity: number; colour: string | null };
  /** Per placed asset: its lamps' on, intensity and colour, overriding `lamps`. */
  parts?: Record<string, { on?: boolean; intensity?: number; colour?: string | null }>;
}
export const DEFAULT_LIGHTING: RoomLighting = {
  ceiling: { on: true, countX: 3, countY: 2, height: null, intensity: 1, spread: 0.6, cct: 4000, colour: null },
  screens: { on: true, intensity: 1 },
  lamps: { on: true, intensity: 1, colour: null },
};
export const LIGHTING_LIMITS = { count: [1, 8], intensity: [0, 3], spread: [0, 1], cct: [2200, 8000], height: 1.5, at: [1, 64] } as const;
/** At most `max` groups of light positions: the closest pair merges into its centroid (weighted by count), until few enough.
 *  Each group carries how many lights it stands for. */
export function mergeLights(points: readonly (readonly [number, number])[], max: number): { x: number; y: number; count: number }[] {
  const g = points.map(([x, y]) => ({ x, y, count: 1 }));
  while (g.length > Math.max(1, max)) {
    let bi = 0, bj = 1, best = Infinity;
    for (let i = 0; i < g.length; i++) for (let j = i + 1; j < g.length; j++) {
      const d = Math.hypot(g[i].x - g[j].x, g[i].y - g[j].y);
      if (d < best) { best = d; bi = i; bj = j; }
    }
    const a = g[bi], b = g[bj], n = a.count + b.count;
    g[bi] = { x: (a.x * a.count + b.x * b.count) / n, y: (a.y * a.count + b.y * b.count) / n, count: n };
    g.splice(bj, 1);
  }
  return g;
}
/** The scene's lighting with every field present. */
export function effectiveLighting(scene: { lighting?: RoomLighting }): RoomLighting {
  const l = scene.lighting;
  return { ceiling: { ...DEFAULT_LIGHTING.ceiling, ...l?.ceiling }, screens: { ...DEFAULT_LIGHTING.screens, ...l?.screens },
    lamps: { ...DEFAULT_LIGHTING.lamps, ...l?.lamps }, ...(l?.parts ? { parts: l.parts } : {}) };
}
export const ROOM_PEOPLE_MAX = 8;
export interface RoomRef { part: string; member: string }
export type RoomPoint = [number, number, number];
export interface RoomMember { id: string; label: string; controls?: string[]; kind?: "datum" | "part" | "joint"; /** drawn on its own page only: no part of the thing (shared/surroundings.ts) */ around?: true }
/** How a setting of a whole model is offered: in steps of `step` metres or degrees, or as named choices with their values. */
export interface Setting { step?: number; choices?: [string, number][] }
export interface RoomJoint {
  id: string; label?: string; type: JointType; lower: number; upper: number;
  neutral: JointValue; locked?: boolean; assumed?: boolean;
  /** Moved by the operator while working (a joystick, a pedal: the manifest kind "control"), not set up before use. */
  control?: boolean;
  /** Signed unit axis in the joint mount frame. Ball joints use three angles. */
  axis?: number[] | null;
  /** As in the description file (shared/manifest.ts): what moves it, the words for its two ends, and where the component's own page
   *  first shows it when that is not where it is stored. */
  follows?: Follows; says?: [string, string]; shown?: number;
  /** It is a setting of the whole model (simulations/layouts/index.ts). */
  setting?: Setting;
}
/** A connection point of a release (a D_ datum with a port, shared/manifest.ts ManifestPort); its position is the datum's. */
export interface RoomPort { id: string; label: string; class: string; dir: "in" | "out" | "both"; wiring: "cord" | "fixed" | "both";
  count: number; load?: number; rating?: number }
/** The kinds a release is placed as: its first role (assets/<asset>/component.toml). */
export const KINDS = ["station", "display", "desk", "equipment", "furniture", "building"] as const;
/** Whether a release states a role: how general code finds what it needs, never by an asset's name. */
export const hasRole = (release: Pick<RoomRelease, "roles">, role: string) => !!release.roles?.includes(role);
/** What Synergon reads of an asset beside its roles: its component.toml's [carried.synergon] table. display-centre: the
 *  member a reading of its display is bound to (shared/assessment.ts); located-by: the parameter records that locate an end
 *  of a sight line, "eye" for the seated eye and a screen's id for that screen (server/assess.ts); carries: the asset of the boxes it carries (packages/place/cargo.ts);
 *  in-a-scene: the parts tagged "surroundings" that a scene shows all the same (shared/surroundings.ts); group: its heading in
 *  the list of components, where only this site has it (generator/component-cards.ts). */
export interface RoomCarried { carries?: string; group?: string; "display-centre"?: string; "located-by"?: Record<string, readonly string[]>; "in-a-scene"?: readonly string[] }
export interface RoomRelease {
  /** kind: the release's first role. variant: "wall" or "freestanding", from the roles wall-mounted and freestanding. roles:
   *  all its asset's roles, in order; carried: what Synergon reads of its asset beside them. */
  id: string; label: string; kind: typeof KINDS[number]; roles?: readonly string[]; carried?: RoomCarried;
  asset: string; version: string; digest: string; modelUrl: string; manifestUrl: string; /** Its lighter version for a distance, with the same frames and joints, when it has one. */ lightUrl?: string;
  anchor: RoomPoint; variant?: string; frame?: string;
  members: RoomMember[]; joints: RoomJoint[];
  /** seat: a person can be seated here: a station (the role station; its own binding, the rig binding) or a plain seat (the
   *  role seat; the chair binding), when its build has what that binding reads. people: the release is a station and carries
   *  the person packages. A seat without people takes the chair binding, and its person names a release with
   *  people (SitSpot.release). */
  footprint: { min: [number, number]; max: [number, number] }; /** its lowest point below its floor anchor, metres, when it hangs below it */ low?: number;
  /** the floors of a building, from the lowest up (shared/building.ts) */ storeys?: Storey[]; /** the box a building's walls and roof close, over its floor anchor */ inside?: { min: RoomPoint; max: RoomPoint }; /** what one comes to see in a building, for a close view */ near?: { /** where it is looked at from, if the building says: a direction in its own frame */ from?: RoomPoint; label: string; min: RoomPoint; max: RoomPoint }; /** where the front that is taken off a building ends, and the way out of it */ front?: { at: [number, number]; out: [number, number] }; seat?: boolean; people?: boolean;
  /** Where the person packages of a release that has them are served (operator-m/operator-m.avatar.json under it): the digest
   *  of those files, so that a station built again does not make every browser fetch the people again. */
  peopleUrl?: string;
  /** Its ports (connection points), when it has any. */
  ports?: RoomPort[];
  /** The information layer it belongs to (equipment of the cabling layer): viewers show it only while that layer is on. */
  layer?: string;
  /** Its height above the floor anchor, metres (the top of its bounds). */
  height?: number;
  /** Its S_ screens: id, label and the sheet's width × height in metres (design mode lists them). */
  screens?: { id: string; label: string; size: [number, number] }[];
}
/** A release's id, which a scene's thing names as what it is: its component, and from the second edition on the edition after
 *  "@" ("desk", "wall-display@3"; the package's RELEASE_ID). */
export const releaseId = (asset: string, version: string) => version === "1" ? asset : asset + "@" + version;
/** The release a build pin is of: "desk" of "desk@1#<digest>", "wall-display@3" of "wall-display@3#<digest>" ("" when the
 *  text is no pin). */
export function releaseOf(pin: string) {
  const edition = pin.slice(0, Math.max(0, pin.lastIndexOf("#"))), at = edition.lastIndexOf("@");
  return at > 0 ? releaseId(edition.slice(0, at), edition.slice(at + 1)) : edition;
}
/** The releases of an installation's editions (server/room-releases.ts): each build of an edition frozen with what its
 *  component offers, under its release id; the build's own pin is its second key (`build`). A scene names releases only
 *  ("desk", "desk@2"). */
export interface RoomEditions {
  /** The release a build pin stands for (its second key). */
  of(build: string): Release | undefined;
  /** The release of this id that this installation ships, or the one of the same edition whose component names the asked
   *  one as an earlier name (was). */
  current(release: string): Release | undefined;
}
/** The releases of an installation that has none: a catalogue made for a test or a package. */
export const NO_EDITIONS: RoomEditions = { of: () => undefined, current: () => undefined };
/** The builds an installation keeps on its disk beside the ones it ships. */
export interface RoomArchive {
  /** The archive's folder. */
  folder: string;
  /** Every build on the disk that this release does not ship. */
  old(): string[];
  /** Deletes a build from the disk, the catalogue and the served files, and its releases (at the start: server/housekeeping.ts). */
  discard(digest: string): void;
}
export interface RoomCatalog {
  archive?: RoomArchive;
  /** The releases of its editions (NO_EDITIONS in a catalogue made for a test or a package). */
  editions: RoomEditions;
  /** Whether an edition may be served on the public site. */
  transfer?: { describe(pin: string): { redistributable: boolean } };
  releases: RoomRelease[];
  /** Positions in the posed asset frame measured from its declared floor anchor. */
  point(asset: AssetPlace, member: string): RoomPoint;
  jointAxesInRoom?(asset: AssetPlace, joints: RoomJoint[]): Record<string,RoomPoint>;
  /** The person packages of a release that has them (a station's): `asset` needs only its release. */
  configureOperator?(asset:Pick<AssetPlace,"release">, prior:PersonState, patch:OperatorPatch):PersonState;
  operatorOptions?(asset:Pick<AssetPlace,"release">, state:PersonState):OperatorOptions;
  defaultPerson?(asset: Pick<AssetPlace,"release">): PersonState;
  /** The seated person's eyes' midpoint in the posed asset frame (from its floor anchor). */
  eye?(asset: AssetPlace, state: PersonState): RoomPoint;
  /** The eyes' midpoint of a person seated in a plain chair, in the posed asset frame of the chair (from its floor anchor).
   *  release: the release whose person packages measure the person; around: the scene around the chair, resolved
   *  (shared/room-sit.ts sitAround). */
  chairEye?(chair: AssetPlace, release: string, state: PersonState, around: ChairAround): RoomPoint;
  /** The numbers of person.report (shared/person-report.ts) for a person seated at a station, in a task chair or standing. */
  stationReport?(asset: AssetPlace, state: PersonState): StationReport;
  chairSeat?(chair: AssetPlace, release: string, state: PersonState, around: ChairAround): ChairSeat;
  standReport?(spot: StandSpot, state: PersonState, targets: StandPoints): StandReport;
  /** A release's description file and node tree, and its floor anchor (shared/room-sit.ts reads posed frames from them). */
  asset?(placed: Pick<AssetPlace, "release">): { manifest: Manifest; nodes: KNode[]; anchor: RoomPoint; roles?: readonly string[] } | undefined;
  /** A standing person's eyes' midpoint in the room, its look and pointing targets given as room points. */
  standEye?(spot: StandSpot, state: PersonState, targets: StandPoints): RoomPoint;
  /** The release's S_ screens with their posed size, flatness and facing (live screen content). */
  surfaces?(asset: AssetPlace): SurfaceInfo[];
  /** A member's posed frame axes (its x, y and z) as unit vectors in the room frame. A screen's sheet lies in its y–z
   *  plane and faces −x. */
  axes?(asset: AssetPlace, member: string): [RoomPoint, RoomPoint, RoomPoint];
  /** A survey measure of a person's body from its package's shape model (for example eyeheightsitting, millimetres). */
  bodyMeasure?(asset: Pick<AssetPlace,"release">, state: PersonState, measure: string): number | undefined;
  /** A parameter record of the release's description file: its class, unit and stated range (null: none stated). */
  parameter?(asset: Pick<AssetPlace,"release">, key: string): { class: string; unit: string; range: number | null } | undefined;
}

/** A vector of a placed asset's frame in the room: the package's placement arithmetic (compose), turned by yaw. A zero comes
 *  back as +0 where the rotation alone would give -0. */
export function roomVector(yaw:number, local:RoomPoint): RoomPoint {
  return compose({ pos: [0, 0, 0], turn: yaw }, { pos: local }).pos as RoomPoint;
}
/** A point of a placed asset's frame in the room: the package's compose, bit for bit the formula before step 5. */
export function roomPoint(asset: Pick<AssetPlace, "x" | "y" | "z" | "yaw">, local: RoomPoint): RoomPoint {
  return compose({ pos: [asset.x, asset.y, asset.z ?? 0], turn: asset.yaw }, { pos: local }).pos as RoomPoint;
}
