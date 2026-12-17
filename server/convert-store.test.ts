// The store of the releases before (<data>/scene-2) made into this release's (<data>/scene-3) at the first start
// (server/convert-store.ts): a scene and a named version as scene-2 held them come out as this release writes them, and read
// so; the saved assessments of /1 go; scene-2 is never written; a file this release cannot read stays as it was and is
// counted; a start stopped half way, a second start, a start after going back and another release's start after a file was
// left unread; the count that reads only.
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, utimesSync, writeFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { tmpdir } from "node:os";
import { dirname, join, relative } from "node:path";
import { loadRoomLibrary } from "./room-library.ts";
import { newRoom, parseRoom, roomCommand, storedRecord, type ContentCtx, type RoomRecord } from "./room-model.ts";
import { ProjectStore, STORE } from "./project-store.ts";
import { convertStore, countStore, counts, inScene3, PREVIOUS } from "./convert-store.ts";
import type { Written } from "../shared/scene-reader.ts";
import type { LiveApp } from "../shared/room-content.ts";

type Raw = Record<string, any>;
type Library = Awaited<ReturnType<typeof loadRoomLibrary>>;
const root = mkdtempSync(join(tmpdir(), "convert-store-"));
let library: Library;
beforeAll(async () => { library = await loadRoomLibrary(join(root, "build")); }, 120_000);
afterAll(() => rmSync(root, { recursive: true, force: true }));

const app: LiveApp = { id: "fixture-app", label: "Fixture app", origin: "https://app.example.org", list: "/api/list",
  items: [{ id: "process-one", label: "Process one", page: "/w/runs/run-ext-{run}?item={item}&view={view}", views: ["dashboard", "map"].map((id) => ({ id, label: id })) }] };
const ctx: ContentCtx = { content: { apps: { format: "live-surfaces/1", apps: [app], publicSites: [] }, mode: "local", self: "http://127.0.0.1:4173" }, seen: new Map(), publicExample: false };

/** A scene in this release's form with each thing the conversion touches: a second room, things in a later edition, an
 *  app's source with its run, and a page's source whose name (page) a part has already, ignoring case. */
function scene(id: string): Written {
  let r: RoomRecord = newRoom(id, "Converted", library.catalog, "small");
  const run = (command: string, args: object) => { r = roomCommand(r, library.catalog, { id: command, args, expectedVersion: r.told.version }, 0, ctx).record; };
  const chair = library.catalog.releases.find((x) => x.roles?.includes("seat") && !x.roles.includes("station"))!;
  run("room.add", { beyond: "wall-1" });
  run("lighting.set", { room: "room", ceiling: { on: false } });
  run("parts.add", { release: chair.id, part: "Page", x: 1, y: 1 });
  run("content.show", { part: "desk-a", item: "process-one" });
  run("content.show", { part: "wall-display", url: "https://example.org/" });
  return JSON.parse(JSON.stringify({ arranged: r.arranged, told: r.told }));
}
/** The same scene as scene-2 held it (shared/scene-form.ts before plan 2b): an edition as a setting, a source as a part
 *  "shown.<name>" (its run under its name), every room with the ceiling, and beside the scene a copy of its id and what waited
 *  for a removed thing. `names`: a source's id, its old name. */
function aged({ arranged, told }: Written, names: Record<string, string>): { arranged: Raw; told: Raw } {
  const old = (x: string) => names[x] === undefined ? x : "shown." + names[x];
  const thing = (t: Raw): Raw => {
    const [is, edition] = String(t.is).split("@"), on = t.set?.shows as Raw | undefined;
    const shows = on && Object.fromEntries(Object.entries(on).map(([k, s]) => [k, { ...s, to: old(s.to) }]));
    const set = edition || shows ? { ...(edition && { edition }), ...t.set, ...(shows && { shows }) } : t.set;
    const out: Raw = { ...t, is, ...(set && { set }) };
    return out.parts ? { ...out, parts: Object.fromEntries(Object.entries(out.parts).map(([k, x]) => [k, thing(x as Raw)])) } : out;
  };
  const rooms = Object.values(arranged.parts).filter((t) => t.is === "room"), ceiling = (rooms[0]!.set as Raw).ceiling;
  const parts = Object.fromEntries(Object.entries(arranged.parts).map(([k, t]) => [old(k), t.is === "room" ? { ...t, set: { ...t.set, ceiling } } : thing(t as Raw)]));
  const runs = Object.fromEntries(Object.entries(told.runs ?? {}).map(([k, v]) => [names[k] ?? k, v]));
  return { arranged: { ...arranged, parts }, told: { scene: arranged.id, ...told, runs, waiting: { lamps: { "gone-lamp": { on: true } } } } };
}
const SOURCES = { "process-one": "process-one", "page-2": "page" };

describe("a scene as scene-2 held it", () => {
  test("comes out as this release writes it: the release it is, sources by their own id with their runs, the first room's ceiling, nothing beside", () => {
    const now = scene(randomUUID()), then = aged(now, SOURCES), n = counts();
    // what the scene holds, so that each rule is met
    expect(Object.keys(now.arranged.parts).filter((k) => now.arranged.parts[k]!.is === "room")).toEqual(["room", "room-2"]);
    expect(Object.keys(now.told.runs ?? {})).toEqual(["process-one"]);
    expect(Object.keys(now.arranged.parts)).toContain("page-2");
    const later = JSON.stringify(now.arranged).match(/"is":"[^"]+@\d+"/g)?.length ?? 0;
    expect(later).toBeGreaterThan(0);
    const out = inScene3(then.arranged, then.told, n);
    expect(out as unknown).toEqual(now);
    expect(n).toMatchObject({ editions: later, sources: 2, renamed: 1, ceilings: 1, told: 1, leftovers: 1 });
    // and this release reads it, as it is
    const r = parseRoom(JSON.stringify({ ...out, history: [], historyStart: now.told.version }));
    expect(JSON.parse(storedRecord(r).text)).toEqual({ ...now, history: [], historyStart: now.told.version });
  });
  test("the demo as part 1's converter wrote it: only the copy of its id goes", () => {
    const file = JSON.parse(readFileSync(join(import.meta.dir, "fixtures", "scene-part1-demo.json"), "utf8")), n = counts();
    const { scene: copy, ...told } = file.record.told;
    expect(copy).toBe(file.record.arranged.id);
    expect(inScene3(file.record.arranged, file.record.told, n)).toEqual({ arranged: file.record.arranged, told });
    expect(n).toMatchObject({ editions: 0, sources: 0, ceilings: 0, told: 1, leftovers: 0 });
  });
});

const projectsOf = (data: string, store: string) => join(data, store, "projects");
/** Every file under a folder with its bytes and change time. */
const snapshot = (dir: string): Record<string, string> => Object.fromEntries(readdirSync(dir, { recursive: true }).map(String).filter((f) => statSync(join(dir, f)).isFile())
  .map((f) => [f, readFileSync(join(dir, f), "utf8") + " @" + statSync(join(dir, f)).mtimeMs]));

describe("the store", () => {
  /** <data>/scene-2 with one project: its scene as scene-2 held it, with undo steps; a named version; saved assessments of /1;
   *  a scene file no release reads. */
  async function before() {
    const data = mkdtempSync(join(root, "data-"));
    mkdirSync(join(data, PREVIOUS));
    const old = new ProjectStore(join(data, PREVIOUS), library.catalog, () => {});
    const { scene: ws } = await old.run("project.create", { name: "Study" }) as { scene: string };
    const projects = projectsOf(data, PREVIOUS), file = join(projects, readdirSync(projects, { recursive: true }).map(String).find((f) => f.endsWith(join("scenes", ws + ".json")))!);
    const dir = dirname(dirname(file)), now = scene(ws), then = aged(now, SOURCES), head = JSON.parse(readFileSync(file, "utf8"));
    writeFileSync(file, JSON.stringify({ portableId: head.portableId, sourceRevision: head.sourceRevision, record: { ...then, history: [{ any: 1 }, { any: 2 }], historyStart: then.told.version - 2 } }));
    const version = randomUUID();
    mkdirSync(join(dir, "versions"), { recursive: true });
    writeFileSync(join(dir, "versions", version + ".json"), JSON.stringify({ id: version, name: "Option A", ...then }));
    writeFileSync(join(dir, "assessment.json"), JSON.stringify({ schema: "synergon-assessment/1", settings: {}, runs: [{}, {}] }));
    const broken = randomUUID();
    writeFileSync(join(dir, "scenes", broken + ".json"), "{");
    return { data, ws, version, broken, dir, now, head };
  }

  test("made once at the first start, from scene-2 left as it was; this release reads every file it converted", async () => {
    const { data, ws, version, broken, dir, now, head } = await before(), was = snapshot(projectsOf(data, PREVIOUS));
    mkdirSync(join(data, ".convert-1"));   // what a start stopped half way left
    const done = convertStore(data, "release-a")!;
    expect(done).toMatchObject({ release: "release-a", scenes: 1, versions: 1, unread: 1, sources: 4, renamed: 2, ceilings: 2, told: 2, leftovers: 2, steps: 2, assessments: 1, runs: 2 });
    expect(snapshot(projectsOf(data, PREVIOUS))).toEqual(was);
    expect(readdirSync(data).filter((f) => f.startsWith(".convert-"))).toEqual([]);
    const at = join(data, STORE, "projects", relative(projectsOf(data, PREVIOUS), dir));
    expect(JSON.parse(readFileSync(join(data, STORE, "converted.json"), "utf8"))).toEqual(done);
    expect(JSON.parse(readFileSync(join(at, "scenes", ws + ".json"), "utf8"))).toEqual({ portableId: head.portableId, sourceRevision: head.sourceRevision, record: { ...now, historyStart: now.told.version, history: [] } });
    expect(JSON.parse(readFileSync(join(at, "versions", version + ".json"), "utf8"))).toEqual({ id: version, name: "Option A", ...now });
    expect(existsSync(join(at, "assessment.json"))).toBe(false);
    expect(readFileSync(join(at, "scenes", broken + ".json"), "utf8")).toBe("{");
    // the store of this release: every scene and version but the broken one read, and nothing lost to the library
    const store = new ProjectStore(join(data, STORE), library.catalog, () => {});
    await store.selfCheck(0, () => false);
    expect(store.health().selfCheck).toEqual({ scenes: 2, versions: 1, unreadable: 1, loses: 0, done: true });
    expect(store.open(ws).record).toMatchObject({ arranged: now.arranged, told: now.told, history: [] });
    // the count reads only, and finds the same
    const { release: _, from: __, ...n } = done;
    expect(countStore(data)).toEqual(n);
    expect(snapshot(projectsOf(data, PREVIOUS))).toEqual(was);
  });

  test("a second start makes nothing; after going back (scene-2 changed) scene-3 is set aside and made afresh; so after a file left unread, at another release's start", async () => {
    const { data } = await before();
    convertStore(data, "release-a");
    const kept = snapshot(projectsOf(data, STORE));
    expect(convertStore(data, "release-a")).toBeUndefined();
    expect(snapshot(projectsOf(data, STORE))).toEqual(kept);
    // the release before wrote scene-2 again
    const file = readdirSync(projectsOf(data, PREVIOUS), { recursive: true }).map(String).find((f) => f.endsWith(".json") && f.includes("versions"))!;
    utimesSync(join(projectsOf(data, PREVIOUS), file), new Date(), new Date(Date.now() + 60_000));
    expect(convertStore(data, "release-a")).toMatchObject({ release: "release-a", scenes: 1 });
    const aside = readdirSync(data).filter((f) => f.startsWith(STORE + ".replaced-"));
    expect(aside.length).toBe(1);
    expect(snapshot(join(data, aside[0]!, "projects"))).toEqual(kept);
    // a file was left unread: the next release tries again; this one does not
    expect(convertStore(data, "release-a")).toBeUndefined();
    expect(convertStore(data, "release-b")).toMatchObject({ release: "release-b", unread: 1 });
  });

  test("no scene-2, nothing to make", () => {
    const data = mkdtempSync(join(root, "new-"));
    expect(convertStore(data, "release-a")).toBeUndefined();
    expect(readdirSync(data)).toEqual([]);
  });
});
