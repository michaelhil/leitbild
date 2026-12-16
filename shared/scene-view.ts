// The view of a scene: its derived read model, never stored, written or sent as input. Every reader takes it; only writers,
// the drag, the nested object list and the panel walk the tree. Built on the package's tree() (each part's place in the
// room) and the room's shape (shared/room-shape.ts). It keeps the shapes readers had before step 5: an asset as an
// AssetPlace (a placed asset in room coordinates), with the build of today of its edition; a person seated (seat), in
// a chair (sit) or standing (stand).
import type { Tree } from "./components/src/place.ts";
import { editionOf, type AssetPlace, type RoomPerson, type RoomLighting, type RoomRelease } from "./room.ts";
import type { SceneContent } from "./room-content.ts";
import type { RoomPart, SceneConnection, SceneDoc, TrayPart } from "./scene.ts";
import { toScene } from "./scene-form.ts";
import { viewScene, type RoomView } from "./scene-reader.ts";
import type { ShapeOpening, ShapeWall } from "./room-shape.ts";

/** A placed asset as readers take it: room x, y and the unwrapped yaw (degrees), the build pin (`release`) of its edition
 *  (an AssetPlace), and where it sits in the tree. When this installation has no build of the edition, `release` is the
 *  edition itself ("desk@1"), which no build has: readers treat it as an unknown build. */
export interface ViewAsset extends AssetPlace { parent?: string; path: string[] }
export interface SceneView {
  id: string; name: string; version: number;
  /** The first room (none in a scene without one). */
  room: RoomPart | undefined;
  /** The first room's walls and its openings (doors and windows) in walk order, from its shape (shared/room-shape.ts);
   *  none when its outline is malformed (formProblems says why) or the scene has no room. */
  walls: ShapeWall[]; openings: ShapeOpening[];
  assets: ViewAsset[];
  /** Seated people in their seats' tree order, then standing people in root order. */
  people: RoomPerson[];
  trays: Record<string, TrayPart>;
  connections: Record<string, SceneConnection>;
  lighting?: RoomLighting; content?: SceneContent; design?: Record<string, unknown>;
  byId: Map<string, ViewAsset>;
  /** Every thing of the scene, by id: a wall, a person and what a screen shows among them. */
  tree: Tree;
  /** Every room of the scene; "room", "walls" and "openings" are the first one's. */
  rooms: RoomView[];
  /** What is wrong between rooms: a shared wall whose two sides do not meet. */
  problems: string[];
}
/** The build pin ("desk@1#<build digest>") of an edition ("desk@1") here, or undefined when this installation has none. */
export type Builds = (edition: string) => string | undefined;
/** The builds of the library of today, the server's and a viewer's alike (owner, 2026-12-16: a scene follows the library, no
 *  old builds per scene): an edition's first build in the catalogue, which lists what it ships before what a project brought. */
export const catalogBuilds = (releases: readonly RoomRelease[]): Builds => edition =>
  releases.find(r => editionOf(r.id) === edition)?.id;

/** A view with one asset in another place or pose (a drag's step, never stored): its list and `byId` both hold the new one. */
export function withAsset(v: SceneView, a: AssetPlace): SceneView {
  const assets = v.assets.map(x => x.id === a.id ? { ...x, ...a } : x);
  return { ...v, assets, byId: new Map(assets.map(x => [x.id, x])) };
}
/** The first room's first door (a room has at least one) and its first window, if any. */
export const doorOf = (v: Pick<SceneView, "openings">) => v.openings.find(o => o.kind === "door");
export const windowOf = (v: Pick<SceneView, "openings">) => v.openings.find(o => o.kind === "window");

/** The view of a room document, read as a scene in the one form (shared/scene-form.ts, shared/scene-reader.ts). */
export function view(doc: SceneDoc, builds: Builds): SceneView {
  const { scene, beside } = toScene(doc);
  return viewScene(scene, beside, builds);
}
