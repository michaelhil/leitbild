// Stored scenes are read with the library of today, and the builds nothing names any more are deleted: what a person placed
// is all there afterwards, what a component no longer has goes and is said, and every step may be interrupted.
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import type { Manifest } from "../shared/manifest.ts";
import { editionOf, sceneReleases } from "../shared/room.ts";
import { createRoomApi } from "./room-api.ts";
import { follow, followDoc } from "./scene-today.ts";
import { releaseInventory, servedAt } from "./room-installed.ts";
import { assetRoles, editions, loadRoomLibrary } from "./room-library.ts";
import { openPublicRoomLibrary, releaseLibrary } from "./room-public-library.ts";
import { addEmbedded, releasesFolder } from "./room-releases.ts";
import { canonical, releaseDigest, type Release } from "../shared/components/src/index.ts";
import { byHand, openFile, readStored, unpack, viewOf } from "./test-stored.ts";
import { FLOOR, isPerson, type AssetPart, type PersonPart, type SceneConnection, type SceneDoc } from "../shared/scene.ts";
import type { SceneView, ViewAsset } from "../shared/scene-view.ts";
import { HISTORY_CLEARED, newRoom, parseRoom, sceneView, storedRecord, RoomError, roomCommand, type RoomRecord } from "./room-model.ts";

type Library = Awaited<ReturnType<typeof loadRoomLibrary>>;
type Catalogue = Pick<Library, "catalog">;
const root = mkdtempSync(join(tmpdir(), "synergon-house-"));
let library: Library;
beforeAll(async () => { library = await loadRoomLibrary(join(root, "lib", "build")); }, 120_000);
afterAll(() => rmSync(root, { recursive: true, force: true }));
const current = (lib: Catalogue, asset: string, version = "1") => lib.catalog.releases.find(r => r.asset === asset && r.version === version && !r.retained)!;
/** An earlier build of a current edition: the same files with another description, kept as a retained build. */
function earlier(lib: Library, asset: string, change: (m: Manifest) => void, version = "1") {
  const now = current(lib, asset, version), inventory = JSON.parse(lib.files.get(servedAt(now, "inventory.json"))!.toString()) as { path: string }[];
  const payload = new Map(inventory.map(f => [f.path, Buffer.from(lib.files.get(servedAt(now, f.path))!)])), manifest = JSON.parse(payload.get("manifest.json")!.toString());
  change(manifest); payload.set("manifest.json", Buffer.from(JSON.stringify(manifest)));
  const { digest } = releaseInventory(payload), pin = asset + "@" + version + "#" + digest;
  lib.install(pin, payload);
  lib.catalog.releases.find(r => r.id === pin)!.retained = true;
  // its release, as the archive's release store keeps one for every build it has (the current one's, of this build)
  const release = { ...structuredClone(lib.catalog.editions.of(now.id)!), build: pin } as Release;
  release.digest = releaseDigest(release);
  addEmbedded(lib.catalog.editions, [{ pin, release }]);
  return { pin, digest, payload, release };
}
const demo = () => newRoom("00000000-0000-4000-8000-0000000000e1", "T", library.catalog, "demo");
const view = (r: Pick<RoomRecord, "doc">) => viewOf(r, library.catalog);
/** A view's asset as a flat scene's instance (without its place in the tree). */
const flatAsset = ({ parent: _parent, path: _path, ...a }: ViewAsset) => a;
const releasesIn = (v: SceneView) => sceneReleases(v.assets, v.people);
/** Where a view's assets stand. */
const places = (v: SceneView) => v.assets.map(a => [a.id, a.x, a.y, a.yaw]);
const refusal = (f: () => unknown) => { try { f(); } catch (e) { if (e instanceof RoomError) return e; throw e; } throw new Error("accepted"); };
const at = "2026-12-16T09:00:00.000Z";

describe("a scene read with the library of today", () => {
  test("a scene the library has everything of is read as it is: the same document and record, nothing said, drawn by today's builds", () => {
    const r = demo(), f = followDoc(r.doc, library.catalog);
    expect([f.doc === r.doc, f.lost]).toEqual([true, []]);
    expect(follow(r, library.catalog, at)).toBe(r);
    const isCurrent = (p: string) => library.catalog.editions.current(editionOf(p))?.build === p;
    expect(releasesIn(view(r)).every(isCurrent)).toBe(true);
  });
  test("a value beyond today's limits is set to the limit; what the component lacks goes, that alone, and is said; so does a component the library no longer has", () => {
    /** An empty room with one desk. */
    const add = (is: string, pose: AssetPart["pose"]): SceneDoc => {
      const d = newRoom("00000000-0000-4000-8000-0000000000e2", "T", library.catalog).doc;
      d.parts.desk = { is, label: "Desk", at: { pos: [4, 3, 0], turn: 30, frame: FLOOR }, pose };
      return d;
    };
    const desk = current(library, "operator-desk"), edition = editionOf(desk.id), upper = desk.joints.find(j => j.id === "J_desk_height")!.upper;
    const high = followDoc(add(edition, { J_desk_height: upper + 0.05 }), library.catalog);
    expect([high.lost, flatAsset(view(high).assets[0]!)]).toEqual([[], { id: "desk", label: "Desk", release: desk.id, x: 4, y: 3, yaw: 30, pose: { J_desk_height: upper } }]);
    const without = followDoc(add(edition, { J_gone: 0.1, J_desk_height: upper }), library.catalog);
    expect([without.lost, view(without).assets[0]!.pose, view(without).assets[0]!.release]).toEqual([["desk: J_gone 0.1 has gone"], { J_desk_height: upper }, desk.id]);
    // an edition this installation does not have: the part goes, and is said
    const old = followDoc(add("old-desk@1", {}), library.catalog);
    expect(["desk" in old.doc.parts, old.lost.length, old.lost[0]!.startsWith("desk: ")]).toEqual([false, 1, true]);
  });
  test("a person's aim, a screen with content and a cable that would find nothing go, each alone, and are said", () => {
    const scene = demo().doc;
    // the first standing person (people stand at the root)
    const looking = structuredClone(scene), rest = structuredClone(scene), [who] = Object.entries(looking.parts).find(([, p]) => isPerson(p) && p.at !== undefined)!;
    (looking.parts[who] as PersonPart).aims = { look: { part: "wall-display", member: "S_second" } }; delete (rest.parts[who] as PersonPart).aims;
    const looked = followDoc(looking, library.catalog);
    expect([looked.lost, looked.doc]).toEqual([[who + ": what points at S_second of wall-display has gone"], rest]);
    const page = { kind: "page" as const, url: "https://example.org/", label: "x" };
    const showing: SceneDoc = { ...structuredClone(scene), content: { sources: { page }, shows: { "wall-display": { S_second: { source: "page" } } } } }, shown = followDoc(showing, library.catalog);
    expect([shown.lost, shown.doc.content?.sources, JSON.stringify(shown.doc).includes("S_second")]).toEqual([["wall-display: shows on S_second has gone"], { page }, false]);
    const cabled = structuredClone(scene), connections: Record<string, SceneConnection> = cabled.connections!, [cable, c] = Object.entries(connections).find(([, c]) => c.b.part === "station-a")!;
    c.b.port = "D_port_second"; const { [cable]: _, ...others } = scene.connections!, cut = followDoc(cabled, library.catalog);
    expect([cut.lost, cut.doc.connections]).toEqual([["connection " + cable + " has gone"], others]);
  });
  test("a person whose package no longer has their posture, tone or a control gets the package's own, and it is said", () => {
    const scene = demo().doc, [who, p] = Object.entries(scene.parts).find(([, p]) => isPerson(p) && p.at !== undefined)!;
    const person = p as PersonPart, few = { ...library.catalog, operatorOptions: () => ({ presets: [], postures: [], tones: [{ id: "dark", label: "Dark" }], controls: [] }) } as typeof library.catalog;
    person.state = { ...person.state, style: "dressed", tone: "light", posture: "LEANING", body: { gone: 1 } } as PersonPart["state"];
    const { doc, lost } = followDoc(scene, few);
    expect((doc.parts[who] as PersonPart).state).toMatchObject({ tone: "dark", posture: "standing", body: {} });
    expect(lost.filter(x => x.startsWith(who + ":"))).toEqual([who + ": posture LEANING has gone", who + ": tone light has gone", who + ": body control gone has gone"]);
  });
  test("a stored scene the library changes is written as one revision: its undo history begins there, and undo answers nothing to undo", () => {
    let r: RoomRecord = demo();
    const go = (id: string, args: object) => { r = roomCommand(r, library.catalog, { id, args }).record; };
    const joint = current(library, "rig-b").joints.find(j => j.type !== "ball" && !j.locked)!;
    go("parts.move", { part: "station-a", x: 4 }); go("pose.set", { part: "station-a", member: joint.id, value: joint.upper });
    // as a scene made when station-a had another adjustment
    const doc = structuredClone(r.doc), station = doc.parts["station-a"] as AssetPart;
    station.pose = { ...station.pose, J_gone: 0.1 };
    const record = follow({ ...r, doc }, library.catalog, at), text = storedRecord(record).text;
    expect(text.split("J_gone").length).toBe(2);   // the line that says it went
    const u = parseRoom(text);
    expect([u.history.map(e => e.command), u.historyStart]).toEqual([["builds.current"], r.doc.version]);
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


describe("a round of housekeeping", () => {
  // each test its own data folder with its own library: the archive must lie in the data folder. The public server's library
  // (a release folder, its archive with receipts), or the local one, which is built from source and takes 5 s.
  let n = 0, rig: ReturnType<typeof earlier>, desk: ReturnType<typeof earlier>, wall: ReturnType<typeof earlier>;
  const release = join(root, "release");
  beforeAll(() => {
    rig = earlier(library, "rig-b", m => { m.title += " (a build before)"; }); desk = earlier(library, "operator-desk", m => { m.title += " (unused)"; });
    // a build with a screen the current one lacks
    wall = earlier(library, "video-wall", m => { m.surfaces.push({ ...m.surfaces[0]!, id: "S_second" }); m.title += " (a second screen)"; });
    const shipped = library.catalog.releases.filter(r => !r.retained);
    for (const [name, bytes] of library.onDisk()) if (shipped.some(r => name.startsWith(r.digest))) { const path = join(releaseLibrary(release), name); mkdirSync(dirname(path), { recursive: true }); writeFileSync(path, bytes); }
    writeFileSync(join(release, "server", "room-catalog.json"), JSON.stringify(shipped.map(({ id, digest }) => ({ id, digest }))));
    writeFileSync(join(release, "server", "room-roles.json"), JSON.stringify(assetRoles()));
    writeFileSync(join(release, "server", "room-releases.json"), JSON.stringify(library.shipped));
  });
  /** `damage`: the earlier rig build's (or `damaged`'s) release record cannot be read ("release"), or its folder cannot be loaded ("build"). */
  async function installation(publicMode = false, local = false, damage?: "release" | "build", more: ReturnType<typeof earlier>[] = [], damaged?: ReturnType<typeof earlier>) {
    const dir = join(root, "data-" + n++), folder = join(dir, local ? "library-archive" : "public-library-v1");
    const put = (b: { digest: string; pin: string; payload: Map<string, Buffer>; release: Release }) => {
      for (const [name, bytes] of b.payload) { const path = join(folder, b.digest, name); mkdirSync(dirname(path), { recursive: true }); writeFileSync(path, bytes); }
      mkdirSync(releasesFolder(folder), { recursive: true }); writeFileSync(join(releasesFolder(folder), b.release.digest + ".json"), canonical(b.release));
      if (local) { writeFileSync(join(folder, b.digest, ".pin"), b.pin); rmSync(join(folder, b.digest, "inventory.json")); return; }
      mkdirSync(join(folder, "pins"), { recursive: true });
      writeFileSync(join(folder, "pins", createHash("sha256").update(b.pin).digest("hex") + ".json"), JSON.stringify({ id: b.pin, digest: b.digest }));
    };
    put(rig); put(desk); more.forEach(put);
    if (damage === "release") writeFileSync(join(releasesFolder(folder), (damaged ?? rig).release.digest + ".json"), "{\"damaged\":");
    if (damage === "build") writeFileSync(join(folder, (damaged ?? rig).digest, "manifest.json"), "{\"damaged\":");
    const lib = local ? await loadRoomLibrary(join(dir, "build")) : openPublicRoomLibrary(release, dir);
    let api = createRoomApi({ dataDir: dir, catalog: lib.catalog, publicMode });
    const post = async (path: string, body: unknown) => (await api.fetch(new Request("http://localhost/api/" + path, { method: "POST", headers: { "content-type": "application/json", "x-synergon": "1" }, body: JSON.stringify(body) }))).json() as Promise<any>;
    const get = async (path: string) => (await api.fetch(new Request("http://localhost/api/" + path))).json() as Promise<any>;
    /** A scene as the state route serves it (its scene of parts), and its view on this installation. */
    const state = async (id: string) => unpack(await get("scenes/" + id + "/state"));
    const viewAt = async (id: string) => sceneView(await state(id), lib.catalog);
    const project = (id: string, args: object = {}) => post("projects/command", { id, args });
    const made = await project("workspace.create", { template: "demo" }), scene: string = made.scene;
    const under = (d: string): string[] => readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? under(join(d, e.name)) : [join(d, e.name)]);
    const file = (id: string) => under(join(dir, "projects")).find(f => f.endsWith("scenes/" + id + ".json"))!;
    /** The scene as a release before might have stored it: station-a with an adjustment its component no longer has. Returns
     *  its scene of parts as the file holds it. */
    const aged = (id: string) => {
      const d = openFile(file(id));
      d.record.scene.parts["station-a"].pose.J_gone = 0.1;
      writeFileSync(file(id), JSON.stringify(d)); return readStored(d.record, lib.catalog.editions).doc;
    };
    return { dir, lib, rig, desk, get, post, state, viewAt, project, made, scene, file, aged, under, api: () => api, archived: (d: string) => existsSync(join(folder, d)),
      restart() { api.close(); api = createRoomApi({ dataDir: dir, catalog: lib.catalog, publicMode }); }, close() { api.close(); } };
  }
  test("a scene is written as the library of today reads it and the unused builds go; done again it changes nothing", async () => {
    const s = await installation(true), before = s.aged(s.scene);
    expect(await s.api().tidy()).toEqual({ moved: 1, limited: 0, renamed: 0, lost: 1, stay: 0, deleted: 2, kept: 0, unread: false, done: true });
    const now = await s.state(s.scene);
    expect([now.version, JSON.stringify(now.parts).includes("J_gone")]).toEqual([before.version + 1, false]);
    expect(places(sceneView(now, s.lib.catalog))).toEqual(places(sceneView(before, s.lib.catalog)));
    expect([s.archived(s.rig.digest), s.archived(s.desk.digest)]).toEqual([false, false]);
    expect((await s.get("catalog")).releases.length).toBe(editions.length);
    expect((await s.get("catalog")).releases.some((r: { retained?: boolean }) => r.retained)).toBe(false);
    // the people's files are served at their own address, also after the other build with the same people went
    const rig = current(s.lib, "rig-b");
    expect(rig.peopleUrl).toMatch(/^\/api\/library\/[0-9a-f]{64}\/$/);
    expect(rig.peopleUrl).not.toContain(rig.digest);
    expect(s.lib.files.has(rig.peopleUrl + "operator-m/operator-m.avatar.json")).toBe(true);
    expect(s.lib.files.has("/api/library/" + rig.digest + "/manikin/operator-m/operator-m.avatar.json")).toBe(false);
    const files = s.under(join(s.dir, "projects")).map(f => readFileSync(f, "utf8"));
    expect(await s.api().tidy()).toEqual({ moved: 0, limited: 0, renamed: 0, lost: 0, stay: 0, deleted: 0, kept: 0, unread: false, done: true });
    expect(s.under(join(s.dir, "projects")).map(f => readFileSync(f, "utf8"))).toEqual(files);
    // what the public health page may say: not how much there was to move
    expect((await s.get("health")).store.house).toEqual({ stay: false, limited: false, kept: 0, unread: false, done: true, round: 2 });
    s.close();
  }, 60_000);
  test("a release record that cannot be read: a round deletes nothing, and the health says why (DESIGN-v6 section 7's gate scene, REVIEW-D B2)", async () => {
    const s = await installation(true, false, "release");
    expect((s.lib as { health(): { releases: { skipped: number } } }).health().releases.skipped).toBe(1);
    expect(await s.api().tidy()).toMatchObject({ deleted: 0, kept: 2, unread: true, done: false });
    expect([s.archived(s.rig.digest), s.archived(s.desk.digest)]).toEqual([true, true]);
    expect((await s.get("health")).store.house).toMatchObject({ unread: true, done: false, kept: 2 });
    // repaired while the server runs: the next round reads it, without a restart (REVIEW-D-2 m-g)
    writeFileSync(join(releasesFolder(s.lib.catalog.archive!.folder), s.rig.release.digest + ".json"), canonical(s.rig.release));
    expect(await s.api().tidy()).toMatchObject({ moved: 0, deleted: 2, unread: false, done: true });
    expect((await s.get("health")).store.house).toMatchObject({ unread: false, done: true });
    s.close();
  }, 60_000);
  test("while a release record cannot be read a round writes no scene, so no history is cleared for a fault that is repaired (REVIEW-D-COMPLETE-2 m-d)", async () => {
    // the wall's earlier release cannot be read; the scene holds what the library of today takes: a round would write it and end its history
    const s = await installation(false, false, "release", [wall], wall);
    const display = (await s.viewAt(s.scene)).assets.find(i => i.release.startsWith("video-wall@1#"))!.id;
    expect((await s.post("scenes/" + s.scene + "/command", { id: "parts.remove", args: { part: display } })).error).toBeUndefined();
    s.aged(s.scene);
    const text = readFileSync(s.file(s.scene), "utf8");
    expect(await s.api().tidy()).toMatchObject({ moved: 0, stay: 0, deleted: 0, unread: true, done: false });
    expect(readFileSync(s.file(s.scene), "utf8")).toBe(text);
    expect((await s.get("health")).store.house).toMatchObject({ unread: true, done: false });
    // repaired: the next round writes the scene, and, as any round that changes a scene, clears its history
    writeFileSync(join(releasesFolder(s.lib.catalog.archive!.folder), wall.release.digest + ".json"), canonical(wall.release));
    expect(await s.api().tidy()).toMatchObject({ moved: 1, unread: false, done: true });
    expect(openFile(s.file(s.scene)).record.history.map((e: { command: string }) => e.command)).toEqual(["builds.current"]);
    s.close();
  }, 60_000);
  test("a build whose folder cannot be loaded is kept while anything stored names its release: the name is read from its release record (REVIEW-D B2)", async () => {
    const s = await installation(true, false, "build");
    expect(s.lib.catalog.releases.some(r => r.id === s.rig.pin)).toBe(false);
    writeFileSync(join(s.dir, "projects", "names.txt"), s.rig.release.digest);
    expect(await s.api().tidy()).toMatchObject({ deleted: 1, kept: 1, unread: false });
    expect([s.archived(s.rig.digest), s.archived(s.desk.digest)]).toEqual([true, false]);
    s.close();
  }, 60_000);
  test("a local installation changes nothing by itself; the public one begins after its time", async () => {
    const here = await installation(); here.aged(here.scene); here.close();
    const wait = async (publicMode: boolean, houseAfterMs?: number) => {
      const api = createRoomApi({ dataDir: here.dir, catalog: here.lib.catalog, publicMode, houseAfterMs }), t = Date.now();
      let health: any; do { await Bun.sleep(50); health = api.health(); } while (!health.house && Date.now() - t < 1500);
      api.close(); return health.house;
    };
    expect(await wait(false)).toBeUndefined();
    expect(here.archived(here.rig.digest)).toBe(true);
    expect(await wait(true, 20)).toEqual({ stay: false, limited: false, kept: 0, unread: false, done: true, round: 1 });
    expect(here.archived(here.rig.digest)).toBe(false);
  }, 60_000);
  test("a scene is seen with the library of today from the first moment, also while somebody has it open; a round writes what they see", async () => {
    const s = await installation(); s.aged(s.scene);
    const text = readFileSync(s.file(s.scene), "utf8"), seen = await s.viewAt(s.scene), reader = (await s.api().fetch(new Request("http://localhost/api/scenes/" + s.scene + "/live"))).body!.getReader();
    await reader.read();
    expect(seen.byId.get("station-a")!.pose).not.toHaveProperty("J_gone"); expect(readFileSync(s.file(s.scene), "utf8")).toBe(text);
    expect(await s.api().tidy()).toMatchObject({ moved: 1, deleted: 2, kept: 0, done: true });
    expect(await s.viewAt(s.scene)).toEqual(seen);
    const written = readFileSync(s.file(s.scene), "utf8"); expect(written).not.toBe(text);
    expect(await s.api().tidy()).toMatchObject({ moved: 0, done: true }); expect(readFileSync(s.file(s.scene), "utf8")).toBe(written);
    await reader.cancel();
    s.close();
  }, 60_000);
  test("a saved assessment is never changed: its scene is written by a round, and it replays to the same report", async () => {
    const s = await installation();
    const command = (id: string, args: object = {}) => s.post("scenes/" + s.scene + "/command", { id, args });
    const saved = await command("assessment.run", { saveName: "Before" });
    expect(saved.ok).toBe(true);
    const file = s.under(join(s.dir, "projects")).find(f => f.endsWith("assessment.json"))!, text = readFileSync(file, "utf8");
    expect(text).not.toContain(s.rig.digest);
    s.aged(s.scene);
    expect(await s.api().tidy()).toMatchObject({ moved: 1, stay: 0, deleted: 2, kept: 0, done: true });
    expect(readFileSync(file, "utf8")).toBe(text);
    const replayed = await command("assessment.replay", { id: saved.result.saved.id });
    expect([replayed.ok, replayed.result.report, replayed.result.same]).toEqual([true, saved.result.report, true]);
    s.close();
  }, 60_000);
  test("a named version is read as a scene is: a package names today's builds only, and a version can be restored after a round", async () => {
    const s = await installation(false, true);
    await s.project("project.save", { project: s.made.project, scene: s.scene, name: "Then" });
    s.aged(s.scene);
    const version = s.under(join(s.dir, "projects")).find(f => f.includes("/versions/"))!, v = byHand(JSON.parse(readFileSync(version, "utf8")));
    v.scene.parts["station-a"].pose.J_gone = 0.1; writeFileSync(version, JSON.stringify(v));
    const pack = await s.project("project.export", { project: s.made.project });
    expect(pack.dependencies.filter((d: { pin: string }) => d.pin.startsWith("rig-b@1#")).map((d: { pin: string }) => d.pin)).toEqual([current(s.lib, "rig-b").id]);
    expect(await s.api().tidy()).toMatchObject({ moved: 2, lost: 2, stay: 0, deleted: 2, kept: 0, unread: false, done: true });   // the scene, the version
    expect(readFileSync(version, "utf8")).not.toContain("J_gone");
    const open = await s.project("project.open", { project: s.made.project }), state = await s.state(s.scene);
    expect((await s.project("project.restore", { project: s.made.project, version: open.versions[0].id, expectedVersion: state.version })).error).toBeUndefined();
    s.close();
  }, 120_000);
  test("a build a package brought along goes with the round once a build of this installation draws its edition, and what that lacks is said (renewEmbedded)", async () => {
    const s = await installation(false, true, undefined, [wall]), pack = await s.project("project.export", { project: s.made.project });
    await s.project("project.rename", { project: s.made.project, name: "Changed since" });
    const got = await s.project("project.import", { package: pack, separateCopy: true });
    expect(got.status).toBe("copied");
    const copy = got.project.scenes[0].id as string, embedded = s.under(join(s.dir, "projects")).find(f => f.endsWith("embedded.json"))!;
    const read = () => JSON.parse(readFileSync(embedded, "utf8")) as { pin: string; digest: string }[], others = read();
    expect(others.length).toBeGreaterThan(0);
    // as an installation with another build of the wall would have sent it: one person looks at a screen that only that build has
    const o = openFile(s.file(copy)); o.record.scene.parts["standing-1"].aims = { look: { part: "wall-display", member: "S_second" } }; writeFileSync(s.file(copy), JSON.stringify(o));
    writeFileSync(embedded, JSON.stringify([...others, { pin: wall.pin, digest: wall.release.digest, files: s.lib.catalog.transfer!.pack(wall.pin), release: wall.release }]));
    s.restart();
    // this installation's build of the wall draws the edition: the look at the second screen has gone, and the page is told
    const lost = ["standing-1: what points at S_second of wall-display has gone"];
    expect((await s.get("scenes/" + copy + "/meta")).lost.what).toEqual(lost);
    expect(releasesIn(await s.viewAt(copy))).not.toContain(wall.pin);
    // the look at the start counts it, as any scene the library takes something from
    await s.api().selfCheck(); expect((await s.get("health")).store.selfCheck).toMatchObject({ loses: 1, done: true });
    expect(await s.api().tidy()).toMatchObject({ moved: 1, lost: 1, stay: 0, kept: 0, done: true });
    expect(openFile(s.file(copy)).record.history[0].cleared.lost).toEqual(lost);
    expect(read()).toEqual(others); expect(s.archived(wall.digest)).toBe(false);
    s.close();
  }, 120_000);
  test("what a component no longer has goes with the round, and is said: at the start, in the count and in the scene's history", async () => {
    const s = await installation(), second = (await s.project("project.scene", { project: s.made.project, template: "demo" })).scene as string;
    s.aged(s.scene);
    const files = () => s.under(join(s.dir, "projects")).map(f => readFileSync(f, "utf8")), before = files();
    // the look at the start says so, before anything is written: a deploy goes back on it
    await s.api().selfCheck();
    expect([(await s.get("health")).store.selfCheck, files()]).toEqual([expect.objectContaining({ loses: 1, done: true }), before]);
    expect(await s.api().tidy()).toMatchObject({ moved: 1, lost: 1, stay: 0, deleted: 2, kept: 0, done: true });
    expect([s.scene, second].map(x => openFile(s.file(x)).record.history[0]?.cleared?.lost)).toEqual([["station-a: J_gone 0.1 has gone"], undefined]);
    expect(readFileSync(s.file(s.scene), "utf8").split("J_gone").length).toBe(2);   // the line that says it
    // and its page is told
    const told = async (x: string) => { const m = await s.get("scenes/" + x + "/meta"); return m.lost && [m.lost.version === m.version, m.lost.what]; };
    expect([await told(s.scene), await told(second)]).toEqual([[true, ["station-a: J_gone 0.1 has gone"]], undefined]);
    for (const x of [s.scene, second]) expect(releasesIn(await s.viewAt(x))).not.toContain(s.rig.pin);
    await s.api().selfCheck(); expect((await s.get("health")).store.selfCheck).toMatchObject({ loses: 0, done: true });
    s.close();
  }, 60_000);
  test("a build that is named by a write during the search for names is not deleted", async () => {
    const s = await installation(), round = s.api().tidy();
    // while the round reads the files, a scene that was read already is written with the build's digest in it (an import could)
    const write = async () => { for (let k = 0; k < 200; k++) { if (s.archived(s.rig.digest)) { const d = openFile(s.file(s.scene)); if (d.record.scene.name !== "x" + k) await s.project("scene.rename", { scene: s.scene, name: "rig " + s.rig.digest }); } await Bun.sleep(2); } };
    await Promise.all([round, write()]);
    expect([(await round).deleted, (await round).kept]).toEqual([1, 1]);
    expect(s.archived(s.rig.digest)).toBe(true);
    s.close();
  }, 60_000);
});
