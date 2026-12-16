// The reader of scenes: none, one or several rooms, and a wall two of them share. That it gives every room of today the
// view it has today is proven in tools/scene-form.test.ts.
import { expect, test } from "bun:test";
import type { Scene, Thing } from "./components/src/index.ts";
import { viewScene } from "./scene-reader.ts";

const build = (edition: string) => edition + "#build", told = { version: 3 }, walls = (...ids: string[]) => ids.map((to) => ({ to })), wall: Thing = { is: "wall" };
/** Two rooms side by side, the second 6.1 m to the east: "between" is the first one's east wall and the second one's west. */
const floor = (x = 6.1, turn = 0): Scene => ({
  format: "scene/1", id: "floor", label: "Second floor", conditions: { light: { screens: { on: true, intensity: 1 } } },
  parts: {
    "room-a": { is: "room", label: "Control room", at: { pos: [0, 0, 0] }, set: { width: 6, depth: 4, height: 2.6, walls: walls("a-south", "between", "a-north", "a-west") } },
    "room-b": { is: "room", at: { pos: [x, 0, 0], turn }, set: { width: 3, depth: 4, height: 2.6, walls: walls("b-south", "b-east", "b-north", "between") } },
    "a-south": { is: "wall", parts: { "window-1": { is: "window", at: { pos: [1, 0, 0] }, set: { width: 1.2 } } } }, "a-north": wall, "a-west": wall, "b-south": wall, "b-east": wall, "b-north": wall,
    between: { is: "wall", set: { thickness: 0.1 }, parts: { "door-1": { is: "door", at: { pos: [1, 0, 0] }, set: { width: 0.9 } } } },
    desk: { is: "dark-desk", label: "Desk", at: { pos: [7, 1, 0], turn: 90, frame: "D_floor" }, set: { J_top: 0.7 } },
  },
  types: { "dark-desk": { is: "sit-stand-desk", label: "Dark desk", set: { edition: "2", J_top: 0.9 } } },
});

test("two rooms share a wall, and the door in it is seen from both sides", () => {
  const v = viewScene(floor(), told, build), [a, b] = v.rooms;
  expect(v.problems).toEqual([]); expect(v.rooms.map((r) => r.label)).toEqual(["Control room", undefined]);
  const of = (r: typeof a) => { const o = r!.openings.find((x) => x.id === "door-1")!; return { wall: o.wall.id, thickness: o.wall.thickness, from: o.from, to: o.to, a: o.a, b: o.b, head: o.head }; };
  expect(of(a)).toMatchObject({ wall: "between", thickness: 0.1, from: 1, to: 1.9, a: [6, 1], b: [6, 1.9] });
  // The second room walks round its walls the other way past it: the same door, from its other end, in its own metres.
  expect(of(b)).toMatchObject({ wall: "between", thickness: 0.1, a: [0, 1.9], b: [0, 1] }); expect(of(b).from).toBeCloseTo(2.1, 9); expect(of(b).head).toBe(of(a).head);
  // Readers that know of one room take the first.
  expect(v.room!.width).toBe(6); expect(v.openings.map((o) => o.id)).toEqual(["window-1", "door-1"]); expect(v.walls.map((w) => w.id)).toEqual(["a-south", "between", "a-north", "a-west"]);
});

test("each room in the scene's metres: the first that lists a wall draws it, the other shares it", () => {
  const [a, b] = viewScene(floor(), told, build).rooms;
  expect([a!.own, b!.own]).toEqual([["a-south", "between", "a-north", "a-west"], ["b-south", "b-east", "b-north"]]);
  expect([a!.shares, b!.shares]).toEqual([[{ wall: "between", room: "room-b" }], [{ wall: "between", room: "room-a" }]]);
  expect(b!.floor.box).toEqual([6.1, 0, 9.1, 4]); expect(b!.floor.outline[0]).toEqual([6.1, 0]);
  const door = b!.floor.openings.find((o) => o.id === "door-1")!;
  expect([door.a, door.b, door.wall.name]).toEqual([[6.1, 1.9], [6.1, 1], "west"]);
  // Turned half round and standing on the far corner, the second room's own east wall is the scene's west one.
  const s = floor(9.1, 180); (s.parts["room-b"]!.at as { pos: number[] }).pos[1] = 4; (s.parts["room-b"]!.set as { walls: unknown }).walls = walls("b-south", "between", "b-north", "b-east");
  const [, t] = viewScene(s, told, build).rooms, v = viewScene(s, told, build);
  expect(v.problems).toEqual([]); expect([t!.walls[1]!.name, t!.floor.walls[1]!.name]).toEqual(["east", "west"]); expect(t!.floor.box).toEqual([6.1, 0, 9.1, 4]);
});

test("a shared wall whose sides do not meet is told", () => {
  for (const s of [floor(9), floor(5), floor(6.1, 90)]) expect(viewScene(s, told, build).problems).toEqual(["between is a wall of room-a and of room-b, but their two sides do not meet"]);
});

test("a kept setting is read as its component, and the thing has the last word", () => {
  expect(viewScene(floor(), told, build).assets).toEqual([{ id: "desk", label: "Desk", release: "sit-stand-desk@2#build", x: 7, y: 1, yaw: 90, pose: { J_top: 0.7 }, path: ["desk"] }]);
});

test("no room at all is a scene too", () => {
  const s = floor(), v = viewScene({ ...s, parts: { desk: s.parts.desk! } }, told, () => undefined);
  expect(v.rooms).toEqual([]); expect(v.walls).toEqual([]); expect(v.assets.map((a) => a.release)).toEqual(["sit-stand-desk@2"]); expect(v.version).toBe(3);
});
