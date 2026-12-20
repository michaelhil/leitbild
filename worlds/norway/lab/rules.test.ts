import { expect, test } from "bun:test";
import { keysOf, logged, textOf, turns, type Entry } from "./rules.ts";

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
