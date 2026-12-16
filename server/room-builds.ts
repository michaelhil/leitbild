// A stored scene follows the current releases of its assets (owner, 2026-12-02: no old builds on the server). It is read with
// the library of today (shared/components/src/today.ts): what a release gives a new name gets it, wherever the scene says it,
// and a joint beyond a new limit is set to the limit. What a component no longer has goes out of the scene, that one thing and
// nothing beside it, and is said (owner, 2026-12-16: "yes drop it"); a person whose package lacks a posture, a tone or a control
// gets the package's own. The places, the ids and everything else stay. A release that would take something from a stored scene
// goes back before anything is written (ProjectStore.loses), so the owner decides first. A round that
// moves a scene to new releases clears its undo history (owner, 2026-12-10): nothing in a history spans a release change, so no
// prior state is ever moved. Pure: the store writes (project-store.ts renew).
import { isDeepStrictEqual } from "node:util";
import { today, type Pin } from "../shared/components/src/index.ts";
import { SEATED, STANDING, type RoomCatalog, type RoomPerson, type RoomRelease } from "../shared/room.ts";
import { toDoc, toScene } from "../shared/scene-form.ts";
import { isPerson, lockOrder, type SceneDoc } from "../shared/scene.ts";
import { view } from "../shared/scene-view.ts";
import { draftView, HISTORY_CLEARED, recordOf, ROOM_HISTORY, RoomError, validateAsset, validatePeople, type RoomRecord } from "./room-model.ts";
import { answers } from "./scene-answers.ts";
import { spotOf } from "./scene-edit.ts";
import { lockBuild } from "./scene-lock.ts";

const stays = (why: string) => new RoomError("stays", why, "The scene keeps its builds.");
/** What following counts: values set to a limit, names that changed, placed assets that went to another build; and what went,
 *  a line for each. */
export interface Counts { limited: number; renamed: number; moved: number; lost: string[] }

/** A person's state on the person packages of the release that draws them now, their body within its limits. */
function movePerson(p: RoomPerson, now: RoomRelease | undefined, catalog: RoomCatalog, count: Counts): RoomPerson["state"] {
  if (!now?.people || !catalog.operatorOptions) return p.state;
  const options = catalog.operatorOptions({ release: now.id }, p.state), body = { ...p.state.body }, state = { ...p.state, body }, gone = (what: string) => void count.lost.push(p.id + ": " + what + " has gone");
  if (![STANDING, SEATED, "operating", ...options.postures].includes(p.state.posture)) { gone("posture " + p.state.posture); state.posture = p.seat === undefined ? STANDING : SEATED; }
  if (p.state.style === "dressed" && options.tones.length && !options.tones.some(t => t.id === p.state.tone)) { gone("tone " + p.state.tone); state.tone = options.tones[0]!.id as typeof state.tone; }
  for (const [id, value] of Object.entries(body)) {
    const c = options.controls.find(x => x.id === id);
    if (!c) { gone("body control " + id); delete body[id]; continue; }
    if (value < c.min || value > c.max) { body[id] = Math.min(c.max, Math.max(c.min, value)); count.limited++; }
  }
  return isDeepStrictEqual(state, p.state) ? p.state : state;
}

/** A scene of parts followed to the current releases (the same object when it is on them), and what was counted. Throws
 *  `stays` with the reason when an edition it stands on is not shipped here, or what is left of it breaks a rule of the room. */
export function followDoc(doc: SceneDoc, catalog: RoomCatalog): { doc: SceneDoc; counts: Counts } {
  const counts: Counts = { limited: 0, renamed: 0, moved: 0, lost: [] }, editions = catalog.editions, next = new Map<string, Pin>();
  for (const p of doc.lock) {
    const now = editions.current(p.id);
    if (!now || !catalog.releases.some(r => r.id === now.build)) throw stays(p.id + " is not shipped any more");
    next.set(now.id, { id: now.id, digest: now.digest });
  }
  const lock = lockOrder([...next.values()]);
  if (isDeepStrictEqual(lock, doc.lock)) return { doc, counts };
  const { scene, beside } = toScene(doc), read = today(scene, answers(catalog));
  counts.renamed = read.renamed.length; counts.limited = read.limited.length; counts.lost.push(...read.lost);
  const d = structuredClone(toDoc(read.scene, beside, lock)), before = view(doc, lockBuild(editions)), v = view(d, lockBuild(editions)), release = (pin: string | undefined) => catalog.releases.find(r => r.id === pin);
  for (const a of v.assets) if (before.byId.get(a.id)?.release !== a.release) counts.moved++;
  for (const p of v.people) {
    const part = spotOf(d, p.id)!.part, drawn = p.stand?.release ?? p.sit?.release, state = movePerson(p, release(drawn ?? v.byId.get(p.seat ?? "")?.release), catalog, counts);
    if (isPerson(part) && state !== p.state) part.state = structuredClone(state);
  }
  // The rules every edit is held to. The people are not solved here: one solve takes up to a second on a cold server, and the
  // current packages are the ones every other person is drawn from.
  try { const f = draftView(d, editions); for (const i of f.assets) validateAsset(f, catalog, i); validatePeople(f, catalog); }
  catch (e) { throw stays(e instanceof Error ? e.message : String(e)); }
  return { doc: d, counts };
}

/** A stored record followed to the current releases: the scene as one new revision, with the round's own history entry
 *  (`builds.current`, never offered by Undo). The same record when nothing of it moved. When the round moves a lock entry to
 *  another release, the undo history up to it is cleared (owner, 2026-12-10): the round's entry is then the history's only
 *  one and says why (`cleared`: when, and each edition moved, from and to its release, the digests shortened so that the
 *  text names no release: housekeeping keeps a build while any stored text names its release; `lost`: what went, when
 *  something did). Throws `stays` when the scene
 *  cannot follow. `at`: the round's time. */
export function currentBuilds(record: RoomRecord, catalog: RoomCatalog, at = new Date().toISOString()): { record: RoomRecord; limited: number; counts: Counts } {
  const { doc, counts } = followDoc(record.doc, catalog);
  if (doc === record.doc) return { record, limited: 0, counts };
  const version = record.doc.version + 1, short = (digest: string) => digest.slice(0, 12);
  const moved = record.doc.lock.flatMap(p => {
    const q = doc.lock.find(x => x.id === catalog.editions.current(p.id)?.id);
    return q && (q.digest !== p.digest || q.id !== p.id) ? [{ edition: q.id, ...q.id !== p.id && { was: p.id }, from: short(p.digest), to: short(q.digest) }] : [];
  });
  const entry = { version, command: "builds.current", key: "builds" };
  if (!moved.length) return { record: recordOf({ ...doc, version }, [...record.history, entry].slice(-ROOM_HISTORY), catalog.editions, record.historyStart), limited: counts.limited, counts };
  return { record: recordOf({ ...doc, version }, [{ ...entry, cleared: { at, moved, ...(counts.lost.length && { lost: counts.lost }), note: HISTORY_CLEARED } }], catalog.editions, version - 1), limited: counts.limited, counts };
}
