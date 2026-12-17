// For tests only: the room document of the releases before plan 2b (synergon-scene/1), which some tests still read and write
// scenes as, and the way between it and the one form a scene is stored in; a stored scene file's record read by hand; a
// record's view as a test reads it. The product never imports this file and has no room document.
import type { Link, Scene, Settings, Thing } from "../shared/components/src/scene.ts";
import { aimsOf, reachesOf } from "../shared/person-aims.ts";
import type { PersonState } from "../shared/person-state.ts";
import type { JointValue } from "../shared/pose.ts";
import type { SceneContent } from "../shared/room-content.ts";
import type { RoomCatalog, RoomEditions, RoomLighting, SitAims, StandAims } from "../shared/room.ts";
import { FLOOR, plain, ROOM, type At, type RoomPart, type SceneConnection, type TrayPart, type WallPart, type OpeningPart } from "../shared/scene.ts";
import type { SceneView } from "../shared/scene-view.ts";
import { DRAWN, drawnBy, SHOWN, type Told, type Written } from "../shared/scene-reader.ts";
import { readFileSync, writeFileSync } from "node:fs";
import { parseRoom, sceneView, type RoomRecord } from "./room-model.ts";

export const SCENE_FORMAT = "synergon-scene/1" as const;
/** A placed asset: an edition (`is`, "desk@1"), its place by its floor datum, and its pose. It may hold a person, when it is
 *  a seat. */
export interface AssetPart { is: string; label: string; at: At & { frame: typeof FLOOR }; pose: Record<string, JointValue>; parts?: Record<string, PersonPart> }
/** A desk and its seat placed as one thing. */
export interface WorkstationPart { kind: "workstation"; label: string; at: At; parts: Record<string, AssetPart> }
/** A person: seated in the seat that holds it, or standing at the root (`at`, its turn the heading). */
export interface PersonPart { kind: "person"; label: string; state: PersonState; drawn_by?: string; aims?: StandAims | SitAims; at?: At }
export type ScenePart = AssetPart | WorkstationPart | PersonPart | RoomPart | WallPart | OpeningPart | TrayPart;
export interface SceneDoc {
  format: typeof SCENE_FORMAT;
  id: string; name: string; version: number;
  parts: Record<string, ScenePart>;
  connections?: Record<string, SceneConnection>;
  lighting?: RoomLighting;
  content?: SceneContent;
  design?: Record<string, unknown>;
}
/** What kind of part a part is: "asset" (it has `is`), else its `kind` ("" when it has neither). */
export const partKind = (p: unknown): string => plain(p) ? typeof p.is === "string" ? "asset" : typeof p.kind === "string" ? p.kind : "" : "";
export const isAsset = (p: ScenePart | undefined): p is AssetPart => !!p && "is" in p && typeof p.is === "string";
export const isPerson = (p: ScenePart | undefined): p is PersonPart => !!p && (p as PersonPart).kind === "person";
/** The first room of a document. */
export const room = (scene: Pick<SceneDoc, "parts">) => Object.values(scene.parts).find(p => (p as RoomPart).kind === ROOM) as RoomPart | undefined;

type Raw = Record<string, any>;
const some = (key: string, x: object | undefined) => x !== undefined && Object.keys(x).length > 0 ? { [key]: x } : {};
/** "desk@2" is the desk in its second edition; the first is not said. */
const FIRST = "1";
const split = (release: string): [string, { edition?: string }] => { const [is, edition = FIRST] = release.split("@") as [string, string?]; return [is, edition === FIRST ? {} : { edition }]; };

/** A room document as a scene in the form: its rooms and walls, assets with their joints, lamps and screens as their
 *  settings, people, cable ways, the content's sources as things of their own (shown.<id>), and what is told beside it. A
 *  lamp or a screen of a thing the document does not hold is no setting of anything, and goes. */
export function toScene(doc: SceneDoc): { scene: Scene; beside: Told } {
  const { ceiling, parts: own = {}, ...light } = (doc.lighting ?? {}) as Raw, { sources = {}, shows: on = {} } = (doc.content ?? {}) as Raw, shows: Raw = Object.fromEntries(Object.entries(on as Raw).map(([id, screens]) => [id, Object.fromEntries(Object.entries(screens as Raw).map(([k, { source, view }]) => [k, { to: SHOWN + source, ...(view !== undefined && { view }) }]))]));
  const lit = Object.keys(doc.parts).find((id) => (doc.parts[id] as Raw).kind === ROOM);
  const ofThing = (id: string) => ({ ...(own[id] && { light: own[id] }), ...(shows[id] && { shows: shows[id] }) });
  const thing = (id: string, p: Raw, parent?: string): Thing => {
    const { is, kind, label, at, parts, ...x } = p, inner = some("parts", parts && table(parts, id));
    const out = (type: string, set: Raw, place = at) => ({ is: type, ...(label !== undefined && { label }), ...(place && { at: place }), ...some("set", set), ...inner }) as Thing;
    if (is !== undefined) { const { pose, ...rest } = x; if (Object.keys(rest).length) throw new Error(id + ": no place for " + Object.keys(rest).join(", ")); const [type, edition] = split(is); return out(type, { ...edition, ...pose, ...ofThing(id) }); }
    if (kind === "person") { const { state: { preset, aims: there, ...state }, drawn_by, aims = there } = x; return out("person", { ...state, ...(preset !== null && { preset }), ...(drawn_by && { drawn_by: split(drawn_by)[0] }), ...(aims && { reaches: reachesOf(aims, parent) }) }); }
    if (kind === ROOM) { const { walls: order, ...y } = x; return { is: ROOM, ...(label !== undefined && { label }), at: at ?? { pos: [0, 0, 0] }, set: { ...y, walls: ((order as string[] | undefined) ?? Object.keys(parts)).map((to) => ({ to })), ...(ceiling && id === lit && { ceiling }) } } as Thing; }
    return out(kind === "tray" ? "cable-way" : kind, x);
  };
  const table = (parts: Raw, parent?: string): Record<string, Thing> => Object.fromEntries(Object.entries(parts).flatMap(([id, p]) => [[id, thing(id, p, parent)], ...(p.kind === ROOM ? Object.entries(p.parts as Raw).map(([w, x]) => [w, thing(w, x)]) : [])]));
  const shown = Object.entries(sources as Raw).map(([id, { kind, label, run: _, ...set }]) => [SHOWN + id, { is: kind === "app" ? "another-scene" : "web-page", label, set }]);
  const runs = Object.fromEntries(Object.entries(sources as Raw).flatMap(([id, s]) => s.run === undefined ? [] : [[id, s.run]]));
  const connections = Object.fromEntries(Object.entries(doc.connections ?? {}).map(([id, { carrier, ...k }]) => [id, { ...k, by: carrier } as Link]));
  const scene = { format: "scene/1", id: doc.id, label: doc.name, conditions: some("light", light), parts: { ...table(doc.parts), ...Object.fromEntries(shown) }, ...some("connections", connections) } as unknown as Scene;
  return { scene, beside: { version: doc.version, ...(doc.design && { design: doc.design }), ...some("runs", runs) } };
}
/** A room document as it is written to disk. */
export const written = (doc: SceneDoc): Written => { const { scene, beside } = toScene(doc); return { arranged: scene, told: beside }; };

/** The room document a scene in the form came from (toScene, the other way). */
export function toDoc(scene: Scene, beside: Told): SceneDoc {
  const release = (is: string, edition = "1") => is + "@" + edition, own: Raw = {}, sources: Raw = {}, shows: Raw = {};
  const pictures = (on: Raw) => Object.fromEntries(Object.entries(on).map(([k, { to, view }]) => [k, { source: to.slice(SHOWN.length), ...(view !== undefined && { view }) }]));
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
  for (const [id, t] of Object.entries(scene.parts)) if (id.startsWith(SHOWN)) sources[id.slice(SHOWN.length)] = { kind: t.is === "web-page" ? "page" : "app", label: t.label, ...t.set, ...(beside.runs?.[id.slice(SHOWN.length)] !== undefined && { run: beside.runs[id.slice(SHOWN.length)] }) };
  const parts = table(Object.fromEntries(placed)), light = scene.conditions.light as Settings | undefined, lighting = { ...(ceiling && { ceiling }), ...light, ...some("parts", own) };
  return {
    format: SCENE_FORMAT, id: scene.id, name: scene.label, version: beside.version, parts,
    ...some("connections", Object.fromEntries(Object.entries(scene.connections ?? {}).map(([id, { by, ...k }]) => [id, { ...k, carrier: by }]))),
    ...some("lighting", lighting), ...(Object.keys(sources).length + Object.keys(shows).length > 0 && { content: { sources, shows } }), ...(beside.design && { design: beside.design }),
  } as unknown as SceneDoc;
}
/** The room document of a stored scene. Throws on what is no room scene. */
export const unwritten = ({ arranged, told }: Written): SceneDoc => toDoc(arranged, told);
/** The editions a room document uses: each asset's `is` and each person's `drawn_by`, in walk order. */
export function uses(doc: Pick<SceneDoc, "parts">): string[] {
  const out = new Set<string>();
  const walk = (holder: Record<string, ScenePart>) => {
    for (const p of Object.values(holder)) {
      if (!plain(p)) continue;
      if (isAsset(p)) out.add(p.is);
      else if (isPerson(p) && typeof p.drawn_by === "string") out.add(p.drawn_by);
      const inner = (p as { parts?: unknown }).parts;
      if (plain(inner)) walk(inner as Record<string, ScenePart>);
    }
  };
  walk(doc.parts);
  return [...out];
}

/** A stored record (or a named version) as a test changes it by hand: the room document under "scene". */
export const byHand = (record: any): any => { const { arranged, told, ...rest } = record; return arranged === undefined ? record : { scene: unwritten({ arranged, told } as Written), ...rest }; };
/** Such a record back in the form, the only one the store reads. */
export const inForm = (record: any): any => { const { scene, ...rest } = record; return scene === undefined ? record : { ...written(scene), ...rest }; };
/** A file's record, by hand or in the form, as the store reads it. */
export const readStored = (raw: unknown, editions: RoomEditions): RoomRecord => parseRoom(JSON.stringify(inForm(raw)), editions);
/** A record's view on a catalogue's builds, as every reader takes it (cached by its arranged scene: a test that changes what
 *  it holds takes a copy first, structuredClone). */
export const viewOf = (record: Written, catalog: Pick<RoomCatalog, "releases">): SceneView => sceneView(record, catalog);
/** A scene file opened by hand, and written back in the form. */
export const openFile = (file: string): any => { const d = JSON.parse(readFileSync(file, "utf8")); return { ...d, record: byHand(d.record) }; };
export const saveFile = (file: string, d: any) => writeFileSync(file, JSON.stringify({ ...d, record: inForm(d.record) }));
/** A scene of a project file as a test reads it and changes it by hand: as the room document. */
export const unpack = (s: Written): SceneDoc => unwritten(s);
export const repack = (s: Written, change: (doc: any) => void) => { const doc = structuredClone(unwritten(s)); change(doc); Object.assign(s, written(doc)); };
