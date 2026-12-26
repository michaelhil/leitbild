import { testEditions } from "./test-editions.ts";
import { afterEach, describe, expect, setSystemTime, test } from "bun:test";
import { mkdtempSync, readdirSync, readFileSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { NO_EDITIONS, type RoomCatalog, type RoomRelease } from "../shared/room.ts";
import { createRoomApi } from "./room-api.ts";
import { draftView, emptyRoom, ROOM_HISTORY } from "./room-model.ts";
import { sessionOf } from "./scene-requests.ts";
import type { Written } from "../shared/scene-reader.ts";
import { unpack, written, type SceneDoc } from "./test-stored.ts";

const station: RoomRelease = {
  id: "desk@1#aaa", label: "Fixture station", asset: "desk", version: "1", digest: "aaa",
  modelUrl: "/a", manifestUrl: "/b", anchor: [0, 0, -0.2], kind: "station", roles: ["station"], seat: true, people: true,
  members: [{ id: "D_monitor", label: "Monitor centre" }, { id: "J_slide", label: "Seat slide" }],
  joints: [{ id: "J_slide", label: "Seat slide", type: "prismatic", lower: 0, upper: 1, neutral: 0 }, { id: "J_length", label: "Length", type: "prismatic", lower: 0, upper: 1, neutral: 0, setting: { step: .1 } }],
  footprint: { min: [-.5, -.25], max: [.5, .25] },
};
const display: RoomRelease = { ...station, id: "display@1#bbb", label: "Display", version: "1", digest: "bbb", kind: "display", asset: "display",
  roles: ["display", "freestanding"], variant: "freestanding", seat: false, people: false, joints: [], members: [{ id: "screen", label: "Monitor centre" }] };
const wide = { ...display, id: "display@2#ccc", version: "2", digest: "ccc", footprint: { min: [-.8, -.25], max: [.8, .25] } } satisfies RoomRelease;
// the demo's people look and point at the wall display's S_screen (room-model.ts controlRoomPeople)
const wall: RoomRelease = { ...display, id: "wall-display@1#ddd", asset: "wall-display", roles: ["display", "wall-mounted"], variant: "wall", members: [{ id: "S_screen", label: "Screen" }] };
const conveyor: RoomRelease = { ...display, id: "belt-conveyor@1#eee", asset: "belt-conveyor", digest: "eee", kind: "equipment", roles: ["equipment"], variant: undefined, footprint: { min: [0, -1], max: [30, 1] },
  joints: [{ id: "J_length", label: "Length", type: "prismatic", lower: 6, upper: 60, neutral: 30, setting: { step: 1 } }, { id: "J_slope", label: "Slope", type: "revolute", lower: 0, upper: .35, neutral: .26, setting: { step: 1 } },
    { id: "J_belt_width", label: "Belt", type: "prismatic", lower: .5, upper: 1.2, neutral: .8, locked: true, setting: { step: .1 } }, { id: "J_cover", label: "Cover", type: "prismatic", lower: 0, upper: 1, neutral: 1, setting: { choices: [["Open", 0], ["Covered", 1]] } }] };
const catalog: RoomCatalog = { editions: NO_EDITIONS,
  releases: [station, display, wide, wall, conveyor],
  point: i => [1, 2, .6 + Number(i.pose.J_slide ?? 0)], eye: () => [0, 0, 1.6],
  defaultPerson: () => ({ sex: "male", tone: "medium", glasses: false, headset: false, preset: null, body: {}, posture: "operating" }),
};
catalog.editions = testEditions(catalog);   // one release per build: what each component offers
/** The view of a scene as this installation reads it (its assets and people in room coordinates). */
const viewOf = (doc: SceneDoc) => draftView(written(doc), catalog);
const dirs: string[] = [], servers: ReturnType<typeof createRoomApi>[] = [];
function setup() {
  const dir = mkdtempSync(join(tmpdir(), "synergon-room-test-")); dirs.push(dir);
  let api = createRoomApi({ dataDir: dir, catalog }); servers.push(api);
  const get = (url: string) => api.fetch(new Request("http://localhost/api/" + url));
  const post = (url: string, data: unknown) => api.fetch(new Request("http://localhost/api/" + url, { method: "POST",
    headers: { "Content-Type": "application/json", "X-Synergon": "1" }, body: JSON.stringify(data) }));
  /** A session of a new scene first sent as the empty room: every command changes it without a token. */
  const create = async () => {
    const id = await sessionOf(req => api.fetch(req), emptyRoom("unsent", "Scene 1"));
    const path = "scenes/" + id;
    const state = async () => unpack(await (await get(path)).json() as Written);
    return {
      id, path, state, view: async () => viewOf(await state()),
      command: async (id: string, args = {}, expectedVersion?: number) =>
        (await post(path + "/command", { id, args, expectedVersion })).json() as Promise<any>,
      mcp: async (method: string, params = {}) => (await post(path + "/mcp", { jsonrpc: "2.0", method, params, id: 1 })).json() as Promise<any>,
    };
  };
  return { get, post, create, dir, restart() {
    api.close(); servers.splice(servers.indexOf(api), 1); api = createRoomApi({ dataDir: dir, catalog }); servers.push(api);
  } };
}
afterEach(() => {
  for (const api of servers.splice(0)) api.close();
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

describe("room scenes", () => {
  test("first-run example, empty creation, exact pins, ordinary names and part-qualified discovery", async () => {
    const app = setup(), ws = await app.create();
    const { examples } = await (await app.get("health")).json() as any;
    const example = await (await app.get("scenes/" + examples)).json() as Written;
    expect(example.arranged.label).toBe("Control room");
    const demo = viewOf(unpack(example));
    const meta = await (await app.get(ws.path + "/meta")).json() as any;
    expect([meta.id, meta.name, meta.version, typeof meta.from.scene]).toEqual([ws.id, "Scene 1", 0, "string"]);
    expect(demo.assets.map(i => i.release)).toEqual([station.id, station.id, display.id, wall.id]);
    expect(demo.people[0]?.seat).toBe("station-a");
    expect((await ws.view()).assets).toEqual([]);
    // an edition this installation has none of; the first edition is unsaid, so "@1" is no release id either
    for (const release of [station.asset + "@9", station.asset + "@1"]) expect((await ws.command("parts.add", { release })).error.code).toBe("missing_release");
    expect((await ws.command("parts.add", { part: "left", release: station.id, pose: { J_missing: .3 } })).error.code).toBe("unknown_member");
    for (const part of ["left", "right"]) expect((await ws.command("parts.add", { part, release: station.id })).ok).toBe(true);
    const ambiguous = await ws.command("parts.move", { part: "station", x: 99 });
    expect(ambiguous.error.candidates.map((i: any) => i.id)).toEqual(["left", "right"]);
    const found = await ws.command("discover", { query: "monitor" });
    expect(found.result.parts.map((i: any) => i.members.map((m: any) => [m.part, m.id])))
      .toEqual([[["left", "D_monitor"]], [["right", "D_monitor"]]]);
    expect((await ws.command("parts.swap", { part: "left", release: "not-installed" })).version).toBe(2);
  });

  test("two conveyors in one scene keep their own sizes, and the outline of each follows", async () => {
    const app = setup(), ws = await app.create(), corners = async (part: string) => { const xs = (await ws.command("discover", { part })).result.parts[0].footprintRoom.map((p: number[]) => p[0]); return Math.max(...xs) - Math.min(...xs); };
    expect((await ws.command("room.set", { width: 80, depth: 20, height: 12 })).ok).toBe(true);
    for (const [part, y] of [["long", 5], ["short", 12]]) expect((await ws.command("parts.add", { part, release: conveyor.id, x: 5, y })).ok).toBe(true);
    expect(await corners("long")).toBeWithin(29.5, 31);
    expect((await ws.command("pose.set", { part: "long", member: "J_length", value: 60 })).ok).toBe(true);
    expect((await ws.command("pose.apply", { part: "short", values: { J_length: 6, J_slope: .2, J_cover: 0 } })).ok).toBe(true);
    expect((await ws.command("pose.set", { part: "short", member: "J_cover", value: .5 })).error.message).toContain("0 (Open), 1 (Covered)");
    expect((await ws.command("pose.set", { part: "short", member: "J_length", value: 61 })).error.message).toContain("beyond its travel");
    app.restart(); const { assets } = await ws.view();
    expect(assets.map(i => i.pose)).toEqual([{ J_length: 60 }, { J_length: 6, J_slope: .2, J_cover: 0 }]);
    expect(await corners("long")).toBeWithin(59, 60); expect(await corners("short")).toBeWithin(7, 7.6);      // the long one is 60 m along its slope of 15°
    // 20 m to the west of the room the end of the long one is still in it, that of the short one is not
    expect((await ws.command("parts.move", { part: "short", x: -20 })).error.code).toBe("outside_room"); expect((await ws.command("parts.move", { part: "long", x: -20 })).ok).toBe(true);
    // a new one is placed by the size it is given, and none is made so short that nothing of it is in the room any more
    expect((await ws.command("parts.add", { part: "new", release: conveyor.id, x: -20, y: 16, pose: { J_length: 6 } })).error.code).toBe("outside_room"); expect((await ws.command("pose.set", { part: "long", member: "J_length", value: 6 })).error.code).toBe("outside_room");
    const { objects } = (await ws.command("design.list", { part: "short" })).result; expect(objects[0].decisions.filter((d: any) => d.id.startsWith("set-")).map((d: any) => [d.label, d.value])).toEqual([["Length", "6.00 m"], ["Slope", "11°"], ["Cover", "Open"]]);
    expect((await ws.command("undo", {})).ok).toBe(true);
    const small = await app.create(); await small.command("room.set", { width: 12, depth: 8 }); expect((await small.command("parts.add", { release: conveyor.id })).error.code).toBe("no_free_place"); expect((await small.command("parts.add", { release: conveyor.id, pose: { J_length: 6, J_slope: 0 } })).error).toBeUndefined();
  });

  test("independent edits commute, no-op/refused edits are atomic and restart retains scoped undo", async () => {
    const app = setup(), ws = await app.create();
    await ws.command("parts.add", { part: "left", release: station.id, x: 0, y: 0, pose: { J_slide: .15 } });
    await ws.command("parts.add", { part: "right", release: station.id, x: 0, y: 0, label: "Right desk" });
    const replies = await Promise.all([
      ws.command("parts.move", { part: "left", x: 1 }, 2),
      ws.command("parts.move", { part: "right", y: 2 }, 2),
    ]);
    expect(replies.every(r => r.ok)).toBe(true);
    expect((await ws.command("parts.move", { part: "left", y: 1 }, 2)).error.code).toBe("stale");
    expect((await ws.command("parts.swap", { part: "left", release: display.id })).error.message).toContain("J_slide");
    expect((await ws.command("parts.move", { part: "right", y: 2 })).recorded).toBeNull();
    expect((await ws.command("room.set", { width: .5 })).error.code).toBe("invalid_args");
    expect((await ws.state()).version).toBe(4);
    app.restart();
    expect((await ws.command("undo", { version: replies[0].recorded })).ok).toBe(true);
    let state = await ws.view();
    expect(state.assets.map(i => [i.x, i.y])).toEqual([[0,0],[0,2]]);
    expect(state.assets[0].pose.J_slide).toBe(.15);
    expect((await ws.command("undo", { version: replies[0].recorded })).ok).toBe(false);
    await ws.command("pose.set", { part: "left", member: "J_slide", value: null });
    const swapped = await ws.command("parts.swap", { part: "left", release: wide.id });
    expect(swapped.result.part.id).toBe("left");
    expect(swapped.result.part.release).toBe(wide.id);
    const old = await ws.command("undo", { version: 1 });
    expect(old.error.code).toBe("undo_unavailable");
    await ws.command("undo", { version: swapped.recorded });
    state = await ws.view(); expect(state.assets[0].release).toBe(station.id);
  });

  test("known independent coordinates, seated eye and aim reference integrity", async () => {
    const ws = await setup().create();
    await ws.command("parts.add", { part: "a", release: station.id, x: 0, y: 0, yaw: 90 });
    await ws.command("parts.add", { part: "b", release: display.id, x: 3, y: 4 });
    const floor = { part: "a", member: "floor" }, screen = { part: "a", member: "D_monitor" };
    expect((await ws.command("measure.distance", { from: floor, to: { part: "b", member: "floor" } })).result.metres).toBe(5);
    const pt = (await ws.command("measure.distance", { from: floor, to: screen })).result.to.point;
    expect(pt[0]).toBeCloseTo(-2); expect(pt[1]).toBeCloseTo(1); expect(pt[2]).toBeCloseTo(.6);
    expect((await ws.command("person.measure", { to: screen })).error.code).toBe("no_person");
    expect((await ws.command("person.add", { person: "p", seat: "b" })).error.code).toBe("incompatible");
    await ws.command("person.add", { person: "p", seat: "a", aims: { look: "D_monitor", left_hand: { mode: "touch", target: "D_monitor" } } });
    const at = (await ws.command("person.measure", { to: screen })).result.metres;
    expect(at).toBeCloseTo(Math.sqrt(6));
    await ws.command("parts.move", { part: "a", x: 7, y: 2, yaw: -155 });
    expect((await ws.command("person.measure", { to: screen })).result.metres).toBeCloseTo(at, 9);
    // a seat goes with the person in it, named in the reply; one undo brings both back
    const removal = await ws.command("parts.remove", { part: "a" });
    expect(removal.result.people).toMatchObject([{ id: "p" }]);
    expect((await ws.view()).people).toEqual([]);
    await ws.command("undo", { version: removal.recorded });
    const before = await ws.state();
    expect(viewOf(before).people.map(p => p.seat)).toEqual(["a"]);
    expect((await ws.command("parts.swap", { part: "a", release: display.id })).error.message).toContain("occupied seat");
    expect((await ws.command("person.set", { person: "p", aims: { look: "unknown" } })).ok).toBe(false);
    expect(await ws.state()).toEqual(before);
    await ws.command("person.set", { person: "p", aims: { look: null } });
    expect((await ws.view()).people[0]?.state.aims).toEqual({ left_hand: { mode: "touch", target: "D_monitor" } });
  });

  test("deterministic retained-history boundary and stale guard after trimming", async () => {
    const ws = await setup().create();
    await ws.command("parts.add", { part: "a", release: station.id });
    for (let i = 1; i <= ROOM_HISTORY + 2; ++i) await ws.command("parts.move", { part: "a", x: 1 + i / 100 });
    expect((await ws.command("undo", { version: 1 })).error.code).toBe("undo_unavailable");
    expect((await ws.command("room.set", { height: 5 }, 0)).error.code).toBe("stale");
    const height = await ws.command("room.set", { height: 5 }, ROOM_HISTORY);
    expect(height.ok).toBe(true);
  });

  test("component edits, resets and undo stay scoped across reloads", async () => {
    const app=setup(), ws=await app.create();
    for (const part of ["left","right"]) await ws.command("parts.add",{part,release:station.id});
    const first=await ws.command("pose.apply",{part:"left",values:{J_slide:0.2}});
    const second=await ws.command("pose.apply",{part:"right",values:{J_slide:0.7}});
    expect(second.version).toBe(first.version+1);
    const rejected=await ws.command("pose.apply",{part:"left",values:{J_slide:0.8,missing:0}});
    expect(rejected.ok).toBe(false);
    const reset=await ws.command("scene.reset",{});
    app.restart();
    expect((await ws.view()).assets.map(i=>i.pose)).toEqual([{},{}]);
    // the reset's history key is "poses" (DESIGN-v6 §10), as before step 5, and it survives a restart
    expect((await ws.command("history.list")).result.entries[0]).toMatchObject({command:"scene.reset",key:"poses"});
    expect((await ws.command("undo",{version:reset.recorded})).ok).toBe(true);
    app.restart();
    expect((await ws.command("history.list")).result.entries[0]).toMatchObject({command:"undo",key:"poses",undoes:reset.recorded});
    expect((await ws.view()).assets.map(i=>i.pose)).toEqual([{J_slide:0.2},{J_slide:0.7}]);
    const single=await ws.command("scene.reset",{part:"left"});
    expect((await ws.command("history.list")).result.entries[0]).toMatchObject({command:"scene.reset",key:"poses"});
    app.restart();
    await ws.command("pose.set",{part:"right",member:"J_slide",value:0.5});
    expect((await ws.command("undo",{version:single.recorded})).ok).toBe(true);
    expect((await ws.view()).assets.map(i=>i.pose)).toEqual([{J_slide:0.2},{J_slide:0.5}]);
  });

  test("SSE snapshots on subscribe/reconnect and an agent can undo a browser edit", async () => {
    const app = setup(), ws = await app.create();
    await ws.command("parts.add", { part: "display", release: display.id, x: 0, y: 0 });
    const reader = (await app.get(ws.path + "/live")).body!.getReader();
    const scene = async (r: typeof reader) => {
      const text = new TextDecoder().decode((await r.read()).value);
      expect(text).toContain("event: snapshot");
      return JSON.parse(text.split("event: snapshot")[1].split("data: ")[1]) as Written & { undoable: boolean };   // a first chunk also carries the viewer token
    };
    expect((await scene(reader)).told.version).toBe(1);
    expect((await (await app.get(ws.path+"/meta")).json() as any).liveConnections).toBe(1);
    expect((await ws.command("discover")).result.liveConnections).toBe(1);
    const init = await ws.mcp("initialize", { protocolVersion: "2025-06-18" });
    expect(init.result.protocolVersion).toBe("2025-06-18");
    const list = (await ws.mcp("tools/list")).result.tools;
    expect(list.find((s: any) => s.name === "parts_move").inputSchema.properties.expectedVersion).toBeDefined();
    const move = await ws.command("parts.move", { part: "display", x: 1.5 });
    expect(viewOf(unpack(await scene(reader))).assets[0].x).toBe(1.5);
    const result = await ws.mcp("tools/call", { name: "undo", arguments: { version: move.recorded, expectedVersion: move.version } });
    expect(result.result.structuredContent.ok).toBe(true);
    expect(viewOf(unpack(await scene(reader))).assets[0].x).toBe(0);
    await reader.cancel();
    expect((await ws.command("discover")).result.liveConnections).toBe(0);
    const again = (await app.get(ws.path + "/live")).body!.getReader();
    // one shape everywhere: GET state, every snapshot and the state command carry the scene as stored, arranged and told
    const raw = await (await app.get(ws.path)).json() as Written;
    expect(await scene(again)).toEqual({ ...raw, undoable: true });   // the scene, and whether Undo has something to take back
    expect([Object.keys(raw), Object.keys((await ws.command("state")).result)]).toEqual([["arranged", "told"], ["arranged", "told", "rooms", "problems", "placed", "undoable"]]);
    await again.cancel();
  });

  test("failed dependencies during undo and concurrent same-part writes leave a consistent revision", async () => {
    const ws = await setup().create();
    const added = await ws.command("parts.add", { part: "desk", release: station.id });
    await ws.command("person.add", { person: "p", seat: "desk", aims: { look: "D_monitor" } });
    const occupied = await ws.command("undo", { version: added.recorded });
    expect(occupied.error.code).toBe("undo_unavailable");
    expect(occupied.version).toBe(2);
    const unseat = await ws.command("person.remove", { person: "p" });
    await ws.command("parts.remove", { part: "desk" });
    expect((await ws.command("undo", { version: unseat.recorded })).ok).toBe(false);
    expect((await ws.view()).people).toEqual([]);
    await ws.command("undo", { version: 4 });
    const changes = await Promise.all([1, 2].map(x => ws.command("parts.move", { part: "desk", x }, 5)));
    expect(changes.map(r => r.ok).sort()).toEqual([false, true]);
    expect((await ws.state()).version).toBe(6);
  });

  test("a scene reopened by a library without one of its components opens without it, says so, and everything else in it can be changed", async () => {
    const app = setup(), ws = await app.create();
    await ws.command("parts.add", { part: "display", release: display.id });
    await ws.command("parts.add", { part: "station", release: station.id, x: 3, y: 3 });
    const missing = createRoomApi({ dataDir: app.dir, catalog: { ...catalog, releases: [station, wide, wall] } });
    const at = (path: string, init?: RequestInit) => missing.fetch(new Request("http://localhost/api/" + ws.path + path, init));
    const command = async (id: string, args?: object) => (await (await at("/command", { method: "POST", headers: { "content-type": "application/json", "x-synergon": "1" }, body: JSON.stringify({ id, args }) })).json()) as any;
    try {
      const res = await at("");
      expect(res.status).toBe(200);
      expect(Object.keys(unpack((await res.json()) as Written).parts)).not.toContain("display");
      const meta = (await (await at("/meta")).json()) as { lost?: { what: string[] } };
      expect(meta.lost?.what.join(" ")).toContain("display");
      const edit = await command("parts.move", { part: "station", x: 1 });
      expect(edit.ok).toBe(true);
      expect((await command("state")).result.placed.assets.map((a: { id: string }) => a.id)).toEqual(["station"]);
    } finally { missing.close(); }
    // the edit wrote the scene as that library reads it: the display has gone from the file
    expect((await ws.view()).assets.map(a => a.id)).toEqual(["station"]);
  });

  test("lighting is part of the scene: patched, validated, per asset and undoable", async () => {
    const app = setup(), ws = await app.create();
    expect((await ws.state()).lighting).toBeUndefined();
    const set = await ws.command("lighting.set", { ceiling: { countX: 4, colour: "#ff3300" }, screens: { intensity: 2 } });
    expect(set.ok).toBe(true);
    expect(set.result.lighting.ceiling).toMatchObject({ on: true, countX: 4, countY: 2, colour: "#ff3300", cct: 4000 });
    expect(set.result.lighting.screens.intensity).toBe(2);
    expect((await ws.command("lighting.set", { ceiling: { countX: 9 } })).error.code).toBe("invalid_args");
    expect((await ws.command("lighting.set", { ceiling: { height: 3.5 } })).error.code).toBe("invalid_args");
    // lights at given positions: kept, replaced by a grid again with null, refused when outside the room, empty or too many
    const at = await ws.command("lighting.set", { ceiling: { at: [[1, 1], [2.5, 1.5]] } });
    expect(at.result.lighting.ceiling.at).toEqual([[1, 1], [2.5, 1.5]]);
    expect((await ws.command("lighting.set", { ceiling: { at: [[1e3, 1]] } })).error.code).toBe("invalid_args");
    expect((await ws.command("lighting.set", { ceiling: { at: [] } })).error.code).toBe("invalid_args");
    expect((await ws.command("lighting.set", { ceiling: { at: Array.from({ length: 65 }, () => [1, 1]) } })).error.code).toBe("invalid_args");
    expect((await ws.command("lighting.set", { ceiling: { at: [[1, "x"]] } })).error.code).toBe("invalid_args");
    expect((await ws.command("lighting.set", { ceiling: { at: null } })).result.lighting.ceiling.at).toBeNull();
    await ws.command("parts.add", { part: "left", release: station.id });
    const own = await ws.command("lighting.set", { part: "left", lamps: { colour: "#00ff00", intensity: 2 } });
    expect(own.result.lighting.parts.left).toEqual({ colour: "#00ff00", intensity: 2 });
    expect((await ws.command("lighting.set", { part: "left", lamps: { colour: null, intensity: null } })).result.lighting.parts).toBeUndefined();
    expect((await ws.command("lighting.set", { part: "nobody", lamps: { on: false } })).ok).toBe(false);
    expect((await ws.command("undo", { version: set.recorded })).ok).toBe(false); // later lighting edits supersede it
    await ws.command("lighting.set", { ceiling: { height: 2.5 } });
    expect((await ws.command("room.set", { height: 2.4 })).error.code).toBe("invalid_args");
    expect((await ws.command("undo", {})).ok).toBe(true);
    expect((await ws.state()).lighting?.ceiling.height).toBeNull();
    // A simulation's live values: stored and visible, but no revision and no undo entry; at most 10 a second.
    const before = await ws.state();
    const live = await ws.command("lighting.set", { part: "left", lamps: { colour: "#ff0000" }, live: true });
    expect([live.ok, live.recorded, live.version]).toEqual([true, null, before.version]);
    const after = await ws.state();
    expect([after.version, after.lighting?.parts?.left?.colour]).toEqual([before.version, "#ff0000"]);
    // within one second by the clock, which stands still for them: on a full PC twelve edits can take longer than that
    setSystemTime(new Date(Date.now() + 2000));
    try {
      const burst = await Promise.all(Array.from({ length: 12 }, (_, n) => ws.command("lighting.set", { ceiling: { intensity: n / 10 }, live: true })));
      expect(burst.filter(r => !r.ok).map(r => r.error.code)).toEqual(["rate_limited", "rate_limited"]);
    } finally { setSystemTime(); }
  });

  test("unsupported scene format fails without rewriting the file", async () => {
    const app = setup(), ws = await app.create();
    const path = join(app.dir, "scenes", ws.id + ".json"), stored = JSON.parse(readFileSync(path, "utf8"));
    const raw = JSON.stringify({ ...stored, record: { scene: { schema: "other/1" } } });
    writeFileSync(path, raw);
    const response = await app.get(ws.path);
    expect(response.status).toBe(422);
    expect(((await response.json()) as any).error.code).toBe("unsupported_format");
    expect(readFileSync(path, "utf8")).toBe(raw);
  });

  test("door approach and clipped opening handle jamb overlap, rotation, successive blockers and undo", async () => {
    const ws = await setup().create();
    await ws.command("parts.add", { part: "display", release: display.id, x: 1.6, y: 1 });
    const measure = async () => (await ws.command("measure.clearance", { part: "display" })).result;
    const first = await measure();
    expect(first.metres).toBeCloseTo(.75); expect(first.opening.metres).toBeCloseTo(1.2);
    await ws.command("parts.move", { part: "display", y: .75 });
    expect((await measure()).metres).toBeCloseTo(.5);
    const blocked = await ws.command("parts.move", { part: "display", x: .8, y: 0 });
    const gap = await measure();
    expect(gap.opening.metres).toBeCloseTo(.9); expect(gap.opening.points[0][0]).toBeCloseTo(1.3);
    expect(gap.metres).toBe(0); expect(gap.opening.blockers).toEqual(["display"]);
    expect(gap.opening.edges).toEqual(["display/footprint.max-x", "door-1/east-jamb"]);
    await ws.command("parts.add", { part: "other", release: display.id, x: 2.2, y: 0, yaw: 90 });
    expect((await measure()).opening.metres).toBeCloseTo(.65);
    await ws.command("undo", { version: blocked.recorded });
    expect((await measure()).opening.metres).toBeCloseTo(.95);
    await ws.command("undo", { version: 4 });
    expect((await measure()).opening.metres).toBeCloseTo(1.2);
  });
});
