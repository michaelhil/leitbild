import { expect, test } from "bun:test";
import { bearingOf, directionOf, eyeAsked, keysOf, logged, textOf, turns, type Entry } from "./rules.ts";

test("a failed command stays out of the log, whether it throws at once or rejects later", async () => {
  const log: Entry[] = [];
  expect(logged(log, ["state"], () => 1)).toBe(1);
  expect(() => logged(log, ["set", "nothing", 1], () => { throw new Error("no setting"); })).toThrow("no setting");
  const slow = logged(log, ["go", "Lilehamer"], () => new Promise((_, no) => setTimeout(() => no(new Error("no place")), 5)));
  const fine = logged(log, ["go", "Voss"], () => Promise.resolve("there"));
  expect(log).toEqual([["state"], ["go", "Lilehamer"], ["go", "Voss"]]);   // in the order given while the first still runs
  await expect(slow).rejects.toThrow("no place"); expect(await fine).toBe("there");
  expect(log).toEqual([["state"], ["go", "Voss"]]);
});

test("a later turn replaces an earlier one", () => {
  const next = turns(), first = next(); expect(first()).toBe(true);
  const second = next(); expect(first()).toBe(false); expect(second()).toBe(true);
});

test("keys: only the page's own, and a wrong one is named with the list", () => {
  expect(keysOf("KeyW")).toEqual(["KeyW"]); expect(keysOf(["KeyD", "KeyW"])).toEqual(["KeyD", "KeyW"]);
  for (const bad of ["keyW", "W", "KeyBogus", ["KeyW", "Enter"], []]) expect(() => keysOf(bad)).toThrow(/the page's keys are KeyW, KeyA/);
  expect(() => keysOf("W")).toThrow(/no key "W"/);
});

test("console text never throws", () => {
  const round: Record<string, unknown> = {}; round.self = round;
  expect(textOf(round)).toBe("[object Object]"); expect(textOf(10n)).toBe("10"); expect(textOf(new Error("x"))).toBe("x"); expect(textOf({ a: 1 })).toBe('{"a":1}'); expect(textOf(undefined)).toBe("undefined");
  expect(textOf({ toJSON() { throw new Error("no"); }, toString() { throw new Error("no"); } })).toBe("[object Object]");
});

const near = (got: number[], want: number[]) => got.forEach((g, i) => expect(g).toBeCloseTo(want[i]!, 9));
test("eye: a heading and pitch is a direction, and a direction is a heading and pitch", () => {
  near(directionOf(0, 0), [0, 0, 1]); near(directionOf(90, 0), [1, 0, 0]); near(directionOf(180, 0), [0, 0, -1]); near(directionOf(270, 0), [-1, 0, 0]);   // clockwise from north: east is 90
  near(directionOf(0, -90), [0, -1, 0]); near(directionOf(90, 30), [Math.cos(Math.PI / 6), .5, 0]);
  for (const [h, p] of [[0, 0], [37, -20], [90, 45], [180, -60], [271.5, 10], [359, -1]] as const) { const b = bearingOf(...directionOf(h, p)); expect(b.heading).toBeCloseTo(h, 9); expect(b.pitch).toBeCloseTo(p, 9); }
});

test("eye: lookAt gives the heading and pitch, to either side of north and up or down", () => {
  const d = (e: number, u: number, n: number) => { const b = bearingOf(e, u, n); return [b.heading, b.pitch]; };
  near(d(0, 0, 60), [0, 0]); near(d(60, 0, 0), [90, 0]); near(d(0, 0, -60), [180, 0]); near(d(-60, 0, 0), [270, 0]); near(d(-60, 0, 60), [315, 0]);
  near(d(0, -60, 60), [0, -45]); near(d(0, 60, 60), [0, 45]); near(d(30, 0, 40), [Math.atan2(30, 40) * 180 / Math.PI, 0]); near(d(0, 8, 0), [0, 90]);   // straight up: any heading, here 0
});

test("eye: what is asked for, and a wrong ask says what it wants", () => {
  expect(eyeAsked({ east: 1, north: 2, above: 8, heading: 90, pitch: -10 })).toEqual({ east: 1, north: 2, above: 8, aboveSea: undefined, heading: 90, pitch: -10, at: undefined });
  expect(eyeAsked({ east: 1, north: 2, aboveSea: 50, lookAt: [1, 62] })).toMatchObject({ aboveSea: 50, heading: 0, pitch: 0, at: [1, 62, 0] });
  expect(eyeAsked({ east: 1, north: 2, above: 8, lookAt: [5, 6, 2] }).at).toEqual([5, 6, 2]);
  for (const [bad, why] of [[null, /eye takes/], [{ east: 1, north: "2", above: 8 }, /north is a number/], [{ east: 1, north: 2 }, /above .* or aboveSea/], [{ east: 1, north: 2, above: 8, aboveSea: 9 }, /not both/], [{ east: 1, north: 2, above: 8, lookAt: [3, 4], heading: 1 }, /lookAt or heading/],
    [{ east: 1, north: 2, above: 8, lookAt: [1, 2] }, /own place/], [{ east: 1, north: 2, above: 8, lookAt: [1] }, /lookAt is \[east, north\]/], [{ east: 1, north: 2, above: NaN }, /above is a number/]] as const) expect(() => eyeAsked(bad)).toThrow(why);
});
