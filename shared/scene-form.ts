// Today's room document (shared/scene.ts) as a scene in the one form of every program (shared/components/src/scene.ts),
// and back. A proof that the form holds every room, and the tool that rewrites them once; it goes when the server reads
// scenes itself. What is neither the scene's nor beside it is in DROPPED, with the reason.
import { things, type Link, type Scene, type Settings, type Thing } from "./components/src/scene.ts";
import { contentShapeOk } from "./room-content.ts";
import { aimsOf, reachesOf } from "./person-aims.ts";
import type { Pin } from "./components/src/release.ts";
import { ROOM, SCENE_FORMAT, type SceneDoc } from "./scene.ts";
import { drawnBy } from "./scene-reader.ts";

type Raw = Record<string, any>;
/** What is said about a room, kept beside it: its design decisions, how often it was edited, and which run of another scene
 *  plays on its screens (that belongs to what plays, not to what is arranged). */
export interface Beside { readonly scene: string; readonly version: number; readonly design?: Raw; readonly runs?: Raw;
  /** The lamps and the pictures of things that have gone, until an undo brings the thing back. They go when a change takes
   *  them along and undo returns them (PLACE-2, step 4). */
  readonly waiting?: { readonly lamps?: Raw; readonly shows?: Raw };
  /** Content this release cannot read, as it was found: kept, and shown nowhere. */
  readonly unread?: { readonly content: unknown } }
export const DROPPED: Readonly<Record<string, string>> = {
  "lock": "a scene follows the library; no old builds are kept for it",
};
/** The components Synergon draws itself, from their settings and not from a model. */
export const DRAWN = ["room", "wall", "door", "window", "workstation", "person", "cable-way", "another-scene", "web-page"] as const;
/** A source of content stands among the things, without a place, and a screen points at it; its name may not meet a thing's. */
const SHOWN = "shown.";

const some = (key: string, x: object | undefined) => x !== undefined && Object.keys(x).length > 0 ? { [key]: x } : {};
/** "desk@2" is the desk in its second edition: the same thing otherwise set (a dark top, a larger screen), and no older
 *  build. The edition is a setting like any other until the component offers what it stands for; the first is not said. */
const FIRST = "1";
const split = (release: string): [string, { edition?: string }] => { const [is, edition = FIRST] = release.split("@") as [string, string?]; return [is, edition === FIRST ? {} : { edition }]; };

/** Whether a content block holds only what a scene has a word for: apps and pages, and the screens that show them. */
const legible = (c: unknown) => contentShapeOk(c) && Object.keys(c as object).every((k) => k === "sources" || k === "shows") && Object.values((c as unknown as Raw).sources as Raw).every((s) => s.kind === "app" || s.kind === "page");
export function toScene(doc: SceneDoc): { scene: Scene; beside: Beside } {
  const { ceiling, parts: own = {}, ...light } = (doc.lighting ?? {}) as Raw, unread = doc.content !== undefined && !legible(doc.content) && { content: doc.content as unknown }, { sources = {}, shows: on = {} } = (unread ? {} : doc.content ?? {}) as Raw, shows: Raw = Object.fromEntries(Object.entries(on as Raw).map(([id, screens]) => [id, Object.fromEntries(Object.entries(screens as Raw).map(([k, { source, view }]) => [k, { to: SHOWN + source, ...(view !== undefined && { view }) }]))]));
  // The lamps and the screens of one thing are that thing's settings, wherever it stands.
  const ofThing = (id: string) => ({ ...(own[id] && { light: own[id] }), ...(shows[id] && { shows: shows[id] }) });
  const thing = (id: string, p: Raw, parent?: string): Thing => {
    const { is, kind, label, at, parts, ...x } = p, inner = some("parts", parts && table(parts, id));
    const out = (type: string, set: Raw, place = at) => ({ is: type, ...(label !== undefined && { label }), ...(place && { at: place }), ...some("set", set), ...inner }) as Thing;
    if (is !== undefined) { const { pose, ...rest } = x; if (Object.keys(rest).length) throw new Error(id + ": no place for " + Object.keys(rest).join(", ")); const [type, edition] = split(is); return out(type, { ...edition, ...pose, ...ofThing(id) }); }
    if (kind === "person") { const { state: { preset, aims: there, ...state }, drawn_by, aims = there } = x; return out("person", { ...state, ...(preset !== null && { preset }), ...(drawn_by && { drawn_by: split(drawn_by)[0] }), ...(aims && { reaches: reachesOf(aims, parent) }) }); }
    // Its walls are things of the floor, named for life; the room lists them, one for each edge, and another room may list
    // one too (in `walls`: its parts hold only the walls it draws). A room stands where `at` says, else at the scene's origin.
    if (kind === ROOM) { const { walls: order, ...y } = x; return { is: ROOM, ...(label !== undefined && { label }), at: at ?? { pos: [0, 0, 0] }, set: { ...y, walls: ((order as string[] | undefined) ?? Object.keys(parts)).map((to) => ({ to })), ...(ceiling && { ceiling }) } } as Thing; }
    return out(kind === "tray" ? "cable-way" : kind, x);
  };
  const table = (parts: Raw, parent?: string): Record<string, Thing> => Object.fromEntries(Object.entries(parts).flatMap(([id, p]) => [[id, thing(id, p, parent)], ...(p.kind === ROOM ? Object.entries(p.parts as Raw).map(([w, x]) => [w, thing(w, x)]) : [])]));
  const shown = Object.entries(sources as Raw).map(([id, { kind, label, run: _, ...set }]) => [SHOWN + id, { is: kind === "app" ? "another-scene" : "web-page", label, set }]);
  const runs = Object.fromEntries(Object.entries(sources as Raw).flatMap(([id, s]) => s.run === undefined ? [] : [[id, s.run]]));
  const here = things({ parts: table(doc.parts) }).parts, gone = (x: Raw) => Object.fromEntries(Object.entries(x).filter(([id]) => !here.has(id)));
  const waiting = { ...some("lamps", gone(own)), ...some("shows", gone(shows)) };
  const connections = Object.fromEntries(Object.entries(doc.connections ?? {}).map(([id, { carrier, ...k }]) => [id, { ...k, by: carrier } as Link]));
  const scene = { format: "scene/1", id: doc.id, label: doc.name, conditions: some("light", light), parts: { ...table(doc.parts), ...Object.fromEntries(shown) }, ...some("connections", connections) } as unknown as Scene;
  return { scene, beside: { scene: doc.id, version: doc.version, ...(doc.design && { design: doc.design }), ...some("runs", runs), ...some("waiting", waiting), ...(unread && { unread }) } };
}

/** The room document a scene came from; `lock`: the builds the library holds now. */
export function toDoc(scene: Scene, beside: Beside, lock: readonly Pin[]): SceneDoc {
  const release = (is: string, edition = FIRST) => lock.find((p) => p.id === is + "@" + edition)?.id ?? is + "@" + edition, own: Raw = { ...beside.waiting?.lamps }, sources: Raw = {};
  const pictures = (on: Raw) => Object.fromEntries(Object.entries(on).map(([k, { to, view }]) => [k, { source: to.slice(SHOWN.length), ...(view !== undefined && { view }) }]));
  const shows: Raw = Object.fromEntries(Object.entries(beside.waiting?.shows ?? {}).map(([id, on]) => [id, pictures(on as Raw)]));
  let ceiling: Raw | undefined;
  // a wall is in the parts of the room that draws it; another room that shares it names it in `walls`
  const by = drawnBy(Object.entries(scene.parts).filter(([, t]) => t.is === ROOM).map(([id, t]) => ({ id, walls: ((t.set?.walls ?? []) as { to: string }[]).map((w) => w.to) })));
  const part = (id: string, t: Thing, parent?: string): Raw => {
    const x = { ...t.set } as Raw, label = t.label === undefined ? {} : { label: t.label }, at = t.at ? { at: t.at } : {}, inner = t.parts ? { parts: table(t.parts, id) } : {};
    if (t.is === "person") { const { drawn_by, reaches, ...state } = x, station = drawn_by ? undefined : parent, aims = reaches && { aims: aimsOf(reaches, station) }; return { kind: "person", ...label, state: { ...state, preset: state.preset ?? null, ...(station && aims) }, ...(drawn_by && { drawn_by: release(drawn_by) }), ...(!station && aims), ...at }; }
    if (t.is === ROOM) {
      // the scene's ceiling lights are the first room's, as the reader takes them
      const { ceiling: lights, walls, ...room } = x;
      ceiling ??= lights;
      const names = walls.map(({ to }: { to: string }) => to), own = names.filter((n: string) => by.get(n) === id);
      const at = t.at && "pos" in t.at ? t.at : undefined, placed = at && (at.pos.some((n) => n !== 0) || at.turn) ? { at } : {};
      return { kind: ROOM, ...label, ...placed, ...room, ...(own.length < names.length && { walls: names }), parts: Object.fromEntries(own.map((to: string) => [to, part(to, scene.parts[to]!)])) };
    }
    if (t.is === "cable-way") return { kind: "tray", ...label, ...x };
    if ((DRAWN as readonly string[]).includes(t.is)) return { kind: t.is, ...label, ...at, ...x, ...inner };
    const { edition, light, shows: on, ...pose } = x;
    if (light) own[id] = light; if (on) shows[id] = pictures(on as Raw);
    return { is: release(t.is, edition), ...label, ...at, pose, ...inner };
  };
  const table = (parts: Readonly<Record<string, Thing>>, parent?: string) => Object.fromEntries(Object.entries(parts).map(([id, t]) => [id, part(id, t, parent)]));
  const placed = Object.entries(scene.parts).filter(([id, t]) => !id.startsWith(SHOWN) && t.is !== "wall");
  for (const [id, t] of Object.entries(scene.parts)) if (id.startsWith(SHOWN)) sources[id.slice(SHOWN.length)] = { kind: t.is === "web-page" ? "page" : "app", label: t.label, ...t.set, ...(beside.runs?.[id.slice(SHOWN.length)] && { run: beside.runs[id.slice(SHOWN.length)] }) };
  const parts = table(Object.fromEntries(placed)), light = scene.conditions.light as Settings | undefined, lighting = { ...(ceiling && { ceiling }), ...light, ...some("parts", own) };
  return {
    format: SCENE_FORMAT, id: scene.id, name: scene.label, version: beside.version, lock: [...lock], parts,
    ...some("connections", Object.fromEntries(Object.entries(scene.connections ?? {}).map(([id, { by, ...k }]) => [id, { ...k, carrier: by }]))),
    ...some("lighting", lighting), ...(beside.unread ? beside.unread : Object.keys(sources).length + Object.keys(shows).length > 0 && { content: { sources, shows } }), ...(beside.design && { design: beside.design }),
  } as unknown as SceneDoc;
}

/** A scene as it is written to disk: as arranged, and what is told about it. The builds of the library it was made with
 *  ("lock") go when a scene follows the library (PLACE-2, step 5). */
export interface Written { readonly arranged: Scene; readonly told: Beside & { readonly lock: readonly Pin[] } }
export const written = (doc: SceneDoc): Written => { const { scene, beside } = toScene(doc); return { arranged: scene, told: { ...beside, lock: doc.lock } }; };
/** The room document of what is on disk. Throws on what is no room scene: check it with faults() first. */
export const unwritten = ({ arranged, told }: Written): SceneDoc => toDoc(arranged, told, told.lock);
