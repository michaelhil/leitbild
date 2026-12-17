// The store of the releases before this one, <data>/scene-2, holds scenes as they wrote them; this release's store,
// <data>/scene-3 (server/project-store.ts), holds the one form as this release writes it. At the first start scene-3 is made
// once from scene-2 (plan 2b, rule (b) of decision D-61's note): scene-2's projects are copied into a stage, and in every
// scene and named version
//   - a thing names the release it is: its `set.edition` N goes into `is` ("desk@2"; the first edition is unsaid);
//   - a source of what screens show is a part by its own id: "shown.<id>" becomes <id>, or the next free id when another
//     part has it (ignoring case), it is the room's own, a removed object's design decisions are kept under it, or it breaks
//     the source id's rule; its run follows it;
//   - a room after the first keeps no copy of the ceiling: the first room's is the scene's;
//   - what is told beside the scene keeps its version, design decisions and runs: the copy of the scene's id (told.scene),
//     what waited for a removed thing (told.waiting) and content that release could not read (told.unread) go;
//   - its undo steps go: a scene's history starts at its version.
// The saved assessments of synergon-assessment/1 go. Then the stage is renamed into place. scene-2 is never written (only its
// lock is taken, so that the release before has stopped). A start stopped half way leaves a stage, which the next one
// removes. A file this release still cannot read stays as it was, for the store to count (store.selfCheck.unreadable, and
// the deploy goes back). scene-3/converted.json says which release made it, from scene-2's projects as they were when
// (`from`, their newest change time), and what it changed; the first start logs that. A deploy gone back to the release
// before writes scene-2 again: the next start after that (scene-2's projects changed), or another release's start after a
// conversion that left a file unread, sets scene-3 aside as scene-3.replaced-<time>, never deleting it, and makes it afresh.
//   bun server/convert-store.ts --count <data>   what the conversion would change, reading only
// This file goes with scene-2, in the release after the owner has deleted scene-2.
import { cpSync, existsSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { LIVE_PATTERNS } from "../shared/room-content.ts";
import { reserved, ROOM } from "../shared/scene.ts";
import { lockDataFolder } from "./data-lock.ts";
import { sceneFile, STORE, versionFile } from "./project-store.ts";
import { parseRoom } from "./room-model.ts";

/** The store scene-3 is made from: a literal name, never computed. */
export const PREVIOUS = "scene-2";
/** What the conversion changed. Files: `scenes` and `versions` converted, `unread` left as they were. In them: `editions`,
 *  things that said their edition as a setting; `sources`, sources named by their own id, `renamed` of them by another;
 *  `ceilings`, copies of the ceiling in rooms after the first; `told`, copies of the scene's id; `leftovers`, scenes and
 *  versions with something waiting or unread beside them; `steps`, undo steps. `assessments`, saved assessments of /1 with
 *  their `runs`. */
export interface Counts { scenes: number; versions: number; unread: number; editions: number; sources: number; renamed: number; ceilings: number; told: number; leftovers: number; steps: number; assessments: number; runs: number }
/** scene-3/converted.json: the counts, the release that made the store and scene-2's projects' newest change time then. */
export interface Converted extends Counts { release: string; from: number }
/** Nothing counted yet. */
export const counts = (): Counts => ({ scenes: 0, versions: 0, unread: 0, editions: 0, sources: 0, renamed: 0, ceilings: 0, told: 0, leftovers: 0, steps: 0, assessments: 0, runs: 0 });

type Raw = Record<string, any>;
const isObj = (x: unknown): x is Raw => typeof x === "object" && x !== null && !Array.isArray(x);
const OLD = /^shown\./, OLD_ASSESSMENTS = "synergon-assessment/1";

/** A thing, and the things in it, named by the release each is. */
function released(t: unknown, n: Counts): unknown {
  if (!isObj(t)) return t;
  let out: Raw = t;
  if (isObj(t.set) && Object.hasOwn(t.set, "edition")) {
    const { edition, ...set } = t.set, version = String(edition);
    n.editions++;
    // the thing's keys in their order: `is` named by its release, `set` without the edition (and gone when that was all)
    out = Object.fromEntries(Object.entries(t).flatMap(([k, v]) => k === "is" ? [[k, version === "1" ? v : v + "@" + version]] : k === "set" ? (Object.keys(set).length ? [[k, set]] : []) : [[k, v]]));
  }
  return isObj(out.parts) ? { ...out, parts: Object.fromEntries(Object.entries(out.parts).map(([id, x]) => [id, released(x, n)])) } : out;
}
/** Every key and every text that is an old source's name, by its new id. */
function renamed(x: unknown, map: Record<string, string>): unknown {
  if (typeof x === "string") return map[x] ?? x;
  if (Array.isArray(x)) return x.map((y) => renamed(y, map));
  if (isObj(x)) return Object.fromEntries(Object.entries(x).map(([k, v]) => [map[k] ?? k, renamed(v, map)]));
  return x;
}
/** The ids under a table of parts, and the old sources' names among them. */
function ids(parts: unknown, own: Set<string>, olds: Set<string>) {
  if (isObj(parts)) for (const [id, t] of Object.entries(parts)) {
    if (OLD.test(id)) olds.add(id); else own.add(id.toLowerCase());
    if (isObj(t)) ids(t.parts, own, olds);
  }
}

/** A scene as scene-2 held it ({arranged, told}) in the form this release reads; what it changed is added to `n`. */
export function inScene3(arranged: Raw, told: Raw, n = counts()): { arranged: Raw; told: Raw } {
  let a = released(arranged, n) as Raw;
  if (isObj(a.types)) a = { ...a, types: Object.fromEntries(Object.entries(a.types).map(([id, x]) => [id, released(x, n)])) };
  // the ceiling is the first room's
  let first = true;
  if (isObj(a.parts)) a = { ...a, parts: Object.fromEntries(Object.entries(a.parts).map(([id, t]) => {
    if (!isObj(t) || t.is !== ROOM) return [id, t];
    if (first) { first = false; return [id, t]; }
    if (!isObj(t.set) || !Object.hasOwn(t.set, "ceiling")) return [id, t];
    const { ceiling: _, ...set } = t.set; n.ceilings++;
    return [id, { ...t, set }];
  })) };
  // a source by its own id: the ids it cannot take are every other part's and a kept design decision's
  const { scene, waiting, unread, ...kept } = told, own = new Set<string>(), olds = new Set<string>(), map: Record<string, string> = {};
  ids(a.parts, own, olds);
  for (const k of Object.keys(isObj(kept.design) ? kept.design : {})) own.add(k.toLowerCase());
  for (const old of [...olds].sort()) {
    const name = old.slice("shown.".length), base = LIVE_PATTERNS.source.test(name) ? name : ("source-" + name.toLowerCase().replace(/[^a-z0-9-]/g, "")).slice(0, 32);
    let id = base;
    for (let k = 2; own.has(id.toLowerCase()) || reserved(id); k++) id = base.slice(0, 31 - String(k).length) + "-" + k;
    own.add(id.toLowerCase()); map[old] = id; n.sources++; if (id !== name) n.renamed++;
  }
  if (olds.size) a = renamed(a, map) as Raw;
  if (isObj(kept.runs)) kept.runs = Object.fromEntries(Object.entries(kept.runs).map(([k, v]) => [map["shown." + k] ?? k, v]));
  if (scene !== undefined) n.told++;
  if (waiting !== undefined || unread !== undefined) n.leftovers++;
  return { arranged: a, told: kept };
}

const files = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((e) => e.isDirectory() ? files(join(dir, e.name)) : [join(dir, e.name)]);
/** The newest change time in a folder, its folders' included (a file deleted changes its folder's). */
const newest = (dir: string): number => readdirSync(dir, { withFileTypes: true }).reduce((t, e) => Math.max(t, e.isDirectory() ? newest(join(dir, e.name)) : statSync(join(dir, e.name)).mtimeMs), statSync(dir).mtimeMs);

/** Converts the files of a store's projects in place (`write`), or only counts what that would change. A scene or named
 *  version is converted only when this release reads what comes out (parseRoom), and written as this store writes it. */
function convertFiles(projects: string, write: boolean): Counts {
  const n = counts();
  for (const file of files(projects)) {
    const kind = /\/scenes\/[^/]+\.json$/.test(file) ? "scene" : /\/versions\/[^/]+\.json$/.test(file) ? "version" : file.endsWith("/assessment.json") ? "assessments" : undefined;
    if (!kind) continue;
    // counted into a copy first: a file left as it was changes no count but `unread`
    const c = counts();
    try {
      const raw = JSON.parse(readFileSync(file, "utf8"));
      let text: string | null;
      if (kind === "scene") {
        const { arranged, told } = inScene3(raw.record.arranged, raw.record.told, c), steps = Array.isArray(raw.record.history) ? raw.record.history.length : 0;
        const record = parseRoom(JSON.stringify({ arranged, told, history: [], historyStart: told.version }));
        text = sceneFile({ portableId: raw.portableId, sourceRevision: raw.sourceRevision }, record); c.steps += steps; c.scenes++;
      } else if (kind === "version") {
        const { arranged, told } = inScene3(raw.arranged, raw.told, c), record = parseRoom(JSON.stringify({ arranged, told, history: [], historyStart: told.version }));
        text = versionFile({ id: raw.id, name: raw.name }, record); c.versions++;
      } else {
        if (raw?.schema !== OLD_ASSESSMENTS) continue;
        text = null; c.assessments++; c.runs += Array.isArray(raw.runs) ? raw.runs.length : 0;
      }
      if (write) { if (text === null) rmSync(file); else writeFileSync(file, text); }
      for (const k of Object.keys(n) as (keyof Counts)[]) n[k] += c[k];
    } catch { n.unread++; }
  }
  return n;
}

/** What the conversion would change in <data>/scene-2, reading only. */
export const countStore = (data: string): Counts => convertFiles(join(data, PREVIOUS, "projects"), false);

/** Reads scene-3/converted.json, or nothing. */
function convertedOf(store: string): Converted | undefined {
  try { return JSON.parse(readFileSync(join(store, "converted.json"), "utf8")); } catch { return undefined; }
}
/** Makes <data>/scene-3 from <data>/scene-2, when there is none yet or when it is to be made again (above); `release`: this
 *  release. Nothing when there is no scene-2 or nothing to make. */
export function convertStore(data: string, release: string): Converted | undefined {
  const from = join(data, PREVIOUS), store = join(data, STORE), at = new Date().toISOString();
  if (!existsSync(join(from, "projects"))) return;
  const was = existsSync(store) ? convertedOf(store) : undefined;
  if (was && was.from === newest(join(from, "projects")) && !(was.unread && was.release !== release)) return;
  const unlock = lockDataFolder(from);
  try {
    if (existsSync(store)) { lockDataFolder(store)(); renameSync(store, store + ".replaced-" + at); }
    for (const name of readdirSync(data)) if (name.startsWith(".convert-")) rmSync(join(data, name), { recursive: true, force: true });
    const stage = join(data, ".convert-" + process.pid), when = newest(join(from, "projects"));
    cpSync(join(from, "projects"), join(stage, "projects"), { recursive: true });
    const done: Converted = { release, from: when, ...convertFiles(join(stage, "projects"), true) };
    writeFileSync(join(stage, "converted.json"), JSON.stringify(done));
    renameSync(stage, store);
    return done;
  } finally { unlock(); }
}

if (import.meta.main) {
  const at = process.argv.indexOf("--count"), data = at >= 0 ? process.argv[at + 1] : undefined;
  if (!data) { console.error("bun server/convert-store.ts --count <data folder holding scene-2>"); process.exit(2); }
  console.log(JSON.stringify(countStore(data)));
}
