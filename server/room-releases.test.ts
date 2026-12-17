// Releases of the editions (component library step 4): every build frozen with a digest, its own pin its second key. A stored
// scene names editions only and is read with the library of today: what a release gives a new name (was) gets it wherever the
// scene says it, a number beyond a new limit is set to the limit, and what a component no longer has goes, and is said.
import { answers } from "./scene-answers.ts";
import { toDoc, toScene, unwritten, written } from "../shared/scene-form.ts";
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { openFile, saveFile, unpack, viewOf } from "./test-stored.ts";
import { cpSync, existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { faults, today, open } from "../shared/components/src/index.ts";
import { editionOf, sceneReleases, type RoomCatalog } from "../shared/room.ts";
import { createRoomApi } from "./room-api.ts";
import { follow, followed } from "./scene-today.ts";
import { uses } from "./scene-edit.ts";
import { releaseInventory, servedAt } from "./room-installed.ts";
import { editionRelease, editions, loadRoomLibrary } from "./room-library.ts";
import { HISTORY_CLEARED, newRoom, parseRoom, recordOf, RoomError, roomCommand, storedRecord } from "./room-model.ts";
import { isPerson, type AssetPart, type PersonPart, type SceneConnection, type SceneDoc, type ScenePart } from "../shared/scene.ts";
import { openEditions } from "./room-releases.ts";

type Library = Awaited<ReturnType<typeof loadRoomLibrary>>;
const root = mkdtempSync(join(tmpdir(), "synergon-releases-"));
let library: Library;
beforeAll(async () => { library = await loadRoomLibrary(join(root, "lib", "build")); }, 120_000);
afterAll(() => rmSync(root, { recursive: true, force: true }));
const shipped = (asset: string) => library.catalog.releases.find(r => r.asset === asset && r.version === "1")!;
const demo = () => newRoom("00000000-0000-4000-8000-0000000000f1", "T", library.catalog, "demo");
/** A room document read with the library of today (followed), as a document: the same one when nothing changes. These cases
 *  are written on room documents until those go (plan 2b, step 3). */
const followDoc = (doc: SceneDoc, catalog: RoomCatalog) => { const w = written(doc), f = followed(w, catalog); return { doc: f.written === w ? doc : unwritten(f.written), lost: f.lost }; };
/** A part of a scene by its id, wherever it is placed in the tree. */
const partAt = (parts: Record<string, ScenePart>, id: string): ScenePart | undefined => {
  for (const [k, p] of Object.entries(parts)) {
    if (k === id) return p;
    const inner = (p as { parts?: Record<string, ScenePart> }).parts, found = inner && partAt(inner, id);
    if (found) return found;
  }
};
const refusal = (f: () => unknown) => { try { f(); } catch (e) { if (e instanceof RoomError) return e; throw e; } throw new Error("accepted"); };
const under = (d: string): string[] => readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? under(join(d, e.name)) : [join(d, e.name)]);
/** The files of a build of an edition, with another description: another build of it. */
function another(asset: string, change: (manifest: string) => string) {
  const now = shipped(asset), inventory = JSON.parse(library.files.get(servedAt(now, "inventory.json"))!.toString()) as { path: string }[];
  const payload = new Map(inventory.map(f => [f.path, Buffer.from(library.files.get(servedAt(now, f.path))!)]));
  payload.set("manifest.json", Buffer.from(change(payload.get("manifest.json")!.toString())));
  const { digest } = releaseInventory(payload);
  return { digest, pin: asset + "@1#" + digest, payload };
}
/** A stored scene's video wall, by hand, made a component of which this installation has no build; the part's id. */
function ghostIn(record: { scene: SceneDoc }) {
  const [id, part] = Object.entries(record.scene.parts).find(([, p]) => typeof (p as { is?: unknown }).is === "string" && (p as AssetPart).is.startsWith("video-wall@"))! as [string, AssetPart];
  part.is = "ghost-wall@1";
  return id;
}

describe("the releases of the editions", () => {
  test("every edition's build is released: its id the edition, its second key the build's pin, and it opens by its pin", () => {
    expect(library.shipped.length).toBe(editions.length);
    for (const r of library.shipped) {
      const build = library.catalog.releases.find(b => r.build === b.id)!;
      expect([r.id, r.build, r.format]).toEqual([build.asset + "@" + build.version, build.id, "components-release/2"]);
      expect("release" in open(r, { id: r.id, digest: r.digest })).toBe(true);
      expect(library.catalog.editions.of(build.id)!.digest).toBe(r.digest);
      expect(library.catalog.editions.current(r.id)!.digest).toBe(r.digest);
    }
    // the same build released twice gives the same digest (the release is of what the build is, not of when it was made)
    const rig = library.shipped.find(r => r.id === "rig-b@1")!, again = editionRelease({ asset: "rig-b", version: "1", lifted: join(root, "lib", "build", "rig-b@1", "lifted"), build: rig.build!.slice(-64) });
    expect(again.digest).toBe(rig.digest);
  });
  test("a scene names the editions it uses, never a build or a release; a stored release file that was changed does not verify, and is left out", () => {
    const room = demo(), v = viewOf(room, library.catalog), named = new Set(uses(unwritten(room)));
    expect(sceneReleases(v.assets).every(b => named.has(editionOf(b)))).toBe(true);
    expect(JSON.stringify({ arranged: room.arranged, told: room.told })).not.toMatch(/[0-9a-f]{64}/);
    // a stored release file that was changed does not verify, and is left out of the store; a write left half done goes
    const folder = join(root, "tampered"), r = library.shipped[0]!;
    openEditions(folder, [r]);
    const file = join(folder, r.digest + ".json"), text = readFileSync(file, "utf8");
    writeFileSync(file, text.replace(/"build":"/, "\"build\":\"x"));
    writeFileSync(join(folder, "." + r.digest + ".1.tmp"), "{");
    const back = openEditions(folder, []);
    expect(back.health()).toEqual({ releases: 0, skipped: 1 });
    expect(readdirSync(folder)).toEqual([r.digest + ".json"]);
    expect(back.editions.of(r.build!)).toBeUndefined();
    // a release this installation ships is written again from the release when its file was changed
    const again = openEditions(folder, [r]);
    expect(again.health()).toEqual({ releases: 1, skipped: 0 });
    expect(readFileSync(file, "utf8")).toBe(text);
    // the releases of a build go with it, but never one that ships
    const build = r.build!.slice(r.build!.lastIndexOf("#") + 1);
    again.drop(build);
    expect(existsSync(file)).toBe(true);
    openEditions(folder, []).drop(build);
    expect(existsSync(file)).toBe(false);
  });
});

describe("read with the library of today", () => {
  // A new build of the video wall in which the screen, the two ports and the lift have new names, each naming the old one as
  // an earlier name (was): the build's description and its release are both made from the built ones.
  function renamed(withWas = true) {
    const now = shipped("video-wall"), names: [string, string][] = [["S_screen", "S_display"], ["D_port_power", "D_power_in"], ["D_port_video", "D_video_in"], ["J_mount_height", "J_lift"]];
    const { digest, pin, payload } = another("video-wall", m => { for (const [a, b] of names) m = m.replaceAll(a, b); return m; });
    if (!library.catalog.releases.some(r => r.id === pin)) library.install(pin, payload);
    const lifted = join(root, "renamed-" + withWas + "-" + digest.slice(0, 8)), from = join(root, "lib", "build", "video-wall@1", "lifted");
    cpSync(from, lifted, { recursive: true });
    const file = join(lifted, "video-wall", "build.toml");
    let toml = readFileSync(file, "utf8");
    for (const [a, b] of names) toml = toml.replaceAll(a, b);
    if (withWas) {
      for (const [a, b] of names.slice(0, 3)) toml = toml.replace("[frames." + b + "]\n", "[frames." + b + "]\nwas = [\"" + a + "\"]\n");
      for (const [a, b] of names.slice(1, 3)) toml = toml.replace("[ports." + b + "]\n", "[ports." + b + "]\nwas = [\"" + a + "\"]\n");
      toml = toml.replace("[frames.J_lift]\n", "[frames.J_lift]\nwas = [\"J_mount_height\"]\n").replace("J_lift = { value", "J_lift = { was = [\"J_mount_height\"], value");
    }
    writeFileSync(file, toml);
    const release = editionRelease({ asset: "video-wall", version: "1", lifted, build: digest });
    // the library of the release with the new build: the build before has gone (server/housekeeping.ts)
    const releases = library.catalog.releases.filter(r => r.id !== now.id);
    const store = join(root, "store-" + digest.slice(0, 8) + "-" + withWas);
    const others = library.shipped.filter(r => r.id !== "video-wall@1");
    const catalog: RoomCatalog = { ...library.catalog, releases, editions: openEditions(store, [...others, release]).editions };
    return { catalog, pin };
  }
  /** The demo with the wall's lift set, a page on its screen, a person looking at it; its cables end at the wall's ports. */
  function holding(): { scene: SceneDoc; wall: string } {
    const room = demo(), wall = viewOf(room, library.catalog).assets.find(i => i.release.startsWith("video-wall@1#"))!.id, scene = structuredClone(unwritten(room));
    (partAt(scene.parts, wall) as AssetPart).pose = { J_mount_height: 0.1 };
    scene.content = { sources: { page: { kind: "page", url: "https://example.org/", label: "x" } }, shows: { [wall]: { S_screen: { source: "page" } } } };
    // the first standing person (people stand at the root)
    (Object.values(scene.parts).find(p => isPerson(p) && p.at !== undefined) as PersonPart).aims = { look: { part: wall, member: "S_screen" } };
    return { scene, wall };
  }
  /** The ports of a part that a scene's cables end at. */
  const ends = (connections: Record<string, SceneConnection> | undefined, wall: string) => Object.values(connections ?? {}).flatMap(c => [c.a, c.b]).filter(e => e.part === wall).map(e => e.port).sort();
  const at = "2026-12-16T09:00:00.000Z";
  test("a rename through was is followed: the adjustment, the screen, the looks and the cables, each said; the scene still names its editions", () => {
    const { catalog, pin } = renamed(), { scene, wall } = holding(), before = structuredClone(scene);
    const f = followDoc(scene, catalog), v = viewOf(written(f.doc), catalog);
    const now = v.byId.get(wall)!;
    expect([now.release, now.pose]).toEqual([pin, { J_lift: 0.1 }]);
    expect(f.doc.content!.shows![wall]).toEqual({ S_display: { source: "page" } });
    expect(v.people.find(p => p.stand)!.stand!.aims!.look).toEqual({ part: wall, member: "S_display" });
    expect([ends(scene.connections, wall), ends(f.doc.connections, wall)]).toEqual([["D_port_power", "D_port_video"], ["D_power_in", "D_video_in"]]);
    const t = today(toScene(scene).scene, answers(catalog));
    for (const [was, is] of [["S_screen", "S_display"], ["D_port_power", "D_power_in"], ["D_port_video", "D_video_in"], ["J_mount_height", "J_lift"]])
      expect([was, t.renamed.some(x => x.includes(was + " is " + is))]).toEqual([was, true]);
    expect([f.lost, uses(f.doc).sort()]).toEqual([[], uses(scene).sort()]);
    // the scene it came from is as it was, and reading again changes nothing
    expect((partAt(scene.parts, wall) as AssetPart).pose).toEqual({ J_mount_height: 0.1 });
    expect(scene).toEqual(before);
    expect(followDoc(f.doc, catalog).doc).toBe(f.doc);
    // the same for a stored record with its undo history (what a round writes): a second follow changes nothing
    const once = follow(recordOf(written(scene), []), catalog, at), twice = follow(once, catalog, at);
    expect([once.told.version, twice === once]).toEqual([scene.version + 1, true]);
  });
  test("a number beyond a limit of today is set to the limit and said; the scene breaks no rule, and reading it again changes nothing", () => {
    const { catalog } = renamed(), { scene } = holding(); (Object.values(scene.parts).find(p => (p as AssetPart).pose?.J_mount_height !== undefined) as AssetPart).pose = { J_mount_height: 9 };
    const f = followDoc(scene, catalog), { scene: form, beside } = toScene(scene), t = today(form, answers(catalog));
    expect(toDoc(t.scene, beside)).toEqual(f.doc);
    expect(faults(t.scene, answers(catalog))).toEqual([]);
    expect([t.limited.length > 0, f.lost, followDoc(f.doc, catalog).doc === f.doc]).toEqual([true, [], true]);
  });
  test("what is gone without an earlier name goes, all of it and nothing else, and each is said", () => {
    const { catalog } = renamed(false), { scene, wall } = holding(), f = followDoc(scene, catalog), { scene: form } = toScene(f.doc), t = today(toScene(scene).scene, answers(catalog));
    expect(faults(form, answers(catalog))).toEqual([]);
    for (const n of ["J_mount_height", "S_screen"]) { expect(f.lost.some(x => x.includes(n))).toBe(true); expect(JSON.stringify(f.doc.parts[wall] ?? {})).not.toContain(n); }
    expect([t.renamed, t.limited, uses(f.doc).sort()]).toEqual([[], [], uses(scene).sort()]);
    expect(Object.keys(f.doc.parts)).toEqual(Object.keys(scene.parts));
    expect(f.lost.filter(x => x.startsWith("connection")).length).toBe(Object.keys(scene.connections!).length - Object.keys(f.doc.connections!).length);
  });
  // the owner's rule (2026-12-10): a scene the library of today changes takes it as one revision whose undo history begins there
  test("a stored scene the library changes takes it as one revision that clears its undo history and says why; undo answers nothing to undo; one it does not change keeps it", () => {
    const { catalog } = renamed();
    let r = demo();
    r = roomCommand(r, library.catalog, { id: "pose.set", args: { part: "wall-display", member: "J_mount_height", value: 0.1, allowAssumed: true } }).record;
    r = roomCommand(r, library.catalog, { id: "parts.remove", args: { part: "display-a" } }).record;
    // nothing to change: the same record, its history kept
    expect(follow(r, library.catalog, at)).toBe(r);
    const round = follow(r, catalog, at), version = r.told.version + 1;
    expect(round.history).toEqual([{ version, command: "builds.current", key: "builds", cleared: { at, note: HISTORY_CLEARED } }]);
    // stored and read back as it is; the stored text keeps no earlier name
    const text = storedRecord(round).text, back = parseRoom(text);
    expect([back.arranged, back.told, back.history]).toEqual([round.arranged, round.told, round.history]);
    expect(text).not.toContain("J_mount_height");
    // history.list says it; undo answers nothing to undo, with the note
    expect((roomCommand(back, catalog, { id: "history.list" }).result as { cleared?: unknown }).cleared).toEqual({ version, at, note: HISTORY_CLEARED });
    const e = refusal(() => roomCommand(back, catalog, { id: "undo" }));
    expect([e.code, e.message]).toEqual(["undo_unavailable", "Nothing to undo. " + HISTORY_CLEARED]);
    // an edit after it is undone as ever, back to the state it left
    const edited = roomCommand(back, catalog, { id: "pose.set", args: { part: "wall-display", member: "J_lift", value: 0.05, allowAssumed: true } }).record;
    expect((unwritten(roomCommand(edited, catalog, { id: "undo" }).record).parts["wall-display"] as { pose: object }).pose).toEqual({ J_lift: 0.1 });
    // read again, nothing changes and the history is kept
    expect(follow(edited, catalog, at)).toBe(edited);
  });
  const ofPart = (d: SceneDoc, id: string) => ({ is: (d.parts[id] as { is?: string } | undefined)?.is?.split("#")[0],
    look: (d.parts["standing-1"] as { aims?: { look?: unknown } }).aims?.look,
    ends: Object.entries(d.connections ?? {}).flatMap(([w, c]) => [c.a, c.b].filter(e => e.part === id).map(e => w + ":" + e.port)).sort() });
  test("a removed part leaves nothing behind that names it: its cables, looks and reaches went with it, and undo brings them back", () => {
    const { catalog } = renamed();
    let r = demo();
    r = roomCommand(r, library.catalog, { id: "parts.add", args: { release: shipped("video-wall").id, part: "second-wall", x: 5, y: 5 } }).record;
    const whole = ofPart(unwritten(r), "wall-display"), gone = roomCommand(r, library.catalog, { id: "parts.remove", args: { part: "wall-display" } });
    expect([whole.look, whole.ends]).toEqual([{ part: "wall-display", member: "S_screen" }, ["W019:D_port_power", "W020:D_port_video"]]);
    expect((gone.result as { aims: { removed: { person: string; aim: string }[] } }).aims.removed.map(x => x.person + " " + x.aim).sort()).toEqual(["standing-1 look", "standing-1 right hand", "standing-2 look", "supervisor look"]);
    expect(ofPart(unwritten(roomCommand(gone.record, library.catalog, { id: "undo" }).record), "wall-display")).toEqual(whole);
    const read = follow(gone.record, catalog, at);
    expect(ofPart(unwritten(read), "wall-display")).toEqual({ is: undefined, look: undefined, ends: [] });
    expect((roomCommand(read, catalog, { id: "parts.add", args: { release: shipped("wall-display").id, part: "wall-display", x: 5, y: 5 } }).result as { part: { id: string } }).part.id).toBe("wall-display");
  });
});

describe("a store", () => {
  /** A local installation with a demo scene. */
  async function installation() {
    const dir = mkdtempSync(join(root, "data-")), build = join(dir, "build");
    cpSync(join(root, "lib", "build"), build, { recursive: true });
    const lib = await loadRoomLibrary(build);
    const api = createRoomApi({ dataDir: dir, catalog: lib.catalog });
    const post = async (path: string, body: unknown) => (await api.fetch(new Request("http://localhost/api/" + path, { method: "POST", headers: { "content-type": "application/json", "x-synergon": "1" }, body: JSON.stringify(body) }))).json() as Promise<any>;
    const get = async (path: string) => (await api.fetch(new Request("http://localhost/api/" + path))).json() as Promise<any>;
    const made = await post("projects/command", { id: "workspace.create", args: { template: "demo" } });
    const file = (id: string) => under(join(dir, "projects")).find(f => f.endsWith("scenes/" + id + ".json"))!;
    const stored = (id: string) => openFile(file(id));
    /** A scene as the state route serves it (its scene of parts), and its view on this installation. */
    const state = async (id: string) => unpack(await get("scenes/" + id + "/state"));
    const viewAt = async (id: string) => viewOf(await get("scenes/" + id + "/state"), lib.catalog);
    return { dir, lib, api, post, get, state, viewAt, made, scene: made.scene as string, file, stored };
  }
  /** Everything the public health says of the start and the stored data, as it is asked every 2 ms until `until`. */
  async function watch(api: ReturnType<typeof createRoomApi>, until: (h: any) => boolean) {
    const seen: unknown[] = [];
    for (let h: any = api.health(); ; await Bun.sleep(2), h = api.health()) { seen.push(h.house, h.selfCheck, h.skipped); if (until(h)) return seen; }
  }
  /** A public health says no number that grows with the store: yes or no, but the builds deleted and the stop. */
  const noCount = (seen: unknown[]) => seen.every(x => x === undefined || typeof x === "boolean" || Object.entries(x as object).every(([k, v]) => typeof v === "boolean" || ["deleted", "stopped"].includes(k)));
  test("a new project's demo scene is newRoom's scene of parts, its three workstations kept (REVIEW-E4 I-1)", async () => {
    const s = await installation(), workstations = (id: string) => Object.keys(s.stored(id).record.scene.parts).filter(k => k.startsWith("workstation-"));
    const created = (await s.post("projects/command", { id: "project.create", args: { name: "Demo study", template: "demo" } })).scene as string;
    const demo = (await s.post("projects/command", { id: "demo.open", args: {} })).scene as string;
    for (const id of [s.scene, created, demo]) expect(workstations(id)).toEqual(["workstation-a", "workstation-b", "workstation-s"]);
    s.api.close();
  }, 120_000);
  test("the public health says yes or no of a scene the library takes something from, before and after its next change, and of one it cannot read", async () => {
    const s = await installation();
    const d = s.stored(s.scene);
    ghostIn(d.record); saveFile(s.file(s.scene), d);
    const other = (await s.post("projects/command", { id: "project.scene", args: { project: s.made.project, template: "demo" } })).scene as string;
    s.api.close();
    const pub = createRoomApi({ dataDir: s.dir, catalog: s.lib.catalog, publicMode: true });
    void pub.selfCheck();
    const first = await watch(pub, h => h.selfCheck?.done === true);
    expect(pub.health().selfCheck).toMatchObject({ unreadable: false, loses: true });
    pub.close();
    // the next change writes the scene as the library of today reads it, without the part: the check after it finds nothing to take
    const local = createRoomApi({ dataDir: s.dir, catalog: s.lib.catalog });
    const changed = await (await local.fetch(new Request("http://localhost/api/scenes/" + s.scene + "/command", { method: "POST", headers: { "content-type": "application/json", "x-synergon": "1" }, body: JSON.stringify({ id: "lighting.set", args: { ceiling: { countX: 5 } } }) }))).json() as { ok: boolean };
    expect(changed.ok).toBe(true);
    local.close();
    const after = createRoomApi({ dataDir: s.dir, catalog: s.lib.catalog, publicMode: true });
    void after.selfCheck();
    const seen = await watch(after, h => h.selfCheck?.done === true);
    expect(noCount([...first, ...seen])).toBe(true);
    expect(after.health().selfCheck).toMatchObject({ unreadable: false, loses: false });
    after.close();
    // a scene file that is not JSON: the store skips it and its look cannot read it; the public health says only that there is one
    writeFileSync(s.file(other), "{");
    const again = createRoomApi({ dataDir: s.dir, catalog: s.lib.catalog, publicMode: true });
    void again.selfCheck();
    const seen2 = await watch(again, h => h.selfCheck?.done === true);
    expect(noCount(seen2)).toBe(true);
    expect(again.health().selfCheck).toMatchObject({ unreadable: true, loses: false });
    expect(typeof again.health().skipped.scenes).toBe("boolean");
    again.close();
  }, 120_000);
  test("a part of an edition with no build here: the scene opens without it and says so, every command and read answers, and reading writes nothing (REVIEW-D m4)", async () => {
    const s = await installation();
    const bad = s.stored(s.scene), ghost = ghostIn(bad.record);
    saveFile(s.file(s.scene), bad);
    const text = readFileSync(s.file(s.scene), "utf8"), command = (id: string, args: object = {}) => s.post("scenes/" + s.scene + "/command", { id, args });
    const state = await s.state(s.scene);
    expect([state.id, ghost in state.parts]).toEqual([s.scene, false]);
    expect((await s.get("scenes/" + s.scene + "/meta")).lost.what.join(" ")).toContain(ghost);
    for (const [id, args] of [["state", {}], ["history.list", {}], ["content.list", {}], ["person.report", {}], ["person.measure", { person: "operator-a", to: { part: "station-a", member: "floor" } }],
      ["discover", {}], ["layer.list", {}], ["design.list", {}], ["assessment.check", {}]] as const) {
      const out = await command(id, args);
      expect([id, out.ok, out.error?.code]).toEqual([id, true, undefined]);
    }
    // the page's own reads of content (polled every minute) and discover (REVIEW-D-3 I-1)
    for (const route of ["content", "discover"]) expect([route, (await s.api.fetch(new Request("http://localhost/api/scenes/" + s.scene + "/" + route))).status]).toEqual([route, 200]);
    expect(readFileSync(s.file(s.scene), "utf8")).toBe(text);
    // the first edit writes the scene as it is read: without the part; its history says what went
    expect((await command("lighting.set", { ceiling: { countX: 5 } })).ok).toBe(true);
    const written = s.stored(s.scene).record;
    expect([JSON.stringify(written.scene).includes("ghost-wall"), written.history[0].cleared.lost[0]]).toEqual([false, ghost + ": ghost-wall has gone"]);
    s.api.close();
  }, 120_000);
  test("an edit writes the editions a scene uses, never a build or a release; opening the demo resets the visitor's own demo scene, whatever it held", async () => {
    const s = await installation();
    const wall = (await s.viewAt(s.scene)).assets.find(i => i.release.startsWith("video-wall@1#"))!;
    expect((await s.post("scenes/" + s.scene + "/command", { id: "parts.move", args: { part: wall.id, x: wall.x + 0.1 } })).ok).toBe(true);
    expect(readFileSync(s.file(s.scene), "utf8")).not.toMatch(/[0-9a-f]{64}/);
    expect(uses(s.stored(s.scene).record.scene)).toContain("video-wall@1");
    // the one demo scene of a visitor: reset to the furnished default of today's library each time it is opened
    const own = (await s.post("projects/command", { id: "demo.open", args: {} })).scene as string;
    const ownBad = s.stored(own), ghost = ghostIn(ownBad.record); saveFile(s.file(own), ownBad);
    expect((await s.get("scenes/" + own + "/meta")).lost.what.join(" ")).toContain(ghost);
    const reset = await s.post("projects/command", { id: "demo.open", args: { scene: own } });
    expect(reset).toMatchObject({ scene: own, reset: true });
    expect((await s.get("scenes/" + own + "/meta")).lost).toBeUndefined();
    expect(uses(s.stored(own).record.scene)).toContain("video-wall@1");
    s.api.close();
  }, 120_000);
});
