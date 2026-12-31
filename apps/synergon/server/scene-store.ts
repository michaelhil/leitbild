// Synergon's store of scenes and sessions (the contract both sites answer: the Leitbild wiki's world/scenes-and-sessions.md).
// A scene is one file under its id, with its edit token in the file's head and every version it was stored at kept beside
// it; a session is a scene made from one version of another, with no token. Nothing else groups scenes.
import { randomUUID } from "node:crypto";
import { closeSync, existsSync, fsyncSync, lstatSync, mkdirSync, openSync, readFileSync, readdirSync, renameSync, rmSync, statSync, utimesSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { SCENE, type Scene } from "@shared/components/scene";
import type { RoomCatalog } from "../shared/room.ts";
import type { Written } from "../shared/scene-reader.ts";
import { follow, followed } from "./scene-today.ts";
import { draftView, newRoom, parseRoom, recordOf, RoomError, sceneView, storedRecord, validateAsset, validatePeople, type RoomRecord, type RoomTemplate, type Stamp } from "./room-model.ts";
import { isId } from "./names.ts";
import { LIMITS } from "./limits.ts";

/** The store's folder under <data> (the scene API's own data folder, the library's builds beside the scenes), named for what it holds: scenes and sessions in the one form of every program, each in a
 *  file of its own, read with the library of today. A store whose files change their kind gets a new name: scene-5 was begun
 *  empty on 21 December 2026, beside scene-4 (workspaces and projects), which stays on disk untouched. A literal, never computed. */
export const STORE = "scene-5";
/** A refusal of the contract: its status, code and words, and the details the contract names. */
export class SceneError extends Error {
  constructor(public status: number, public code: string, message: string, public hint = "", public details?: Record<string, unknown>) { super(message); }
}
/** Where a session was made from. */
export interface From { scene: string; version: number }
/** A stored scene or session as an edit opens it: its record, or none yet (a new scene nothing has been sent to). */
export interface Opened { id: string; token?: string; record?: RoomRecord }
/** What the store keeps in memory of each file, for lists, the sweep and the limit. */
/** `at` is the last use (the sweep counts from it); `written` the last write (the eviction and the list by author go by it). After a
 *  restart both are the file's time, which a use also moves. */
interface Entry { token?: string; from?: From; author?: string; label?: string; version?: number; at: number; written: number }
/** Asked before anything is made: the public limits of whoever asks; false refuses. */
export type Allow = () => boolean;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
/** A session id in this site's own form, as a caller who works one out writes it: a lower-case v4 uuid. */
export const isSessionId = (x: unknown): x is string => typeof x === "string" && UUID.test(x);
const DAY = 86_400_000;
const object = (x: unknown): x is Record<string, unknown> => !!x && typeof x === "object" && !Array.isArray(x);

function atom(file: string, content: string) {
  const tmp = join(dirname(file), ".write-" + randomUUID());
  const fd = openSync(tmp, "wx", 0o600);
  try {
    try { writeFileSync(fd, content); fsyncSync(fd); } finally { closeSync(fd); }
    renameSync(tmp, file);
  } finally { rmSync(tmp, { force: true }); }
}
export const notFound = (id: string) => new SceneError(404, "scene_not_found", "This site has no scene " + id + ".", "Ask the other site, or make a new scene with POST /api/scenes {}.");
export const notSent = (id: string, status = 404) => new SceneError(status, "not_sent", status === 409 ? "Nothing has been sent to scene " + id + " yet: send the scene's file first." : "Nothing has been sent to scene " + id + " yet.",
  "PUT /api/scenes/" + id + " with the whole record and its Edit-Token; /llms.txt (Write a scene) shows a scene's shape.");
/** A scene file's text: its head (the token of a scene; nothing of a session) and its record as stored (storedRecord). */
const fileText = (token: string | undefined, text?: string) => JSON.stringify(token ? { token } : {}).slice(0, -1) + (text === undefined ? "}" : (token ? "," : "") + "\"record\":" + text + "}");
const authorOf = (r: Written) => { const a = (r.told as { notes?: Record<string, unknown> }).notes?.author; return typeof a === "string" ? a : undefined; };

export class SceneStore {
  private root: string; private scenes: string; private versionsDir: string; private assessments: string;
  private index = new Map<string, Entry>();
  private problems = new Set<string>();
  /** When this release began here: an undo history that a new release ends, ends then. */
  private since = new Date().toISOString();
  /** The furnished example every visitor's session is made from, made once on an empty store. */
  readonly examples: string;
  constructor(dataDir: string, private catalog: RoomCatalog, private publicMode = false,
    /** What the example is: the demo (a control room), the small room, or an empty room when the library lacks the parts. */
    template: RoomTemplate = "demo",
    /** Whether a page has the scene open now: such a session is never swept or given up for room. */
    private isOpen: (id: string) => boolean = () => false,
    /** The name of the release that runs, for the stamp of each edit. */
    private release?: string) {
    this.root = dataDir; this.scenes = join(this.root, "scenes"); this.versionsDir = join(this.root, "versions"); this.assessments = join(this.root, "assessments");
    for (const dir of [this.root, this.scenes, this.versionsDir, this.assessments]) mkdirSync(dir, { recursive: true, mode: 0o700 });
    for (const f of readdirSync(this.scenes)) {
      if (!f.endsWith(".json") || !isId(f.slice(0, -5))) continue;
      const id = f.slice(0, -5);
      try { this.index.set(id, this.entryOf(JSON.parse(readFileSync(join(this.scenes, f), "utf8")), statSync(join(this.scenes, f)).mtimeMs)); }
      // an unreadable file stays known, so that its scene answers "cannot be read" and not "no such scene"
      catch (e) { this.skip(id, e); this.index.set(id, { at: Date.now(), written: Date.now() }); }
    }
    const kept = join(this.root, "examples.json");
    if (existsSync(kept)) this.examples = String(JSON.parse(readFileSync(kept, "utf8")).scene);
    else {
      const id = randomUUID(), token = randomUUID(), record = newRoom(id, "Control room", catalog, template);
      this.write(id, token, record);
      atom(kept, JSON.stringify({ scene: id }));
      this.examples = id;
      // once, for the owner: whoever holds it changes the example everybody's session is made from
      console.log(JSON.stringify({ examples: { scene: id, editToken: token } }));
    }
  }
  /** Holds a scene of the release under its fixed id: written when it is new here or no longer as the release has it, as its next
   *  version. Its token is told to nobody. */
  stand(id: string, record: RoomRecord) {
    const kept = this.has(id) ? this.versions(id).at(-1)?.version : undefined, now = JSON.stringify(record.arranged);
    if (kept !== undefined && JSON.stringify(this.version(id, kept).arranged) === now) return;
    const version = kept === undefined ? 0 : kept + 1;
    this.write(id, this.tokenOf(id) ?? randomUUID(), recordOf({ arranged: record.arranged, told: { ...record.told, version } }, [], version));
  }
  private skip(id: string, e: unknown) {
    if (!this.problems.has(id)) console.error(JSON.stringify({ skipped: "scene", what: id, why: (e instanceof Error ? e.message : String(e)).slice(0, 300) }));
    this.problems.add(id);
  }
  private entryOf(raw: unknown, at: number): Entry {
    if (!object(raw)) throw new Error("not a scene file");
    const token = typeof raw.token === "string" ? raw.token : undefined, r = object(raw.record) ? raw.record as unknown as Written : undefined;
    const from = r?.arranged.from as From | undefined;
    return { ...(token && { token }), ...(!token && from && { from: { scene: from.scene, version: Number(from.version) } }),
      ...(r && { label: r.arranged.label, version: r.told.version, author: authorOf(r) }), at, written: at };
  }
  private file(id: string) { return join(this.scenes, id + ".json"); }
  /** The one writer of a scene file, in one atomic write; a scene's version is kept beside it. Returns the record as a later read gives it. */
  private write(id: string, token: string | undefined, record?: RoomRecord): RoomRecord | undefined {
    const stored = record && storedRecord(record), read = stored && parseRoom(stored.text);
    atom(this.file(id), fileText(token, stored?.text));
    if (token && record) {
      const dir = join(this.versionsDir, id);
      mkdirSync(dir, { recursive: true, mode: 0o700 });
      // a version, once stored, never changes: a write that keeps the version (a live lighting value) changes only the record
      const kept = join(dir, record.told.version + ".json");
      if (!existsSync(kept)) atom(kept, JSON.stringify({ at: new Date().toISOString(), arranged: record.arranged, told: record.told }));
    }
    this.index.set(id, this.entryOf({ ...(token && { token }), ...(record && { record }) }, Date.now()));
    this.problems.delete(id);
    return read;
  }
  has(id: string) { return this.index.has(id); }
  /** Whether a scene has an edit token (a session has none), and whether the given one is it. */
  tokenOf(id: string) { return this.index.get(id)?.token; }
  fromOf(id: string) { return this.index.get(id)?.from; }
  /** The scene or session, read once with the library of today (scene-today.ts); its file is written so at its next change. */
  open(id: string): Opened {
    if (!this.index.has(id)) throw notFound(id);
    let raw: Record<string, unknown>;
    try { raw = JSON.parse(readFileSync(this.file(id), "utf8")); if (!lstatSync(this.file(id)).isFile()) throw new Error(); }
    catch { throw new RoomError("invalid_scene", "The stored scene cannot be read.", "Recover a complete copy of this scene."); }
    const token = typeof raw.token === "string" ? raw.token : undefined;
    if (!object(raw.record)) return { id, ...(token && { token }) };
    const record = parseRoom(JSON.stringify(raw.record));
    if (record.arranged.id !== id) throw new RoomError("invalid_scene", "The stored scene's id differs from its file name.", "Recover a complete copy of this scene.");
    return { id, ...(token && { token }), record: follow(record, this.catalog, this.since, this.release) };
  }
  /** The record of a scene something has been sent to. */
  read(id: string): RoomRecord {
    const o = this.open(id);
    if (!o.record) throw notSent(id);
    return o.record;
  }
  /** Writes a changed record of an opened scene, and stamps its new edits with the time and the release (room-model.ts Stamp):
   *  those after the version it was opened at, never an older one without a stamp. The public limit is on the scene itself, not
   *  its undo history. */
  save(opened: Opened, changed: RoomRecord): RoomRecord {
    if (this.publicMode) {
      // a first send is held to the limit too: it has nothing before it to weigh against
      const weight = (s?: Written) => s ? Buffer.byteLength(JSON.stringify({ arranged: s.arranged, told: s.told })) : 0, bytes = weight(changed), was = opened.record;
      const assets = (s?: Written) => s ? sceneView(s, this.catalog).assets.length : 0, now = assets(changed);
      if ((now > LIMITS.sceneInstances && now >= assets(was)) || (bytes > LIMITS.sceneBytes && bytes >= weight(was)))
        throw new RoomError("scene_limit", "The scene reached the public storage limit.", "Remove objects or continue on a local installation.");
    }
    const before = opened.record?.told.version ?? 0, stamp: Stamp = { at: new Date().toISOString(), ...(this.release !== undefined && { release: this.release }) };
    const stamped = { ...changed, history: changed.history.map(e => e.version > before ? { ...e, ...stamp } : e) };
    return follow(this.write(opened.id, opened.token, stamped)!, this.catalog, this.since, this.release);
  }
  /** A page opened or let go of the scene: it counts as used now (the sweep counts from the last use). */
  used(id: string) { const e = this.index.get(id); if (!e) return; e.at = Date.now(); try { utimesSync(this.file(id), new Date(), new Date()); } catch { /* gone */ } }

  /** Every creation comes through here once, before anything is written. At the public limit the least recently written
   *  session nobody has open goes first; the creation is refused only when there is none. */
  private roomForCreation(allow?: Allow) {
    if (allow && !allow()) throw new SceneError(429, "rate_limited", "The creation limit has been reached. Try again later.", "Use a scene or session you already have, or a local installation.");
    if (this.publicMode && this.index.size >= LIMITS.scenesMax) {
      const oldest = [...this.index].filter(([id, e]) => e.from && !this.isOpen(id)).sort((a, b) => a[1].written - b[1].written)[0];
      if (!oldest) throw new SceneError(503, "full", "The public site is full.", "Try again later or use a local installation.");
      this.remove(oldest[0]);
    }
  }
  private remove(id: string) {
    rmSync(this.file(id), { force: true }); rmSync(join(this.assessments, id + ".json"), { force: true }); this.index.delete(id);
  }
  /** A new scene: its id and edit token. With `from`, the other scene's record as it stands is stored at version 0 under the new id. */
  create(from: string | undefined, allow?: Allow): { scene: string; editToken: string } {
    const source = from === undefined ? undefined : this.read(from);
    this.roomForCreation(allow);
    const scene = randomUUID(), editToken = randomUUID();
    this.write(scene, editToken, source && recordOf({ arranged: { ...source.arranged, id: scene, from: { scene: from!, version: source.told.version } },
      told: { ...source.told, version: 0 } }, []));
    return { scene, editToken };
  }
  /** A session of one version of a scene (the newest without `version`), under a new id or the named one; a named session that
   *  exists is joined as it stands. */
  session(scene: string, { version, session }: { version?: number; session?: string }): { session: string; from: From; made: boolean } {
    if (!this.index.has(scene)) throw notFound(scene);
    if (session !== undefined && this.index.has(session)) {
      const from = this.index.get(session)!.from;
      if (from?.scene !== scene) throw new SceneError(409, "session_of_another_scene", session + " is no session of " + scene + ".", "Start a session of its own scene, or name another id.");
      return { session, from, made: false };
    }
    const now = this.open(scene).record;
    if (!now) throw notSent(scene, 409);
    const at = version === undefined || version === now.told.version ? now : this.version(scene, version);
    this.roomForCreation();
    const id = session ?? randomUUID(), from = { scene, version: at.told.version };
    this.write(id, undefined, recordOf({ arranged: { ...at.arranged, id, from }, told: { ...at.told, version: 0 } }, []));
    return { session: id, from, made: true };
  }
  /** The record exactly as it was stored at version n. */
  version(scene: string, n: number): Written {
    if (!this.index.has(scene)) throw notFound(scene);
    const file = join(this.versionsDir, scene, n + ".json");
    if (!Number.isSafeInteger(n) || n < 0 || !existsSync(file)) throw new SceneError(404, "version_not_found", "Scene " + scene + " has no version " + n + ".", "GET /api/scenes/" + scene + "/versions lists them.");
    const { arranged, told } = JSON.parse(readFileSync(file, "utf8")) as Written;
    return { arranged, told };
  }
  /** Every version stored, oldest first, with the time it was stored. */
  versions(scene: string): { version: number; at: string }[] {
    if (!this.index.has(scene)) throw notFound(scene);
    const dir = join(this.versionsDir, scene);
    if (!existsSync(dir)) return [];
    return readdirSync(dir).filter(f => /^\d+\.json$/.test(f)).map(f => ({ version: Number(f.slice(0, -5)), at: String(JSON.parse(readFileSync(join(dir, f), "utf8")).at) })).sort((a, b) => a.version - b.version);
  }
  /** Every scene whose told.notes.author is exactly the text, the most recently sent first; never a session. */
  byAuthor(author: string) {
    return [...this.index].filter(([, e]) => e.token && e.author === author && e.version !== undefined).sort((a, b) => b[1].written - a[1].written)
      .map(([scene, e]) => ({ scene, ...(e.label ? { label: e.label } : {}), version: e.version!, view: "/?scene=" + scene }));
  }
  /** Sessions unused 7 days (nobody had them open, nothing changed them) are deleted; a scene never is. */
  sweep(now = Date.now()) {
    let deleted = 0;
    for (const [id, e] of [...this.index]) if (e.from && !e.token && now - e.at > LIMITS.sessionUnusedDays * DAY && !this.isOpen(id)) { this.remove(id); deleted++; }
    if (deleted) console.log(JSON.stringify({ swept: { sessions: deleted } }));
    return deleted;
  }
  readAssessment(id: string) { const file = join(this.assessments, id + ".json"); return existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : undefined; }
  writeAssessment(id: string, data: unknown) {
    const value = JSON.stringify(data);
    if (this.publicMode && Buffer.byteLength(value) > 8 * 1024 * 1024) throw new RoomError("assessment_limit", "Saved assessments for this scene are full.", "Start a new session of the scene.");
    atom(join(this.assessments, id + ".json"), value);
  }
  /** Counts only, and on the public site not even those: there each says only yes or no. */
  health() {
    const say = (n: number) => this.publicMode ? n > 0 : n, c = this.checked;
    const selfCheck = c && { ...(this.publicMode ? {} : { scenes: c.scenes }), unreadable: say(c.scenes - c.readable), loses: say(c.loses), done: c.done };
    return { ...(this.publicMode ? {} : { scenes: this.index.size }), skipped: { scenes: say(this.problems.size) }, ...(selfCheck ? { selfCheck } : {}) };
  }
  private checked?: { scenes: number; readable: number; loses: number; done: boolean };
  /** Opens every stored scene once, one at a time with a pause between, so that /api/health can say how many this release
   *  reads before anyone asks for them. Changes nothing. A check started later ends this one. */
  async selfCheck(pauseMs: number, stopped: () => boolean) {
    const found: NonNullable<typeof this.checked> = { scenes: 0, readable: 0, loses: 0, done: false };
    this.checked = found;
    const over = () => stopped() || this.checked !== found;
    for (const id of [...this.index.keys()]) {
      await new Promise<void>(go => setTimeout(go, pauseMs).unref?.());
      if (over()) return;
      if (!this.index.has(id)) continue;
      found.scenes++;
      let raw: unknown;
      try { raw = JSON.parse(readFileSync(this.file(id), "utf8")).record; if (raw !== undefined) parseRoom(JSON.stringify(raw)); found.readable++; }
      catch (e) { this.skip(id, e); continue; }
      if (raw !== undefined && this.loses(id, raw as Written)) found.loses++;
    }
    found.done = true;
  }
  /** Whether the library of this release takes something from a scene, or leaves it breaking a rule of the room. */
  private loses(what: string, w: Written): boolean {
    let why: Error;
    try {
      const { written: now, lost } = followed(w, this.catalog);
      if (lost.length) why = new Error(lost.join("; "));
      else { const f = draftView(now, this.catalog); for (const i of f.assets) validateAsset(f, this.catalog, i); validatePeople(f, this.catalog); return false; }
    } catch (e) { if (!(e instanceof RoomError)) throw e; why = e; }
    console.error(JSON.stringify({ skipped: "builds", what, why: why.message.slice(0, 300) }));
    return true;
  }
}
/** A record of nothing yet, under a scene's id: what the first send of a new scene is written against. */
export const blank = (id: string): RoomRecord => recordOf({ arranged: { format: SCENE, id, label: "", conditions: {}, parts: {} } as unknown as Scene, told: { version: 0 } }, []);
