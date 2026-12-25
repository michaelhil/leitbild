import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { KNOWN, quantity, sorted, spread } from "./component-facts.ts"; import { number } from "../../packages/bar/words.ts";
import { CLASSES, COMMON } from "@shared/components";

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
test("every unit of the library's table has a sign a person reads", () => {
  const units = Object.keys(Bun.TOML.parse(readFileSync(join(COMMON, "..", "units.toml"), "utf8")));
  expect(units.length).toBeGreaterThan(50); expect(units.filter((u) => /[a-z)]\d|\.|\b1\/|^Ohm|^count|^dK/.test(quantity({ value: 3, unit: u })!.replace(/^[-\d,.]+/, "")))).toEqual([]);
  expect([["m2", "3 m²"], ["W/(m2.K)", "3 W/(m²·K)"], ["Ohm", "3 Ω"], ["A.h", "3 Ah"], ["bar(g)", "3 bar(g)"], ["MVA", "3 MVA"], ["ms", "3 ms"], ["y", "3 years"], ["m/s2", "3 m/s²"], ["m/s3", "3 m/s³"], ["J/(kg.K)", "3 J/(kg·K)"], ["kN/(km/h)2", "3 kN/(km/h)²"], ["l/100km", "3 l/100 km"]].filter(([unit, read]) => quantity({ value: 3, unit: unit! }) !== read)).toEqual([]);
});
test("a range in kelvin is a difference, not a temperature", () => {
  expect(spread({ name: "t", label: "T", value: 561, unit: "K", range: 5 })).toEqual(["Give or take 5 °C."]);
  expect(spread({ name: "p", label: "P", value: 650, unit: "kPa", allowed: [580, 770] })).toEqual(["Must lie between 580 and 770 kPa."]);
});
test("single values first, then curves, then what is not known; never the model's own code-named numbers", () => {
  const f = (name: string, value: unknown, coded?: true) => ({ name, label: name, value, ...(coded ? { coded } : {}) });
  expect(sorted([f("load", undefined), f("curve", [1, 2, 3, 4, 5]), f("mass", 1), f("girth", 2, true)]).map((x) => x.name)).toEqual(["mass", "curve", "load"]);
});
test("every way the library knows a value has its word", () => { expect(CLASSES.filter((c) => !KNOWN[c])).toEqual([]); });
