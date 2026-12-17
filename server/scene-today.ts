// A scene is read with the library of today (shared/components/src/today.ts; owner, 2026-12-16: no old builds per scene): what a
// release gives a new name gets it wherever the scene says it, a number beyond a new limit is set to the limit, and what a
// component no longer has goes out of the scene, that one thing and nothing beside it, and is said ("yes drop it"). A person
// whose package lacks a posture, a tone or a body control gets the package's own (movePerson). Nothing is written by reading:
// the file takes it at its next change. A release that would take something from a saved scene goes back before anyone opens
// one (ProjectStore.loses). Pure.
import { isDeepStrictEqual } from "node:util";
import { today, type Scene, type Thing, type Things } from "../shared/components/src/index.ts";
import { SEATED, STANDING, type RoomCatalog, type RoomPerson, type RoomRelease } from "../shared/room.ts";
import type { Written } from "../shared/scene-reader.ts";
import { catalogBuilds } from "../shared/scene-view.ts";
import { draftView, HISTORY_CLEARED, recordOf, type RoomRecord } from "./room-model.ts";
import { answers } from "./scene-answers.ts";
import { draftOf, writePerson, writtenOf, type Draft } from "./scene-edit.ts";

/** A person's state on the person packages of the build that draws them now, their body within its limits. */
function movePerson(p: RoomPerson, now: RoomRelease | undefined, catalog: RoomCatalog, lost: string[]): RoomPerson["state"] {
  if (!now?.people || !catalog.operatorOptions) return p.state;
  const options = catalog.operatorOptions({ release: now.id }, p.state), body = { ...p.state.body }, state = { ...p.state, body }, gone = (what: string) => void lost.push(p.id + ": " + what + " has gone");
  if (![STANDING, SEATED, "operating", ...options.postures].includes(p.state.posture)) { gone("posture " + p.state.posture); state.posture = p.seat === undefined ? STANDING : SEATED; }
  if (p.state.style === "dressed" && options.tones.length && !options.tones.some(t => t.id === p.state.tone)) { gone("tone " + p.state.tone); state.tone = options.tones[0]!.id as typeof state.tone; }
  for (const [id, value] of Object.entries(body)) {
    const c = options.controls.find(x => x.id === id);
    if (!c) { gone("body control " + id); delete body[id]; continue; }
    if (value < c.min || value > c.max) body[id] = Math.min(c.max, Math.max(c.min, value));
  }
  return isDeepStrictEqual(state, p.state) ? p.state : state;
}

/** The scene with each thing of an edition this installation has no build of named by that edition ("desk@3"), a component
 *  the library has not, so that today takes it out with all that stands in it and says so: an edition is a thing of its own,
 *  and another edition of the same component never stands in for it. The same scene when every edition has its build. */
function unbuilt(scene: Scene, releases: readonly RoomRelease[]): Scene {
  const builds = catalogBuilds(releases), modelled = new Set(releases.map(r => r.asset));
  let changed = false;
  const walk = (parts: Things): Things => Object.fromEntries(Object.entries(parts).map(([id, t]) => {
    const edition = t.is + "@" + String(t.set?.edition ?? "1"), gone = modelled.has(t.is) && !builds(edition);
    changed ||= gone;
    const next: Thing = gone ? { ...t, is: edition } : t;
    return [id, next.parts ? { ...next, parts: walk(next.parts) } : next];
  }));
  const parts = walk(scene.parts);
  return changed ? { ...scene, parts } : scene;
}

/** A scene read with the library of today, and what went, a line each. `written` is `w` itself when nothing of it changes;
 *  else a copy as it is stored (writtenOf). */
export function followed(w: Written, catalog: RoomCatalog): { written: Written; lost: string[] } {
  const scene = unbuilt(w.arranged, catalog.releases), read = today(scene, answers(catalog)), lost = [...read.lost];
  const now: Written = read.scene === w.arranged ? w : { arranged: read.scene, told: w.told };
  const v = draftView(now, catalog), release = (pin: string | undefined) => catalog.releases.find(r => r.id === pin);
  let d: Draft | undefined = now === w ? undefined : draftOf(now);
  for (const p of v.people) {
    const state = movePerson(p, release(p.stand?.release ?? p.sit?.release ?? v.byId.get(p.seat ?? "")?.release), catalog, lost);
    if (state === p.state) continue;
    d ??= draftOf(now);
    writePerson(d.arranged, { ...p, state: structuredClone(state) });
  }
  return { written: d ? writtenOf(d) : w, lost };
}

/** A stored record read with the library of today: the same record when nothing of its scene changes; else the scene as one
 *  new revision whose history begins there (owner, 2026-12-10: no edit before it can be undone, its names may have gone), with
 *  one entry that says when, and what went. `at`: when this release began. */
export function follow(record: RoomRecord, catalog: RoomCatalog, at: string): RoomRecord {
  const { written: now, lost } = followed(record, catalog);
  return now === record ? record : cleared(now, lost, at);
}
/** A scene that the library of today changed, as a record: one revision on from its own, whose history is the one entry that
 *  says when, and what went. */
export function cleared({ arranged, told }: Written, lost: readonly string[], at: string): RoomRecord {
  const version = told.version + 1;
  return recordOf({ arranged, told: { ...told, version } }, [{ version, command: "builds.current", key: "builds", cleared: { at, ...(lost.length && { lost: [...lost] }), note: HISTORY_CLEARED } }], version - 1);
}
