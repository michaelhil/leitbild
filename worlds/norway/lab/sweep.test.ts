// The sweep's own rules on made-up numbers: the step of a profile, findings near each other as one, and a run against an earlier one.
import { expect, test } from "bun:test"; import { merged, stepsOf } from "./measure.ts"; import { compare, type Line } from "./sweep.ts";

test("a step is the second difference of a profile, at its middle point", () => {
  const even = [0, .01, .02, .03, .04], kink = [0, 0, 0, .06, .12];
  expect(stepsOf(even).map((s) => s === undefined ? s : +s.toFixed(6))).toEqual([undefined, undefined, 0, 0, 0]);
  expect(stepsOf(kink).map((s) => s === undefined ? s : +s.toFixed(6))).toEqual([undefined, undefined, 0, .06, 0]);
  expect(stepsOf([0, undefined, 0, 0])).toEqual([undefined, undefined, undefined, undefined]);
});

test("findings of one check and kind within 3 m are one, the largest", () => {
  const f = (what: string, value: number, e: number) => ({ check: "steps", what, value, e, n: 0 });
  expect(merged([f("a", .06, 0), f("a", .09, 2), f("a", .07, 10), f("b", .08, 1)]).map((x) => [x.what, x.value])).toEqual([["a", .09], ["b", .08], ["a", .07]]);
});

test("a run against an earlier one: new, gone and worse, over the squares both measured", () => {
  const l = (square: string, what: string, value: number, east: number): Line => ({ type: "finding", square, kind: "town", check: "steps", what, value, east, north: 0, link: "" });
  const was = [l("1/1", "a", .06, 0), l("1/1", "b", .06, 50), l("2/2", "a", .06, 0)], now = [l("1/1", "a", .061, 1), l("1/1", "c", .06, 80), l("3/3", "a", .2, 0)];
  const c = compare(now, was); expect(c.squares).toBe(1); expect(c.new.map((x) => x.what)).toEqual(["c"]); expect(c.gone.map((x) => x.what)).toEqual(["b"]); expect(c.worse).toEqual([]);
  expect(compare([l("1/1", "a", .08, 0)], was).worse.map((x) => x.was)).toEqual([.06]);
  expect(compare(was, was)).toEqual({ squares: 2, new: [], gone: [], worse: [] });
});
