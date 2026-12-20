// The store of the releases before (<data>/scene-3) made into this release's (<data>/scene-4) at the first start
// (server/convert-store.ts). Every file here is made by this release's own commands, then given the word as the release before
// wrote it; the step must give the first bytes back. Then: a second start, going back and forth, and everything it stops at.
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { randomUUID } from "node:crypto";
import { cpSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { PROJECT_FORMAT } from "../shared/project.ts";
import { assessmentPin } from "./assessment.ts";
import { convertStore, countStore, PREVIOUS, WHY } from "./convert-store.ts";
import { ProjectStore, sceneFile, STORE, versionFile } from "./project-store.ts";
import { loadRoomLibrary } from "./room-library.ts";
import { newRoom, roomCommand, type RoomRecord } from "./room-model.ts";

type Raw = Record<string, any>;
const root = mkdtempSync(join(tmpdir(), "convert-store-"));
let library: Awaited<ReturnType<typeof loadRoomLibrary>>;
beforeAll(async () => { library = await loadRoomLibrary(join(root, "build")); }, 120_000);
afterAll(() => rmSync(root, { recursive: true, force: true }));

const GOLDEN = readFileSync(join(import.meta.dir, "fixtures", "assessment-v2-demo.json"), "utf8");
const STYLE = { style: "dressed" };
/** A scene with undo steps of every kind about people: one comes, changes, sits down, goes; a station goes with who sits there. */
function scene(id: string): RoomRecord {
  let r = newRoom(id, "People", library.catalog, "demo");
  const run = (command: string, args: object) => { r = roomCommand(r, library.catalog, { id: command, args, expectedVersion: r.told.version }).record; };
  run("person.add", { person: "visitor", label: "Visitor", stand: { x: 2, y: 1.5, heading: 90 }, preset: "P5 woman" });
  run("person.set", { person: "visitor", tone: "dark" });
  run("person.remove", { person: "operator-b" });
  run("person.set", { person: "visitor", seat: "station-b" });
  run("undo", {});
  run("parts.remove", { part: "station-a" });
  return r;
}
/** The same file as the release before wrote it: the word first in every person's settings, and in what an edit that had
 *  changed it would have kept. */
function aged(x: any): any {
  if (Array.isArray(x)) return x.map((y) => aged(y));
  if (typeof x !== "object" || x === null) return x;
  const out = Object.fromEntries(Object.entries(x).map(([k, v]) => [k, aged(v)]));
  if (out.is === "person") out.set = { ...STYLE, ...out.set };
  return out;
}
const words = (text: string) => text.split('"style":"dressed"').length - 1;
/** <data> with a project of two scenes and a named version in scene-3, and what each file is to come out as. */
function store() {
  const data = mkdtempSync(join(root, "data-")), projects = join(data, PREVIOUS, "projects"), p = join(projects, "Study"), want: Record<string, string> = {};
  const save = (name: string, text: string, old = text) => { const f = join(p, name); mkdirSync(dirname(f), { recursive: true }); writeFileSync(f, old); utimesSync(f, 1_700_000_000, 1_700_000_000 + Object.keys(want).length); want["Study/" + name] = text; };
  const scenes = [randomUUID(), randomUUID()], version = randomUUID(), records = scenes.map(scene);
  records.forEach((r, n) => { const text = sceneFile({ portableId: scenes[n]!, sourceRevision: 0 }, r); save("scenes/" + scenes[n] + ".json", text, JSON.stringify(aged(JSON.parse(text)))); });
  const named = versionFile({ id: version, name: "As it was" }, records[0]!); save("versions/" + version + ".json", named, JSON.stringify(aged(JSON.parse(named))));
  save("project.json", JSON.stringify({ format: PROJECT_FORMAT, id: randomUUID(), name: "Study \"style\":\"dressed\"" }));
  save("project.md", "# Study\n\nA person's \"style\":\"dressed\" is gone.\n");
  // a saved assessment, sealed as the release before sealed it
  const now = JSON.parse(GOLDEN), run = now.runs[0], { digest: _, ...rest } = run, inputs = aged(run.inputs), sealed = { ...rest, inputs, report: { ...run.report, inputsPin: assessmentPin(inputs) } };
  save("assessment.json", JSON.stringify(now), JSON.stringify({ ...now, runs: [{ ...run, ...sealed, digest: assessmentPin(sealed) }] }));
  return { data, projects, want, scenes, file: (name: string) => join(p, name) };
}
/** Every file below a folder: its bytes and change time. */
const all = (dir: string): Record<string, [string, number]> => Object.fromEntries((readdirSync(dir, { recursive: true }) as string[]).filter((f) => statSync(join(dir, f)).isFile()).sort().map((f) => [f, [readFileSync(join(dir, f), "utf8"), statSync(join(dir, f)).mtimeMs]]));
/** Every file but the lock's own, by its bytes. */
const names = (x: Record<string, [string, number]>) => Object.fromEntries(Object.entries(x).filter(([f]) => !f.includes("in-use.")).map(([f, [t]]) => [f, t]));
const change = (file: string, how: (x: Raw) => void) => { const x = JSON.parse(readFileSync(file, "utf8")); how(x); writeFileSync(file, JSON.stringify(x)); };

describe("the store scene-3 made into scene-4", () => {
  const scene0 = (s: ReturnType<typeof store>) => s.file("scenes/" + s.scenes[0] + ".json"), person = (x: Raw) => Object.values(x.record.arranged.parts as Raw).find((p: Raw) => p.is === "person") as Raw;
  test("every file comes out as this release writes it, to the byte and under its change time; scene-3 is not touched; a second start does nothing", () => {
    const s = store(), before = all(s.projects), texts = Object.entries(before).filter(([f]) => /(scenes|versions)\/|assessment/.test(f)).map(([, [t]]) => t);
    const beforehand = countStore(s.data), { release, from, made, ...n } = convertStore(s.data, "this")!;
    expect(release).toBe("this"); expect(from).toMatch(/^[0-9a-f]{64}$/); expect(made).not.toBe(from);
    expect({ ...n, stops: {} }).toEqual(beforehand);
    // the numbers against an independent count: the word in the files' own text
    expect([n.scenes, n.versions, n.runs, n.unread, n.clay, n.none, n.lists]).toEqual([2, 1, 1, 0, 0, 0, 0]);
    expect(n.inScenes + n.inVersions + n.inRuns + n.inSteps).toBe(texts.reduce((k, t) => k + words(t), 0));
    for (const k of ["inScenes", "inVersions", "inRuns", "inSteps"] as const) expect(n[k]).toBeGreaterThan(0);
    const after = all(join(s.data, STORE, "projects"));
    expect(Object.fromEntries(Object.entries(after).map(([f, [t]]) => [f, t]))).toEqual(s.want);
    expect(Object.entries(after).map(([f, [, t]]) => [f, t])).toEqual(Object.entries(before).map(([f, [, t]]) => [f, t]));
    expect(all(s.projects)).toEqual(before);
    const whole = all(join(s.data, STORE));
    expect(convertStore(s.data, "the next")).toBeUndefined();
    expect(all(join(s.data, STORE))).toEqual(whole); expect(readdirSync(s.data).sort()).toEqual([PREVIOUS, STORE]);
  });
  test("a converted scene opens, and its edits are taken back as before", async () => {
    const s = store(); convertStore(s.data, "this");
    const open = new ProjectStore(join(s.data, STORE), library.catalog, () => {}), id = s.scenes[0]!;
    await open.selfCheck(0, () => false);
    expect(open.health()).toMatchObject({ projects: 1, scenes: 2, skipped: { projects: 0, scenes: 0, workspaces: 0 }, selfCheck: { scenes: 2, versions: 1, unreadable: 0, loses: 0, done: true } });
    // a start alone is no work in scene-4: it may still be made again
    change(s.file("scenes/" + s.scenes[1] + ".json"), (x) => { x.record.arranged.label = "Changed since"; }); expect(convertStore(s.data, "this")).toMatchObject({ scenes: 2 });
    let r = open.read(id);
    for (let k = 0; k < 4; k++) r = roomCommand(r, library.catalog, { id: "undo", args: {}, expectedVersion: r.told.version }).record;
    const parts = JSON.stringify(r.arranged.parts);
    expect(JSON.parse(parts)).toEqual(JSON.parse(JSON.stringify(newRoom(id, "People", library.catalog, "demo").arranged.parts)));
  });
  test("an edit that had changed the word: its value goes, the clay of before and null as well, and its name in the edit's list", () => {
    const s = store(), f = s.file("scenes/" + s.scenes[0] + ".json"), was = (value: unknown) => change(f, (x) => {
      const e = x.record.history.find((e: Raw) => e.back.edits.some((a: Raw) => a.alter?.visitor)); e.back.edits.find((a: Raw) => a.alter).alter.visitor.set.style = value; e.back.touched.set.visitor = [...e.back.touched.set.visitor.filter((n: string) => n !== "set.style"), "set.style"]; });
    was("dressed"); const n = countStore(s.data); expect(n).toMatchObject({ lists: 1, clay: 0, none: 0, stops: {} });
    was(null); expect(countStore(s.data)).toEqual({ ...n, inSteps: n.inSteps - 1, none: 1 });
    was("clay"); expect(countStore(s.data)).toEqual({ ...n, inSteps: n.inSteps - 1, clay: 1 });
    convertStore(s.data, "this");
    expect(all(join(s.data, STORE, "projects"))["Study/scenes/" + s.scenes[0] + ".json"]![0]).toBe(s.want["Study/scenes/" + s.scenes[0] + ".json"]!);
  });
  test("a name that reads like the word is a name", () => {
    const s = store(), f = s.file("scenes/" + s.scenes[0] + ".json"); change(f, (x) => { x.record.arranged.label = "set.style"; person(x).label = '"style":"dressed"'; });
    expect(countStore(s.data).stops).toEqual({}); convertStore(s.data, "this");
    const now = JSON.parse(readFileSync(join(s.data, STORE, "projects/Study/scenes", s.scenes[0] + ".json"), "utf8")); expect([now.record.arranged.label, person(now).label]).toEqual(["set.style", '"style":"dressed"']);
  });
  const damage: [string, string, (s: ReturnType<typeof store>) => string][] = [
    ["half a file", "unread", (s) => { writeFileSync(scene0(s), readFileSync(scene0(s), "utf8").slice(0, 900)); return scene0(s); }],
    ["a scene no release reads", "unread", (s) => { change(scene0(s), (x) => { person(x).set.shoes = "red"; }); return scene0(s); }],
    ["an assessment changed by hand, which does not fit its digests", "unread", (s) => { change(s.file("assessment.json"), (x) => { x.runs[0].name = "Another name"; }); return s.file("assessment.json"); }],
    ["a file beside the scenes that the store does not read", "", (s) => { writeFileSync(s.file("scenes/notes.json"), ""); return s.file("scenes/notes.json"); }],
  ];
  for (const [what, count, make] of damage) test("copied as it is, and the rest comes out as before: " + what, () => {
    const s = store(), file = make(s).slice(s.projects.length + 1), text = readFileSync(join(s.projects, file), "utf8");
    expect(convertStore(s.data, "this")).toMatchObject({ unread: count ? 1 : 0 });
    expect(Object.fromEntries(Object.entries(all(join(s.data, STORE, "projects"))).map(([f, [t]]) => [f, t]))).toEqual({ ...s.want, [file]: text });
  });
  test("the release before wrote scene-3 again after a deploy went back: scene-4 is set aside and made afresh; a file of the system or a new change time is no change", () => {
    const s = store(), f = s.file("scenes/" + s.scenes[0] + ".json"); convertStore(s.data, "this");
    writeFileSync(join(s.projects, ".DS_Store"), "x"); utimesSync(f, 1, 1); expect(convertStore(s.data, "this")).toBeUndefined();
    change(f, (x) => { x.record.arranged.label = "Changed since"; });
    expect(convertStore(s.data, "this")).toMatchObject({ scenes: 2 });
    expect(readdirSync(s.data).map((f) => f.replace(/\.replaced-.*/, " aside")).sort()).toEqual([PREVIOUS, STORE, STORE + " aside"]);
    expect(all(join(s.data, STORE, "projects"))["Study/scenes/" + s.scenes[0] + ".json"]![0]).toContain("Changed since");
  });
  test("work in scene-4 is never replaced: a copy of the folder starts with it, and when scene-3 was written since as well the start stops", () => {
    const s = store(); convertStore(s.data, "this"); const label = (store: string, to: string) => change(join(s.data, store, "projects/Study/scenes", s.scenes[0] + ".json"), (x) => { x.record.arranged.label = to; });
    label(STORE, "A day of work"); const copy = join(root, "copied-" + randomUUID()); cpSync(s.data, copy, { recursive: true });
    expect(convertStore(copy, "this")).toBeUndefined(); expect(names(all(join(copy, STORE)))).toEqual(names(all(join(s.data, STORE))));
    label(PREVIOUS, "Work in the one before"); const before = all(s.data);
    expect(() => convertStore(s.data, "this")).toThrow("Both scene-3 and scene-4"); expect(names(all(s.data))).toEqual(names(before));
  });
  test("a store of this release's own, beside one of before that comes later, is never replaced either", () => {
    const s = store(), own = join(s.data, STORE, "projects/Mine"); mkdirSync(own, { recursive: true }); writeFileSync(join(own, "project.json"), "{}");
    expect(() => convertStore(s.data, "this")).toThrow("Both scene-3 and scene-4");
  });
  test("no store before: nothing is made", () => {
    const data = mkdtempSync(join(root, "empty-")); expect(convertStore(data, "this")).toBeUndefined(); expect(readdirSync(data)).toEqual([]);
  });

  const bad: [keyof typeof WHY, string, (s: ReturnType<typeof store>) => void][] = [
    ["value", "another style", (s) => change(scene0(s), (x) => { person(x).set.style = "wax"; })],
    ["value", "another style in an undo step", (s) => change(scene0(s), (x) => { x.record.history.find((e: Raw) => e.back.edits.some((a: Raw) => a.alter)).back.edits.find((a: Raw) => a.alter).alter.visitor.set.style = "wax"; })],
    ["owner", "a desk with a style", (s) => change(scene0(s), (x) => { const desk = x.record.arranged.parts["workstation-a"]; desk.set = { ...desk.set, style: "dressed" }; })],
    ["elsewhere", "the word beside the scene", (s) => change(scene0(s), (x) => { x.record.told.design = { "desk-a": { style: "dressed" } }; })],
  ];
  for (const [why, what, make] of bad) test("stops, with nothing made, at " + what, () => {
    const s = store(); make(s); const before = all(s.projects);
    expect(countStore(s.data).stops).toEqual({ [why]: 1 });
    expect(() => convertStore(s.data, "this")).toThrow(WHY[why]);
    expect(readdirSync(s.data)).toEqual([PREVIOUS]); expect(all(s.projects)).toEqual(before);
  });
});
