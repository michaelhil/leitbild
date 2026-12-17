// Today's room document (shared/scene.ts) as a scene in the one form of every program (shared/components/src/scene.ts):
// how the templates are still made (server/room-model.ts newRoom) and the old view reads one (shared/scene-view.ts). It goes
// with the room document (plan 2b, step 3); the way back is the tests' (server/test-stored.ts).
import { things, type Link, type Scene, type Thing } from "./components/src/scene.ts";
import type { Told, Written as Stored } from "./components/src/written.ts";
import { contentShapeOk } from "./room-content.ts";
import { reachesOf } from "./person-aims.ts";
import { ROOM, type SceneDoc } from "./scene.ts";
import { SHOWN } from "./scene-reader.ts";

type Raw = Record<string, any>;
/** Synergon's texts about a room, kept beside it: its design decisions, and which run of another scene plays on its screens
 *  (that belongs to what plays, not to what is arranged). */
export interface Texts { readonly design?: Raw; readonly runs?: Raw;
  /** The lamps and the pictures of things that have gone, until an undo brings the thing back. They go when a change takes
   *  them along and undo returns them (PLACE-2, step 4). */
  readonly waiting?: { readonly lamps?: Raw; readonly shows?: Raw };
  /** Content this release cannot read, as it was found: kept, and shown nowhere. */
  readonly unread?: { readonly content: unknown } }
/** What is told about a room: how often it was edited (its version) and Synergon's texts. The scene's name is its
 *  arrangement's id and nowhere else (shared/components/src/written.ts). */
export type Beside = Told<Texts>

const some = (key: string, x: object | undefined) => x !== undefined && Object.keys(x).length > 0 ? { [key]: x } : {};
/** "desk@2" is the desk in its second edition: the same thing otherwise set (a dark top, a larger screen), and no older
 *  build. The edition is a setting like any other until the component offers what it stands for; the first is not said. */
const FIRST = "1";
const split = (release: string): [string, { edition?: string }] => { const [is, edition = FIRST] = release.split("@") as [string, string?]; return [is, edition === FIRST ? {} : { edition }]; };

/** Whether a content block holds only what a scene has a word for: apps and pages, and the screens that show them. */
const legible = (c: unknown) => contentShapeOk(c) && Object.keys(c as object).every((k) => k === "sources" || k === "shows") && Object.values((c as unknown as Raw).sources as Raw).every((s) => s.kind === "app" || s.kind === "page");
export function toScene(doc: SceneDoc): { scene: Scene; beside: Beside } {
  const { ceiling, parts: own = {}, ...light } = (doc.lighting ?? {}) as Raw, unread = doc.content !== undefined && !legible(doc.content) && { content: doc.content as unknown }, { sources = {}, shows: on = {} } = (unread ? {} : doc.content ?? {}) as Raw, shows: Raw = Object.fromEntries(Object.entries(on as Raw).map(([id, screens]) => [id, Object.fromEntries(Object.entries(screens as Raw).map(([k, { source, view }]) => [k, { to: SHOWN + source, ...(view !== undefined && { view }) }]))]));
  const lit = Object.keys(doc.parts).find((id) => (doc.parts[id] as Raw).kind === ROOM);
  // The lamps and the screens of one thing are that thing's settings, wherever it stands.
  const ofThing = (id: string) => ({ ...(own[id] && { light: own[id] }), ...(shows[id] && { shows: shows[id] }) });
  const thing = (id: string, p: Raw, parent?: string): Thing => {
    const { is, kind, label, at, parts, ...x } = p, inner = some("parts", parts && table(parts, id));
    const out = (type: string, set: Raw, place = at) => ({ is: type, ...(label !== undefined && { label }), ...(place && { at: place }), ...some("set", set), ...inner }) as Thing;
    if (is !== undefined) { const { pose, ...rest } = x; if (Object.keys(rest).length) throw new Error(id + ": no place for " + Object.keys(rest).join(", ")); const [type, edition] = split(is); return out(type, { ...edition, ...pose, ...ofThing(id) }); }
    if (kind === "person") { const { state: { preset, aims: there, ...state }, drawn_by, aims = there } = x; return out("person", { ...state, ...(preset !== null && { preset }), ...(drawn_by && { drawn_by: split(drawn_by)[0] }), ...(aims && { reaches: reachesOf(aims, parent) }) }); }
    // Its walls are things of the floor, named for life; the room lists them, one for each edge, and another room may list
    // one too (in `walls`: its parts hold only the walls it draws). A room stands where `at` says, else at the scene's origin.
    // The ceiling lights are the first room's setting alone.
    if (kind === ROOM) { const { walls: order, ...y } = x; return { is: ROOM, ...(label !== undefined && { label }), at: at ?? { pos: [0, 0, 0] }, set: { ...y, walls: ((order as string[] | undefined) ?? Object.keys(parts)).map((to) => ({ to })), ...(ceiling && id === lit && { ceiling }) } } as Thing; }
    return out(kind === "tray" ? "cable-way" : kind, x);
  };
  const table = (parts: Raw, parent?: string): Record<string, Thing> => Object.fromEntries(Object.entries(parts).flatMap(([id, p]) => [[id, thing(id, p, parent)], ...(p.kind === ROOM ? Object.entries(p.parts as Raw).map(([w, x]) => [w, thing(w, x)]) : [])]));
  const shown = Object.entries(sources as Raw).map(([id, { kind, label, run: _, ...set }]) => [SHOWN + id, { is: kind === "app" ? "another-scene" : "web-page", label, set }]);
  const runs = Object.fromEntries(Object.entries(sources as Raw).flatMap(([id, s]) => s.run === undefined ? [] : [[id, s.run]]));
  const here = things({ parts: table(doc.parts) }).parts, gone = (x: Raw) => Object.fromEntries(Object.entries(x).filter(([id]) => !here.has(id)));
  const waiting = { ...some("lamps", gone(own)), ...some("shows", gone(shows)) };
  const connections = Object.fromEntries(Object.entries(doc.connections ?? {}).map(([id, { carrier, ...k }]) => [id, { ...k, by: carrier } as Link]));
  const scene = { format: "scene/1", id: doc.id, label: doc.name, conditions: some("light", light), parts: { ...table(doc.parts), ...Object.fromEntries(shown) }, ...some("connections", connections) } as unknown as Scene;
  return { scene, beside: { version: doc.version, ...(doc.design && { design: doc.design }), ...some("runs", runs), ...some("waiting", waiting), ...(unread && { unread }) } };
}

/** A scene as it is written to disk: as arranged, and what is told about it. */
export type Written = Stored<Texts>
export const written = (doc: SceneDoc): Written => { const { scene, beside } = toScene(doc); return { arranged: scene, told: beside }; };
// (the way back, a room document of a stored scene, is the tests' alone: server/test-stored.ts unwritten)
