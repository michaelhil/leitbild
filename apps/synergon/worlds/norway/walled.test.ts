import { expect, test } from "bun:test"; import type { HouseFact, RoadFact } from "./facts.ts"; import { walled } from "./walled.ts";
const way = (id: number, kind: string, line: number[]) => ({ id, from: 0, kind, line: Int32Array.from(line.map((m) => m * 100)) }) as unknown as RoadFact, house = (...ring: number[]) => ({ ring: Int32Array.from(ring.map((m) => m * 100)) }) as unknown as HouseFact;
test("a footway through a house is closed to people, a street only on the side where the house stands on its edge", () => {
  const houses = [house(40, 40, 60, 40, 60, 60, 40, 60), house(100, 2.9, 110, 2.9, 110, 12, 100, 12)];
  const w = walled({ houses, roads: [way(1, "footway", [50, 0, 50, 100]), way(2, "footway", [70, 0, 70, 100]), way(3, "residential", [80, 0, 130, 0]), way(4, "residential", [130, 0, 80, 0]), way(5, "residential", [80, -9, 130, -9])] });
  expect([...w]).toEqual([["1:0", 15], ["3:0", 2], ["4:0", 1]]);
});
