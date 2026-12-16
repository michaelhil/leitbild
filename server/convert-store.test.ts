// The store of the releases before (<data>/scene-1) is made once into this release's (<data>/scene-2): every scene, named
// version and saved run's scene as the release before wrote it, read and written in the form with the library of today;
// scene-1 is never written, and what the library no longer has goes and is said.
import { afterAll, beforeAll, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join, relative } from "node:path";
import { assessmentPin } from "./assessment.ts";
import { convertStore } from "./convert-store.ts";
import { createRoomApi } from "./room-api.ts";
import { loadRoomLibrary } from "./room-library.ts";
import { PREVIOUS, STORE } from "./store-facts.ts";
import { byHand, openFile } from "./test-stored.ts";

const root = mkdtempSync(join(tmpdir(), "synergon-convert-"));
let library: Awaited<ReturnType<typeof loadRoomLibrary>>, n = 0;
beforeAll(async () => { library = await loadRoomLibrary(join(root, "lib", "build")); }, 120_000);
afterAll(() => rmSync(root, { recursive: true, force: true }));
const under = (d: string): string[] => readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? under(join(d, e.name)) : [join(d, e.name)]);
/** A folder's files and what they say, but the lock a start takes. */
const contents = (d: string) => Object.fromEntries(under(d).filter(f => !basename(f).startsWith("in-use.")).map(f => [relative(d, f), readFileSync(f, "utf8")]));
const lock = [{ id: "desk@1", digest: "0".repeat(64) }];
const api = (dataDir: string) => {
  const a = createRoomApi({ dataDir, catalog: library.catalog });
  const call = async (path: string, body?: unknown) => (await a.fetch(new Request("http://localhost/api/" + path, body === undefined ? {} : { method: "POST", headers: { "content-type": "application/json", "x-synergon": "1" }, body: JSON.stringify(body) }))).json() as Promise<any>;
  return { a, get: (path: string) => call(path), project: (id: string, args: object = {}) => call("projects/command", { id, args }), command: (scene: string, id: string, args: object = {}) => call("scenes/" + scene + "/command", { id, args }) };
};

/** A data folder as the releases before left it: in scene-1 a project with two scenes, a named version and a saved run, each as
 *  the release before wrote it (with a lock of builds; one scene and the version as their room document, the other scene in
 *  the form), the first scene with an adjustment its component no longer has. */
async function before() {
  const data = join(root, "data-" + n++), s = api(join(data, PREVIOUS));
  const made = await s.project("workspace.create", { template: "demo" }), scene: string = made.scene;
  const second: string = (await s.project("project.scene", { project: made.project, template: "demo" })).scene;
  await s.project("project.save", { project: made.project, scene, name: "Then" });
  const saved = await s.command(scene, "assessment.run", { saveName: "Before" });
  expect(saved.ok).toBe(true);
  s.a.close();
  const files = under(join(data, PREVIOUS, "projects")), json = (f: string) => JSON.parse(readFileSync(f, "utf8"));
  for (const f of files.filter(f => f.endsWith("/scenes/" + scene + ".json"))) {
    const d = openFile(f); d.record.scene.lock = lock; d.record.scene.parts["station-a"].pose.J_gone = 0.1; writeFileSync(f, JSON.stringify(d));
  }
  for (const f of files.filter(f => f.endsWith("/scenes/" + second + ".json"))) { const d = json(f); d.record.told.lock = lock; writeFileSync(f, JSON.stringify(d)); }
  for (const f of files.filter(f => f.includes("/versions/"))) { const v = byHand(json(f)); v.scene.lock = lock; writeFileSync(f, JSON.stringify(v)); }
  for (const f of files.filter(f => f.endsWith("/assessment.json"))) {
    const a = json(f);
    for (const run of a.runs) { run.inputs.scene.lock = lock; const { digest: _, ...rest } = run; run.report.inputsPin = assessmentPin(run.inputs); run.digest = assessmentPin(rest); }
    writeFileSync(f, JSON.stringify(a));
  }
  return { data, scene, second, saved, project: made.project as string, file: (id: string) => under(join(data, STORE, "projects")).find(f => f.endsWith("/scenes/" + id + ".json"))! };
}

test("the first start makes scene-2 from scene-1: every file in the form, what today's library lacks goes and is said, scene-1 is not written", async () => {
  const b = await before(), was = contents(join(b.data, PREVIOUS));
  // the two scenes and the shared example's, the version, the runs; converted.json says it and the health tells it
  const made = await convertStore(b.data, "this", () => library.catalog);
  expect(made).toEqual({ release: "this", from: expect.any(Number), files: 5, lost: 1, unread: 0 });
  expect([JSON.parse(readFileSync(join(b.data, STORE, "converted.json"), "utf8")), contents(join(b.data, PREVIOUS))]).toEqual([made, was]);
  const stored = under(join(b.data, STORE, "projects")).filter(f => /\/(scenes|versions)\//.test(f)).map(f => JSON.parse(readFileSync(f, "utf8")));
  expect(stored.map(d => [Object.keys(d.record ?? d).includes("scene"), JSON.stringify(d).includes("\"lock\"")])).toEqual(stored.map(() => [false, false]));
  expect(JSON.stringify(contents(join(b.data, STORE, "projects")))).not.toContain("\\\"lock\\\"");
  // the store of this release reads all of it, and has nothing left to take
  const s = api(join(b.data, STORE));
  await s.a.selfCheck();
  expect([s.a.health().selfCheck, s.a.health().converted]).toMatchObject([{ scenes: 3, versions: 1, unreadable: 0, loses: 0, done: true }, { release: "this", lost: 1 }]);
  expect([openFile(b.file(b.scene)).record.history[0].cleared.lost, (await s.get("scenes/" + b.scene + "/meta")).lost.what]).toEqual([["station-a: J_gone 0.1 has gone"], ["station-a: J_gone 0.1 has gone"]]);
  const replayed = await s.command(b.scene, "assessment.replay", { id: b.saved.result.saved.id });
  expect([replayed.ok, replayed.result.same]).toEqual([true, true]);
  const open = await s.project("project.open", { project: b.project }), state = await s.get("scenes/" + b.scene + "/state");
  expect((await s.project("project.restore", { project: b.project, version: open.versions[0].id, expectedVersion: state.told.version })).error).toBeUndefined();
  s.a.close();
}, 120_000);

test("a stage a stopped start left goes; a file the release before could not read either stays as it was; it is done once", async () => {
  const b = await before();
  mkdirSync(join(b.data, ".convert-1", "projects"), { recursive: true });
  const broken = under(join(b.data, PREVIOUS, "projects")).find(f => f.endsWith("/scenes/" + b.second + ".json"))!;
  writeFileSync(broken, "{");
  expect(await convertStore(b.data, "this", () => library.catalog)).toMatchObject({ files: 4, lost: 1, unread: 1 });
  expect([readdirSync(b.data).filter(f => f.startsWith(".convert-")), readFileSync(b.file(b.second), "utf8")]).toEqual([[], "{"]);
  // started again, scene-1 as it was: a conversion that lost something is this release's, and stays
  const after = contents(join(b.data, STORE));
  expect(await convertStore(b.data, "this", () => { throw new Error("opened again"); })).toBeUndefined();
  expect(contents(join(b.data, STORE))).toEqual(after);
  // a new installation: nothing to make it from
  expect([await convertStore(join(root, "new"), "this", () => library.catalog), readdirSync(root).includes("new")]).toEqual([undefined, false]);
}, 120_000);

test("after a deploy went back, scene-2 is moved aside and made again: when the release before wrote scene-1, or when another release starts after a conversion that lost something", async () => {
  const b = await before(), aside = () => readdirSync(b.data).filter(f => f.startsWith(STORE + ".replaced-"));
  await convertStore(b.data, "this", () => library.catalog);
  const first = contents(join(b.data, STORE));
  // the release gone back to renames a scene in scene-1 (a lock it takes, beside projects/, does not count)
  writeFileSync(join(b.data, PREVIOUS, "in-use.pid"), "1\n");
  expect(await convertStore(b.data, "this", () => { throw new Error("opened again"); })).toBeUndefined();
  const file = under(join(b.data, PREVIOUS, "projects")).find(f => f.endsWith("/scenes/" + b.second + ".json"))!, d = JSON.parse(readFileSync(file, "utf8"));
  d.record.arranged.label = "Renamed after going back"; writeFileSync(file, JSON.stringify(d));
  expect(await convertStore(b.data, "this", () => library.catalog)).toMatchObject({ release: "this", files: 5, lost: 1, unread: 0 });
  expect([aside().length, contents(join(b.data, aside()[0]!)), openFile(b.file(b.second)).record.scene.name]).toEqual([1, first, "Renamed after going back"]);
  // the next release, after this one's conversion lost something and its deploy went back
  expect(await convertStore(b.data, "next", () => library.catalog)).toMatchObject({ release: "next", lost: 1 });
  expect(aside().length).toBe(2);
}, 120_000);
