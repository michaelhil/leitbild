// Synergon's answers about the components it draws itself; those with a model are asked in tools/scene-form.test.ts.
import { expect, test } from "bun:test";
import { faults } from "@shared/components";
import { answers } from "./scene-answers.ts";
import { NO_EDITIONS } from "../shared/room.ts";

const app = answers({ releases: [], editions: NO_EDITIONS }), box = { width: 4, depth: 3, height: 2.6, walls: ["s", "e", "n", "w"].map((to) => ({ to })) }, wall = { is: "wall" };
const said = (parts: object) => faults({ format: "scene/1", id: "s", label: "S", conditions: {}, parts: { s: wall, e: wall, n: wall, w: wall, ...parts } }, app).map((f) => f.text);
const room = (set: object) => said({ room: { is: "room", at: { pos: [0, 0, 0] }, set: { ...box, ...set } } });

test("a room is right as a whole, not only setting by setting", () => {
  expect(room({})).toEqual([]);
  expect(room({ walls: box.walls.slice(1) })).toEqual(["parts.room: lists one wall for each of its 4 edges"]); expect(room({ height: 0 })).toEqual(["parts.room: height is metres above 0"]);
  expect(room({ outline: [[0, 0], [4, 0], [4, 3]], walls: box.walls.slice(1) })).toEqual([]); expect(room({ outline: [[0, 0], [4, 0]] })[0]).toContain("outline"); expect(room({ raised_floor: { deep: 1 } })).toHaveLength(1);
});
test("a door has no sill, a person has a body, a cable way carries something", () => {
  const door = (set: object) => said({ s: { is: "wall", parts: { d: { is: "door", at: { pos: [1, 0, 0] }, set } } } });
  expect(door({ width: 0.9 })).toEqual([]); expect(door({ width: 0.9, sill: 1 })[0]).toContain("offers width, height"); expect(door({})).toEqual(["parts.s.parts.d: width is metres above 0"]);
  const person = { sex: "female", body: { stature: 1.6 }, posture: "operating" };
  expect(said({ p: { is: "person", at: { pos: [1, 1, 0] }, set: person } })).toEqual([]); expect(said({ p: { is: "person", set: { posture: "seated" } } })).toEqual(["parts.p: needs a body ({ stature: mm, mass: kg })"]); expect(said({ p: { is: "person", set: { ...person, sex: "x" } } })).toHaveLength(1); expect(said({ p: { is: "person", set: { ...person, reaches: { nose: "x" } } } })).toHaveLength(1);
  // who sits at a station is at its parts, feet too; who stands is at anything, with eyes and hands
  const at = (reaches: object, more = {}) => said({ p: { is: "person", set: { ...person, ...more, reaches } }, q: { is: "person", set: person } }).filter((x) => x.includes("reaches is"));
  expect(at({ left_foot: { floor: true }, right_hand: { rest: true } })).toEqual([]);
  expect(at({ left_foot: { floor: true } }, { drawn_by: "person" })).toEqual(["parts.p: reaches is malformed at left_foot"]);
  expect(at({ look: { to: "q" } }, { drawn_by: "person" })).toEqual([]);
  const way = { way: "tray", points: [[0, 0, 2], [1, 0, 2]], section: [0.2, 0.1], carries: ["power"] };
  expect(said({ t: { is: "cable-way", set: way } })).toEqual([]); expect(said({ t: { is: "cable-way", set: { ...way, carries: [] } } })).toHaveLength(1);
});
test("what nobody has is a fault", () => expect(said({ x: { is: "flying-carpet" } })).toEqual([expect.stringContaining("flying-carpet")]));
