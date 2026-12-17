// For tests only: a stored scene file's record read by hand, and a record's view as a test reads it. The product never
// imports this file. Tests build their scenes of parts directly (newRoom, commands, or the tree by hand).
import type { Scene, Settings, Thing } from "../shared/components/src/scene.ts";
import { aimsOf } from "../shared/person-aims.ts";
import type { RoomCatalog, RoomEditions } from "../shared/room.ts";
import { ROOM, SCENE_FORMAT, type SceneDoc } from "../shared/scene.ts";
import type { SceneView } from "../shared/scene-view.ts";
import { DRAWN, drawnBy, SHOWN } from "../shared/scene-reader.ts";
import { written, type Beside, type Written } from "../shared/scene-form.ts";
import { readFileSync, writeFileSync } from "node:fs";
import { parseRoom, sceneView, type RoomRecord } from "./room-model.ts";
import { followed } from "./scene-today.ts";

type Raw = Record<string, any>;
const some = (key: string, x: object | undefined) => x !== undefined && Object.keys(x).length > 0 ? { [key]: x } : {};
/** The room document a scene in the form came from (shared/scene-form.ts toScene, the other way): for tests that still read
 *  scenes as room documents, until those go (plan 2b, step 3). */
export function toDoc(scene: Scene, beside: Beside): SceneDoc {
  const release = (is: string, edition = "1") => is + "@" + edition, own: Raw = { ...beside.waiting?.lamps }, sources: Raw = {};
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
    format: SCENE_FORMAT, id: scene.id, name: scene.label, version: beside.version, parts,
    ...some("connections", Object.fromEntries(Object.entries(scene.connections ?? {}).map(([id, { by, ...k }]) => [id, { ...k, carrier: by }]))),
    ...some("lighting", lighting), ...(beside.unread ? beside.unread : Object.keys(sources).length + Object.keys(shows).length > 0 && { content: { sources, shows } }), ...(beside.design && { design: beside.design }),
  } as unknown as SceneDoc;
}
/** The room document of a stored scene. Throws on what is no room scene. */
export const unwritten = ({ arranged, told }: Written): SceneDoc => toDoc(arranged, told);
/** A room document read with the library of today (followed), as a document: the same one when nothing changes. */
export const followDoc = (doc: SceneDoc, catalog: RoomCatalog) => { const w = written(doc), f = followed(w, catalog); return { doc: f.written === w ? doc : unwritten(f.written), lost: f.lost }; };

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
