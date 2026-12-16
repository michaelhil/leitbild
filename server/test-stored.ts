// For tests only: a stored scene file's record read by hand, and a record's view as a test reads it. The product never
// imports this file. Tests build their scenes of parts directly (newRoom, commands, or the tree by hand).
import type { RoomCatalog, RoomEditions } from "../shared/room.ts";
import type { SceneDoc } from "../shared/scene.ts";
import type { SceneView } from "../shared/scene-view.ts";
import { unwritten, written, type Written } from "../shared/scene-form.ts";
import { readFileSync, writeFileSync } from "node:fs";
import { parseRoom, sceneView, type RoomRecord } from "./room-model.ts";

/** A stored record (or a named version) as a test changes it by hand: the room document under "scene". */
export const byHand = (record: any): any => { const { arranged, told, ...rest } = record; return arranged === undefined ? record : { scene: unwritten({ arranged, told } as Written), ...rest }; };
/** Such a record back in the form, the only one the store reads. */
export const inForm = (record: any): any => { const { scene, ...rest } = record; return scene === undefined ? record : { ...written(scene), ...rest }; };
/** A file's record, by hand or in the form, as the store reads it. */
export const readStored = (raw: unknown, editions: RoomEditions): RoomRecord => parseRoom(JSON.stringify(inForm(raw)), editions);
/** A record's view on a catalogue's builds, as every reader takes it (cached by the doc: a test that changes what it
 *  holds takes a copy first, structuredClone). */
export const viewOf = (record: Pick<RoomRecord, "doc">, catalog: Pick<RoomCatalog, "releases">): SceneView => sceneView(record.doc, catalog);
/** A scene file opened by hand, and written back in the form. */
export const openFile = (file: string): any => { const d = JSON.parse(readFileSync(file, "utf8")); return { ...d, record: byHand(d.record) }; };
export const saveFile = (file: string, d: any) => writeFileSync(file, JSON.stringify({ ...d, record: inForm(d.record) }));
/** A scene of a project file as a test reads it and changes it by hand: as the room document. */
export const unpack = (s: Written): SceneDoc => unwritten(s);
export const repack = (s: Written, change: (doc: any) => void) => { const doc = structuredClone(unwritten(s)); change(doc); Object.assign(s, written(doc)); };
