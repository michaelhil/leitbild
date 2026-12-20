// What traffic needs of the roads, settled for the whole country (streets.ts), on a small made-up map.
import { expect, test } from "bun:test"; import { ALONE, ENDS_A, ENDS_B, Streets, YIELD_A, YIELD_B } from "./streets.ts";
const cm = (...m: number[]) => m.map((v) => Math.round(v * 100));

test("a loop is kept, a spur ends towards its end only, a main road that stops leads on, signs go to the road end they stand at", () => {
  const s = new Streets(cm(310, 2)), road = (line: number[], kind = "residential", oneway: -1 | 0 | 1 = 0) => s.add(kind, oneway, false, cm(...line));
  const loop = [road([0, 0, 300, 0]), road([300, 0, 300, 300]), road([300, 300, 0, 300]), road([0, 300, 0, 0])];
  const bs = road([300, 0, 400, 0]), st = road([400, 0, 500, 0]), dw = road([0, 300, 0, 800], "tertiary");
  const { bits, signs } = s.settle();
  for (const i of loop) expect(bits[i]).toBe(0);
  expect(bits[bs]).toBe(ENDS_B | YIELD_A);   // towards S only ends; coming back towards B a give-way sign 10 m before the junction
  expect(bits[st]).toBe(ENDS_B);
  expect(bits[dw]).toBe(0);                  // the map stops there, not the road
  expect(signs).toEqual({ tied: 1, of: 1 });
});

test("a piece under 1 km that nobody can leave is left out, and so is a one-way road into it; one of 1 km or more is kept", () => {
  const s = new Streets(), road = (line: number[], oneway: -1 | 0 | 1 = 0) => s.add("residential", oneway, false, cm(...line));
  const big = [road([0, 0, 300, 0]), road([300, 0, 300, 300]), road([300, 300, 0, 300]), road([0, 300, 0, 0])];
  const trap = road([300, 300, 300, 500], 1), inside = road([300, 500, 300, 600]);
  const island = [road([10000, 0, 10150, 0]), road([10150, 0, 10150, 150]), road([10150, 150, 10000, 150]), road([10000, 150, 10000, 0])];
  const back = road([0, 300, -200, 300], -1);   // one-way against its line, out of the loop and back in by the next road
  const again = road([-200, 300, -200, 0]), home = road([-200, 0, 0, 0]);
  const { bits, left } = s.settle();
  for (const i of big) expect(bits[i]! & ALONE).toBe(0);
  expect(bits[trap]).toBe(ALONE); expect(bits[inside]).toBe(ALONE);
  for (const i of island) expect(bits[i]).toBe(ALONE);
  for (const i of [back, again, home]) expect(bits[i]! & ALONE).toBe(0);
  expect(left.roads).toBe(6); expect(left.km).toBeCloseTo(0.9, 5);
});

test("where a piece has nothing but roads that end, none of them ends", () => {
  const s = new Streets(), one = s.add("residential", 0, false, cm(0, 0, 1200, 0)), branch = s.add("residential", 0, false, cm(600, 0, 600, 300));
  const { bits } = s.settle(); expect(bits[one]).toBe(0);   // a road with no node where the branch meets it: both ways it only ends, so neither does
  expect(bits[branch]).toBe(ALONE);   // 300 m on its own
  const t = new Streets(), a = t.add("residential", 0, false, cm(0, 0, 600, 0)), b = t.add("residential", 0, false, cm(600, 0, 1200, 0)), c = t.add("residential", 0, false, cm(600, 0, 600, 300));
  const r = t.settle().bits; expect([r[a], r[b], r[c]]).toEqual([0, 0, 0]);
});

test("a one-way road ends only the way it is driven; a sign on its far side of the road counts within half its width and 5 m", () => {
  const s = new Streets(cm(200, -7, 200, -9)), road = (line: number[], oneway: -1 | 0 | 1 = 0) => s.add("residential", oneway, false, cm(...line));
  road([0, 0, 210, 0]); road([210, 0, 210, 300]); road([210, 300, 0, 300]); road([0, 300, 0, 0]);
  const { bits, signs } = s.settle(); expect(bits[0]! & YIELD_B).toBe(YIELD_B); expect(signs).toEqual({ tied: 1, of: 2 });   // 7 m off: within 2.75 + 5; 9 m: not
  expect(bits[0]! & (ENDS_A | ENDS_B)).toBe(0);
});

test("roads traffic never drives are not settled; a point off the road grain is a fault", () => {
  const s = new Streets(); expect(s.add("footway", 0, false, cm(0, 0, 100, 0))).toBe(-1); expect(s.add("residential", 0, true, cm(0, 0, 100, 0))).toBe(-1);
  expect(() => s.add("residential", 0, false, [5, 0, 10000, 0])).toThrow();
});
