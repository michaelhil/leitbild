// The sweep's own rules on made-up numbers: the step of a profile, findings near each other as one, a seam between two squares, and a run against an earlier one.
import { expect, test } from "bun:test"; import { groundSeam, merged, stepsOf, waterAt, waterNet } from "./measure.ts"; import { SIDE, HALO } from "../facts.ts"; import { compare, type Line } from "./sweep.ts";

test("a step is the second difference of a profile, at its middle point", () => {
  const even = [0, .01, .02, .03, .04], kink = [0, 0, 0, .06, .12];
  expect(stepsOf(even).map((s) => s === undefined ? s : +s.toFixed(6))).toEqual([undefined, undefined, 0, 0, 0]);
  expect(stepsOf(kink).map((s) => s === undefined ? s : +s.toFixed(6))).toEqual([undefined, undefined, 0, .06, 0]);
  expect(stepsOf([0, undefined, 0, 0])).toEqual([undefined, undefined, undefined, undefined]);
});

test("findings of one check within 3 m, one to the next, are one place, the largest; inside keeps its kinds apart", () => {
  const f = (check: string, what: string, value: number, e: number) => ({ check, what, value, e, n: 0 });
  expect(merged([f("steps", "a", .06, 0), f("steps", "a", .09, 2), f("steps", "a", .07, 10), f("steps", "b", .08, 1), f("steps", "a", .06, 4.5)]).map((x) => [x.what, x.value, x.note])).toEqual([["a", .09, "also b here"], ["a", .07, undefined]]);
  expect(merged([f("inside", "a", .06, 0), f("inside", "b", .08, 1)]).map((x) => x.what)).toEqual(["b", "a"]);
});

test("a seam: two squares whose ground differs at their shared edge", () => {
  const S = SIDE + 2 * HALO, bed = (base: number) => ({ steps: new Int16Array(S * S), base }), a = { i: 10, j: 20, bed: bed(5) };
  expect(groundSeam(a, { i: 11, j: 20, bed: bed(5) }, true)).toEqual({ n: 1001, largest: 0, findings: [] });
  const east = groundSeam(a, { i: 11, j: 20, bed: bed(5.1) }, true), north = groundSeam(a, { i: 10, j: 21, bed: bed(4.97) }, false);
  expect(east.findings.length).toBe(1001); expect(east.largest).toBeCloseTo(.1, 6); expect(east.findings[0]).toMatchObject({ what: "ground", e: 11000, n: 20000 });
  expect(north.largest).toBeCloseTo(.03, 6); expect(north.findings).toEqual([]);   // under the bar
});

test("a run against an earlier one: new, gone and worse, over the squares both measured", () => {
  const l = (square: string, what: string, value: number, east: number): Line => ({ type: "finding", square, kind: "town", check: "steps", what, value, east, north: 0, link: "" });
  const was = [l("1/1", "a", .06, 0), l("1/1", "b", .06, 50), l("2/2", "a", .06, 0)], now = [l("1/1", "a", .061, 1), l("1/1", "c", .06, 80), l("3/3", "a", .2, 0)];
  const sq = { now: ["1/1", "3/3", "4/4"], was: ["1/1", "2/2", "4/4"] }, c = compare(now, was, sq); expect(c.squares).toBe(2); expect(c.new.map((x) => x.what)).toEqual(["c"]); expect(c.gone.map((x) => x.what)).toEqual(["b"]); expect(c.worse).toEqual([]);
  expect(compare([l("4/4", "a", .3, 0)], [], sq).new.map((x) => x.square)).toEqual(["4/4"]);   // a square clean before
  expect(compare([l("1/1", "a", .08, 0)], was, sq).worse.map((x) => x.was)).toEqual([.06]);
  expect(compare(was, was, { now: ["1/1", "2/2"], was: ["1/1", "2/2"] })).toEqual({ squares: 2, new: [], gone: [], worse: [] });
});

test("water is read in the square a place lies in, and near it across a square's edge", () => {
  // square 9/20 has sea (surface 0.42) over its east 10 m, as a quad of two triangles in its own frame; square 10/20 has none
  const sea = waterNet({ pos: [490, .42, -500, 500, .42, -500, 500, .42, 500, 490, .42, 500], idx: [0, 1, 2, 0, 2, 3] }), dry = waterNet({ pos: [], idx: [] });
  const both = new Map([["9/20", sea], ["10/20", dry]]), alone = new Map([["10/20", dry]]);
  expect(waterAt(both, 9995, 20500)).toBeCloseTo(.42, 6);            // over the water, in the square that draws it
  expect(waterAt(alone, 9995, 20500, 10)).toBeUndefined();           // the blind spot: that square not read
  expect(waterAt(both, 10004, 20500)).toBeUndefined();               // on dry ground, no reach asked
  expect(waterAt(both, 10004, 20500, 10)).toBeCloseTo(.42, 6);       // 4 m from water drawn by the neighbour
  expect(waterAt(both, 10012, 20500, 10)).toBeUndefined();           // farther than the reach
});
