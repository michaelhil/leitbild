import { expect, test } from "bun:test";
import { rounded } from "./pipes.ts";

test("a path keeps its ends and its straight parts, and cuts its corners by no more than the bend", () => {
  const line = rounded([[0, 0, 0], [4, 0, 0], [4, 3, 0]], 1);
  expect(line[0]).toEqual([0, 0, 0]); expect(line.at(-1)).toEqual([4, 3, 0]);
  expect(line[1]![0]).toBeCloseTo(3, 6); expect(line.at(-2)![1]).toBeCloseTo(1, 6);
  for (const [x, y] of line) expect(y === 0 || x === 4 || (x > 3 && y < 1)).toBe(true);
});
test("two corners close together share the way between them", () => {
  const xs = rounded([[0, 0, 0], [5, 0, 0], [5, 1, 0], [9, 1, 0]], 3).map((p) => p[1]);
  expect([...xs].sort((a, b) => a - b)).toEqual(xs);
});
