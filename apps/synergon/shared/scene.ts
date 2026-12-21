// The words of a scene's rooms as the view gives them (shared/scene-view.ts): a room with its walls, doors and windows, a
// cable way and a connection, in the shapes shared/room-shape.ts and the cabling layer work on, and the rules for ids. A
// scene itself is in the one form of every program (packages/components/src/scene.ts); Synergon reads it with
// shared/scene-reader.ts. Every number in it is a stored fact; a number the scene leaves out is the rule's
// (shared/room-shape.ts).

/** The one rule for a part's id: a letter, then letters, digits, hyphens and underscores, at most 80 in all. Unique in the
 *  scene, ignoring case. A leading letter keeps JSON's key order (an all-digit key would be put first). */
export const PART_ID_MAX = 80;
export const PART_ID = new RegExp("^[A-Za-z][A-Za-z0-9_-]{0," + (PART_ID_MAX - 1) + "}$");
/** The first room's id, and the walls' (wall-<n>): a new scene's room has wall-0 … wall-<n-1>, counter-clockwise from its
 *  first corner; a wall that comes about later takes the next number the scene does not use, and keeps it. Reserved
 *  elsewhere. */
export const ROOM = "room";
export const wallId = (n: number) => "wall-" + n;
export const reserved = (id: string) => id.toLowerCase() === ROOM || /^wall-[0-9]+$/i.test(id);
/** An asset is placed by its floor datum; no other frame. */
export const FLOOR = "D_floor";

export type Vec3 = [number, number, number];
export interface At { pos: Vec3; turn?: number; frame?: typeof FLOOR }
/** A door or a window in a wall: its offset along the wall from the wall's first corner (`at.pos[0]`), its width, and its
 *  height and sill only when set by name (absent: the rule). */
export interface OpeningPart { kind: "door" | "window"; label?: string; at: { pos: Vec3 }; width: number; height?: number; sill?: number }
/** A wall of the room: its thickness only when set by name, and its openings. Its frame comes from the room's corners. */
export interface WallPart { kind: "wall"; thickness?: number; parts?: Record<string, OpeningPart> }
export interface RoomPart {
  kind: "room"; label?: string; width: number; depth: number; height: number;
  /** Where it stands on the scene's floor (absent: at the scene's origin, unturned; the first room stands there). */
  at?: { pos: Vec3; turn?: number };
  /** Its walls in the order of its corners, when one of them is drawn by another room (`parts` holds those it draws). */
  walls?: string[];
  /** The corners [x, y], counter-clockwise, when the room is not its box. */
  outline?: [number, number][];
  raised_floor?: { void: number };
  /** One thickness for every wall without its own (absent: the rule). */
  wall_thickness?: number;
  parts: Record<string, WallPart>;
}
/** A cable way (a cabling path), in room metres. Written only by layer.set. `way` is its own kind, as given (tray,
 *  trunking, duct, …: a lower-case word); the part's kind is always "tray". */
export interface TrayPart { kind: "tray"; way: string; label?: string; points: Vec3[]; section: [number, number]; carries: string[] }
/** A connection: a cable from the socket a to the socket b, its cable type (`carrier`) and the trays it runs in (`via`). */
export interface SceneConnection { a: { part: string; port: string }; b: { part: string; port: string }; carrier: string; via?: string[] }

/** A table (an object that is no list): the one test of a stored table's shape. */
export const plain = (x: unknown): x is Record<string, any> => !!x && typeof x === "object" && !Array.isArray(x);
