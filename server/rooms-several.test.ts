// Several rooms in a scene (PLACE-2 step 6, work/team/rooms-design.md sections 1 to 5): a room added beyond a wall, sharing it
// with a door in it; a room that shares a wall keeps its size; the commands that change a room name it once there are
// several; ceiling lights and the raised floor are the first room's only; things stand in any room; clearance over every
// door; rooms and their problems in state and discover; the viewing check and the screening assessment take each seated
// person in the room their seat stands in; a store of part 1 opens unchanged, its walls keeping their ids.
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { loadRoomLibrary } from "./room-library.ts";
import { newRoom, parseRoom, recordOf, RoomError, roomCommand, storedRecord, type RoomRecord } from "./room-model.ts";
import { written } from "../shared/scene-form.ts";
import { hasRole } from "../shared/room.ts";
import { NEXT_DOOR_DEPTH, openingLabel } from "../shared/room-shape.ts";
import type { SceneDoc } from "../shared/scene.ts";
import { unwritten, viewOf } from "./test-stored.ts";
import { createViewingCheck } from "./assess.ts";
import { bindScene } from "../shared/assessment.ts";

type Library = Awaited<ReturnType<typeof loadRoomLibrary>>;
const root = mkdtempSync(join(tmpdir(), "rooms-several-"));
let library: Library;
beforeAll(async () => { library = await loadRoomLibrary(join(root, "build")); }, 120_000);
afterAll(() => rmSync(root, { recursive: true, force: true }));

const empty = () => newRoom("00000000-0000-4000-8000-0000000000e1", "T", library.catalog, "empty");
const run = (r: RoomRecord, id: string, args: object = {}) => { const out = roomCommand(r, library.catalog, { id, args }); return { record: out.record, result: out.result as any }; };
const refusal = (f: () => unknown) => { try { f(); } catch (e) { if (e instanceof RoomError) return e; throw e; } throw new Error("accepted"); };
const v = (r: RoomRecord) => viewOf(r, library.catalog);
const walls = (r: RoomRecord, k: number) => v(r).rooms[k]!.walls.map(w => w.id);
/** The empty room (8 × 6 m, its door on the south wall) with a room added beyond its east wall. */
const two = () => run(empty(), "room.add", { beyond: "wall-1" });

describe("room.add: a room beyond a wall, sharing it, with a door in it", () => {
  test("it stands beyond the east wall's outer face, as long as the wall and the rule's depth deep, as high as its neighbour", () => {
    const r0 = empty(), t = v(r0).rooms[0]!.walls[1]!.thickness, { record: r, result } = two();
    const [a, b] = v(r).rooms;
    expect(v(r).rooms.length).toBe(2);
    expect(b!.id).toBe("room-2");
    expect(b!.pose.pos[0]).toBeCloseTo(8 + t, 9); expect(b!.pose.pos[1]).toBe(0); expect(b!.pose.turn).toBe(0);
    expect([b!.room.width, b!.room.depth, b!.room.height]).toEqual([NEXT_DOOR_DEPTH, 6, a!.room.height]);
    expect(b!.room.wall_thickness).toBeCloseTo(t, 9);
    // its first, second and third walls are new; its fourth (the west) is the shared one
    expect(walls(r, 1)).toEqual(["wall-4", "wall-5", "wall-6", "wall-1"]);
    expect(walls(r, 0)).toEqual(["wall-0", "wall-1", "wall-2", "wall-3"]);
    expect(a!.shares).toEqual([{ wall: "wall-1", room: "room-2" }]); expect(b!.shares).toEqual([{ wall: "wall-1", room: "room" }]);
    expect(a!.own).toEqual(["wall-0", "wall-1", "wall-2", "wall-3"]); expect(b!.own).toEqual(["wall-4", "wall-5", "wall-6"]);
    // the door: in the shared wall, drawn by the first room, seen from behind by the second
    const door = a!.openings.find(o => o.id === result.door)!;
    expect(door.kind).toBe("door"); expect(door.wall.id).toBe("wall-1");
    const behind = b!.openings.find(o => o.id === result.door)!;
    expect(behind.wall.id).toBe("wall-1"); expect(behind.from).toBeCloseTo(6 - door.to, 9);
    // one name on both sides, numbered over the scene: the first room's door is Door 1, the one between them Door 2
    expect([openingLabel(door), openingLabel(behind), openingLabel(a!.openings.find(o => o.id === "door-1")!)]).toEqual(["Door 2", "Door 2", "Door 1"]);
    expect(v(r).problems).toEqual([]);
    expect(result.room).toMatchObject({ id: "room-2", label: "Room 2", width: NEXT_DOOR_DEPTH, depth: 6 });
  });
  test("a depth and a label; another room beyond the first room's north wall takes the next wall ids", () => {
    const { record: r } = two(), { record: r2, result } = run(r, "room.add", { beyond: "wall-2", depth: 3, label: "Office" });
    const c = v(r2).rooms[2]!;
    expect(c.label).toBe("Office"); expect(result.room.label).toBe("Office");
    expect(c.id).toBe("room-3"); expect([c.room.width, c.room.depth]).toEqual([8, 3]);
    // the north wall runs west: the new room's first (south) wall is the shared one
    expect(walls(r2, 2)).toEqual(["wall-2", "wall-7", "wall-8", "wall-9"]);
    expect(v(r2).problems).toEqual([]);
  });
  test("one undo takes the room and its door back", () => {
    const r0 = empty(), { record: r } = run(r0, "room.add", { beyond: "wall-1" }), back = run(r, "undo").record;
    expect(v(back).rooms.length).toBe(1);
    expect(back.arranged).toEqual(r0.arranged);
  });
  test("refused: a wall two rooms share, a wall the scene has not, too shallow, and a place another room's floor covers", () => {
    const { record: r } = two();
    expect(refusal(() => run(r, "room.add", { beyond: "wall-1" })).code).toBe("shared_wall");
    expect(refusal(() => run(r, "room.add", { beyond: "wall-99" })).code).toBe("unknown_wall");
    expect(refusal(() => run(r, "room.add", { beyond: "wall-0", depth: 0.05 })).code).toBe("invalid_args");
    // C beyond the first room's north wall, D beyond room-2's north wall; a room beyond C's east wall would lie on D
    const c = run(r, "room.add", { beyond: "wall-2" }).record, d = run(c, "room.add", { beyond: "wall-6" }).record;
    const east = v(d).rooms[2]!.walls.find(w => w.name === "east")!.id, e = refusal(() => run(d, "room.add", { beyond: east }));
    expect(e.code).toBe("overlap"); expect(e.message).toContain("room-4");
  });
});

describe("a room that shares a wall keeps its size", () => {
  test("its width, depth, height and outline are refused, naming the neighbour; its walls' thickness, its own doors and windows and its name are not", () => {
    const { record: r } = two();
    const e = refusal(() => run(r, "room.set", { room: "room", width: 9 }));
    expect(e.code).toBe("shared_wall"); expect(e.message).toContain("room-2"); expect(e.message).toContain("Room 2");
    expect(refusal(() => run(r, "room.set", { room: "room-2", height: 3 })).message).toContain("room (Room)");
    const thick = run(r, "room.set", { room: "room-2", walls: { "wall-5": { thickness: 0.2 } } }).record;
    expect(v(thick).rooms[1]!.walls.find(w => w.id === "wall-5")!.thickness).toBe(0.2);
    const win = run(r, "room.set", { room: "room-2", openings: { "window-9": { kind: "window", wall: "wall-5" } } }).record;
    expect(v(win).rooms[1]!.openings.find(o => o.id === "window-9")!.wall.id).toBe("wall-5");
    const named = run(r, "room.set", { room: "room-2", label: "Office" }).record;
    expect(v(named).rooms[1]!.label).toBe("Office");
    expect(v(run(named, "room.set", { room: "room-2", label: null }).record).rooms[1]!.label).toBeUndefined();
  });
  test("the shared wall keeps its thickness: refused by name from either side, and either room's all-walls thickness leaves it", () => {
    const { record: r } = two(), t = v(r).rooms[0]!.walls[1]!.thickness;
    for (const room of ["room", "room-2"]) {
      const e = refusal(() => run(r, "room.set", { room, walls: { "wall-1": { thickness: 0.3 } } }));
      expect(e.code).toBe("shared_wall"); expect(e.message).toContain("wall-1");
      const all = run(r, "room.set", { room, walls: { "*": { thickness: 0.3 } } }).record;
      expect(v(all).rooms.map(x => x.walls.find(w => w.id === "wall-1")!.thickness)).toEqual([t, t]);
      expect(v(all).problems).toEqual([]);
    }
  });
  test("the doors and windows of a shared wall are changed from the room that draws it", () => {
    const { record: r, result } = two();
    const e = refusal(() => run(r, "room.set", { room: "room-2", openings: { [result.door]: { width: 1 } } }));
    expect(e.code).toBe("shared_wall"); expect(e.message).toContain("room");
    expect(refusal(() => run(r, "room.set", { room: "room-2", openings: { "door-7": { kind: "door", wall: "wall-1" } } })).code).toBe("shared_wall");
    const wider = run(r, "room.set", { room: "room", openings: { [result.door]: { width: 1 } } }).record;
    expect(v(wider).rooms[1]!.openings.find(o => o.id === result.door)!.width).toBe(1);
  });
  test("the last door between them cannot go while it is the second room's only door", () => {
    const { record: r, result } = two();
    expect(refusal(() => run(r, "room.set", { room: "room", openings: { [result.door]: null } })).code).toBe("invalid_scene");
  });
});

describe("the room a command names", () => {
  test("with one room it may be left out or named; with several it is named, else refused with the rooms", () => {
    const r0 = empty();
    expect(v(run(r0, "room.set", { width: 9 }).record).rooms[0]!.room.width).toBe(9);
    expect(v(run(r0, "room.set", { room: "room", width: 9 }).record).rooms[0]!.room.width).toBe(9);
    const { record: r } = two(), e = refusal(() => run(r, "room.set", { walls: { "*": { thickness: 0.2 } } }));
    expect(e.code).toBe("invalid_args"); expect(e.message).toContain("room (Room), room-2 (Room 2)");
    expect(refusal(() => run(r, "room.set", { room: "room-9", walls: { "*": { thickness: 0.2 } } })).code).toBe("unknown_room");
    expect(refusal(() => run(r, "room.set", { room: "room-2", walls: { "wall-0": { thickness: 0.2 } } })).message).toContain("wall-4, wall-5, wall-6, wall-1");
  });
  test("the ceiling lights are the first room's only; screens and lamps are the scene's", () => {
    const { record: r } = two();
    expect(refusal(() => run(r, "lighting.set", { ceiling: { on: false } })).code).toBe("invalid_args");
    expect(refusal(() => run(r, "lighting.set", { room: "room-2", ceiling: { on: false } })).code).toBe("first_room_only");
    const lit = run(r, "lighting.set", { room: "room", ceiling: { on: false } }).record;
    expect(v(lit).lighting?.ceiling?.on).toBe(false);
    // stored on the first room alone: the second carries none, before and after
    expect([r, lit].map((x) => x.arranged.parts["room-2"]!.set?.ceiling)).toEqual([undefined, undefined]);
    expect(lit.arranged.parts.room!.set?.ceiling).toMatchObject({ on: false });
    expect(v(run(r, "lighting.set", { screens: { on: false } }).record).lighting?.screens?.on).toBe(false);
  });
  test("the raised floor is the first room's only; trays are the scene's", () => {
    const { record: r } = two();
    expect(refusal(() => run(r, "layer.set", { raised_floor: { void: 0.3 } })).code).toBe("invalid_args");
    expect(refusal(() => run(r, "layer.set", { room: "room-2", raised_floor: { void: 0.3 } })).code).toBe("first_room_only");
    expect(v(run(r, "layer.set", { room: "room", raised_floor: { void: 0.3 } }).record).rooms[0]!.room.raised_floor).toEqual({ void: 0.3 });
  });
});

const desk = () => library.catalog.releases.find(x => hasRole(x, "desk"))!;
describe("things in any room", () => {
  test("placed in the second room; wholly outside every room refused", () => {
    const { record: r } = two(), b = v(r).rooms[1]!, x = (b.floor.box[0] + b.floor.box[2]) / 2, y = (b.floor.box[1] + b.floor.box[3]) / 2;
    const placed = run(r, "parts.add", { part: "far", release: desk().id, x, y }).record;
    expect(v(placed).byId.get("far")!.x).toBeCloseTo(x, 9);
    const e = refusal(() => run(r, "parts.add", { part: "lost", release: desk().id, x: 40, y: 40 }));
    expect(e.code).toBe("outside_room"); expect(e.message).toContain("every room");
    const moved = refusal(() => run(placed, "parts.move", { part: "far", x: -40 }));
    expect(moved.code).toBe("outside_room");
  });
  test("clearance is measured to every room's doors, a door between two rooms once", () => {
    const { record: r, result } = two(), withDoor = run(r, "room.set", { room: "room-2", openings: { "door-9": { kind: "door", wall: "wall-5" } } }).record;
    const placed = run(withDoor, "parts.add", { part: "d", release: desk().id, x: 4, y: 3 }).record;
    const c = run(placed, "measure.clearance", { part: "d" }).result;
    expect(c.doors.map((d: { door: string }) => d.door).sort()).toEqual(["door-1", "door-9", result.door].sort());
    expect(c.doors.find((d: { door: string }) => d.door === "door-9")).toMatchObject({ room: "Room 2", name: "Door 3" });
  });
});

describe("each seated person is checked in the room their seat stands in", () => {
  const small = () => newRoom("00000000-0000-4000-8000-0000000000e3", "T", library.catalog, "small");
  /** The release of the small demo's freestanding display. */
  const display = () => v(small()).byId.get("display-a")!.release;
  /** The small demo with a room beyond its north wall, Station B (with its operator) moved into it, and a display there. */
  const split = () => {
    const r = run(small(), "room.add", { beyond: "wall-2", depth: 4 }).record, b = v(r).rooms[1]!.floor.box, x = (b[0] + b[2]) / 2;
    const moved = run(r, "parts.move", { part: "station-b", x, y: b[1] + 1.4, yaw: 90 }).record;
    return run(moved, "parts.add", { part: "display-n", release: display(), x, y: b[3] - 0.6, yaw: 270 }).record;
  };
  const check = (view: ReturnType<typeof v>) => createViewingCheck()(view, library.catalog, { id: "assessment.check", args: {} });
  const targets = (reply: ReturnType<typeof check>, seat: string) => [...new Set(reply.findings.filter(f => f.key.subject.eye === seat).map(f => f.key.subject.target.split("/")[0]!))].sort();
  test("the viewing check: a seat in the second room views its own screens and that room's display, never one beyond the wall", () => {
    const view = v(split()), reply = check(view);
    expect(targets(reply, "station-b")).toEqual(["display-n", "station-b"]);
    expect(targets(reply, "station-a")).toContain("wall-display");
    expect(targets(reply, "station-a")).not.toContain("display-n");
    expect(reply.notAssessed.filter(n => n.what.startsWith("Displays with no seated person"))).toEqual([]);
    // one room, as before rooms: Station B views the wall display too
    expect(targets(check(v(small())), "station-b")).toContain("wall-display");
    // nobody seated in the second room: its display is said, and checked from no seat beyond the wall
    const nobody = structuredClone(view); nobody.people = nobody.people.filter(p => p.seat !== "station-b");
    const alone = check(nobody), handle = Object.entries(alone.handles).find(([, of]) => of === "display-n")![0];
    expect(alone.findings.filter(f => f.key.subject.target.startsWith("display-n/"))).toEqual([]);
    expect(alone.notAssessed).toContainEqual({ what: "Displays with no seated person in their room: " + handle, why: "a placed display is viewed from the seats of the room it stands in" });
  }, 60_000);
  test("the screening assessment: a display is read from a person seated in its own room; every room's doors are bound", () => {
    const r = split(), wall = v(r).rooms[1]!.own[0]!, withDoor = run(r, "room.set", { room: "room-2", openings: { "door-9": { kind: "door", wall } } }).record;
    const bindings = bindScene(v(withDoor), library.catalog), eye = (id: string) => bindings.find(b => b.id === "reading/" + id)!.roles.eye;
    expect(eye("display-n")).toEqual({ part: "station-b", member: "eye" });
    expect(eye("display-a")).toEqual({ part: "station-a", member: "eye" });
    expect(bindings.filter(b => b.measure === "door-opening").map(b => b.id)).toContain("door/door-9");
    // one room: the doors as before
    const one = v(small());
    expect(bindScene(one, library.catalog).filter(b => b.measure === "door-opening").map(b => b.id)).toEqual(one.openings.filter(o => o.kind === "door").map(o => "door/" + o.id));
  });
});

describe("rooms and their problems in state and discover", () => {
  test("each room with its place, size, box and walls, the shared one naming the other room; no problems", () => {
    const { record: r } = two(), s = run(r, "state").result, d = run(r, "discover").result;
    expect(s.rooms.map((x: { id: string }) => x.id)).toEqual(["room", "room-2"]);
    expect(s.rooms[1].walls.find((w: { id: string }) => w.id === "wall-1")).toMatchObject({ side: "west", shared: "room" });
    expect(s.rooms[0].walls.find((w: { id: string }) => w.id === "wall-1")).toMatchObject({ side: "east", shared: "room-2" });
    expect(s.problems).toEqual([]);
    expect(d.rooms).toEqual(s.rooms); expect(d.problems).toEqual([]);
  });
  test("a shared wall whose two sides do not meet is a problem, and the scene still opens", () => {
    const { record: r } = two(), doc = structuredClone(unwritten(r)) as SceneDoc & { parts: Record<string, any> };
    doc.parts["room-2"].at.pos = [9.5, 0, 0];
    const s = run(recordOf(written(doc), []), "state").result;
    expect(s.problems.length).toBe(1); expect(s.problems[0]).toContain("wall-1");
  });
});

describe("a scene without a room", () => {
  test("is read and drawn; nothing is placed in it, and no room is changed or added", () => {
    const doc = structuredClone(unwritten(empty())) as SceneDoc & { parts: Record<string, unknown> };
    delete doc.parts.room;
    const r = parseRoom(storedRecord(recordOf(written(doc), [])).text);
    expect(v(r).rooms).toEqual([]); expect(v(r).room).toBeUndefined();
    expect(run(r, "state").result.rooms).toEqual([]);
    expect(refusal(() => run(r, "parts.add", { release: desk().id })).message).toContain("no room");
    expect(refusal(() => run(r, "parts.add", { release: desk().id, x: 1, y: 1 })).code).toBe("outside_room");
    expect(refusal(() => run(r, "room.set", { width: 9 })).code).toBe("no_room");
    expect(refusal(() => run(r, "room.add", { beyond: "wall-0" })).code).toBe("no_room");
  });
});

describe("a store of part 1 opens unchanged", () => {
  test("the demo as part 1's converter wrote it: its walls keep their ids, it is written back the same; only new walls get ids of their own", () => {
    // server/fixtures/scene-part1-demo.json: the demo's scene file as release e9b5b0b (part 1) wrote it when it made its
    // store from the one before; the store reads its record so
    const file = JSON.parse(readFileSync(join(import.meta.dir, "fixtures", "scene-part1-demo.json"), "utf8"));
    const r = parseRoom(JSON.stringify(file.record)), n = v(r).rooms[0]!.walls.length;
    expect([n, v(r).rooms.length]).toEqual([8, 1]);
    // written back the same, but for the copy of its name part 1 kept in told: it goes (the name is arranged.id)
    const { scene: copy, ...told } = file.record.told;
    expect(copy).toBe(file.record.arranged.id);
    expect(JSON.parse(storedRecord(r).text)).toEqual({ ...file.record, told });
    // a copy that names another scene is refused, with why
    expect(() => parseRoom(JSON.stringify({ ...file.record, told: { ...file.record.told, scene: "another" } }))).toThrow(/names itself "another" in told.scene/);
    const ids = Array.from({ length: n }, (_, k) => "wall-" + k);
    expect(walls(r, 0)).toEqual(ids);
    expect(((r.arranged.parts.room!.set as any).walls as { to: string }[]).map(w => w.to)).toEqual(ids);
    // a change of a wall keeps every name
    const thick = run(r, "room.set", { walls: { "wall-0": { thickness: 0.3 } } }).record;
    expect(walls(thick, 0)).toEqual(ids);
    expect(Object.entries(thick.arranged.parts).filter(([, t]) => t.is === "wall").map(([k]) => k).sort()).toEqual([...ids].sort());
    // a room added beside it: its walls are new, the first room's stay
    const first = v(r).rooms[0]!, outer = first.floor.walls.find(w => w.length >= 3 && !first.openings.some(o => o.wall.id === w.id))!.id;
    const added = run(r, "room.add", { beyond: outer }).record;
    expect(walls(added, 0)).toEqual(ids);
    expect(walls(added, 1).filter(w => w !== outer)).toEqual(["wall-" + n, "wall-" + (n + 1), "wall-" + (n + 2)]);
  });
  test("an outline with another corner keeps the walls it had and names the new one", () => {
    const r = empty(), out = run(r, "room.set", { outline: [[0, 0], [8, 0], [8, 6], [4, 7], [0, 6]], openings: { "door-1": { wall: "wall-0" }, "window-1": { wall: "wall-2", offset: 1 } } }).record;
    expect(walls(out, 0)).toEqual(["wall-0", "wall-1", "wall-2", "wall-3", "wall-4"]);
  });
});
