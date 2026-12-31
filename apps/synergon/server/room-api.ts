// The scene API of both installations: scenes, each with its edit token, and their sessions, one file each
// (server/scene-store.ts), and the requests both sites answer (the Leitbild wiki's world/scenes-and-sessions.md). A scene is
// the live layout: room, placed assets, people, undo history. An edit and its bounded undo history are written together in
// one synchronous step.
import { createHash, getRandomValues } from "node:crypto";
import { mkdirSync } from "node:fs";
import { roomCommands } from "../shared/room-commands.ts";
import type { RoomCatalog } from "../shared/room.ts";
import { SCENE } from "@shared/components/scene";
import { sceneText } from "@shared/components";
import { sceneWords } from "./scene-words.ts";
import { LIMITS } from "./limits.ts";
import { NameError, isId } from "./names.ts";
import { RateWindow } from "./http-guards.ts";
import { RoomError, canUndo, demoParts, openScene, roomCommand, sceneView, type ContentCtx, type RoomRecord, type RoomWire, type SeenStore } from "./room-model.ts";
import { blank, isSessionId, notFound, notSent, SceneError, SceneStore, type Opened } from "./scene-store.ts";
import { standingScenes } from "../scenes/standing.ts";
import type { SceneView } from "../shared/scene-view.ts";
import { LIVE, LIVE_PATTERNS, SEEN_STATES, type LiveApps, type SeenReport } from "../shared/room-content.ts";
import { loadLiveApps } from "./live-apps.ts";
import { roomMcp } from "./room-mcp.ts";
import { LiveEncoder, LiveEvent } from "./live-stream.ts";
import { takes } from "./compress.ts";
import { lockDataFolder } from "./data-lock.ts";
import { keepHouse, sweepSessions } from "./housekeeping.ts";


interface RoomApiOptions {
  dataDir: string; catalog: RoomCatalog; publicMode?: boolean; standardsPath?: string;
  /** The folder of check pages the viewing check reads (assessment.check); the wiki's own when absent. */
  checksPath?: string;
  /** Asked by the store before it makes a scene, through whatever door the request came; false refuses it (the public rate limit). */
  allowCreate?: (req: Request) => boolean;
  /** Called when a posted command's body has been read and before it runs: "read" answers and stores nothing, "write" may
   *  store something. An answer refuses it (the public rate limits). */
  admit?: (req: Request, kind: "read" | "write") => { status: number; code: string; message: string } | null;
  /** The public limit on one live stream: the bytes it is given before it is ended, and who is told. `ended`: the server
   *  ended it (its bytes may still wait in the network) and gets back the token to send as the stream's last event;
   *  `left`: its client went away. Without it a stream has no limit. */
  liveLimit?: { bytes: number; ended(req: Request): string; left(req: Request): void };
  /** Whom a request counts against, when the server knows (the public site): the viewing check keeps an allowance for each. */
  visitorOf?: (req: Request) => string | undefined;
  /** The apps and allowed sites of live screen content; the committed server/live-apps.json when absent. */
  apps?: LiveApps;
  /** What a new installation's furnished example is, the scene every visitor's session is made from: the demo (a control
   *  room, the default) or the small room (on the server of a check written for the small room's layout). */
  example?: "demo" | "small";
  /** The site's release, told to every page that connects: a page that reconnects to another one runs code whose files are gone. */
  revision?: string;
}
/** Commands that answer and store nothing, though they are posted. The assessment commands that may save stay edits. */
const STORES = new Set(["assessment.configure", "assessment.run", "assessment.replay"]);
const sceneKind = (id: unknown): "read" | "write" => { const c = roomCommands.find(c => c.id === id); return c && !c.edit && !STORES.has(c.id) ? "read" : "write"; };
/** An MCP message by the tool it calls (its name with underscores); every other message (initialize, tools/list, ping) reads. */
const mcpKind = (data: unknown, ids: readonly { id: string }[], kind: (id: unknown) => "read" | "write"): "read" | "write" => {
  if (!obj(data) || data.method !== "tools/call") return "read";
  const name = obj(data.params) ? data.params.name : undefined;
  return kind(ids.find(c => c.id.replaceAll(".", "_") === name)?.id);
};
/** The heartbeat: a comment, so that nothing between server and page takes a quiet stream for a dead one. */
const HEARTBEAT = new LiveEvent(": heartbeat\n\n");
/** The last words of a stream the server closes to restart: a page that uses the browser's own reconnect (EventSource gives
 *  up for good on an error answer) comes back when the new server is up, and is told the usual delay again then. */
const RESTARTING = new LiveEvent(": restarting\nretry: " + LIMITS.restartRetryMs + "\n\n");
const json = (data: unknown, status = 200) => Response.json(data, { status, headers: { "cache-control": "no-store" } });
/** What the resume token of an ended stream looks like as an event ID, beside the scene versions the snapshots carry. */
export const RESUME = "end.";
const fail = (status: number, code: string, message: string, hint = "", details?: Record<string, unknown>) => json({ ok: false, error: { code, message, hint, ...(details && { details }) } }, status);
const method = () => fail(405, "method_not_allowed", "Method unavailable for this route.");
const invalidRequest = (message: string) => new SceneError(400, "invalid_request", message);
/** The refusal of a write to a scene without its edit token. */
const editToken = (id: string) => new SceneError(403, "edit_token", "Scene " + id + " is changed with its edit token.",
  "Send it in the Edit-Token header; without it, make a scene of your own from this one: POST /api/scenes {\"from\": \"" + id + "\"}, or start a session of it: POST /api/scenes/" + id + "/sessions {}.");
/** How a session is played: any room command on it. */
const door = (session: string) => ({ invoke: "POST /api/scenes/" + session + "/command" });
const sessionAnswer = (scene: string, session: string, from: { scene: string; version: number }) => ({ scene, session, from, door: door(session), view: "/?scene=" + scene + "&session=" + session });
/** The HTTP status of a refused whole write (scene.write through PUT). */
const writeStatus = (code: string) => code === "version" ? 409 : code === "faults" || code === "other_site" ? 422 : 400;
const obj = (a: unknown): a is Record<string, unknown> => !!a && typeof a === "object" && !Array.isArray(a);
class RequestError extends Error { constructor(public status: number, public code: string, message: string) { super(message); } }

async function body(req: Request, limit: number = LIMITS.bodyBytes): Promise<unknown> {
  if (req.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase() !== "application/json")
    throw new RequestError(415, "content_type", "Send an application/json request body.");
  const reader = req.body?.getReader();
  if (!reader) throw new RequestError(400, "invalid_request", "Missing JSON body.");
  let length = 0, timedOut = false;
  const pieces: Uint8Array[] = [];
  const timer = setTimeout(() => { timedOut = true; void reader.cancel().catch(() => {}); }, LIMITS.bodyTimeoutMs);
  try {
    for (;;) {
      const chunk = await reader.read().catch(() => {
        throw new RequestError(400, "interrupted", "The transfer was interrupted. Retry with the complete request.");
      });
      const { done, value } = chunk;
      if (timedOut) throw new RequestError(408, "timeout", "The request body took too long.");
      if (done) break;
      length += value.length;
      if (length > limit) { void reader.cancel().catch(() => {}); throw new RequestError(413, "too_large", "The request body exceeds " + limit + " bytes."); }
      pieces.push(value);
    }
    try { return JSON.parse(Buffer.concat(pieces).toString("utf8")); }
    catch { throw new RequestError(400, "invalid_request", "Malformed JSON body."); }
  } finally { clearTimeout(timer); reader.releaseLock(); }
}

export function createRoomApi({ dataDir, catalog, publicMode = false, standardsPath, checksPath, allowCreate, admit, liveLimit, visitorOf, apps = loadLiveApps({ public: publicMode }), example = "demo", revision }: RoomApiOptions) {
  mkdirSync(dataDir, { recursive: true, mode: 0o700 });
  const unlock = lockDataFolder(dataDir);   // a second process on the same folder is refused: the two would lose each other's edits
  // once, at the start: the builds this release does not ship go (server/housekeeping.ts)
  const house = keepHouse(dataDir, catalog);
  // Each open scene's viewers, and the event they were last sent (the next one is compressed against it, once for all).
  const listeners = new Map<string, { send: Set<(event: LiveEvent) => void>; last: LiveEvent | null }>();
  // Live screen content: what each open viewer reports per screen, by its stream's private token (memory only).
  const seen = new Map<string, SeenStore>(), lastSeen = new Map<string, number>();
  const viewersOf = (id: string) => listeners.get(id)?.send.size ?? 0;
  /** A change as every viewer gets it: the whole scene as its Read gives it (arranged and told; the page derives its view), and
   *  `undoable`, whether Undo has something to take back now. */
  const snapshot = (record: RoomRecord) => new LiveEvent("id: " + record.told.version + "\nevent: snapshot\ndata: " + JSON.stringify({ arranged: record.arranged, told: record.told, undoable: canUndo(record) }) + "\n\n", true);
  const ends = new Set<() => void>();
  function live(req: Request, record: RoomRecord) {
    const room = record.arranged, out = new LiveEncoder(takes(req.headers.get("accept-encoding"))("gzip"));
    let stop: (why: "left" | "slow" | "budget" | "restart") => void;
    const left = () => stop("left");
    // What waits for this viewer's connection. It is handed over one event at a time, when the connection takes more: given
    // to Bun at once, every stalled viewer had its own copy of all of it (150 streams that do not read: 26 MB more), while
    // the events waiting here are the same bytes for everyone.
    const queue: Uint8Array[] = [];
    let waiting = 0, over = false, wake: (() => void) | undefined;
    const stream = new ReadableStream<Uint8Array>({
      start() {
        let group = listeners.get(room.id), given = 0;
        if (!group) listeners.set(room.id, group = { send: new Set(), last: null });
        const viewersHere = group;
        const add = (bytes: Uint8Array) => { queue.push(bytes); waiting += bytes.byteLength; wake?.(); };
        const put = (...events: LiveEvent[]) => {
          if (waiting > LIMITS.streamQueueBytes) { stop("slow"); return; }
          const bytes = out.write(...events);
          add(bytes);
          heartbeat.refresh();
          if (liveLimit && (given += bytes.byteLength) >= liveLimit.bytes) stop("budget");
        };
        // only after a quiet time: under steady changes every event then has the one before as its dictionary
        const heartbeat = setInterval(() => put(HEARTBEAT), LIMITS.heartbeatMs);
        const restart = () => stop("restart");
        // The viewer's private token for its screen reports (POST .../seen), before the first snapshot.
        const token = Buffer.from(getRandomValues(new Uint8Array(12))).toString("hex");
        let viewers = seen.get(room.id);
        if (!viewers) seen.set(room.id, viewers = new Map());
        viewers.set(token, { reports: {}, at: 0, name: "v" + createHash("sha256").update(token).digest("hex").slice(0, 6) });
        let stopped = false;
        stop = why => {
          if (stopped) return;
          stopped = true;
          clearInterval(heartbeat);
          viewersHere.send.delete(put); if (!viewersHere.send.size && listeners.get(room.id) === viewersHere) listeners.delete(room.id);
          viewers.delete(token); lastSeen.delete(token); if (!viewers.size) seen.delete(room.id);
          ends.delete(restart); req.signal.removeEventListener("abort", left); store.used(room.id);
          if (why === "left") liveLimit?.left(req);
          if (why === "left" || why === "slow") queue.length = 0;
          if (why !== "left") {
            const resume = liveLimit?.ended(req);
            // Whoever can say this token has read all that came before it. It comes back as ?resume= (a page that makes its
            // own new connection) or by itself as the browser's Last-Event-ID header (EventSource's own reconnect).
            if (why === "budget") add(out.write(new LiveEvent("id: " + RESUME + resume + "\nevent: end\ndata: " + JSON.stringify({ resume }) + "\n\n")));
            if (why === "restart") add(out.write(RESTARTING));
            const tail = why === "slow" ? null : out.end();
            if (tail) add(tail);
          }
          over = true; wake?.();
        };
        ends.add(restart); req.signal.addEventListener("abort", left, { once: true });
        store.used(room.id);
        if (req.signal.aborted) { left(); return; }
        group.send.add(put);
        // The same scene as the viewers already here have: the same event, so that the next change is compressed once for all.
        let first = snapshot(record);
        if (group.last && group.last.bytes.equals(first.bytes)) first = group.last; else group.last = first;
        // One chunk with the first snapshot, so a reader that takes a chunk per event still finds the snapshot first.
        put(new LiveEvent("retry: " + LIMITS.retryMs + "\nevent: viewer\ndata: " + JSON.stringify({ viewer: token, revision }) + "\n\n"), first);
      },
      async pull(controller) {
        while (!queue.length && !over) await new Promise<void>(go => { wake = go; });
        const next = queue.shift();
        if (next) { waiting -= next.byteLength; controller.enqueue(next); }
        if (over && !queue.length) try { controller.close(); } catch { /* Reader already cancelled. */ }
      },
      cancel() { left(); },
    });
    return new Response(stream, { headers: { "content-type": "text/event-stream", "cache-control": "no-cache, no-transform", "x-accel-buffering": "no", vary: "Accept-Encoding",
      ...(out.gzip ? { "content-encoding": "gzip" } : {}) } });
  }
  function publish(record: RoomRecord) {
    const group = listeners.get(record.arranged.id);
    if (!group?.send.size) return;
    const e = group.last = snapshot(record);
    for (const send of [...group.send]) send(e);
  }
  const store = new SceneStore(dataDir, catalog, publicMode, demoParts(catalog) ? example : "empty", id => viewersOf(id) > 0, revision);
  for (const s of standingScenes(catalog)) store.stand(s.id, openScene(s.id, s.label, s.assets, s.people));
  // sessions nobody used for a week go, now and once a day (server/housekeeping.ts)
  sweepSessions(store);
  const daily = setInterval(() => sweepSessions(store), 86_400_000); daily.unref?.();
  /** A scene of this server something has been sent to, as everybody sees it: read with the library of today (server/scene-today.ts). */
  const opened = (id: string): Opened & { record: RoomRecord } => { const o = store.open(id); if (!o.record) throw notSent(id); return o as Opened & { record: RoomRecord }; };
  const read = (id: string) => opened(id).record;
  // Live lighting values (a simulation's): at most 10 a second per scene.
  const liveHits = new Map<string, number[]>();
  const liveAllowed = (id: string) => {
    const now = Date.now(), hits = (liveHits.get(id) ?? []).filter(t => t > now - 1000);
    if (hits.length >= 10) return false;
    hits.push(now); liveHits.set(id, hits); return true;
  };
  // What people reach costs a solve for each of them: on the public site an allowance of its own, counted in people.
  const reportedBy = new RateWindow(LIMITS.reportedPeoplePerMinutePerVisitor, 60_000), reportedAll = new RateWindow(LIMITS.reportedPeoplePerMinuteTotal, 60_000);
  const mayReport = (scene: SceneView, args: unknown, visitor = "") => {
    const named = obj(args) ? args.person : undefined, people = named === undefined ? scene.people.length : Array.isArray(named) ? named.length : 1;
    reportedBy.sweep();
    for (let n = 0; n < people; n++) if (!reportedBy.hit(visitor) || !reportedAll.hit("*"))
      throw new RoomError("rate_limited", "The public site has worked out enough people's reports for this minute.", "Ask again in a minute, name one person, or use a local installation.");
  };
  /** The content context of one request: the settings, public or local, Synergon's own origin, the scene's reports. */
  const contentCtx = (id: string, self: string): ContentCtx => ({ content: { apps, mode: publicMode ? "public" : "local", self }, seen: seen.get(id) ?? new Map() });
  const change = (id: string, wire: RoomWire, self: string, visitor?: string) => {
    const stored = opened(id), current = stored.record;   // read once: the edit below is written against it in the same step
    try {
      if (wire.id === "lighting.set" && obj(wire.args) && wire.args.live === true && !liveAllowed(id))
        throw new RoomError("rate_limited", "At most 10 live lighting values a second per scene.", "Send fewer updates, or combine them.");
      if (publicMode && wire.id === "person.report") mayReport(sceneView(current, catalog), wire.args, visitor);
      const { record, result, recorded, live } = roomCommand(current, catalog, wire, viewersOf(id), contentCtx(id, self));
      const changed = recorded !== null || (live && record !== current);
      return { changed: changed ? store.save(stored, record) : null, receipt: { ok: true, version: record.told.version, recorded, result } };
    } catch (e) {
      if (!(e instanceof RoomError)) throw e;
      return { changed: null, receipt: { ok: false, version: current.told.version, error: e.wire() } };
    }
  };
  // The viewing check: its memo and public allowance live as long as this API; made on its first call.
  let viewingCheck: ReturnType<typeof import("./assess.ts").createViewingCheck> | undefined;
  const run = async (id: string, wire: RoomWire, self: string, visitor?: string) => {
    if (wire.id === "assessment.check") {
      // Reads the scene and answers: nothing is stored, no edit is recorded, and the scene's saved assessments are not read.
      const { createViewingCheck } = await import("./assess.ts");
      const record = read(id);
      try {
        viewingCheck ??= createViewingCheck({ checksDir: checksPath, publicMode });
        return { ok: true, version: record.told.version, recorded: null, result: viewingCheck(sceneView(record, catalog), catalog, wire, visitor) };
      } catch (e) {
        if (!(e instanceof RoomError)) throw e;
        return { ok: false, version: record.told.version, error: e.wire() };
      }
    }
    if (wire.id.startsWith("assessment.")) {
      const { assessmentCommand } = await import("./assessment.ts");
      // Reading, evaluating and saving form one synchronous step after optional module loading.
      {
        const record = read(id);
        const storage = { read: () => store.readAssessment(id), write: (attachment: unknown) => store.writeAssessment(id, attachment) };
        try {
          // a saved run stores the scene as it is stored (shared/assessment.ts RunInputs)
          const scene = { arranged: record.arranged, told: record.told };
          const result = assessmentCommand(scene,catalog,wire,storage,{ standardsPath,publicMode });
          return {ok:true,version:record.told.version,recorded:null,result};
        } catch (e) {
          if (!(e instanceof RoomError)) throw e;
          return { ok:false,version:record.told.version,error:e.wire() };
        }
      }
    }
    const { changed, receipt } = change(id, wire, self, visitor);
    if (changed) publish(changed);
    return receipt;
  };

  /** POST .../seen: one viewer's whole report, closed states and ids only (§3.8). Never an edit, never stored. */
  function report(id: string, data: unknown): Response {
    opened(id);
    if (!obj(data) || Object.keys(data).some(k => k !== "viewer" && k !== "screens") || typeof data.viewer !== "string" || !obj(data.screens))
      return fail(400, "invalid_report", "Send {viewer, screens: {\"<part>/<S_ id>\": {state, run?, view?}}}.");
    const viewer = seen.get(id)?.get(data.viewer);
    if (!viewer) return fail(404, "no_viewer", "No open live stream has this viewer token.", "Open the scene's live stream and use the token of its viewer event.");
    const entries = Object.entries(data.screens);
    const shows = sceneView(read(id), catalog).content;
    const reports: Record<string, SeenReport> = {};
    for (const [key, value] of entries) {
      const [part, screen, extra] = key.split("/");
      if (extra !== undefined || !LIVE_PATTERNS.part.test(part ?? "") || !LIVE_PATTERNS.screen.test(screen ?? ""))
        return fail(400, "invalid_report", "A report key is <part>/<S_ id>: " + key.slice(0, 100));
      if (!obj(value) || Object.keys(value).some(k => !["state", "run", "view"].includes(k)) || !SEEN_STATES.includes(value.state as never) ||
        (value.run !== undefined && (typeof value.run !== "string" || !LIVE_PATTERNS.run.test(value.run))) ||
        (value.view !== undefined && (typeof value.view !== "string" || !LIVE_PATTERNS.view.test(value.view))))
        return fail(400, "invalid_report", "A screen's report is {state, run?, view?} with state one of " + SEEN_STATES.join(", ") + ".");
      // A screen the scene no longer shows anything on (the report crossed an edit) is dropped, not refused.
      const stored = (shows as { shows?: Record<string, Record<string, unknown>> } | undefined)?.shows?.[part!];
      if (!obj(stored) || !obj(stored[screen!])) continue;
      reports[key] = { state: value.state as SeenReport["state"], ...(value.run !== undefined ? { run: value.run as string } : {}), ...(value.view !== undefined ? { view: value.view as string } : {}) };
    }
    const now = Date.now(), last = lastSeen.get(data.viewer) ?? 0;
    if (now - last < LIVE.seenEveryMs * 0.9) return fail(429, "rate_limited", "At most one report a second per viewer.", "Send the whole report again after a second.");
    lastSeen.set(data.viewer, now);
    viewer.reports = reports; viewer.at = now;
    return json({ ok: true });
  }

  /** The public limits, once it is known whether the command only reads. */
  const check = (req: Request, kind: "read" | "write") => {
    const refused = admit?.(req, kind);
    if (refused) throw new RequestError(refused.status, refused.code, refused.message);
  };
  /** The whole write of a scene through PUT: the record sent, or a session's record as it stands; refused as the contract says. */
  async function send(req: Request, id: string): Promise<Response> {
    const data = await body(req, publicMode ? LIMITS.sceneBytes : LIMITS.sendBytesLocal);
    check(req, "write");
    if (!store.has(id)) throw notFound(id);
    const token = store.tokenOf(id);
    if (!token || req.headers.get("edit-token") !== token) throw editToken(id);
    if (!obj(data)) throw invalidRequest("Send the whole record {arranged, told}, or {\"session\": \"<session id>\"}.");
    const o = store.open(id), current = o.record ?? blank(id), now = current.told.version;
    let record: unknown, expected = now;
    if ("session" in data) {
      if (Object.keys(data).length !== 1 || !isSessionId(data.session)) throw invalidRequest("Send {\"session\": \"<session id>\"} and nothing else.");
      const session = data.session, from = store.fromOf(session);
      if (from?.scene !== id) throw new SceneError(404, "session_not_found", session + " is no session of scene " + id + ".", "GET /api/scenes/" + id + "/sessions/<session> reads one.");
      if (now > from.version) throw new SceneError(409, "version", "Scene " + id + " has moved past version " + from.version + ", which session " + session + " was made from: start a session of the newest version and make the change there again.", "POST /api/scenes/" + id + "/sessions {}.", { version: now });
      const r = store.read(session), { from: _, ...arranged } = r.arranged;
      record = { arranged: { ...arranged, id, ...(current.arranged.from && { from: current.arranged.from }) }, told: { ...r.told, version: now } };
    } else {
      if (Object.keys(data).some(k => k !== "arranged" && k !== "told")) throw invalidRequest("Send the whole record {arranged, told} and nothing else.");
      const v = obj(data.told) ? data.told.version : undefined;
      if (Number.isSafeInteger(v)) expected = v as number;
      record = data;
    }
    const { record: next, recorded, result } = roomCommand(current, catalog, { id: "scene.write", args: { record }, expectedVersion: expected }, viewersOf(id), contentCtx(id, new URL(req.url).origin));
    if (recorded !== null) publish(store.save(o, next));
    return json({ scene: id, version: next.told.version, changes: (result as { changes: unknown }).changes });
  }
  /** Read as text: a record as people read it (packages/components, sceneText), with this catalogue's words, worked out each
   *  time; any origin may ask, as it may Read. */
  function asText(url: URL, record: Pick<RoomRecord, "arranged" | "told">): Response {
    const view = url.searchParams.get("view") ?? "full";
    if (view !== "full" && view !== "briefing") throw invalidRequest("Read as text with ?view=full (the default) or ?view=briefing.");
    return new Response(sceneText(record, sceneWords(catalog), view), { headers: { "content-type": "text/markdown; charset=utf-8", "cache-control": "no-store", "access-control-allow-origin": "*" } });
  }
  /** New scene and List by author. */
  async function scenes(req: Request, url: URL): Promise<Response> {
    if (req.method === "GET") {
      const author = url.searchParams.get("author");
      if (author === null || [...url.searchParams.keys()].some(k => k !== "author")) throw invalidRequest("List by author: GET /api/scenes?author=<text>.");
      return json({ scenes: store.byAuthor(author) });
    }
    if (req.method !== "POST") return method();
    const data = await body(req);
    if (!obj(data) || Object.keys(data).some(k => k !== "from") || (data.from !== undefined && typeof data.from !== "string")) throw invalidRequest("Send {} or {\"from\": \"<scene id>\"}.");
    check(req, "write");
    if (data.from !== undefined && !store.has(data.from)) throw notFound(data.from);
    const made = store.create(data.from, allowCreate && (() => allowCreate(req)));
    return json({ ...made, view: "/?scene=" + made.scene, edit: "/?scene=" + made.scene + "#edit=" + made.editToken }, 201);
  }
  /** Start a session (or start or join a named one), and Read a session. */
  async function sessions(req: Request, id: string, session: string | undefined, text: boolean): Promise<Response> {
    if (session !== undefined) {
      if (req.method !== "GET") return method();
      const from = store.fromOf(session);
      if (from?.scene !== id) throw new SceneError(404, "session_not_found", "Scene " + id + " has no session " + session + ": it has lapsed, or it is a session of another scene.", "POST /api/scenes/" + id + "/sessions {} starts a fresh one.");
      // a session is a scene of its own here: its text is its record's
      if (text) return asText(new URL(req.url), read(session));
      return json(sessionAnswer(id, session, from));
    }
    if (req.method !== "POST") return method();
    const data = await body(req);
    if (!obj(data) || Object.keys(data).some(k => !["version", "paused", "session"].includes(k)) || (data.version !== undefined && !Number.isSafeInteger(data.version))
      || (data.paused !== undefined && typeof data.paused !== "boolean") || (data.session !== undefined && !isSessionId(data.session)))
      throw invalidRequest("Send {} or any of {\"version\": <n>, \"paused\": true, \"session\": \"<a lower-case v4 uuid>\"}.");
    check(req, "write");
    // A session start is a write, not a creation: the creation allowance is for scenes; the store's limit and the sweep bound sessions.
    const made = store.session(id, { version: data.version as number | undefined, session: data.session as string | undefined });
    return json(sessionAnswer(id, made.session, made.from), made.made ? 201 : 200);
  }
  async function fetch(req: Request): Promise<Response> {
    const url = new URL(req.url), path = url.pathname.replace(/\/$/, "");
    const m = /^\/api\/scenes\/([^/]+)(?:\/(command|live|mcp|discover|meta|content|seen|sessions|versions|text)(?:\/([^/]+)(\/text)?)?)?$/.exec(path);
    // the text of a scene, of a version or of a session
    const text = !!m && (m[2] === "text" ? m[3] === undefined : m[4] !== undefined);
    // a page of another site may ask whether this one holds a scene (the contract's forwarding), and read it as text
    const anyOrigin = !!m && (m[2] === undefined || text) && req.method === "GET";
    try {
      if (!anyOrigin && req.headers.has("origin") && req.headers.get("origin") !== url.origin) return fail(403, "origin", "Cross-origin room request refused.");
      if (path === "/api/health") return json({ ok: true, format: SCENE, mode: publicMode ? "public" : "local", public: publicMode, guide: "/llms.txt", examples: store.examples, otherSite: apps.otherSite, store: health() });
      if (path === "/api/catalog") return req.method === "GET" ? json({ releases: catalog.releases }) : method();
      if (path === "/api/commands") return req.method === "GET" ? json({ commands: roomCommands }) : method();
      if ((req.method === "POST" || req.method === "PUT") && !path.endsWith("/mcp") && req.headers.get("x-synergon") !== "1") return fail(403, "header", "Supply the X-Synergon: 1 header.");
      if (path === "/api/scenes") return await scenes(req, url);
      if (!m || !isId(m[1])) throw notFound(m?.[1] ?? path.slice(1));
      const [, id, action, sub] = m;
      if (action === "sessions") return await sessions(req, id, sub, text);
      if (sub !== undefined && action !== "versions") throw notFound(id);
      if (action === "versions") {
        if (req.method !== "GET") return method();
        if (sub === undefined) return json({ scene: id, versions: store.versions(id) });
        if (!/^\d+$/.test(sub)) throw new SceneError(404, "version_not_found", "Scene " + id + " has no version " + sub + ".");
        return text ? asText(url, store.version(id, Number(sub))) : json(store.version(id, Number(sub)));
      }
      if (action === "text") return req.method === "GET" ? asText(url, read(id)) : method();
      if (action === undefined && req.method === "PUT") return await send(req, id);
      if (action === undefined || action === "live" || action === "discover" || action === "meta" || action === "content") {
        if (req.method !== "GET") return method();
        const record = read(id);
        const liveConnections = viewersOf(id);
        // what its components no longer have went out of it, and its page says so
        if (action === "meta") { const gone = record.history.find(e => e.cleared?.lost), from = record.arranged.from; return json({ id, name: record.arranged.label, version: record.told.version, liveConnections, ...(from && { from }), ...(gone && { lost: { version: gone.version, what: gone.cleared!.lost } }) }); }
        if (action === "discover") return json(roomCommand(record, catalog, { id: "discover", args: Object.fromEntries(url.searchParams) }, liveConnections).result);
        if (action === "content") return json(roomCommand(record, catalog, { id: "content.list", args: Object.fromEntries(url.searchParams) }, liveConnections, contentCtx(id, url.origin)).result);
        if (action === "live") return live(req, record);
        // the scene as it is stored, in the form (arranged and told); the page derives its view (shared/scene-reader.ts)
        const answer = json({ arranged: record.arranged, told: record.told });
        if (action === undefined) answer.headers.set("access-control-allow-origin", "*");
        return answer;
      }
      if (req.method !== "POST") return method();
      if (action === "seen") return report(id, await body(req, LIVE.maxReportBytes));
      // a command may be scene.write, which carries a whole record as a PUT does: the same limit
      const data = await body(req, publicMode ? LIMITS.sceneBytes : LIMITS.sendBytesLocal);
      const kind = action === "mcp" ? mcpKind(data, roomCommands, sceneKind) : sceneKind(obj(data) ? data.id : undefined);
      check(req, kind);
      if (!store.has(id)) throw notFound(id);
      // a scene with a token is changed only with it; a session has none, so anyone with its id plays it
      const token = store.tokenOf(id);
      if (kind === "write" && token && req.headers.get("edit-token") !== token) throw editToken(id);
      if (action === "mcp") { opened(id); return await roomMcp(data, wire => run(id, wire, url.origin, visitorOf?.(req))); }
      if (!obj(data) || typeof data.id !== "string" || Object.keys(data).some(k => !["id", "args", "expectedVersion"].includes(k)))
        return fail(400, "invalid_command", "Send {id,args,expectedVersion?}.");
      return json(await run(id, { id: data.id, args: data.args, expectedVersion: data.expectedVersion }, url.origin, visitorOf?.(req)));
    } catch (e) {
      const answer = (r: Response) => { if (anyOrigin) r.headers.set("access-control-allow-origin", "*"); return r; };
      if (e instanceof SceneError) return answer(fail(e.status, e.code, e.message, e.hint, e.details));
      if (e instanceof RequestError) return fail(e.status, e.code, e.message);
      if (e instanceof NameError) return fail(400, "invalid_name", e.message);
      if (e instanceof RoomError && req.method === "PUT") return fail(writeStatus(e.code), e.code, e.message, e.hint, e.details);
      if (e instanceof RoomError) return json({ ok: false, error: e.wire() }, ["unsupported_format", "invalid_scene", "missing_release"].includes(e.code) ? 422 : 400);
      console.error("room:", e);
      return fail(500, "internal", "The room request could not be completed.");
    }
  }
  let closed = false;
  // The public health says no count that grows with how much the site holds (how much it is used is nobody's business): of the
  // store, yes or no, also of what could not be read (server/scene-store.ts health); its only numbers are those of the builds
  // and releases (house.deleted, library). It hides counts, not timing: how long the check takes grows with the store.
  const health = () => ({ ...store.health(), house });
  return { fetch, /** what was left out because it could not be read, as counts */ health,
    /** The furnished example every visitor's session is made from. */ examples: store.examples,
    /** The other site, which plays the scenes this one does not. */ otherSite: apps.otherSite,
    selfCheck: () => store.selfCheck(LIMITS.selfCheckPauseMs, () => closed),
    close() { closed = true; clearInterval(daily); for (const stop of [...ends]) stop(); unlock(); } };
}
