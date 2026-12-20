// The proof of the one form of a scene for Synergon: its rooms go into it without faults and come out the same.
import { beforeAll, describe, expect, setSystemTime, spyOn, test } from "bun:test";
import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { loadRoomLibrary } from "../server/room-library.ts";
import { newRoom, RoomError, roomCommand, sceneView, type ContentCtx, type RoomRecord } from "../server/room-model.ts";
import { apply, canonical, difference, edits, faults, things, today, type Answers, type Scene } from "../shared/components/src/index.ts";
import type { LiveApp } from "../shared/room-content.ts";
import type { RoomCatalog } from "../shared/room.ts";
import { formProblems } from "../shared/scene-rules.ts";
import type { Builds } from "../shared/scene-view.ts";
import { DRAWN, inPlaces, viewScene, withRoom } from "../shared/scene-reader.ts";
import { resizeRoom, type RoomPatch } from "../shared/room-shape.ts";
import { answers } from "../server/scene-answers.ts";
import { toDoc, toScene, unwritten, uses, type SceneDoc } from "../server/test-stored.ts";

/** The view of a room document (the tests' way to write a scene by hand). */
const view = (doc: SceneDoc, builds: Builds) => { const { scene, beside } = toScene(doc); return viewScene(scene, beside, builds); };

const ID = "00000000-0000-4000-8000-0000000000f0";
let catalog: RoomCatalog;
let app: Answers;
beforeAll(async () => { catalog = (await loadRoomLibrary(join(mkdtempSync(join(tmpdir(), "scene-form-")), "build"))).catalog; app = answers(catalog); }, 300_000);

/** TOML has no null; the script writes the word, as `bun run rig script` reads it. */
const nulls = (x: any): any => x === "null" ? null : Array.isArray(x) ? x.map(nulls) : x && typeof x === "object" ? Object.fromEntries(Object.entries(x).map(([k, v]) => [k, nulls(v)])) : x;
/** The photographed lab, built step by step from its script as the owner's own scene is. */
function rigLab(step: (before: SceneDoc, after: SceneDoc, id: string) => void = () => {}): RoomRecord {
  let record = newRoom(ID, "Rig lab", catalog);
  for (const { id, args = {} } of (Bun.TOML.parse(readFileSync(join(import.meta.dir, "../scenes/rig-lab.toml"), "utf8")) as any).step) { const before = record; record = roomCommand(record, catalog, { id, args: nulls(args) }).record; step(unwritten(before), unwritten(record), id); }
  return record;
}
const check = (doc: SceneDoc) => {
  const { scene, beside } = toScene(doc), written = JSON.parse(JSON.stringify(scene)) as Scene;
  expect(faults(written, app)).toEqual([]);
  expect(today(written, app)).toEqual({ scene: written, renamed: [], limited: [], lost: [] });
  const back = toDoc(written, beside);
  expect(back).toEqual(JSON.parse(JSON.stringify(doc)));
  expect(formProblems(written)).toEqual([]);
  // Every reader gets the view it has today; only the tree it walks is the new form's.
  const builds = (e: string) => e + "#build", plain = ({ tree: _, rooms: ___, problems: ____, ...v }: Record<string, unknown>) => v;
  expect(plain({ ...viewScene(written, beside, builds) })).toEqual(plain({ ...view(doc, builds) }));
  // The order of the parts is told too: the first seat is the first one added.
  expect(Object.keys(back.parts)).toEqual(Object.keys(doc.parts));
  return written;
};

describe("Synergon's rooms as scenes", () => {
  for (const template of ["empty", "small", "demo"] as const) test("the template " + template, () => { check(unwritten(newRoom(ID, "Room", catalog, template))); });
  test("the rig lab, where one desk of three has a dark top", () => {
    const s = check(unwritten(rigLab())), desks = [...things(s).parts.values()].map((p) => p.is).filter((is) => is?.startsWith("sit-stand-desk"));
    expect(Object.keys(s.parts).length).toBeGreaterThan(10); expect(desks).toEqual(["sit-stand-desk", "sit-stand-desk@2", "sit-stand-desk"]);
  });

  test("every command it is built with is one of the changes a scene knows, and so is its undoing", () => {
    const used = new Set<string>();
    rigLab((x, y, id) => {
      const a = toScene(x).scene, b = toScene(y).scene, there = edits(a, b), back = edits(b, a), same = { came: [], gone: [], other: [] };
      expect([id, difference(there.reduce(apply, a), b)]).toEqual([id, same]); expect([id, difference(back.reduce(apply, b), a)]).toEqual([id, same]);
      if (there.length) used.add(id);
    });
    expect(used.size).toBeGreaterThan(5);
  });

  test("with a simulation and a page on its screens, a lamp of its own and a decision on record", () => {
    const doc = structuredClone(unwritten(newRoom(ID, "Room", catalog, "small"))) as SceneDoc & Record<string, any>, part = Object.keys(doc.parts).find((k) => "is" in doc.parts[k]!)!;
    const [one, two] = catalog.releases.find((r) => r.id === view(doc, (e) => catalog.editions.current(e)?.build).byId.get(part)!.release)!.members.filter((m) => m.id.startsWith("S_")).map((m) => m.id);
    doc.content = { sources: { plant: { kind: "app", app: "leitbild", item: "blackout", label: "Blackout", run: { key: "abcdefghij" } }, news: { kind: "page", url: "https://example.org/", label: "Page" } }, shows: { [part]: { [one!]: { source: "plant", view: "alarms" }, [two!]: { source: "news" } } } };
    doc.lighting = { ceiling: { on: true, countX: 2, countY: 2, height: null, intensity: 1, spread: 0.5, cct: 4000, colour: null }, screens: { on: true, intensity: 1 }, lamps: { on: false, intensity: 1, colour: null }, parts: { [part]: { on: true } } };
    doc.design = { [part]: { state: "confirmed" } };
    const s = check(doc);
    expect(s.parts.plant).toEqual({ is: "another-scene", label: "Blackout", set: { app: "leitbild", item: "blackout" } });
    expect(s.parts[part]!.set!.shows).toEqual({ [one!]: { to: "plant", view: "alarms" }, [two!]: { to: "news" } });
    expect(s.conditions).toEqual({ light: { screens: { on: true, intensity: 1 }, lamps: { on: false, intensity: 1, colour: null } } });
  });

  test("two of them side by side are one scene, a floor, and share a wall", () => {
    const a = newRoom(ID, "A", catalog, "small").arranged, b = newRoom(ID, "B", catalog, "small").arranged;
    // Names are one for the whole scene, so what comes from the second room gets that room's name in front, also where it is pointed at.
    const point = (x: any): any => Array.isArray(x) ? x.map(point) : x && typeof x === "object" ? typeof x.to === "string" ? { ...x, to: "b." + x.to } : Object.fromEntries(Object.entries(x).map(([k, v]) => [k, point(v)])) : x;
    const named = (parts: Scene["parts"]): Scene["parts"] => Object.fromEntries(Object.entries(parts).map(([id, t]) => ["b." + id, { ...t, ...(t.set && { set: point(t.set) }), ...(t.parts && { parts: named(t.parts) }) }]));
    const floor: Scene = { format: "scene/1", id: "floor", label: "Floor", conditions: {}, parts: { ...a.parts, "room-b": { is: "workstation", at: { pos: [20, 0, 0], turn: 90 }, parts: named(b.parts) } } };
    expect(faults(floor, app)).toEqual([]);
    // The second room's west wall is the first one's east wall: one thing, listed by both.
    const inner = { ...floor.parts["room-b"]!.parts } as Record<string, any>, walls = [...inner["b.room"].set.walls]; walls[3] = { to: "wall-1" }; delete inner["b.wall-3"];
    const shared: Scene = { ...floor, parts: { ...floor.parts, "room-b": { ...floor.parts["room-b"]!, parts: { ...inner, "b.room": { ...inner["b.room"], set: { ...inner["b.room"].set, walls } } } } } };
    expect(faults(shared, app)).toEqual([]);
    const all = [...things(floor).parts.values()];
    expect(all.filter((p) => p.is === "room")).toHaveLength(2);
    expect(all.find((p) => p.id === "b.room")!.pose).toEqual({ pos: [20, 0, 0], turn: 90 });
  });

  test("the check is awake: an unknown thing, joint, socket or condition is a fault, and so is a joint beyond its limits", () => {
    const scene = newRoom(ID, "Room", catalog, "small").arranged, codes = (x: object) => faults({ ...scene, ...x }, app).map((f) => f.code);
    const p = [...things(scene).parts.values()].find((p) => !(DRAWN as readonly string[]).includes(p.is!) && Object.values(app.settings!(p.is!)!).some((o) => o.allowed))!, [joint, { allowed }] = Object.entries(app.settings!(p.is!)!).find(([, o]) => o.allowed)!;
    const extra = (set: object, is = p.is) => codes({ parts: { ...scene.parts, extra: { is, set } } });
    expect(extra({ [joint]: allowed![1] })).toEqual([]); expect(extra({ [joint]: allowed![1] + 1 })).toEqual(["not-allowed"]); expect(extra({ wings: 2 })).toEqual(["not-offered"]); expect(extra({ edition: "2" })).toEqual(["not-offered"]);
    // an edition is a release of its own: one this installation has not is no component
    expect(extra({}, "flying-carpet")).toContain("no-such-component"); expect(extra({}, p.is + "@99")).toContain("no-such-component"); expect(codes({ conditions: { tide: 1 } })).toEqual(["bad-condition"]);
    expect(codes({ connections: { c: { a: { part: p.id, port: "cellar" }, b: { part: p.id, port: "attic" } } } })).toContain("no-port");
  });

  test("everything in the rig lab is a component: one with a model, or one Synergon draws", () => {
    const drawn = new Set<string>(DRAWN), lab = rigLab(), built = new Set(uses(unwritten(lab)));
    for (const p of things(lab.arranged).parts.values()) expect(drawn.has(p.is!) || built.has(p.is!)).toBe(true);
  });

  test("a room's change previewed on the scene, as the page does it, is the change room.set makes", () => {
    for (const template of ["small", "demo"] as const) {
      const record = newRoom(ID, "Room", catalog, template), { arranged: scene, told: beside } = record, seen = (s: Scene) => { const { tree: _, ...v } = viewScene(s, beside, () => undefined); return v; };
      const before = seen(scene), door = before.openings.find((o) => o.kind === "door")!, wall = before.walls[1]!.id;
      for (const patch of [{ width: before.room!.width + 1 }, { depth: before.room!.depth + 0.5 }, { height: 3.1 }, { walls: { "*": { thickness: 0.3 } } }, { walls: { [wall]: { thickness: 0.25 } } }, { openings: { [door.id]: { offset: door.from + 0.2 } } }] as RoomPatch[]) {
        const r = resizeRoom(before.room!, patch), made = roomCommand(record, catalog, { id: "room.set", args: patch }).record.arranged;
        if (!("room" in r)) throw new Error(template + ": " + r.problem);
        expect([template, patch, seen(withRoom(scene, before.rooms[0]!.id, r.room))]).toEqual([template, patch, seen(made)]);
        expect(seen(withRoom(scene, "room", r.room)).room).not.toEqual(before.room);
      }
    }
  });

  test("so is a change of a second room, previewed on the picked room (its walls by name, the shared one's door from behind)", () => {
    const added = roomCommand(newRoom(ID, "Room", catalog, "empty"), catalog, { id: "room.add", args: { beyond: "wall-1" } }).record;
    const { arranged: scene, told: beside } = added, seen = (s: Scene) => { const { tree: _, ...v } = viewScene(s, beside, () => undefined); return v; };
    const b = seen(scene).rooms[1]!, own = b.own[1]!;
    for (const patch of [{ walls: { "*": { thickness: 0.3 } } }, { walls: { [own]: { thickness: 0.25 } } }, { openings: { "window-7": { kind: "window", wall: own } } }] as RoomPatch[]) {
      const placed = inPlaces(b, patch);
      if ("problem" in placed) throw new Error(placed.problem);
      const r = resizeRoom(b.room, placed.patch), made = roomCommand(added, catalog, { id: "room.set", args: { room: b.id, ...patch } }).record.arranged;
      if (!("room" in r)) throw new Error(r.problem);
      expect([patch, seen(withRoom(scene, b.id, r.room))]).toEqual([patch, seen(made)]);
    }
  });
});

// ---- The proof of plan 2, step 2 (FORM-NATIVE.md): every command gives the same scene as the code before the change ----
// A script of every editing command on the demo, then undo after undo back to where it began, and the rig lab's own script.
// After each step: the scene (its arrangement and what is told of it, canonical), the order the page lists its things in,
// the answer, and the way back of the entry it wrote, each as a fingerprint, against server/fixtures/scene-form-proof.json.
// That file is written by this test (SYNERGON_WRITE_FIXTURE=1) at a commit whose commands are trusted: before the change, and
// again when the library changes (a build's digest is left out of the answers, but a new limit or member shows).
const PROOF = join(import.meta.dir, "../server/fixtures/scene-form-proof.json");
const sha = (x: unknown) => createHash("sha256").update(canonical(x ?? null)).digest("hex").slice(0, 20);
/** Which build drew a thing says which library was installed, not what the command did. */
const noDigests = (x: unknown) => JSON.parse(JSON.stringify(x ?? null).replace(/#[0-9a-f]{64}/g, "#"));
/** A way back as a set: the order of its edits and of the names it touched says nothing. */
const asSet = (b: any) => b && { edits: b.edits.map(canonical).sort(), told: b.told ?? null, touched: Object.fromEntries(Object.entries(b.touched).map(([k, v]) => [k, Array.isArray(v) ? v.map(canonical).sort() : v])) };
interface Print { id: string; refused?: string; scene?: string; order?: string; result?: string; back?: string }
/** With SYNERGON_PROOF_FULL=<file>: what each print is of, written there, to see where a print differs. */
const FULL = process.env.SYNERGON_PROOF_FULL, full: unknown[] = [];
function printOf(id: string, r: RoomRecord, result: unknown): Print {
  // what a command keeps is JSON as it stands, so that the file holds the same: nothing undefined, no -0
  const kept = { arranged: r.arranged, told: r.told, back: r.history.at(-1)?.back ?? null };
  expect({ id, kept: JSON.parse(JSON.stringify(kept)) }).toStrictEqual({ id, kept });
  const v = sceneView(r, catalog), of = { scene: { arranged: r.arranged, told: r.told }, order: [v.assets.map((a) => a.id), v.people.map((p) => p.id), v.rooms.map((x) => x.id), Object.keys(v.trays)],
    result: noDigests(result), back: asSet(r.history.at(-1)?.back) };
  if (FULL) full.push({ id, ...of });
  return { id, scene: sha(of.scene), order: sha(of.order), result: sha(of.result), back: sha(of.back) };
}
/** Runs a step on a record: its print, and the record after it (the same one when it was refused). */
function stepOf(r: RoomRecord, id: string, args: object, ctx: ContentCtx, expectedVersion?: number): [Print, RoomRecord] {
  try {
    const out = roomCommand(r, catalog, { id, args, ...(expectedVersion !== undefined && { expectedVersion }) }, 0, ctx);
    return [printOf(id, out.record, out.result), out.record];
  } catch (e) { if (e instanceof RoomError) return [{ id, refused: e.code }, r]; throw e; }
}
/** The same bytes every run where a command draws lots (a run's key), and the same day where it dates a decision. */
function steady<T>(f: () => T): T {
  let n = 0;
  const spy = spyOn(crypto, "getRandomValues").mockImplementation(((a: ArrayBufferView) => { const b = new Uint8Array(a.buffer, a.byteOffset, a.byteLength); for (let i = 0; i < b.length; i++) b[i] = (n++ * 37 + 11) & 255; return a; }) as typeof crypto.getRandomValues);
  setSystemTime(new Date("2026-12-17T12:00:00Z"));
  try { return f(); } finally { spy.mockRestore(); setSystemTime(); }
}
const APP: LiveApp = { id: "fixture-app", label: "Fixture app", origin: "https://app.example.org", list: "/api/list",
  items: [{ id: "process-one", label: "Process one", page: "/w/scenes/scene-ext-{run}?item={item}&view={view}", views: ["dashboard", "map", "grid"].map((id) => ({ id, label: id })) }] };
const proofCtx = (): ContentCtx => ({ content: { apps: { format: "live-surfaces/1", apps: [APP], publicSites: [] }, mode: "local", self: "http://127.0.0.1:4173" }, seen: new Map(), publicExample: false });

/** Every editing command on the demo, its arguments read from the scene as it stands. */
function everyCommand(): [string, (r: RoomRecord) => object, boolean?][] {
  const view = (r: RoomRecord) => sceneView(r, catalog), release = (id: string) => catalog.releases.find((x) => x.id === id)!;
  const chairs = () => catalog.releases.filter((x) => x.roles?.includes("seat") && !x.roles.includes("station")), seat = () => chairs()[0]!;
  /** An asset of the scene and another edition of its component. */
  const swap = (r: RoomRecord) => {
    for (const a of view(r).assets) { const was = release(a.release), other = catalog.releases.find((x) => x.asset === was.asset && x.version !== was.version); if (other) return { part: a.id, release: other.id }; }
    throw new Error("no component of the demo has a second edition");
  };
  const jointed = (r: RoomRecord) => { const a = view(r).assets.find((x) => release(x.release).joints.some((j) => j.type !== "ball" && !j.locked))!; return [a, release(a.release).joints.find((j) => j.type !== "ball" && !j.locked)!] as const; };
  const screen = (r: RoomRecord, part: string) => release(view(r).byId.get(part)!.release).members.find((m) => m.id.startsWith("S_"))!.id;
  const bare = (r: RoomRecord) => { const room = view(r).rooms[0]!; return room.walls.find((w) => w.length >= 3 && !room.openings.some((o) => o.wall.id === w.id))!.id; };
  return [
    ["parts.add", () => ({ release: seat().id, part: "c9", x: 2, y: 5 })],
    ["parts.move", () => ({ part: "c9", x: 2.5, y: 5.2, yaw: 30 })],
    ["pose.set", (r) => { const [a, j] = jointed(r); return { part: a.id, member: j.id, value: j.upper, allowAssumed: true }; }],
    ["pose.apply", (r) => { const [a, j] = jointed(r); return { part: a.id, values: { [j.id]: null }, allowAssumed: true }; }],
    ["workstation.add", () => ({ x: 6, y: 1.5, yaw: 180 })],
    ["person.add", () => ({ person: "p9", seat: "c9", label: "Pat" })],
    ["person.set", () => ({ person: "p9", stand: { x: 3, y: 3, heading: 90 } })],
    ["person.set", (r) => ({ person: view(r).people[0]!.id, label: "Renamed" })],
    ["person.set", (r) => ({ person: "p9", aims: { look: { part: "wall-display", member: screen(r, "wall-display") } } })],
    ["lighting.set", () => ({ ceiling: { on: false } })],
    ["lighting.set", () => ({ part: "display-a", lamps: { on: true, intensity: 0.5 } })],
    ["lighting.set", () => ({ screens: { intensity: 0.7 }, live: true })],
    ["content.show", () => ({ part: "wall-display", url: "https://example.org/a" })],
    ["simulation.start", () => ({ app: APP.id, item: "process-one" })],
    ["content.move", (r) => ({ from: { part: "wall-display", screen: screen(r, "wall-display") }, to: { part: "display-a", screen: screen(r, "display-a") } })],
    ["content.restart", () => ({ source: "process-one" })],
    ["simulation.stop", () => ({})],
    ["content.clear", () => ({ part: "display-a" })],
    ["content.set", () => ({ content: { sources: { page: { kind: "page", url: "https://example.org/b", label: "Page" } }, shows: {} } }), true],
    ["layer.set", () => ({ trays: { T9: { way: "tray", points: [[1, 1, 2.5], [4, 1, 2.5]], section: [0.2, 0.05], carries: ["data"] } } })],
    ["layer.connect", (r) => ({ from: view(r).assets.find((a) => a.parent === "workstation-1" && release(a.release).ports?.length)!.id })],
    ["design.set", () => ({ object: "room", to: "confirmed" })],
    ["design.set", (r) => ({ object: view(r).assets[0]!.id, to: "confirmed" })],
    ["room.set", () => ({ height: 3.1 })],
    ["room.set", () => ({ walls: { "*": { thickness: 0.25 } } })],
    ["room.add", (r) => ({ beyond: bare(r) })],
    ["room.set", (r) => ({ room: view(r).rooms[1]?.id ?? "room", label: "Store" })],
    ["parts.swap", swap],
    ["scene.reset", () => ({})],
    ["person.remove", () => ({ person: "p9" })],
    ["parts.remove", () => ({ part: "c9" })],
    ["parts.remove", () => ({ part: "display-a" })],
  ];
}
/** The prints of the script on the demo, of undo after undo back to where it began, and of the rig lab's script. */
function proof() {
  return steady(() => {
    const ctx = proofCtx(), demo: Print[] = [], undone: Print[] = [], lab: Print[] = [];
    let r = newRoom(ID, "Demo", catalog, "demo");
    for (const [id, args, versioned] of everyCommand()) { const [p, next] = stepOf(r, id, args(r), ctx, versioned ? r.told.version : undefined); demo.push(p); r = next; }
    // until undo refuses, or takes back nothing (a decision a later undo already took back: offered again and again, today)
    for (let n = 0; n < 100; n++) { const [p, next] = stepOf(r, "undo", {}, ctx); undone.push(p); if (p.refused || next === r) break; r = next; }
    let l = newRoom(ID, "Rig lab", catalog);
    for (const { id, args = {} } of (Bun.TOML.parse(readFileSync(join(import.meta.dir, "../scenes/rig-lab.toml"), "utf8")) as any).step) { const [p, next] = stepOf(l, id, nulls(args), ctx); lab.push(p); l = next; }
    return { demo, undone, lab };
  });
}

describe("every command gives the scene it gave before the change (plan 2, step 2)", () => {
  test("the demo edited by every command, undone back to the start, and the rig lab", () => {
    const got = proof();
    if (FULL) writeFileSync(FULL, JSON.stringify(full, null, 1) + "\n");
    expect(got.demo.filter((p) => p.refused)).toEqual([]);
    expect(got.undone.length).toBeGreaterThan(20);
    if (process.env.SYNERGON_WRITE_FIXTURE === "1") { writeFileSync(PROOF, JSON.stringify(got, null, 1) + "\n"); return; }
    const was = JSON.parse(readFileSync(PROOF, "utf8")) as typeof got;
    for (const k of ["demo", "undone", "lab"] as const) {
      got[k].forEach((p, n) => expect({ n, ...p }).toEqual({ n, ...was[k][n]! }));
      expect(got[k].length).toBe(was[k].length);
    }
  }, 120_000);
});
