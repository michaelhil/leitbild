// Stored scenes are read with the library of today, and at every start the builds this release does not ship are deleted:
// what a person placed is all there afterwards, what a component no longer has goes and is said, and nothing stored is written
// before its next change.
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import type { Manifest } from "../shared/manifest.ts";
import { releaseOf, sceneReleases } from "../shared/room.ts";
import { createRoomApi } from "./room-api.ts";
import { follow, followed } from "./scene-today.ts";
import { assetThing, draftOf, writeContent, writtenOf, type Draft } from "./scene-edit.ts";
import { releaseInventory, servedAt } from "./room-installed.ts";
import { assetRoles, editions, loadRoomLibrary } from "./room-library.ts";
import { openPublicRoomLibrary, releaseLibrary } from "./room-public-library.ts";
import { releasesFolder } from "./room-releases.ts";
import { canonical, releaseDigest, type Release } from "../shared/components/src/index.ts";
import { byHand, inForm, isPerson, openFile, readStored, saveFile, unpack, unwritten, viewOf, written, type AssetPart, type PersonPart, type SceneDoc } from "./test-stored.ts";
import { FLOOR, type SceneConnection } from "../shared/scene.ts";
import type { SceneView, ViewAsset } from "../shared/scene-view.ts";
import { draftView, HISTORY_CLEARED, newRoom, parseRoom, sceneView, storedRecord, RoomError, roomCommand, type RoomRecord } from "./room-model.ts";
import type { Written } from "../shared/scene-reader.ts";

type Library = Awaited<ReturnType<typeof loadRoomLibrary>>;
type Catalogue = Pick<Library, "catalog">;
const root = mkdtempSync(join(tmpdir(), "synergon-house-"));
let library: Library;
beforeAll(async () => { library = await loadRoomLibrary(join(root, "lib", "build")); }, 120_000);
afterAll(() => rmSync(root, { recursive: true, force: true }));
const current = (lib: Catalogue, asset: string, version = "1") => lib.catalog.releases.find(r => r.asset === asset && r.version === version)!;
/** An earlier build of a current edition, as an archive may still hold one: the same files with another description. */
function earlier(lib: Library, asset: string, change: (m: Manifest) => void, version = "1") {
  const now = current(lib, asset, version), inventory = JSON.parse(lib.files.get(servedAt(now, "inventory.json"))!.toString()) as { path: string }[];
  const payload = new Map(inventory.map(f => [f.path, Buffer.from(lib.files.get(servedAt(now, f.path))!)])), manifest = JSON.parse(payload.get("manifest.json")!.toString());
  change(manifest); payload.set("manifest.json", Buffer.from(JSON.stringify(manifest)));
  const { digest } = releaseInventory(payload), pin = asset + "@" + version + "#" + digest;
  // its release, as the archive's release store keeps one for every build it has (the current one's, of this build): an
  // installation's store is given it (installation's put)
  const release = { ...structuredClone(lib.catalog.editions.of(now.id)!), build: pin } as Release;
  release.digest = releaseDigest(release);
  return { pin, digest, payload, release };
}
const demo = () => newRoom("00000000-0000-4000-8000-0000000000e1", "T", library.catalog, "demo");
const view = (r: Written) => viewOf(r, library.catalog);
/** A scene `followed` gave, drawn as a record's is. */
const drawn = (f: { written: Written }) => draftView(f.written, library.catalog);
/** The first standing person of a copy of a scene (people stand at the root). */
const standing = (d: Draft) => Object.entries(d.arranged.parts).find(([, t]) => t.is === "person" && t.at !== undefined)!;
/** A view's asset as a flat scene's instance (without its place in the tree). */
const flatAsset = ({ parent: _parent, path: _path, ...a }: ViewAsset) => a;
const releasesIn = (v: SceneView) => sceneReleases(v.assets, v.people);
const refusal = (f: () => unknown) => { try { f(); } catch (e) { if (e instanceof RoomError) return e; throw e; } throw new Error("accepted"); };
const at = "2026-12-16T09:00:00.000Z";

describe("a scene read with the library of today", () => {
  test("a scene the library has everything of is read as it is: the same scene and record, nothing said, drawn by today's builds", () => {
    const r = demo(), w: Written = { arranged: r.arranged, told: r.told }, f = followed(w, library.catalog);
    expect([f.written === w, f.lost]).toEqual([true, []]);
    expect(follow(r, library.catalog, at)).toBe(r);
    const isCurrent = (p: string) => library.catalog.editions.current(releaseOf(p))?.build === p;
    expect(releasesIn(view(r)).every(isCurrent)).toBe(true);
  });
  test("a value beyond today's limits is set to the limit; what the component lacks goes, that alone, and is said; so does a component the library no longer has", () => {
    /** An empty room with one desk. */
    const add = (release: string, pose: Record<string, number>): Written => {
      const d = draftOf(newRoom("00000000-0000-4000-8000-0000000000e2", "T", library.catalog));
      d.arranged.parts.desk = assetThing(release, "Desk", { pos: [4, 3, 0], turn: 30, frame: FLOOR }, pose);
      return writtenOf(d);
    };
    const desk = current(library, "operator-desk"), edition = releaseOf(desk.id), upper = desk.joints.find(j => j.id === "J_desk_height")!.upper;
    const high = followed(add(edition, { J_desk_height: upper + 0.05 }), library.catalog);
    expect([high.lost, flatAsset(drawn(high).assets[0]!)]).toEqual([[], { id: "desk", label: "Desk", release: desk.id, x: 4, y: 3, yaw: 30, pose: { J_desk_height: upper } }]);
    const without = followed(add(edition, { J_gone: 0.1, J_desk_height: upper }), library.catalog);
    expect([without.lost, drawn(without).assets[0]!.pose, drawn(without).assets[0]!.release]).toEqual([["desk: J_gone 0.1 has gone"], { J_desk_height: upper }, desk.id]);
    // a release this installation does not have: the part goes, and is said
    const old = followed(add("old-desk", {}), library.catalog);
    expect(["desk" in old.written.arranged.parts, old.lost]).toEqual([false, ["desk: old-desk has gone"]]);
    const later = followed(add(edition + "@9", {}), library.catalog);
    expect(["desk" in later.written.arranged.parts, later.lost]).toEqual([false, ["desk: " + edition + "@9 has gone"]]);
  });
  test("a person's aim, a screen with content and a cable that would find nothing go, each alone, and are said", () => {
    const scene = demo();
    const looking = draftOf(scene), rest = draftOf(scene), [who, p] = standing(looking);
    p.set = { ...p.set, reaches: { look: { to: "wall-display", view: "S_second" } } }; delete rest.arranged.parts[who]!.set!.reaches;
    const looked = followed(writtenOf(looking), library.catalog);
    expect([looked.lost, looked.written]).toEqual([[who + ": what points at S_second of wall-display has gone"], writtenOf(rest)]);
    const page = { kind: "page" as const, url: "https://example.org/", label: "x" }, showing = draftOf(scene);
    writeContent(showing, { sources: { page }, shows: { "wall-display": { S_second: { source: "page" } } } });
    const shown = followed(writtenOf(showing), library.catalog);
    expect([shown.lost, shown.written.arranged.parts.page, JSON.stringify(shown.written).includes("S_second")]).toEqual([["wall-display: shows on S_second has gone"], showing.arranged.parts.page, false]);
    const cabled = draftOf(scene), [cable, c] = Object.entries(cabled.arranged.connections!).find(([, c]) => c.b.part === "station-a")!;
    c.b.port = "D_port_second"; const { [cable]: _, ...others } = scene.arranged.connections!, cut = followed(writtenOf(cabled), library.catalog);
    expect([cut.lost, cut.written.arranged.connections]).toEqual([["connection " + cable + " has gone"], others]);
  });
  test("a person whose package no longer has their posture, tone or a control gets the package's own, and it is said", () => {
    const d = draftOf(demo()), [who, p] = standing(d);
    const few = { ...library.catalog, operatorOptions: () => ({ presets: [], postures: [], tones: [{ id: "dark", label: "Dark" }], controls: [] }) } as typeof library.catalog;
    p.set = { ...p.set, style: "dressed", tone: "light", posture: "LEANING", body: { gone: 1 } };
    const { written: w, lost } = followed(writtenOf(d), few);
    expect(w.arranged.parts[who]!.set).toMatchObject({ tone: "dark", posture: "standing", body: {} });
    expect(lost.filter(x => x.startsWith(who + ":"))).toEqual([who + ": posture LEANING has gone", who + ": tone light has gone", who + ": body control gone has gone"]);
  });
  test("a stored scene the library changes is written as one revision: its undo history begins there, and undo answers nothing to undo", () => {
    let r: RoomRecord = demo();
    const go = (id: string, args: object) => { r = roomCommand(r, library.catalog, { id, args }).record; };
    const joint = current(library, "rig-b").joints.find(j => j.type !== "ball" && !j.locked)!;
    go("parts.move", { part: "station-a", x: 4 }); go("pose.set", { part: "station-a", member: joint.id, value: joint.upper });
    // as a scene made when station-a had another adjustment
    const d = draftOf(r), station = d.arranged.parts["station-a"]!;
    station.set = { ...station.set, J_gone: 0.1 };
    const record = follow({ ...r, ...writtenOf(d) }, library.catalog, at), text = storedRecord(record).text;
    expect(text.split("J_gone").length).toBe(2);   // the line that says it went
    const u = parseRoom(text);
    expect([u.history.map(e => e.command), u.historyStart]).toEqual([["builds.current"], r.told.version]);
    expect(refusal(() => roomCommand(u, library.catalog, { id: "undo" })).message).toBe("Nothing to undo. " + HISTORY_CLEARED);
    // the scene itself is the one edited
    expect(view(u).byId.get("station-a")!.x).toBe(4);
  });
  test("an adjustment at a limit of today is kept, and so is the undo history (REVIEW-D m10)", () => {
    const upper = current(library, "operator-desk").joints.find(j => j.id === "J_desk_height")!.upper, go = (r: RoomRecord, id: string, args: object) => roomCommand(r, library.catalog, { id, args }).record;
    let r = go(newRoom("00000000-0000-4000-8000-0000000000e4", "T", library.catalog), "parts.add", { release: current(library, "operator-desk").id, part: "desk", x: 4, y: 3 });
    r = go(r, "pose.set", { part: "desk", member: "J_desk_height", value: upper, allowAssumed: true });
    expect(follow(r, library.catalog, at)).toBe(r);
    expect(r.history.map(e => e.command)).toEqual(["parts.add", "pose.set"]);
  });
  test("placing an asset by an older pin, also of a deleted build, gives the current build", () => {
    const pin = current(library, "task-chair").id, added = roomCommand(demo(), library.catalog, { id: "parts.add", args: { release: "task-chair@1#" + "0".repeat(64) } });
    expect((added.result as { part: ViewAsset }).part.release).toBe(pin);
  });
});


describe("the housekeeping of a start", () => {
  // each test its own data folder with its own library: the archive must lie in the data folder. The public server's library
  // (a release folder, its archive with receipts), or the local one, which is built from source and takes 5 s.
  let n = 0, rig: ReturnType<typeof earlier>, desk: ReturnType<typeof earlier>;
  const release = join(root, "release");
  beforeAll(() => {
    rig = earlier(library, "rig-b", m => { m.title += " (a build before)"; }); desk = earlier(library, "operator-desk", m => { m.title += " (unused)"; });
    const shipped = library.catalog.releases;
    for (const [name, bytes] of library.onDisk()) if (shipped.some(r => name.startsWith(r.digest))) { const path = join(releaseLibrary(release), name); mkdirSync(dirname(path), { recursive: true }); writeFileSync(path, bytes); }
    writeFileSync(join(release, "server", "room-catalog.json"), JSON.stringify(shipped.map(({ id, digest }) => ({ id, digest }))));
    writeFileSync(join(release, "server", "room-roles.json"), JSON.stringify(assetRoles()));
    writeFileSync(join(release, "server", "room-releases.json"), JSON.stringify(library.shipped));
  });
  /** `damage`: the earlier rig build's release record cannot be read ("release"), or its folder cannot be loaded ("build"). */
  async function installation(publicMode = false, local = false, damage?: "release" | "build") {
    const dir = join(root, "data-" + n++), folder = join(dir, local ? "library-archive" : "public-library-v1");
    const put = (b: { digest: string; pin: string; payload: Map<string, Buffer>; release: Release }) => {
      for (const [name, bytes] of b.payload) { const path = join(folder, b.digest, name); mkdirSync(dirname(path), { recursive: true }); writeFileSync(path, bytes); }
      mkdirSync(releasesFolder(folder), { recursive: true }); writeFileSync(join(releasesFolder(folder), b.release.digest + ".json"), canonical(b.release));
      if (local) { writeFileSync(join(folder, b.digest, ".pin"), b.pin); return; }
      mkdirSync(join(folder, "pins"), { recursive: true });
      writeFileSync(join(folder, "pins", createHash("sha256").update(b.pin).digest("hex") + ".json"), JSON.stringify({ id: b.pin, digest: b.digest }));
    };
    put(rig); put(desk);
    if (damage === "release") writeFileSync(join(releasesFolder(folder), rig.release.digest + ".json"), "{\"damaged\":");
    if (damage === "build") writeFileSync(join(folder, rig.digest, "manifest.json"), "{\"damaged\":");
    const lib = local ? await loadRoomLibrary(join(dir, "build")) : openPublicRoomLibrary(release, dir);
    let api = createRoomApi({ dataDir: dir, catalog: lib.catalog, publicMode });
    const post = async (path: string, body: unknown) => (await api.fetch(new Request("http://localhost/api/" + path, { method: "POST", headers: { "content-type": "application/json", "x-synergon": "1" }, body: JSON.stringify(body) }))).json() as Promise<any>;
    const get = async (path: string) => (await api.fetch(new Request("http://localhost/api/" + path))).json() as Promise<any>;
    /** A scene as the state route serves it (its scene of parts), and its view on this installation. */
    const state = async (id: string) => unpack(await get("scenes/" + id + "/state"));
    const viewAt = async (id: string) => sceneView(await get("scenes/" + id + "/state"), lib.catalog);
    const project = (id: string, args: object = {}) => post("projects/command", { id, args });
    const made = await project("workspace.create", { template: "demo" }), scene: string = made.scene;
    const under = (d: string): string[] => readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? under(join(d, e.name)) : [join(d, e.name)]);
    const file = (id: string) => under(join(dir, "projects")).find(f => f.endsWith("scenes/" + id + ".json"))!;
    /** The scene as a release before might have stored it: station-a with an adjustment its component no longer has. Returns
     *  its scene of parts as the file holds it. */
    const aged = (id: string) => {
      const d = openFile(file(id));
      d.record.scene.parts["station-a"].pose.J_gone = 0.1;
      saveFile(file(id), d); return unwritten(readStored(d.record, lib.catalog.editions));
    };
    return { dir, lib, rig, desk, get, post, state, viewAt, project, made, scene, file, aged, under, api: () => api, archived: (d: string) => existsSync(join(folder, d)),
      restart() { api.close(); api = createRoomApi({ dataDir: dir, catalog: lib.catalog, publicMode }); }, close() { api.close(); } };
  }
  /** The release records in the archive's release store. */
  const records = (s: { lib: Catalogue }) => readdirSync(releasesFolder(s.lib.catalog.archive!.folder)).filter(f => f.endsWith(".json")).sort();
  test("at the start the builds this release does not ship go, with their releases, and nothing stored is written; the next start deletes nothing", async () => {
    const s = await installation(true);
    expect([s.archived(s.rig.digest), s.archived(s.desk.digest)]).toEqual([false, false]);
    expect(records(s)).not.toContain(s.rig.release.digest + ".json");
    expect(records(s)).not.toContain(s.desk.release.digest + ".json");
    expect((await s.get("catalog")).releases.length).toBe(editions.length);
    // the people's files are served at their own address, also after the other build with the same people went
    const rig = current(s.lib, "rig-b");
    expect(rig.peopleUrl).toMatch(/^\/api\/library\/[0-9a-f]{64}\/$/);
    expect(rig.peopleUrl).not.toContain(rig.digest);
    expect(s.lib.files.has(rig.peopleUrl + "operator-m/operator-m.avatar.json")).toBe(true);
    expect(s.lib.files.has("/api/library/" + rig.digest + "/manikin/operator-m/operator-m.avatar.json")).toBe(false);
    // what the public health page says: how many builds went, nothing of the scenes
    expect((await s.get("health")).store.house).toEqual({ deleted: 2 });
    s.aged(s.scene);
    const files = s.under(join(s.dir, "projects")).map(f => readFileSync(f, "utf8")), kept = records(s);
    s.restart();
    expect(s.under(join(s.dir, "projects")).map(f => readFileSync(f, "utf8"))).toEqual(files);
    expect([(await s.get("health")).store.house, records(s)]).toEqual([{ deleted: 0 }, kept]);
    s.close();
  }, 60_000);
  test("a release record that cannot be read keeps no build: both go, and the health still counts the record", async () => {
    const s = await installation(true, false, "release");
    expect((s.lib as { health(): { releases: { skipped: number } } }).health().releases.skipped).toBe(1);
    expect([s.archived(s.rig.digest), s.archived(s.desk.digest)]).toEqual([false, false]);
    expect((await s.get("health")).store.house).toEqual({ deleted: 2 });
    s.close();
  }, 60_000);
  test("a build whose folder cannot be loaded goes too, with its release", async () => {
    const s = await installation(true, false, "build");
    expect(s.lib.catalog.releases.some(r => r.id === s.rig.pin)).toBe(false);
    expect([s.archived(s.rig.digest), s.archived(s.desk.digest)]).toEqual([false, false]);
    expect(records(s)).not.toContain(s.rig.release.digest + ".json");
    expect((await s.get("health")).store.house).toEqual({ deleted: 2 });
    s.close();
  }, 60_000);
  test("a local installation deletes its builds before too, from its own archive; one of another folder is left alone", async () => {
    const s = await installation(false, true);
    expect([s.archived(s.rig.digest), s.archived(s.desk.digest), (await s.get("health")).store.house]).toEqual([false, false, { deleted: 2 }]);
    // an installation whose library lies outside its data folder (a tool's, a test's) deletes nothing of it
    const elsewhere = join(root, "data-" + n++), api = createRoomApi({ dataDir: elsewhere, catalog: library.catalog });
    expect(api.health().house).toEqual({ deleted: 0 });
    api.close(); s.close();
  }, 120_000);
  test("a scene is seen with the library of today from the first moment, also while somebody has it open; its file is written so at its next change", async () => {
    const s = await installation(); s.aged(s.scene);
    const text = readFileSync(s.file(s.scene), "utf8"), seen = await s.viewAt(s.scene), reader = (await s.api().fetch(new Request("http://localhost/api/scenes/" + s.scene + "/live"))).body!.getReader();
    await reader.read();
    expect(seen.byId.get("station-a")!.pose).not.toHaveProperty("J_gone"); expect(readFileSync(s.file(s.scene), "utf8")).toBe(text);
    expect(await s.viewAt(s.scene)).toEqual(seen);
    const at = seen.byId.get("station-b")!;
    expect((await s.post("scenes/" + s.scene + "/command", { id: "parts.move", args: { part: "station-b", x: at.x + 0.1 } })).ok).toBe(true);
    const stored = openFile(s.file(s.scene)).record;
    expect([stored.history.map((e: { command: string }) => e.command), JSON.stringify(stored.scene).includes("J_gone")]).toEqual([["builds.current", "parts.move"], false]);
    expect((await s.viewAt(s.scene)).byId.get("station-a")).toEqual(seen.byId.get("station-a"));
    await reader.cancel();
    s.close();
  }, 60_000);
  test("a saved assessment is never changed: it replays to the same report with the library of today", async () => {
    const s = await installation();
    const command = (id: string, args: object = {}) => s.post("scenes/" + s.scene + "/command", { id, args });
    const saved = await command("assessment.run", { saveName: "Before" });
    expect(saved.ok).toBe(true);
    const file = s.under(join(s.dir, "projects")).find(f => f.endsWith("assessment.json"))!, text = readFileSync(file, "utf8");
    expect(text).not.toContain(s.rig.digest);
    s.aged(s.scene); s.restart();
    expect(readFileSync(file, "utf8")).toBe(text);
    const replayed = await command("assessment.replay", { id: saved.result.saved.id });
    expect([replayed.ok, replayed.result.report, replayed.result.same]).toEqual([true, saved.result.report, true]);
    s.close();
  }, 60_000);
  test("a named version is read as a scene is: a package carries it as today's library reads it, its file is left as it is, and it can be restored", async () => {
    const s = await installation(false, true);
    await s.project("project.save", { project: s.made.project, scene: s.scene, name: "Then" });
    s.aged(s.scene);
    const version = s.under(join(s.dir, "projects")).find(f => f.includes("/versions/"))!, v = byHand(JSON.parse(readFileSync(version, "utf8")));
    v.scene.parts["station-a"].pose.J_gone = 0.1; writeFileSync(version, JSON.stringify(inForm(v)));
    const pack = await s.project("project.export", { project: s.made.project });
    expect([Object.keys(pack).sort(), JSON.stringify(pack.project.versions).includes("J_gone")]).toEqual([["format", "project"], false]);
    s.restart();
    expect(readFileSync(version, "utf8")).toContain("J_gone");
    const open = await s.project("project.open", { project: s.made.project }), state = await s.state(s.scene);
    expect((await s.project("project.restore", { project: s.made.project, version: open.versions[0].id, expectedVersion: state.version })).error).toBeUndefined();
    expect(JSON.stringify((await s.state(s.scene)).parts).includes("J_gone")).toBe(false);
    s.close();
  }, 120_000);
  test("what a component no longer has is said before anything is written: in the start's count, on the scene's page, then in its history at its next change", async () => {
    const s = await installation(), second = (await s.project("project.scene", { project: s.made.project, template: "demo" })).scene as string;
    s.aged(s.scene); s.restart();
    const files = () => s.under(join(s.dir, "projects")).map(f => readFileSync(f, "utf8")), before = files();
    // the look at the start says so, before anything is written: a deploy goes back on it
    await s.api().selfCheck();
    expect([(await s.get("health")).store.selfCheck, files()]).toEqual([expect.objectContaining({ loses: 1, done: true }), before]);
    // and its page is told
    const told = async (x: string) => { const m = await s.get("scenes/" + x + "/meta"); return m.lost && [m.lost.version === m.version, m.lost.what]; };
    expect([await told(s.scene), await told(second)]).toEqual([[true, ["station-a: J_gone 0.1 has gone"]], undefined]);
    for (const x of [s.scene, second]) expect(releasesIn(await s.viewAt(x))).not.toContain(s.rig.pin);
    // the next change writes it, with the line that says it
    const b = (await s.viewAt(s.scene)).byId.get("station-b")!;
    expect((await s.post("scenes/" + s.scene + "/command", { id: "parts.move", args: { part: "station-b", x: b.x + 0.1 } })).ok).toBe(true);
    expect([s.scene, second].map(x => openFile(s.file(x)).record.history[0]?.cleared?.lost)).toEqual([["station-a: J_gone 0.1 has gone"], undefined]);
    expect(readFileSync(s.file(s.scene), "utf8").split("J_gone").length).toBe(2);   // the line that says it
    await s.api().selfCheck(); expect((await s.get("health")).store.selfCheck).toMatchObject({ loses: 0, done: true });
    s.close();
  }, 60_000);
});
