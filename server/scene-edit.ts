// Editing a scene in the one form (shared/components/src/scene.ts): a command's copy of what is arranged and what is told,
// where a thing is in the tree, putting one in at an index and taking it out, an asset's joints and edition, the cabling in
// the cabling layer's words, a person written as its thing. The commands (server/room-model.ts) change their copy with
// these; the way back from an edit is worked out from the scenes before and after it (server/scene-back.ts). Pure: nothing
// here reads the library or throws a command's refusal.

import type { Earth } from "../shared/components/src/model.ts";
import type { End } from "../shared/components/src/parts.ts";
import type { At } from "../shared/components/src/place.ts";
import { apply } from "../shared/components/src/play.ts";
import type { Scene } from "../shared/components/src/scene.ts";
import { aimsOf, reachesOf } from "../shared/person-aims.ts";
import type { Cabling } from "../shared/room-cabling.ts";
import { contentShapeOk, type SceneContent } from "../shared/room-content.ts";
import { editionOf, type RoomPerson } from "../shared/room.ts";
import { DRAWN, SHOWN } from "../shared/scene-reader.ts";
import { isAsset as isAssetPart, isPerson as isPersonPart, plain, ROOM, type SceneDoc, type ScenePart, type SceneConnection, type TrayPart } from "../shared/scene.ts";
import type { Written } from "../shared/scene-form.ts";

type Raw = Record<string, any>;
/** A thing of a command's copy, open to change. */
export interface OpenThing { is: string; label?: string; at?: At | Earth; set?: Raw; parts?: Table }
export type Table = Record<string, OpenThing>;
export interface OpenLink { a: End; b: End; by?: string; via?: readonly string[] }
/** A command's copy of a scene, open to change: what is arranged, and what is told of it (its version and Synergon's texts,
 *  shared/scene-form.ts). */
export interface Draft {
  arranged: Omit<Scene, "conditions" | "parts" | "connections"> & { conditions: Raw; parts: Table; connections?: Record<string, OpenLink> };
  told: { version: number; design?: Raw; runs?: Raw; waiting?: { lamps?: Raw; shows?: Raw }; unread?: { content: unknown } };
}
/** A copy of a stored scene, for a command to change. */
export const draftOf = ({ arranged, told }: Written): Draft => structuredClone({ arranged, told }) as unknown as Draft;
const full = (x: object | undefined): x is object => x !== undefined && Object.keys(x).length > 0;
/** A copy as it is stored: no empty settings, parts or tables beside the things, nothing undefined. */
export function writtenOf({ arranged: { parts, connections, ...arranged }, told: { design, runs, waiting, unread, ...told } }: Draft): Written {
  const thing = ({ set, parts: inner, ...t }: OpenThing): OpenThing => ({ ...t, ...(full(set) && { set }), ...(full(inner) && { parts: table(inner) }) });
  const table = (x: Table): Table => Object.fromEntries(Object.entries(x).map(([id, t]) => [id, thing(t)]));
  const waits = { ...(full(waiting?.lamps) && { lamps: waiting.lamps }), ...(full(waiting?.shows) && { shows: waiting.shows }) };
  return JSON.parse(JSON.stringify({
    arranged: { ...arranged, parts: table(parts), ...(full(connections) && { connections }) },
    told: { ...told, ...(design && { design }), ...(full(runs) && { runs }), ...(full(waits) && { waiting: waits }), ...(unread && { unread }) },
  }));
}
/** Every room carries the scene's ceiling lights, as the room document gave them: the first room's that has any (the reader
 *  takes the first room's). After a command, or an undo of an older one, that changed one room's, they are the same again. */
export function ceilings(d: Draft) {
  const rooms = Object.values(d.arranged.parts).filter(t => t.is === "room"), ceiling = rooms.map(r => r.set?.ceiling).find(c => c !== undefined && c !== null);
  for (const r of rooms) { const { ceiling: _, ...set } = r.set ?? {}; r.set = { ...set, ...(ceiling && { ceiling }) }; }
}
/** Every thing of the tree, in walk order. */
function* every(holder: Table): Generator<OpenThing> { for (const t of Object.values(holder)) { yield t; const inner = sub(t); if (inner) yield* every(inner); } }
/** A setting of each thing `by` names (its lamp, the pictures on its screens) written into the tree: an asset's own; kept for a
 *  thing that is not there (told.waiting, until an undo brings it back); dropped for any other thing. */
function writeEach(d: Draft, key: "light" | "shows", by: Raw) {
  for (const t of every(d.arranged.parts)) if (t.set && key in t.set) delete t.set[key];
  const waits: Raw = {}, as = key === "light" ? "lamps" : "shows";
  for (const [id, x] of Object.entries(by)) {
    const t = spotOf(d.arranged, id)?.thing;
    if (!t) waits[id] = x;
    else if (isAsset(t)) t.set = { ...t.set, [key]: x };
  }
  const { [as]: _, ...rest } = d.told.waiting ?? {};
  d.told.waiting = { ...rest, ...(full(waits) && { [as]: waits }) };
}
/** The lighting written into the scene: daylight, the screens' glow and the lamps are its conditions; every room carries the
 *  ceiling lights (the reader takes the first room's); each lamp is its asset's setting. */
export function writeLighting(d: Draft, { ceiling, parts: lamps = {}, ...light }: Raw) {
  if (full(light)) d.arranged.conditions.light = light; else delete d.arranged.conditions.light;
  for (const t of Object.values(d.arranged.parts)) if (t.is === ROOM) { const { ceiling: _, ...set } = t.set ?? {}; t.set = { ...set, ...(ceiling && { ceiling }) }; }
  writeEach(d, "light", lamps);
}
/** Whether a content block holds only what a scene has a word for: apps and pages, and the screens that show them. */
const legible = (c: SceneContent) => contentShapeOk(c) && Object.keys(c).every(k => k === "sources" || k === "shows") && Object.values(c.sources).every(s => s.kind === "app" || s.kind === "page");
/** The screens' content written into the scene: each source a thing of its own (shown.<id>, without a place), what each
 *  screen shows its asset's setting, an app's run told beside it. A block with what a scene has no word for is kept as it
 *  was given (told.unread) and shown nowhere. */
export function writeContent(d: Draft, c: SceneContent | undefined) {
  for (const id of Object.keys(d.arranged.parts)) if (id.startsWith(SHOWN)) delete d.arranged.parts[id];
  delete d.told.runs; delete d.told.unread;
  if (c !== undefined && !legible(c)) { d.told.unread = { content: c }; writeEach(d, "shows", {}); return; }
  const { sources = {}, shows = {} } = c ?? {}, runs: Raw = {};
  for (const [id, { kind, label, run, ...set }] of Object.entries(sources) as [string, Raw][]) {
    d.arranged.parts[SHOWN + id] = { is: kind === "app" ? "another-scene" : "web-page", label, ...(full(set) && { set }) };
    if (run !== undefined) runs[id] = run;
  }
  if (full(runs)) d.told.runs = runs;
  const pictures = (on: Raw) => Object.fromEntries(Object.entries(on).map(([k, { source, view }]) => [k, { to: SHOWN + source, ...(view !== undefined && { view }) }]));
  writeEach(d, "shows", Object.fromEntries(Object.entries(shows).map(([id, on]) => [id, pictures(on)])));
}
/** Takes a thing out, with all it holds, everything pointing at it and every connection to it (the package's apply). */
export function takeAway(d: Draft, id: string) {
  d.arranged = apply(d.arranged, { remove: [id] });
}

/** Whether a thing is a built asset (a component of the library), not one Synergon draws from its settings. */
export const isAsset = (t: Pick<OpenThing, "is">) => !(DRAWN as readonly string[]).includes(t.is);
/** An asset's joint settings: its settings but its edition, its lamp and what its screens show. */
export function poseOf(t: OpenThing): Raw {
  const { edition: _e, light: _l, shows: _s, ...pose } = t.set ?? {};
  return pose;
}
/** An asset's joints set anew; its edition, lamp and screens stay. */
export function setPose(t: OpenThing, pose: Raw) {
  const { edition, light, shows } = t.set ?? {};
  t.set = { ...(edition !== undefined && { edition }), ...pose, ...(light !== undefined && { light }), ...(shows !== undefined && { shows }) };
}
/** An asset made another edition of a component ("desk@2"): the first edition is not said. */
export function setEdition(t: OpenThing, edition: string) {
  const [is, n = "1"] = edition.split("@") as [string, string?], { edition: _, ...set } = t.set ?? {};
  t.is = is;
  t.set = { ...(n !== "1" && { edition: n }), ...set };
}
/** An asset as a thing: a component in an edition ("desk@2"), placed, its joints set. */
export function assetThing(edition: string, label: string, at: At, pose: Raw): OpenThing {
  const t: OpenThing = { is: "", label, at };
  setEdition(t, edition); setPose(t, pose);
  return t;
}

/** Where a thing is: the table that holds it, its parent (absent: the root) and its index in that table. */
export interface Spot { id: string; thing: OpenThing; parent?: string; index: number; holder: Table }
const sub = (t: OpenThing): Table | undefined => plain(t.parts) ? t.parts : undefined;
/** Where a thing is in the tree, or undefined. */
export function spotOf(scene: { parts: Table }, id: string): Spot | undefined {
  const walk = (holder: Table, parent?: string): Spot | undefined => {
    let index = 0;
    for (const [k, t] of Object.entries(holder)) {
      if (k === id) return { id, thing: t, index, holder, ...(parent !== undefined && { parent }) };
      const inner = plain(t) ? sub(t) : undefined, found = inner && walk(inner, k);
      if (found) return found;
      index++;
    }
    return undefined;
  };
  return walk(scene.parts);
}
/** Every thing in the tree by its id folded to lower case (ids are unique ignoring case): its id and the thing. */
export function byFoldedId(scene: { parts: Table }): Map<string, { id: string; thing: OpenThing }> {
  const out = new Map<string, { id: string; thing: OpenThing }>(), walk = (holder: Table) => { for (const [k, t] of Object.entries(holder)) { out.set(k.toLowerCase(), { id: k, thing: t }); const inner = plain(t) ? sub(t) : undefined; if (inner) walk(inner); } };
  walk(scene.parts);
  return out;
}
/** Every id in the tree, folded to lower case. */
export const foldedIds = (scene: { parts: Table }): Set<string> => new Set(byFoldedId(scene).keys());
/** The history key of a thing: person/<id> for a person, part/<id> for every other thing. */
export const keyOf = (id: string, t: Pick<OpenThing, "is">) => (t.is === "person" ? "person/" : "part/") + id;
export const idOfKey = (key: string) => key.slice(key.indexOf("/") + 1);
/** The things and people a thing holds, deepest last, each with its key, in walk order. */
export function held(t: OpenThing): { id: string; key: string; thing: OpenThing }[] {
  const out: { id: string; key: string; thing: OpenThing }[] = [];
  const walk = (x: OpenThing) => { for (const [k, q] of Object.entries(sub(x) ?? {})) { out.push({ id: k, key: keyOf(k, q), thing: q }); walk(q); } };
  walk(t);
  return out;
}
/** Puts a thing into a table at an index (clamped), keeping the order of the others: the table is rebuilt in place, as JSON
 *  keeps keys in insertion order (ids start with a letter). */
export function insertAt(holder: Table, id: string, t: OpenThing, index: number) {
  const entries = Object.entries(holder).filter(([k]) => k !== id);
  for (const [k] of entries) delete holder[k];
  delete holder[id];
  entries.splice(Math.max(0, Math.min(index, entries.length)), 0, [id, t]);
  for (const [k, v] of entries) holder[k] = v;
}
/** The table a thing's parts go in (made when it has none): the root for no parent. */
export function tableOf(scene: { parts: Table }, parent: string | undefined): Table | undefined {
  if (parent === undefined) return scene.parts;
  const s = spotOf(scene, parent);
  return s ? s.thing.parts ??= {} : undefined;
}
/** Takes a thing (and all it holds) out of its table, to put it elsewhere; an emptied table of parts goes too, so that a seat
 *  whose person left stores no empty `parts`. */
export function takeOut(scene: { parts: Table }, id: string): Spot | undefined {
  const s = spotOf(scene, id);
  if (!s) return undefined;
  delete s.holder[id];
  if (s.parent !== undefined && !Object.keys(s.holder).length) { const p = spotOf(scene, s.parent)?.thing; if (p && p.parts === s.holder) delete p.parts; }
  return s;
}

/** The first room, as the reader takes it (shared/scene-reader.ts): the first room among the things. */
export const firstRoom = (scene: { parts: Table }): OpenThing | undefined => Object.values(scene.parts).find(t => t.is === ROOM);
/** A tray of the cabling layer as a cable way among the things. */
export const cableWay = ({ kind: _, label, ...set }: TrayPart): OpenThing => ({ is: "cable-way", ...(label !== undefined && { label }), set });
/** A connection of the cabling layer as a connection of the scene: its carrier is what it is "by". */
export const linkOf = ({ carrier, ...k }: SceneConnection): OpenLink => ({ ...k, by: carrier });
/** The cabling of a scene in the cabling layer's words, a copy: the first room's raised floor, the cable ways by id in root
 *  order, the connections. */
export function cablingIn(scene: Draft["arranged"]): Cabling {
  const floor = firstRoom(scene)?.set?.raised_floor, trays: Cabling["trays"] = {};
  for (const [id, t] of Object.entries(scene.parts)) if (t.is === "cable-way") trays[id] = structuredClone({ kind: "tray", ...(t.label !== undefined && { label: t.label }), ...t.set } as TrayPart);
  const connections = Object.fromEntries(Object.entries(scene.connections ?? {}).map(([w, { by, ...k }]) => [w, structuredClone({ ...k, carrier: by })])) as Cabling["connections"];
  return { ...(floor && { raised_floor: { ...floor } }), trays, connections };
}
/** The one tray-id rule (REVIEW-D-2 m-i): a tray's id is no other thing's (ignoring case). The first of `trays` whose id a
 *  thing other than a cable way holds now, or undefined. layer.set refuses such a tray. */
export function trayClash(scene: { parts: Table }, trays: string[]): { tray: string; id: string } | undefined {
  const now = byFoldedId(scene);
  for (const tray of trays) { const t = now.get(tray.toLowerCase()); if (t && t.thing.is !== "cable-way") return { tray, id: t.id }; }
  return undefined;
}

/** A person's own aims, in the view's words: those of a person in a chair or standing (a person operating a station keeps
 *  its aims in its state). */
export function ownAims(t: OpenThing, parent: string | undefined): Raw | undefined {
  const { drawn_by, reaches } = t.set ?? {};
  return reaches && (drawn_by !== undefined || parent === undefined) ? aimsOf(reaches, undefined) as Raw : undefined;
}
/** A person edit written into the tree. The person commands work out a person in the view's shape (shared/scene-view.ts:
 *  in a seat, in a chair with the build that draws it, or standing); this writes it as its thing: in its seat, or standing
 *  at the root (`at`, its heading the turn), `drawn_by` the component of the build that draws it, its aims as what it
 *  reaches for. It keeps its place when it stays where it was (in the same seat, or standing); a person that stands up goes
 *  to the end of the root, one that sits down into its seat. */
export function writePerson(scene: { parts: Table }, p: RoomPerson) {
  const { preset, aims: own, ...state } = structuredClone(p.state) as RoomPerson["state"] & { aims?: unknown }, spot = p.sit ?? p.stand, parent = p.seat;
  const aims = spot?.aims ?? own, drawnBy = spot && (editionOf(spot.release) || spot.release).split("@")[0];
  const t: OpenThing = { is: "person", label: p.label, ...(p.stand && { at: { pos: [p.stand.x, p.stand.y, 0], turn: p.stand.heading } }),
    set: { ...state, ...(preset !== null && preset !== undefined && { preset }), ...(drawnBy && { drawn_by: drawnBy }), ...(aims && { reaches: reachesOf(structuredClone(aims) as never, parent) }) } };
  const was = spotOf(scene, p.id);
  if (was && was.parent === parent) was.holder[p.id] = t;
  else {
    if (was) takeOut(scene, p.id);
    const holder = tableOf(scene, parent);
    if (!holder) throw new Error(p.id + " sits at " + parent + ", which is not in the scene.");
    insertAt(holder, p.id, t, parent === undefined ? Object.keys(holder).length : 0);
  }
}

/** The editions a room document uses: each asset's `is` and each person's `drawn_by`, in walk order. It goes with the room
 *  document (plan 2b, step 3). */
export function uses(doc: Pick<SceneDoc, "parts">): string[] {
  const out = new Set<string>();
  const walk = (holder: Record<string, ScenePart>) => {
    for (const p of Object.values(holder)) {
      if (!plain(p)) continue;
      if (isAssetPart(p)) out.add(p.is);
      else if (isPersonPart(p) && typeof p.drawn_by === "string") out.add(p.drawn_by);
      const inner = (p as { parts?: unknown }).parts;
      if (plain(inner)) walk(inner as Record<string, ScenePart>);
    }
  };
  walk(doc.parts);
  return [...out];
}
