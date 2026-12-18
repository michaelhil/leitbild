// A square's roads as the street engine takes them (drive.ts parcelOf).
import { expect, test } from "bun:test"; import { parcelOf, startOf } from "./drive.ts"; import { ALONE, ENDS_A, YIELD_B } from "./facts.ts"; import type { Way } from "./ways.ts";
const way = (id: number, from: number, line: number[], more: Partial<Way> = {}): Way => ({ id, from, long: 0, kind: "residential", surface: "asphalt", width: 0, lanes: 0, speed: 0, oneway: 0, layer: 0, bridge: false, tunnel: false, lit: false, round: false, closed: false, low: true, line: Int32Array.from(line), ...more } as Way);

test("roads cars may use and traffic keeps, whole, in the order of id and from; nodes only of the square itself; signs and ends per direction", () => {
  const p = parcelOf(3, 7, [
    way(9, 0, [350000, 750000, 399990, 750000, 400000, 750000], { street: YIELD_B | ENDS_A, speed: 60 }),   // its last point on the next square's west edge
    way(4, 2500, [320000, 720000, 350000, 750000], { bridge: true, layer: 2 }),
    way(4, 0, [310000, 710000, 320000, 720000], { tunnel: true, layer: 0 }),
    way(5, 0, [330000, 730000, 340000, 740000], { closed: true }),
    way(6, 0, [330000, 730000, 340000, 740000], { street: ALONE }),
  ]);
  expect(p.roads.map((r) => r.id)).toEqual([[4, 0], [4, 2500], [9, 0]]);
  const [t, b, r] = p.roads;
  expect(t!.level).toBe(-1); expect(b!.level).toBe(2); expect(r!.level).toBe(0);
  expect(r!.line).toEqual([[3500, 7500], [3999.9, 7500], [4000, 7500]]); expect([r!.a, r!.b]).toEqual(["350000,750000", "400000,750000"]);
  expect(r!.signs).toEqual(["give_way", undefined]); expect(r!.ends).toEqual([false, true]); expect(r!.speed).toBe(60); expect(t!.speed).toBeUndefined();
  expect(new Set(p.nodes)).toEqual(new Set(["350000,750000", "320000,720000", "310000,710000"]));   // 400000,750000 lies in square 4/7
});
test("the car starts on the nearest street rather than in a car park, however far, and at the spot itself where there is no street", () => {
  const p = parcelOf(0, 0, [way(1, 0, [0, 0, 2000, 0], { kind: "service" }), way(2, 0, [0, 3000, 10000, 3000]), way(3, 0, [0, 9000, 10000, 9000], { kind: "primary" })]);
  expect(startOf([p], 10, 1)).toEqual({ east: 10, north: 30 }); expect(startOf([p], 10, 85)).toEqual({ east: 10, north: 90 });
  const far = parcelOf(0, 0, [way(1, 0, [0, 0, 2000, 0], { kind: "service" }), way(2, 0, [0, 8000, 10000, 8000])]); expect(startOf([far], 10, 1)).toEqual({ east: 10, north: 80 });
  expect(startOf([parcelOf(0, 0, [way(1, 0, [0, 0, 2000, 0], { kind: "service" })])], 10, 1)).toEqual({ east: 10, north: 1 });
});
test("only roads the engine drives go into a square's parcel, so a car never starts from a footway", () => {
  const p = parcelOf(0, 0, [way(1, 0, [0, 500, 10000, 500], { kind: "footway" }), way(2, 0, [0, 3000, 10000, 3000])]); expect(p.roads.map((r) => r.id[0])).toEqual([2]);
  expect(startOf([p], 10, 1)).toEqual({ east: 10, north: 30 });
});
