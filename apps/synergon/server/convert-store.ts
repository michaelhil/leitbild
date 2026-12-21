// A person is drawn in one way, so a scene no longer says in which: `style` is no setting of a person any more (Leitbild's
// person component). Its one value was "dressed"; until 19 December 2026 there was "clay" as well. The store of the releases
// before this one, <data>/scene-3, states it for every person. At the first start this release makes its own store,
// <data>/scene-4, once from a copy of scene-3's projects, and takes that one word out wherever a person's settings are kept:
//   - in a scene and a named version: of every person, and in what its undo steps would bring back;
//   - in a saved assessment: of the scene each run was made on. A run is sealed by two digests (inputsPin, digest): they are
//     checked before, and made again after.
// Nothing else changes: not the order of anything, a revision, an undo step or a file's change time. scene-3 is never
// written (only its lock is taken, so that the release before has stopped).
// A file that cannot be read is copied as it is and counted (`unread`): it opens no more than before, the rest does. The word
// where it has no meaning (WHY) stops the start before anything is made: the server does not come up, the deploy goes back,
// and scene-3 is as it was. A start stopped half way leaves a stage, which the next one removes.
// scene-4/converted.json holds the counts, the release that made it, and the digests of both stores' files as they were then.
// When a deploy went back and the release before wrote scene-3 again, the next start sets scene-4 aside as
// scene-4.replaced-<time>, never deleting it, and makes it afresh; but when scene-4 was written since as well, it stops: which
// of the two holds the work to keep is for a person to say.
//   bun server/convert-store.ts --count <data>   what it would change or stop at, reading only: numbers, and nothing of a scene
// This file goes in the release after, when the owner has deleted scene-3.
import { closeSync, cpSync, existsSync, fsyncSync, lstatSync, openSync, readdirSync, readFileSync, renameSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { join } from "node:path";
import { assessmentPin, validateAssessmentAttachment } from "./assessment.ts";
import { lockDataFolder } from "./data-lock.ts";
import { isId } from "./names.ts";
import { STORE } from "./project-store.ts";
import { parseRoom } from "./room-model.ts";

/** The store scene-4 is made from: a literal name, never computed. */
export const PREVIOUS = "scene-3";
/** Why the step stops. */
export const WHY = {
  value: "a person's style is neither of the two there were",
  owner: "something that is no person has a style",
  elsewhere: "the word stands where no person's settings are kept",
} as const;
export class Unexpected extends Error { override name = "Unexpected"; constructor(readonly why: keyof typeof WHY) { super(WHY[why]); } }
/** What was read: `scenes`, `versions`, saved assessment `runs` and undo `steps`; `unread`, the files left as they are. How often
 *  "dressed" went: `inScenes`, `inVersions`, `inRuns`, `inSteps`. How often, in all of them, `clay` went, or a step's null for the
 *  component's own (`none`); `lists`, how often a step's list of the settings it touched named it. */
const ZERO = { scenes: 0, versions: 0, runs: 0, steps: 0, unread: 0, inScenes: 0, inVersions: 0, inRuns: 0, inSteps: 0, clay: 0, none: 0, lists: 0 };
export type Counts = typeof ZERO;
/** scene-4/converted.json; `from` and `made`: the digests of scene-3's files and of scene-4's when it was made. */
export interface Converted extends Counts { release: string; from: string; made: string }

type Raw = Record<string, any>;
const isObj = (x: unknown): x is Raw => typeof x === "object" && x !== null && !Array.isArray(x);
const WORD = "style", LISTED = "set." + WORD;

type Say = (what: "dressed" | "clay" | "none" | "lists") => void;
/** The form's own places (packages/components/src/scene.ts and play.ts), and only those, without the word. A person's settings are
 *  the `set` of a thing (`is`: "person"), or of an alteration, which says no `is` and where null means the component's own.
 *  `say` counts: a setting taken out, by its value, or a name in a step's list. */
function form(say: Say) {
  const each = (t: unknown, f: (x: any) => unknown) => isObj(t) ? Object.fromEntries(Object.entries(t).map(([k, x]) => [k, f(x)])) : t;
  const at = (t: unknown, how: Record<string, (x: unknown) => unknown>) => isObj(t) ? Object.fromEntries(Object.entries(t).map(([k, x]) => [k, Object.hasOwn(how, k) ? how[k]!(x) : x])) : t;
  const list = (l: unknown, f: (x: any) => unknown) => Array.isArray(l) ? l.map(f) : l;
  const settings = (set: unknown, is?: unknown) => {
    if (!isObj(set) || !Object.hasOwn(set, WORD)) return set;
    const { [WORD]: value, ...rest } = set;
    if (is !== undefined && is !== "person") throw new Unexpected("owner");
    if (value === "dressed" || value === "clay") say(value); else if (is === undefined && value === null) say("none"); else throw new Unexpected("value");
    return rest;
  };
  const things = (t: unknown): unknown => each(t, (x) => at(x, { set: (v) => settings(v, x.is ?? ""), parts: things }));
  const change = (a: unknown) => at(a, { add: things, alter: (t) => each(t, (x) => at(x, { set: (v) => settings(v) })), write: (t) => at(t, sections) });
  const sections = { types: things, events: (t: unknown) => each(t, (x) => at(x, { do: (l) => list(l, change) })) };
  const touched = (t: unknown) => at(t, { set: (x) => each(x, (names) => Array.isArray(names) ? names.filter((n) => n !== LISTED || void say("lists")) : names) });
  return {
    scene: (s: unknown) => at(s, { parts: things, ...sections }),
    steps: (l: unknown) => list(l, (e) => at(e, { back: (b) => at(b, { edits: (x) => list(x, change), touched }) })),
  };
}
/** The setting anywhere in the JSON text of a file (a quote in a person's own words is escaped there). */
const holds = (text: string) => ["dressed", "clay"].some((v) => text.includes(`"${WORD}":"${v}"`));

/** The text of a store's file without the word, as that file is written; the same text when it has none. Counted into `n`.
 *  Throws Unexpected, or whatever says that the file does not read. */
function converted(kind: "scene" | "version" | "assessment", text: string, n: Counts): string {
  let went = 0, now: Raw = {};
  const of = (place: "inScenes" | "inVersions" | "inRuns" | "inSteps") => form((what) => { went++; n[what === "dressed" ? place : what]++; });
  if (kind === "scene") {
    const raw = JSON.parse(text), { record } = raw;
    now = { ...raw, record: { ...record, arranged: of("inScenes").scene(record.arranged), history: of("inSteps").steps(record.history) } };
    parseRoom(JSON.stringify(now.record)); n.scenes++; n.steps += record.history.length;
  } else if (kind === "version") {
    const raw = JSON.parse(text);
    now = { ...raw, arranged: of("inVersions").scene(raw.arranged) };
    parseRoom(JSON.stringify({ arranged: now.arranged, told: now.told, history: [], historyStart: now.told.version })); n.versions++;
  } else {
    const raw = JSON.parse(text);
    now = { ...raw, runs: raw.runs.map((run: Raw) => {
      const { digest, ...sealed } = run;
      if (run.report.inputsPin !== assessmentPin(run.inputs) || digest !== assessmentPin(sealed)) throw new Error("a saved assessment does not fit its own digests");
      const inputs = { ...run.inputs, scene: { ...run.inputs.scene, arranged: of("inRuns").scene(run.inputs.scene.arranged) } };
      const again = { ...sealed, inputs, report: { ...run.report, inputsPin: assessmentPin(inputs) } };
      return { ...run, ...again, digest: assessmentPin(again) };
    }) };
    validateAssessmentAttachment(now, now.runs.map((r: Raw) => r.inputs.scene.arranged.id)); n.runs += now.runs.length;
  }
  const out = went ? JSON.stringify(now) : text;
  if (holds(out)) throw new Unexpected("elsewhere");
  return out;
}

/** A store's files, sorted: none whose name, or whose folder's, begins with a dot (one being written when a server stopped). */
const files = (dir: string): string[] => existsSync(dir) ? readdirSync(dir, { withFileTypes: true }).filter((e) => !e.name.startsWith(".")).flatMap((e) => e.isDirectory() ? files(join(dir, e.name)) : e.isFile() ? [join(dir, e.name)] : []).sort() : [];
/** One digest over a store's files, their paths and their bytes: what a copy of it has as well. */
const digestOf = (projects: string) => { const h = createHash("sha256"); for (const f of files(projects)) { const bytes = readFileSync(f); h.update(f.slice(projects.length) + "\0" + bytes.length + "\0").update(bytes); } return h.digest("hex"); };
/** What a file holds, by the names under which the store reads it (server/project-store.ts); any other file is only copied. */
function kindOf(file: string) {
  const [folder, name] = file.split("/").slice(-2) as [string, string];
  return name === "assessment.json" ? "assessment" : !name.endsWith(".json") || !isId(name.slice(0, -5)) ? undefined : folder === "scenes" ? "scene" : folder === "versions" ? "version" : undefined;
}

interface Pass { counts: Counts; stops: Partial<Record<keyof typeof WHY, number>>; at: string[]; unread: string[] }
/** Goes through a store's projects: counts (`write` false), or writes each file that changes, under its old change time.
 *  `stops`: how many files it stops at, by reason. `at` and `unread`: which they are, and which it leaves as they are. */
function go(projects: string, write: boolean): Pass {
  const p: Pass = { counts: { ...ZERO }, stops: {}, at: [], unread: [] };
  for (const file of files(projects)) {
    const kind = kindOf(file); if (!kind) continue;
    const text = readFileSync(file, "utf8"), c = { ...ZERO };
    let out = text;
    try { out = converted(kind, text, c); } catch (e) {
      if (e instanceof Unexpected) { p.stops[e.why] = (p.stops[e.why] ?? 0) + 1; p.at.push(file.slice(projects.length + 1)); continue; }
      p.counts.unread++; p.unread.push(file.slice(projects.length + 1)); continue;
    }
    if (write && out !== text) { const { atime, mtime } = lstatSync(file); writeFileSync(file, out); utimesSync(file, atime, mtime); }
    for (const k of Object.keys(c) as (keyof Counts)[]) p.counts[k] += c[k];
  }
  return p;
}
/** What the step would change in <data>/scene-3, and what it would stop at, reading only. */
export function countStore(data: string) { const { counts, stops } = go(join(data, PREVIOUS, "projects"), false); return { ...counts, stops }; }

function convertedOf(store: string): Converted | undefined {
  try { return JSON.parse(readFileSync(join(store, "converted.json"), "utf8")); } catch { return undefined; }
}
const some = (names: string[]) => names.slice(0, 10).join(", ") + (names.length > 10 ? ", …" : "");
/** Makes <data>/scene-4 from <data>/scene-3, when there is none yet or when it is to be made again (above); `release`: this
 *  release. Nothing when there is no scene-3 or nothing to make. Throws, with nothing made, at anything unexpected. */
export function convertStore(data: string, release: string): Converted | undefined {
  const before = join(data, PREVIOUS), old = join(before, "projects"), store = join(data, STORE), now = join(store, "projects");
  if (!existsSync(old)) return;
  const unlock = lockDataFolder(before);
  try {
    const from = digestOf(old), was = convertedOf(store);
    if (was?.from === from) return;
    if (was ? was.made !== digestOf(now) : files(now).length) throw new Error(`Both ${PREVIOUS} and ${STORE} in ${data} hold work of their own: ${PREVIOUS} was written after ${STORE} was made. Nothing was written. Move the one that is not wanted out of that folder, and start again.`);
    const first = go(old, false);
    if (first.at.length) throw new Error(`The store ${PREVIOUS} is not made into ${STORE}; nothing was written. ` + Object.entries(first.stops).map(([why, k]) => k + " × " + WHY[why as keyof typeof WHY]).join("; ") + ". In " + some(first.at));
    for (const name of readdirSync(data)) if (name.startsWith(".convert-")) rmSync(join(data, name), { recursive: true, force: true });
    const stage = join(data, ".convert-" + process.pid);
    try {
      cpSync(old, join(stage, "projects"), { recursive: true, preserveTimestamps: true });
      const second = go(join(stage, "projects"), true);
      if (!Bun.deepEquals(second, first)) throw new Error("The copy of " + PREVIOUS + " did not come out as counted; nothing was made of it.");
      const done: Converted = { release, from, made: digestOf(join(stage, "projects")), ...second.counts };
      writeFileSync(join(stage, "converted.json"), JSON.stringify(done));
      for (const f of files(stage)) { const fd = openSync(f, "r"); try { fsyncSync(fd); } finally { closeSync(fd); } }
      // set aside only now, when the new one is whole
      if (existsSync(store)) { lockDataFolder(store)(); renameSync(store, store + ".replaced-" + new Date().toISOString()); }
      renameSync(stage, store);
      if (first.unread.length) console.warn(`Copied into ${STORE} as they are, because they cannot be read: ${some(first.unread)}`);
      return done;
    } finally { rmSync(stage, { recursive: true, force: true }); }
  } finally { unlock(); }
}

if (import.meta.main) {
  const at = process.argv.indexOf("--count"), data = at >= 0 ? process.argv[at + 1] : undefined;
  if (!data) { console.error("bun server/convert-store.ts --count <data folder holding " + PREVIOUS + ">"); process.exit(2); }
  console.log(JSON.stringify(countStore(data)));
}
