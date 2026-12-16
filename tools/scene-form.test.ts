// The proof of the one form of a scene for Synergon: its rooms go into it without faults and come out the same.
import { beforeAll, describe, expect, test } from "bun:test";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { loadRoomLibrary } from "../server/room-library.ts";
import { newRoom, roomCommand, type RoomRecord } from "../server/room-model.ts";
import { apply, difference, edits, faults, things, today, type Answers, type Scene } from "../shared/components/src/index.ts";
import type { RoomCatalog } from "../shared/room.ts";
import type { SceneDoc } from "../shared/scene.ts";
import { formProblems } from "../shared/scene-rules.ts";
import { view } from "../shared/scene-view.ts";
import { inPlaces, viewScene, withRoom } from "../shared/scene-reader.ts";
import { resizeRoom, type RoomPatch } from "../shared/room-shape.ts";
import { answers } from "../server/scene-answers.ts";
import { uses } from "../server/scene-edit.ts";
import { DRAWN, toDoc, toScene } from "../shared/scene-form.ts";

const ID = "00000000-0000-4000-8000-0000000000f0";
let catalog: RoomCatalog;
let app: Answers;
beforeAll(async () => { catalog = (await loadRoomLibrary(join(mkdtempSync(join(tmpdir(), "scene-form-")), "build"))).catalog; app = answers(catalog); }, 300_000);

/** TOML has no null; the script writes the word, as `bun run rig script` reads it. */
const nulls = (x: any): any => x === "null" ? null : Array.isArray(x) ? x.map(nulls) : x && typeof x === "object" ? Object.fromEntries(Object.entries(x).map(([k, v]) => [k, nulls(v)])) : x;
/** The photographed lab, built step by step from its script as the owner's own scene is. */
function rigLab(step: (before: SceneDoc, after: SceneDoc, id: string) => void = () => {}): RoomRecord {
  let record = newRoom(ID, "Rig lab", catalog);
  for (const { id, args = {} } of (Bun.TOML.parse(readFileSync(join(import.meta.dir, "../scenes/rig-lab.toml"), "utf8")) as any).step) { const before = record; record = roomCommand(record, catalog, { id, args: nulls(args) }).record; step(before.doc, record.doc, id); }
  return record;
}
const check = (doc: SceneDoc) => {
  const { scene, beside } = toScene(doc), written = JSON.parse(JSON.stringify(scene)) as Scene;
  expect(faults(written, app)).toEqual([]);
  expect(today(written, app)).toEqual({ scene: written, renamed: [], limited: [], lost: [] });
  const back = toDoc(written, beside);
  expect(back).toEqual(JSON.parse(JSON.stringify(doc)));
  expect(formProblems(back)).toEqual([]);
  // Every reader gets the view it has today; only the tree it walks is the new form's.
  const builds = (e: string) => e + "#build", plain = ({ tree: _, rooms: ___, problems: ____, ...v }: Record<string, unknown>) => v;
  expect(plain({ ...viewScene(written, beside, builds) })).toEqual(plain({ ...view(doc, builds) }));
  // The order of the parts is told too: the first seat is the first one added.
  expect(Object.keys(back.parts)).toEqual(Object.keys(doc.parts));
  return written;
};

describe("Synergon's rooms as scenes", () => {
  for (const template of ["empty", "small", "demo"] as const) test("the template " + template, () => { check(newRoom(ID, "Room", catalog, template).doc); });
  test("the rig lab, where one desk of three has a dark top", () => {
    const s = check(rigLab().doc), desks = [...things(s).parts.values()].filter((p) => p.is === "sit-stand-desk").map((p) => (p.part as any).set?.edition);
    expect(Object.keys(s.parts).length).toBeGreaterThan(10); expect(desks).toEqual([undefined, "2", undefined]);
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
    const doc = structuredClone(newRoom(ID, "Room", catalog, "small").doc) as SceneDoc & Record<string, any>, part = Object.keys(doc.parts).find((k) => "is" in doc.parts[k]!)!;
    const [one, two] = catalog.releases.find((r) => r.id === view(doc, (e) => catalog.editions.current(e)?.build).byId.get(part)!.release)!.members.filter((m) => m.id.startsWith("S_")).map((m) => m.id);
    doc.content = { sources: { plant: { kind: "app", app: "leitbild", item: "blackout", label: "Blackout", run: { key: "abcdefghij" } }, news: { kind: "page", url: "https://example.org/", label: "Page" } }, shows: { [part]: { [one!]: { source: "plant", view: "alarms" }, [two!]: { source: "news" } } } };
    doc.lighting = { ceiling: { on: true, countX: 2, countY: 2, height: null, intensity: 1, spread: 0.5, cct: 4000, colour: null }, screens: { on: true, intensity: 1 }, lamps: { on: false, intensity: 1, colour: null }, parts: { [part]: { on: true } } };
    doc.design = { [part]: { state: "confirmed" } };
    const s = check(doc);
    expect(s.parts["shown.plant"]).toEqual({ is: "another-scene", label: "Blackout", set: { app: "leitbild", item: "blackout" } });
    expect(s.parts[part]!.set!.shows).toEqual({ [one!]: { to: "shown.plant", view: "alarms" }, [two!]: { to: "shown.news" } });
    expect(s.conditions).toEqual({ light: { screens: { on: true, intensity: 1 }, lamps: { on: false, intensity: 1, colour: null } } });
  });

  test("two of them side by side are one scene, a floor, and share a wall", () => {
    const first = newRoom(ID, "A", catalog, "small").doc, a = toScene(first).scene, b = toScene(newRoom(ID, "B", catalog, "small").doc).scene;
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
    const doc = newRoom(ID, "Room", catalog, "small").doc, { scene } = toScene(doc), codes = (x: object) => faults({ ...scene, ...x }, app).map((f) => f.code);
    const p = [...things(scene).parts.values()].find((p) => !(DRAWN as readonly string[]).includes(p.is!) && Object.values(app.settings!(p.is!)!).some((o) => o.allowed))!, [joint, { allowed }] = Object.entries(app.settings!(p.is!)!).find(([, o]) => o.allowed)!;
    const extra = (set: object, is = p.is) => codes({ parts: { ...scene.parts, extra: { is, set } } });
    expect(extra({ [joint]: allowed![1] })).toEqual([]); expect(extra({ [joint]: allowed![1] + 1 })).toEqual(["not-allowed"]); expect(extra({ wings: 2 })).toEqual(["not-offered"]); expect(extra({ edition: "99" })).toEqual(["not-allowed"]);
    expect(extra({}, "flying-carpet")).toContain("no-such-component"); expect(codes({ conditions: { tide: 1 } })).toEqual(["bad-condition"]);
    expect(codes({ connections: { c: { a: { part: p.id, port: "cellar" }, b: { part: p.id, port: "attic" } } } })).toContain("no-port");
  });

  test("everything in the rig lab is a component: one with a model, or one Synergon draws", () => {
    const drawn = new Set<string>(DRAWN), doc = rigLab().doc, built = new Set(uses(doc).map((e) => e.replace(/@[0-9]+$/, "")));
    for (const p of things(toScene(doc).scene).parts.values()) expect(drawn.has(p.is!) || built.has(p.is!)).toBe(true);
  });

  test("a room's change previewed on the scene, as the page does it, is the change room.set makes", () => {
    for (const template of ["small", "demo"] as const) {
      const record = newRoom(ID, "Room", catalog, template), { scene, beside } = toScene(record.doc), seen = (s: Scene) => { const { tree: _, ...v } = viewScene(s, beside, () => undefined); return v; };
      const before = seen(scene), door = before.openings.find((o) => o.kind === "door")!, wall = before.walls[1]!.id;
      for (const patch of [{ width: before.room!.width + 1 }, { depth: before.room!.depth + 0.5 }, { height: 3.1 }, { walls: { "*": { thickness: 0.3 } } }, { walls: { [wall]: { thickness: 0.25 } } }, { openings: { [door.id]: { offset: door.from + 0.2 } } }] as RoomPatch[]) {
        const r = resizeRoom(before.room!, patch), made = roomCommand(record, catalog, { id: "room.set", args: patch }).record.doc;
        if (!("room" in r)) throw new Error(template + ": " + r.problem);
        expect([template, patch, seen(withRoom(scene, before.rooms[0]!.id, r.room))]).toEqual([template, patch, seen(toScene(made).scene)]);
        expect(seen(withRoom(scene, "room", r.room)).room).not.toEqual(before.room);
      }
    }
  });

  test("so is a change of a second room, previewed on the picked room (its walls by name, the shared one's door from behind)", () => {
    const added = roomCommand(newRoom(ID, "Room", catalog, "empty"), catalog, { id: "room.add", args: { beyond: "wall-1" } }).record;
    const { scene, beside } = toScene(added.doc), seen = (s: Scene) => { const { tree: _, ...v } = viewScene(s, beside, () => undefined); return v; };
    const b = seen(scene).rooms[1]!, own = b.own[1]!;
    for (const patch of [{ walls: { "*": { thickness: 0.3 } } }, { walls: { [own]: { thickness: 0.25 } } }, { openings: { "window-7": { kind: "window", wall: own } } }] as RoomPatch[]) {
      const placed = inPlaces(b, patch);
      if ("problem" in placed) throw new Error(placed.problem);
      const r = resizeRoom(b.room, placed.patch), made = roomCommand(added, catalog, { id: "room.set", args: { room: b.id, ...patch } }).record.doc;
      if (!("room" in r)) throw new Error(r.problem);
      expect([patch, seen(withRoom(scene, b.id, r.room))]).toEqual([patch, seen(toScene(made).scene)]);
    }
  });
});
