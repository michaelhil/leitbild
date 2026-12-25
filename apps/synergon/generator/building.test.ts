import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { COMMON, read, resolve } from "@shared/components";
import { blocks, flight, halves, railing, ribs, roundIn, type Paint } from "./building.ts";
import { assertMesh, bounds, type Mesh } from "./kit.ts";

/** The volume a closed skin holds, by its faces. */
const volume = (...meshes: Mesh[]) => meshes.reduce((sum, { positions: p, indices: t }) => {
  for (let i = 0; i < t.length; i += 3) {
    const [a, b, c] = [t[i]! * 3, t[i + 1]! * 3, t[i + 2]! * 3];
    sum += (p[a]! * (p[b + 1]! * p[c + 2]! - p[b + 2]! * p[c + 1]!) - p[a + 1]! * (p[b]! * p[c + 2]! - p[b + 2]! * p[c]!) + p[a + 2]! * (p[b]! * p[c + 1]! - p[b + 1]! * p[c]!)) / 6;
  }
  return sum;
}, 0);
// a room of 10 x 8 x 3 with walls of 1 and a door of 2 x 2.5
const room: Paint[] = [["wall", 0, 0, 0, 10, 8, 3], [null, 1, 1, 0, 9, 7, 3], [null, 4, 0, 0, 6, 1, 2.5]];
const solid = 10 * 8 * 3 - 8 * 6 * 3 - 2 * 1 * 2.5;

test("boxes painted over each other are one closed skin", () => {
  const [p, ...more] = blocks(room);
  expect(more).toEqual([]);
  assertMesh(p!.mesh, "room");
  expect(volume(p!.mesh)).toBeCloseTo(solid, 6);
});
test("two materials that touch have no face between them", () => {
  const parts = blocks([["a", 0, 0, 0, 1, 1, 1], ["b", 1, 0, 0, 2, 1, 1]]);
  expect(volume(...parts.map(p => p.mesh))).toBeCloseTo(2, 6);
  expect(parts.map(p => p.mesh.indices.length / 6)).toEqual([5, 5]);
});
test("the two halves of a cut room are the room, and the cut has its own colour", () => {
  const { back, front } = halves(1, 4, 1), a = blocks(room, { cut: back, inside: { wall: "cut" } }), b = blocks(room, { cut: front, inside: { wall: "cut" } });
  expect(volume(...a.map(p => p.mesh)) + volume(...b.map(p => p.mesh))).toBeCloseTo(solid, 6);
  for (const half of [a, b]) {
    expect(half.map(p => p.material).sort()).toEqual(["cut", "wall"]);
    const { min, max } = bounds(half.find(p => p.material === "cut")!.mesh);
    expect([min[1], max[1]]).toEqual([4, 4]);
  }
});
test("tops that show when the storey above comes off have the cut's colour", () => {
  const cut = blocks(room, { inside: { wall: "cut" }, tops: [3] }).find(p => p.material === "cut")!;
  expect(bounds(cut.mesh).min[2]).toBe(3);
});
test("a round hole in a square one", () => {
  const whole = roundIn(1, 2, 3, 2, 0, 5), area = 36 - (48 / 2) * 4 * Math.sin((2 * Math.PI) / 48);
  expect(volume(whole.wall)).toBeCloseTo(area * 5, 4);
  const half = roundIn(1, 2, 3, 2, 0, 5, { cut: { axis: 1, at: 2, keep: -1 } });
  expect(volume(half.wall)).toBeCloseTo((area * 5) / 2, 4);
  expect(bounds(half.wall).max[1]).toBeCloseTo(2, 6);
  expect(half.opened.length).toBe(2);
  expect(() => roundIn(1, 2, 3, 2, 0, 5, { cut: { axis: 1, at: 1, keep: 1 } })).toThrow();
});
test("an opening from a round hole to the side of its block takes out what lies in its way, whichever side it leads to", () => {
  const whole = volume(roundIn(0, 0, 3, 2, 0, 5).wall), steps = 1000, lost = 5 * Array.from({ length: steps }, (_, i) => (3 - Math.sqrt(4 - (0.5 + (i + 0.5) / steps) ** 2)) / steps).reduce((a, b) => a + b);
  for (const at of [[-3, -1.5, 0, -0.5], [0.5, 0, 1.5, 3]] as const) expect(whole - volume(roundIn(0, 0, 3, 2, 0, 5, { through: [at] }).wall)).toBeCloseTo(lost, 1);
  assertMesh(roundIn(0, 0, 3, 2, 0, 5, { through: [[-3, -1.5, 0, -0.5]] }).wall, "a block with an opening");
});
test("stairs end on the upper floor, a railing has its height, ribs stand outside", () => {
  expect(Math.max(...flight([0, 0, 0], [4, 0, 3], 1, { rise: 0.18, tread: 0.04, string: 0.25 }).slice(0, -2).map(m => bounds(m).max[2]))).toBeCloseTo(3, 6);
  expect(Math.max(...railing([[0, 0, 1], [3, 0, 1]], { height: 1.1, post: 0.05, every: 1 }).map(m => bounds(m).max[2]))).toBeCloseTo(2.125, 2);
  const south = ribs([0, 0], [10, 0], 0, 3, { every: 0.5, width: 0.05, out: 0.06 });
  expect(Math.min(...south.map(m => bounds(m).min[1]))).toBeCloseTo(-0.06, 6);
});

test("the turbine hall of the lead-cooled plant is drawn as its page says, and its crane clears the roof", () => {
  const at = (file: string) => Bun.TOML.parse(readFileSync(join(import.meta.dir, "..", "assets", "lead-plant-turbine-hall", "params", file + ".toml"), "utf8")) as any, { level, plan, frame } = at("storeys"), { crane } = at("inside"), lib = read([COMMON]);
  const says = (name: string) => resolve(lib, "lead-plant-turbine-hall", name).value as number, [x0, y0, x1, y1] = plan.outside.value, [south, north, rail] = frame.rails.value;
  expect([says("length"), says("width"), says("height"), says("floors"), says("units"), says("turbine-floor")]).toEqual([x1 - x0, y1 - y0, level.roof.value[2], level.floors.value.length, plan.units.value.length, level.floors.value[2]]);
  expect(says("crane-span")).toBeCloseTo(north - south, 6);
  expect(rail + 0.38 + crane.girder.value[1] + 0.85 + 0.45).toBeLessThan(level.roof.value[0] - frame.beam.value[1]);   // the top of the drum on the trolley
});
test("the reactor building of the lead-cooled plant is drawn as its page says", () => {
  const at = (file: string) => Bun.TOML.parse(readFileSync(join(import.meta.dir, "..", "assets", "lead-plant-reactor-building", "params", file + ".toml"), "utf8")) as Record<string, Record<string, { value: number[] & number }>>;
  const { level, plan, cell } = at("storeys") as any, { crane } = at("inside") as any, lib = read([COMMON]), says = (name: string) => resolve(lib, "lead-plant-reactor-building", name).value as number;
  const [x0, y0, x1, y1] = plan.outside.value, floors = level.floors.value, roof = level.roof.value;
  expect({ width: says("width"), length: says("length"), height: says("height"), depth: says("depth"), floors: says("floors") }).toEqual({ width: x1 - x0, length: y1 - y0, height: roof[3], depth: level.slabs.value[0] - floors[0], floors: floors.length });
  expect([says("stack-top"), says("wall"), says("foundation"), says("lid-depth"), says("pit"), says("opening"), says("crane-span")]).toEqual([level.stack.value[0], plan.wall.value, level.slabs.value[0], -floors[2], 2 * cell.pit.value, 2 * cell.room.value, 2 * crane.rail.value[0]]);
  // a pump hangs free over the hall's floor, and passes over the others on the lid
  const pump = (name: string) => resolve(lib, "lead-coolant-pump", name).value as number;
  expect(says("hook-height")).toBeGreaterThan(pump("length") + 1.4);
  expect(says("hook-height") + says("lid-depth")).toBeGreaterThan(pump("hook-height"));
  expect(says("hook-height")).toBeLessThan(crane.rail.value[1]);
});
