import { expect, test } from "bun:test";
import { KNOWN, number, quantity, sorted, spread } from "./component-facts.ts";
import { CLASSES } from "../../shared/components/src/index.ts";

test("numbers keep four digits that mean something", () => {
  expect([20400, 0.787, 1485, 12.1, -0.00001, 4250].map(number)).toEqual(["20,400", "0.787", "1,485", "12.1", "-0.00001", "4,250"]);
});
test("units read as people write them", () => {
  expect(quantity({ value: 328, unit: "K" })).toBe("55 °C");
  expect(quantity({ value: 561.05, unit: "K" })).toBe("287.9 °C");
  expect(quantity({ value: [323, 561], unit: "K" })).toBe("50 · 288 °C");
  expect(quantity({ value: 87000, unit: "kg" })).toBe("87 t");
  expect(quantity({ value: 250, unit: "kg" })).toBe("250 kg");
  expect(quantity({ value: 2, unit: "count" })).toBe("2");
  expect(quantity({ value: Math.PI, unit: "rad" })).toBe("180°");
  expect(quantity({ value: "Forged steel" })).toBeUndefined();
});
test("a range in kelvin is a difference, not a temperature", () => {
  expect(spread({ name: "t", label: "T", value: 561, unit: "K", range: 5 })).toEqual(["Give or take 5 °C."]);
  expect(spread({ name: "p", label: "P", value: 650, unit: "kPa", allowed: [580, 770] })).toEqual(["Must lie between 580 and 770 kPa."]);
});
test("single values first, then curves; the model's own sizes apart", () => {
  const f = (name: string, value: unknown, coded?: true) => ({ name, label: name, value, ...(coded ? { coded } : {}) });
  const { named, sizes } = sorted([f("curve", [1, 2, 3, 4, 5]), f("mass", 1), f("girth", 2, true)]);
  expect([named.map((x) => x.name), sizes.map((x) => x.name)]).toEqual([["mass", "curve"], ["girth"]]);
});
test("every way the library knows a value has its word", () => { expect(CLASSES.filter((c) => !KNOWN[c])).toEqual([]); });
