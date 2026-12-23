// Every loop of the engine whose end depends on the roads ends on bad roads too: pieces of no length one after another, a road whose
// length is no number, bytes that stop too early. The car then waits; nothing hangs.
import { expect, test } from "bun:test";
import { In } from "../src/map.ts";
import { turn } from "../src/geo.ts";
import { addRoads, network, traffic, type Stretch, type XY } from "../src/index.ts";

const road = (id: number, a: string, b: string, ...line: XY[]): Stretch => ({ id: [id], a, b, line, kind: "residential", oneway: 0, round: false, level: 0 });
/** Four roads round a block, and a car or a unit on them. */
const block = (cars: number) => {
  const R = network(); addRoads(R, { nodes: ["a", "b", "c", "d"], roads: [road(1, "a", "b", [0, 0], [100, 0]), road(2, "b", "c", [100, 0], [100, 100]), road(3, "c", "d", [100, 100], [0, 100]), road(4, "d", "a", [0, 100], [0, 0])] });
  return traffic({ roads: R, seed: "ends", cars });
};
/** From now on no piece has any length, so that no way ever gets longer. */
const flat = (T: ReturnType<typeof block>) => { for (const p of T.lanes.pieces) p.len = 0; };

test("a car's way, and the junctions it asks for, end on pieces of no length", () => {
  const T = block(1), c = T.cars[0]!; flat(T); for (let k = 0; k < 50; k++) T.step();
  expect(c.path.length).toBeGreaterThan(100); expect(c.path.length).toBeLessThanOrEqual(400); expect(c.entries.length).toBeLessThan(5000);
});
test("a unit let go of finds a place to stand on pieces of no length", () => {
  const T = block(0); T.unit("u", [50, -2]); T.levers("u", { steer: 0, go: 1 }); for (let k = 0; k < 40; k++) T.step();
  const c = T.car("u")!; expect(c.v).toBeGreaterThan(1); flat(T); expect(T.levers("u", undefined)).toBeUndefined(); T.step(); expect(c.path.length).toBeLessThanOrEqual(400);
});
test("the way of somebody told of ends on pieces of no length", () => {
  const T = block(0); flat(T); T.others([{ x: 50, y: -2, h: 0, half: 2.25, v: 10, road: {} }]); T.step(); expect(T.cars.length).toBe(0);
});
test("a road whose length is no number, or without end, is no road; the others are driven", () => {
  const R = network(), at = (id: number, x: number): Stretch => road(id, "a", `x${id}`, [0, 0], [x, 0]);
  addRoads(R, { nodes: ["a", "b", "x2", "x3", "x4"], roads: [road(1, "a", "b", [0, 0], [100, 0]), at(2, NaN), at(3, Infinity), at(4, 1e12)] });
  expect(R.edges.map((e) => e.road)).toEqual(["1", "1"]); const T = traffic({ roads: R, seed: "ends", cars: 1 }); for (let k = 0; k < 50; k++) T.step(); expect(T.cars[0]!.s).toBeGreaterThan(0);
});
test("the turn between two headings is found however far apart they are", () => {
  expect(turn(0, 1e300)).toBeWithin(-Math.PI - 1e-9, Math.PI + 1e-9); expect(turn(0, Infinity)).toBeNaN(); expect(turn(0, 7)).toBe(7 - 2 * Math.PI);
});
test("a map's bytes that stop too early are said so, whatever number of roads they promised", () => {
  expect(() => new In(new Uint8Array([200, 200])).u()).toThrow("end too early"); expect(() => new In(new Uint8Array([127])).line([0, 0])).toThrow("end too early");
});
