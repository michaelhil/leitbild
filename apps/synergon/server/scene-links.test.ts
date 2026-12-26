// The requests both sites answer (the Leitbild wiki's world/scenes-and-sessions.md), on Synergon: one test per row of the
// contract's table and per status and code in it.
import { afterEach, describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { NO_EDITIONS, type RoomCatalog, type RoomRelease } from "../shared/room.ts";
import type { Written } from "../shared/scene-reader.ts";
import { createRoomApi } from "./room-api.ts";
import { newRoom } from "./room-model.ts";
import { SceneStore } from "./scene-store.ts";
import { sweepSessions } from "./housekeeping.ts";
import { testEditions } from "./test-editions.ts";
import { HEADERS } from "./scene-requests.ts";
import { catalogUrl } from "../tools/scene-read.ts";
import { LIMITS } from "./limits.ts";

const desk: RoomRelease = {
  id: "desk@1#aaa", label: "Fixture desk", asset: "desk", version: "1", digest: "aaa", modelUrl: "/a", manifestUrl: "/b", anchor: [0, 0, 0], kind: "desk",
  roles: ["desk"], seat: false, people: false, members: [{ id: "D_top", label: "Top" }], joints: [], footprint: { min: [-.5, -.25], max: [.5, .25] },
};
const catalog: RoomCatalog = { editions: NO_EDITIONS, releases: [desk], point: () => [0, 0, 0], eye: () => [0, 0, 1.6] };
catalog.editions = testEditions(catalog);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const dirs: string[] = [], apis: ReturnType<typeof createRoomApi>[] = [];
afterEach(() => { for (const a of apis.splice(0)) a.close(); for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true }); });

function site(publicMode = false) {
  const dir = mkdtempSync(join(tmpdir(), "synergon-links-")); dirs.push(dir);
  const api = createRoomApi({ dataDir: dir, catalog, publicMode }); apis.push(api);
  const seen: string[] = [];
  const call = async (method: string, path: string, body?: unknown, headers: Record<string, string> = {}) => {
    const r = await api.fetch(new Request("http://localhost" + path, { method, headers: { ...HEADERS, ...headers }, ...(body !== undefined && { body: typeof body === "string" ? body : JSON.stringify(body) }) }));
    const text = await r.text(); seen.push(text);
    return { status: r.status, headers: r.headers, body: text ? JSON.parse(text) : null };
  };
  const made = async (from?: string) => (await call("POST", "/api/scenes", from ? { from } : {})).body as { scene: string; editToken: string; view: string; edit: string };
  /** A room of the test's own as a send carries it. */
  const room = (id: string, version = 0, change: (w: any) => void = () => {}): Written => { const r = newRoom(id, "Room of a test", catalog, "empty"), w: any = structuredClone({ arranged: r.arranged, told: { ...r.told, version } }); change(w); return w; };
  const put = (id: string, token: string | undefined, body: unknown) => call("PUT", "/api/scenes/" + id, body, token ? { "Edit-Token": token } : {});
  const sent = async (change?: (w: any) => void) => { const s = await made(); expect((await put(s.scene, s.editToken, room(s.scene, 0, change))).status).toBe(200); return s; };
  return { api, dir, call, made, room, put, sent, seen };
}

describe("New scene", () => {
  test("{} gives 201 with a v4 uuid, its token, the view and the edit link; nothing has been sent to it yet", async () => {
    const s = site(), r = await s.call("POST", "/api/scenes", {});
    expect(r.status).toBe(201);
    const { scene, editToken, view, edit } = r.body;
    expect(scene).toMatch(UUID); expect(editToken).toMatch(UUID);
    expect(view).toBe("/?scene=" + scene); expect(edit).toBe("/?scene=" + scene + "#edit=" + editToken);
    const read = await s.call("GET", "/api/scenes/" + scene);
    expect(read.status).toBe(404); expect(read.body.error.code).toBe("not_sent"); expect(read.body.error.message).toContain("Nothing has been sent to scene " + scene + " yet");
    const start = await s.call("POST", "/api/scenes/" + scene + "/sessions", {});
    expect(start.status).toBe(409); expect(start.body.error.code).toBe("not_sent");
    expect((await s.call("GET", "/api/scenes/" + scene + "/versions")).body).toEqual({ scene, versions: [] });
  });
  test("{from} stores the other scene as it stands at version 0, under the new id, with from", async () => {
    const s = site(), a = await s.sent(), b = await s.made(a.scene);
    const read = (await s.call("GET", "/api/scenes/" + b.scene)).body;
    expect(read.arranged.id).toBe(b.scene); expect(read.told.version).toBe(0);
    expect(read.arranged.from).toEqual({ scene: a.scene, version: 1 });
    expect((await s.call("GET", "/api/scenes/" + b.scene + "/meta")).body.from).toEqual({ scene: a.scene, version: 1 });
    expect((await s.call("GET", "/api/scenes/" + b.scene + "/versions")).body.versions.map((v: any) => v.version)).toEqual([0]);
  });
  test("{from} of an unknown scene is 404 scene_not_found, of one not sent 404 not_sent; other fields 400", async () => {
    const s = site(), unsent = await s.made();
    expect((await s.call("POST", "/api/scenes", { from: crypto.randomUUID() })).body.error.code).toBe("scene_not_found");
    const r = await s.call("POST", "/api/scenes", { from: unsent.scene });
    expect(r.status).toBe(404); expect(r.body.error.code).toBe("not_sent");
    const odd = await s.call("POST", "/api/scenes", { name: "x" });
    expect(odd.status).toBe(400); expect(odd.body.error.code).toBe("invalid_request");
  });
});

describe("Read and Send", () => {
  test("a read followed by an unchanged send keeps the version and changes nothing; an edited send is one higher and says what changed", async () => {
    const s = site(), { scene, editToken } = await s.sent();
    const read = (await s.call("GET", "/api/scenes/" + scene)).body;
    expect(read.told.version).toBe(1);
    expect((await s.put(scene, editToken, read)).body).toEqual({ scene, version: 1, changes: { came: [], gone: [], other: [] } });
    const edited = structuredClone(read); edited.arranged.about = "A room to try the contract"; edited.told.notes = { author: "A. Tester" };
    expect((await s.put(scene, editToken, edited)).body).toEqual({ scene, version: 2, changes: { came: ["told.notes"], gone: [], other: ["about"] } });
    expect((await s.call("GET", "/api/scenes/" + scene)).body.arranged.about).toBe("A room to try the contract");
  });
  test("a read is the record exactly as stored, with no-store, and never the token", async () => {
    const s = site(), { scene, editToken } = await s.sent(w => { w.told.notes = { author: "A. Tester" }; });
    const r = await s.call("GET", "/api/scenes/" + scene);
    expect(r.headers.get("cache-control")).toBe("no-store");
    expect(Object.keys(r.body).sort()).toEqual(["arranged", "told"]);
    expect(r.body.told.notes).toEqual({ author: "A. Tester" });
    await s.call("POST", "/api/scenes/" + scene + "/sessions", {});
    await s.call("GET", "/api/scenes?author=" + encodeURIComponent("A. Tester"));
    await s.call("GET", "/api/scenes/" + scene + "/meta"); await s.call("GET", "/api/scenes/" + scene + "/versions/1");
    expect(s.seen.filter(t => t.includes(editToken))).toHaveLength(1);   // only the answer that made the scene
  });
  test("without the token, with a wrong one, or on a session: 403 edit_token naming a scene of one's own, and nothing stored", async () => {
    const s = site(), { scene, editToken } = await s.sent(), read = (await s.call("GET", "/api/scenes/" + scene)).body;
    const edited = { ...read, arranged: { ...read.arranged, about: "changed" } };
    for (const token of [undefined, crypto.randomUUID()]) {
      const r = await s.put(scene, token, edited);
      expect(r.status).toBe(403); expect(r.body.error.code).toBe("edit_token");
      expect(r.body.error.hint).toContain("POST /api/scenes {\"from\": \"" + scene + "\"}");
    }
    const session = (await s.call("POST", "/api/scenes/" + scene + "/sessions", {})).body.session;
    expect((await s.put(session, editToken, edited)).body.error.code).toBe("edit_token");
    expect((await s.call("GET", "/api/scenes/" + scene)).body.told.version).toBe(1);
  });
  test("an old version is 409 version with the version now", async () => {
    const s = site(), { scene, editToken } = await s.sent(), read = (await s.call("GET", "/api/scenes/" + scene)).body;
    await s.put(scene, editToken, { ...read, arranged: { ...read.arranged, about: "first" } });
    const r = await s.put(scene, editToken, { ...read, arranged: { ...read.arranged, about: "second" } });
    expect(r.status).toBe(409); expect(r.body.error.code).toBe("version"); expect(r.body.error.details).toEqual({ version: 2 });
  });
  test("422 faults lists every fault at once, with codes, and stores nothing: another id, a changed from, notes not texts, a thing outside the room", async () => {
    const s = site(), { scene, editToken } = await s.sent(), read = (await s.call("GET", "/api/scenes/" + scene)).body;
    const bad = structuredClone(read);
    bad.arranged.id = crypto.randomUUID(); bad.arranged.from = { scene: crypto.randomUUID(), version: 0 }; bad.told.notes = { author: 3, brief: "fine" };
    const r = await s.put(scene, editToken, bad);
    expect(r.status).toBe(422); expect(r.body.error.code).toBe("faults");
    expect(r.body.error.details.faults.map((f: any) => f.code).sort()).toEqual(["bad-from", "bad-id", "bad-notes"]);
    expect(r.body.error.details.faults.find((f: any) => f.code === "bad-notes").text).toBe("told.notes.author: is a text");
    const far = structuredClone(read);
    far.arranged.parts.d1 = { is: "desk", label: "Desk 1", at: { pos: [40, 40, 0], frame: "D_floor" } }; far.arranged.parts.d2 = { is: "desk", label: "Desk 2", at: { pos: [-30, 2, 0], frame: "D_floor" } };
    const out = await s.put(scene, editToken, far);
    expect(out.status).toBe(422); expect(out.body.error.details.faults.filter((f: any) => f.code === "outside_room")).toHaveLength(2);
    expect((await s.call("GET", "/api/scenes/" + scene)).body.told.version).toBe(1);
  });
  test("422 other_site: a scene of none of this site's things names Leitbild; things of both kinds are faults", async () => {
    const s = site(), { scene, editToken } = await s.made();
    const theirs = { arranged: { format: "scene/1", id: scene, label: "A run", conditions: {}, parts: { truck: { is: "fire-engine" }, base: { is: "station-house" } } }, told: { version: 0 } };
    const r = await s.put(scene, editToken, theirs);
    expect(r.status).toBe(422); expect(r.body.error.code).toBe("other_site"); expect(r.body.error.details).toEqual({ site: "https://leitbild.app" });
    // the one setting of the other site (live-apps.json otherSite), which the page reads from the health answer
    expect((await s.call("GET", "/api/health")).body).toMatchObject({ otherSite: "https://leitbild.app", guide: "/llms.txt" });
    const mixed = s.room(scene, 0, w => { w.arranged.parts.truck = { is: "fire-engine" }; });
    const m = await s.put(scene, editToken, mixed);
    expect(m.status).toBe(422); expect(m.body.error.code).toBe("faults");
  });
  test("a body over the public scene limit is 413 too_large; other fields 400; another method 405; no X-Synergon 403 header", async () => {
    const s = site(), { scene, editToken } = await s.sent(), read = (await s.call("GET", "/api/scenes/" + scene)).body;
    // the contract's 64 KB is a whole scene's 1 MB here (LIMITS.sceneBytes): a stored scene may be that large, and a send carries it whole
    const pub = site(true), other = await pub.sent(), big = (await pub.call("GET", "/api/scenes/" + other.scene)).body;
    expect((await pub.put(other.scene, other.editToken, { ...big, arranged: { ...big.arranged, about: "x".repeat(LIMITS.sceneBytes) } })).body.error.code).toBe("too_large");
    // scene.write by command carries the same record: a body over 64 KB under the scene limit is taken there too
    const write = { id: "scene.write", args: { record: { ...big, arranged: { ...big.arranged, label: "Wide", about: "x".repeat(100 * 1024) } } }, expectedVersion: big.told.version };
    const wide = await pub.call("POST", "/api/scenes/" + other.scene + "/command", write, { "Edit-Token": other.editToken });
    expect([wide.status, wide.body.ok]).toEqual([200, true]);
    expect((await s.put(scene, editToken, { ...read, history: [] })).body.error.code).toBe("invalid_request");
    expect((await s.call("DELETE", "/api/scenes/" + scene)).body.error.code).toBe("method_not_allowed");
    const bare = await s.api.fetch(new Request("http://localhost/api/scenes/" + scene, { method: "PUT", headers: { "Content-Type": "application/json", "Edit-Token": editToken }, body: JSON.stringify(read) }));
    expect(bare.status).toBe(403); expect(((await bare.json()) as any).error.code).toBe("header");
  });
  test("a page of another site may read a scene (Access-Control-Allow-Origin: *), and nothing else", async () => {
    const s = site(), { scene } = await s.sent(), other = { origin: "https://leitbild.app" };
    const r = await s.call("GET", "/api/scenes/" + scene, undefined, other);
    expect(r.status).toBe(200); expect(r.headers.get("access-control-allow-origin")).toBe("*");
    const none = await s.call("GET", "/api/scenes/" + crypto.randomUUID(), undefined, other);
    expect(none.status).toBe(404); expect(none.headers.get("access-control-allow-origin")).toBe("*");
    expect((await s.call("POST", "/api/scenes/" + scene + "/sessions", {}, other)).status).toBe(403);
  });
});

describe("Sessions", () => {
  test("two starts give two sessions, each a v4 uuid that is its arranged.id, with from, door and view", async () => {
    const s = site(), { scene } = await s.sent();
    const a = await s.call("POST", "/api/scenes/" + scene + "/sessions", {}), b = await s.call("POST", "/api/scenes/" + scene + "/sessions", { paused: true });
    expect(a.status).toBe(201); expect(b.status).toBe(201);
    expect(a.body.session).toMatch(UUID); expect(a.body.session).not.toBe(b.body.session);
    expect(a.body).toEqual({ scene, session: a.body.session, from: { scene, version: 1 }, door: { invoke: "POST /api/scenes/" + a.body.session + "/command" }, view: "/?scene=" + scene + "&session=" + a.body.session });
    const record = (await s.call("GET", "/api/scenes/" + a.body.session)).body;
    expect(record.arranged.id).toBe(a.body.session); expect(record.arranged.from).toEqual({ scene, version: 1 }); expect(record.told.version).toBe(0);
    expect((await s.call("GET", "/api/scenes/" + scene + "/sessions/" + a.body.session)).body).toEqual(a.body);
  });
  test("a session of a given version; an unknown version is 404 version_not_found; an unknown scene 404 scene_not_found", async () => {
    const s = site(), { scene, editToken } = await s.sent(), read = (await s.call("GET", "/api/scenes/" + scene)).body;
    await s.put(scene, editToken, { ...read, arranged: { ...read.arranged, about: "two" } });
    const old = await s.call("POST", "/api/scenes/" + scene + "/sessions", { version: 1 });
    expect(old.body.from).toEqual({ scene, version: 1 });
    expect((await s.call("GET", "/api/scenes/" + old.body.session)).body.arranged.about).toBeUndefined();
    expect((await s.call("POST", "/api/scenes/" + scene + "/sessions", {})).body.from).toEqual({ scene, version: 2 });
    expect((await s.call("POST", "/api/scenes/" + scene + "/sessions", { version: 7 })).body.error.code).toBe("version_not_found");
    expect((await s.call("POST", "/api/scenes/" + crypto.randomUUID() + "/sessions", {})).body.error.code).toBe("scene_not_found");
  });
  test("a named session is made (201), joined as it stands (200), refused for another scene (409) and when not a uuid (400)", async () => {
    const s = site(), a = await s.sent(), b = await s.sent(), named = crypto.randomUUID();
    const made = await s.call("POST", "/api/scenes/" + a.scene + "/sessions", { session: named });
    expect(made.status).toBe(201); expect(made.body.session).toBe(named);
    const joined = await s.call("POST", "/api/scenes/" + a.scene + "/sessions", { session: named, version: 0, paused: true });
    expect(joined.status).toBe(200); expect(joined.body).toEqual(made.body);
    const other = await s.call("POST", "/api/scenes/" + b.scene + "/sessions", { session: named });
    expect(other.status).toBe(409); expect(other.body.error.code).toBe("session_of_another_scene");
    expect((await s.call("POST", "/api/scenes/" + a.scene + "/sessions", { session: "R1" })).body.error.code).toBe("invalid_request");
  });
  test("a read of a lapsed session, or of one of another scene, is 404 session_not_found", async () => {
    const s = site(), a = await s.sent(), b = await s.sent(), r = (await s.call("POST", "/api/scenes/" + a.scene + "/sessions", {})).body.session;
    expect((await s.call("GET", "/api/scenes/" + b.scene + "/sessions/" + r)).body.error.code).toBe("session_not_found");
    expect((await s.call("GET", "/api/scenes/" + a.scene + "/sessions/" + crypto.randomUUID())).status).toBe(404);
  });
  test("a visitor's command changes the session, never the scene; a command on the scene needs its token, through /command and /mcp; reads never", async () => {
    const s = site(), { scene, editToken } = await s.sent(), r = (await s.call("POST", "/api/scenes/" + scene + "/sessions", {})).body.session;
    const add = { id: "parts.add", args: { release: "desk", part: "d1", x: 2, y: 2 } };
    expect((await s.call("POST", "/api/scenes/" + r + "/command", add)).body.ok).toBe(true);
    expect((await s.call("GET", "/api/scenes/" + scene)).body.arranged.parts.d1).toBeUndefined();
    const refused = await s.call("POST", "/api/scenes/" + scene + "/command", add);
    expect(refused.status).toBe(403); expect(refused.body.error.code).toBe("edit_token");
    const mcp = await s.call("POST", "/api/scenes/" + scene + "/mcp", { jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "parts_add", arguments: add.args } });
    expect(mcp.status).toBe(403); expect(mcp.body.error.code).toBe("edit_token");
    expect((await s.call("POST", "/api/scenes/" + scene + "/command", { id: "state" })).body.ok).toBe(true);
    expect((await s.call("POST", "/api/scenes/" + scene + "/mcp", { jsonrpc: "2.0", id: 2, method: "tools/list" })).status).toBe(200);
    const kept = await s.call("POST", "/api/scenes/" + scene + "/command", add, { "Edit-Token": editToken });
    expect(kept.body.ok).toBe(true); expect(kept.body.version).toBe(2);
    expect(Object.keys((await s.call("GET", "/api/scenes/" + scene + "/versions")).body.versions)).toHaveLength(2);
  });
  test("scene.write through /command gives every fault at once", async () => {
    const s = site(), { scene, editToken } = await s.sent(), read = (await s.call("GET", "/api/scenes/" + scene)).body;
    const bad = structuredClone(read); bad.told.notes = { a: 1, b: 2 }; bad.told.extra = true;
    const r = await s.call("POST", "/api/scenes/" + scene + "/command", { id: "scene.write", args: { record: bad }, expectedVersion: 1 }, { "Edit-Token": editToken });
    expect(r.body.ok).toBe(false); expect(r.body.error.code).toBe("faults"); expect(r.body.error.details.faults).toHaveLength(3);
  });
});

describe("Send a session to the scene", () => {
  test("the session's record becomes the scene's next version, with the scene's own id and from; unchanged keeps it", async () => {
    const s = site(), { scene, editToken } = await s.sent(), r = (await s.call("POST", "/api/scenes/" + scene + "/sessions", {})).body.session;
    await s.call("POST", "/api/scenes/" + r + "/command", { id: "parts.add", args: { release: "desk", part: "d1", x: 2, y: 2 } });
    expect((await s.put(scene, editToken, { session: r })).body).toEqual({ scene, version: 2, changes: { came: ["d1"], gone: [], other: [] } });
    const read = (await s.call("GET", "/api/scenes/" + scene)).body;
    expect(read.arranged.id).toBe(scene); expect(read.arranged.from).toBeUndefined(); expect(read.arranged.parts.d1.is).toBe("desk");
    const again = (await s.call("POST", "/api/scenes/" + scene + "/sessions", {})).body.session;
    expect((await s.put(scene, editToken, { session: again })).body).toEqual({ scene, version: 2, changes: { came: [], gone: [], other: [] } });
  });
  test("404 session_not_found for no session of S; 409 version when the scene moved past it; 403 without the token", async () => {
    const s = site(), a = await s.sent(), b = await s.sent(), r = (await s.call("POST", "/api/scenes/" + a.scene + "/sessions", {})).body.session;
    expect((await s.put(b.scene, b.editToken, { session: r })).body.error.code).toBe("session_not_found");
    expect((await s.put(a.scene, undefined, { session: r })).body.error.code).toBe("edit_token");
    const read = (await s.call("GET", "/api/scenes/" + a.scene)).body;
    await s.put(a.scene, a.editToken, { ...read, arranged: { ...read.arranged, about: "moved on" } });
    const late = await s.put(a.scene, a.editToken, { session: r });
    expect(late.status).toBe(409); expect(late.body.error.code).toBe("version"); expect(late.body.error.details).toEqual({ version: 2 });
  });
});

describe("Versions and the list by author", () => {
  test("every version is listed oldest first with the time it was stored, and read exactly as stored", async () => {
    const s = site(), { scene, editToken } = await s.sent(), read = (await s.call("GET", "/api/scenes/" + scene)).body;
    await s.put(scene, editToken, { ...read, arranged: { ...read.arranged, about: "two" } });
    const list = (await s.call("GET", "/api/scenes/" + scene + "/versions")).body;
    expect(list.versions.map((v: any) => v.version)).toEqual([1, 2]);
    expect(Number.isNaN(Date.parse(list.versions[0].at))).toBe(false);
    expect((await s.call("GET", "/api/scenes/" + scene + "/versions/1")).body).toEqual(read);
    expect((await s.call("GET", "/api/scenes/" + scene + "/versions/9")).body.error.code).toBe("version_not_found");
    expect((await s.call("GET", "/api/scenes/" + crypto.randomUUID() + "/versions")).body.error.code).toBe("scene_not_found");
  });
  test("every scene of an author, the most recently sent first; never a session; 400 without author", async () => {
    const s = site(), mine = (w: any) => { w.told.notes = { author: "Kari" }; };
    const first = await s.sent(mine), other = await s.sent(w => { w.told.notes = { author: "Someone" }; }), second = await s.sent(mine);
    await s.call("POST", "/api/scenes/" + first.scene + "/sessions", {});
    const r = (await s.call("GET", "/api/scenes?author=Kari")).body;
    expect(r.scenes.map((x: any) => x.scene)).toEqual([second.scene, first.scene]);
    expect(r.scenes[0]).toEqual({ scene: second.scene, label: "Room of a test", version: 1, view: "/?scene=" + second.scene });
    expect(r.scenes.some((x: any) => x.scene === other.scene)).toBe(false);
    expect((await s.call("GET", "/api/scenes")).body.error.code).toBe("invalid_request");
  });
  test("an edit taken back leaves the notes and the author's list as they are; a send taken back gives back the notes before it", async () => {
    const s = site(), { scene, editToken } = await s.sent(w => { w.told.notes = { author: "Kari", brief: "First" }; });
    const read = async () => (await s.call("GET", "/api/scenes/" + scene)).body, listed = async (by: string) => (await s.call("GET", "/api/scenes?author=" + by)).body.scenes.map((x: any) => x.scene);
    const edit = async (id: string, args: object) => { const { told: { version } } = await read(), r = await s.call("POST", "/api/scenes/" + scene + "/command", { id, args, expectedVersion: version }, { "Edit-Token": editToken }); expect(r.body).toMatchObject({ ok: true }); };
    await edit("parts.add", { part: "desk", release: desk.id, x: 2, y: 2 }); expect(Object.keys((await read()).arranged.parts)).toContain("desk"); await edit("undo", {});
    expect(Object.keys((await read()).arranged.parts)).not.toContain("desk"); expect((await read()).told.notes).toEqual({ author: "Kari", brief: "First" }); expect(await listed("Kari")).toEqual([scene]);
    const now = await read(); expect((await s.put(scene, editToken, { ...now, told: { ...now.told, notes: { author: "Ola", checks: "None" } } })).status).toBe(200); expect(await listed("Kari")).toEqual([]);
    await edit("undo", {}); expect((await read()).told.notes).toEqual({ author: "Kari", brief: "First" }); expect([await listed("Kari"), await listed("Ola")]).toEqual([[scene], []]);
  });
});

describe("Read as text", () => {
  const markdown = (r: { status: number; headers: Headers; body: unknown }, label: string) => {
    expect(r.status).toBe(200);
    expect(r.headers.get("content-type")).toBe("text/markdown; charset=utf-8"); expect(r.headers.get("cache-control")).toBe("no-store");
    expect(r.headers.get("access-control-allow-origin")).toBe("*");
    expect(r.body as string).toStartWith("# " + label + "\n");
  };
  const text = async (s: ReturnType<typeof site>, path: string, headers: Record<string, string> = {}) => {
    const r = await s.api.fetch(new Request("http://localhost" + path, { headers: { ...HEADERS, ...headers } }));
    const body = await r.text();
    return { status: r.status, headers: r.headers, body: r.headers.get("content-type")?.startsWith("application/json") ? JSON.parse(body) : body };
  };
  test("the scene, a version and a session as people read them; briefing says what a participant is told; any origin may ask", async () => {
    const s = site(), { scene, editToken } = await s.sent(), read = (await s.call("GET", "/api/scenes/" + scene)).body;
    await s.put(scene, editToken, { ...read, arranged: { ...read.arranged, label: "Second" } });
    const session = (await s.call("POST", "/api/scenes/" + scene + "/sessions", { version: 1 })).body.session;
    markdown(await text(s, "/api/scenes/" + scene + "/text", { origin: "https://leitbild.app" }), "Second");
    markdown(await text(s, "/api/scenes/" + scene + "/versions/1/text"), "Room of a test");
    markdown(await text(s, "/api/scenes/" + scene + "/sessions/" + session + "/text"), "Room of a test");
    const full = await text(s, "/api/scenes/" + scene + "/text?view=full"), briefing = await text(s, "/api/scenes/" + scene + "/text?view=briefing");
    expect(full.body).toContain("## What is there"); expect(full.body).toBe((await text(s, "/api/scenes/" + scene + "/text")).body);
    markdown(briefing, "Second"); expect(briefing.body).not.toContain("## What happens"); expect(briefing.body).not.toContain("## What is there");
  });
  test("another view is 400; an unknown scene 404 scene_not_found, one not sent 404 not_sent, an unknown version or session 404; another method 405", async () => {
    const s = site(), { scene } = await s.sent(), unsent = await s.made();
    const code = async (path: string) => { const r = await text(s, path); return [r.status, r.body.error?.code]; };
    expect(await code("/api/scenes/" + scene + "/text?view=x")).toEqual([400, "invalid_request"]);
    expect(await code("/api/scenes/" + crypto.randomUUID() + "/text")).toEqual([404, "scene_not_found"]);
    expect(await code("/api/scenes/" + unsent.scene + "/text")).toEqual([404, "not_sent"]);
    expect(await code("/api/scenes/" + scene + "/versions/9/text")).toEqual([404, "version_not_found"]);
    expect(await code("/api/scenes/" + scene + "/sessions/" + crypto.randomUUID() + "/text")).toEqual([404, "session_not_found"]);
    expect((await s.call("PUT", "/api/scenes/" + scene + "/text", {})).status).toBe(405);
  });
});

describe("The example and the lifecycle", () => {
  test("health names the example, a scene with a token like any other", async () => {
    const s = site(), { examples } = (await s.call("GET", "/api/health")).body;
    expect(examples).toMatch(UUID);
    const read = (await s.call("GET", "/api/scenes/" + examples)).body;
    expect((await s.put(examples, undefined, read)).body.error.code).toBe("edit_token");
    expect((await s.call("POST", "/api/scenes/" + examples + "/sessions", {})).status).toBe(201);
  });
  test("a session unused 7 days is deleted; the scene stays, and so does a session a page has open", async () => {
    const dir = mkdtempSync(join(tmpdir(), "synergon-sweep-")); dirs.push(dir);
    const open = new Set<string>(), store = new SceneStore(dir, catalog, false, "empty", id => open.has(id));
    const a = store.session(store.examples, {}).session, b = store.session(store.examples, {}).session;
    open.add(b);
    expect(sweepSessions(store, Date.now() + 6 * 86_400_000)).toBe(0);
    expect(sweepSessions(store, Date.now() + 8 * 86_400_000)).toBe(1);
    expect(store.has(a)).toBe(false); expect(store.has(b)).toBe(true); expect(store.has(store.examples)).toBe(true);
  });
});

test("a check finds the catalogue beside a scene's Read address", () => {
  expect(catalogUrl("http://127.0.0.1:4173/api/scenes/abc")).toBe("http://127.0.0.1:4173/api/catalog");
});
