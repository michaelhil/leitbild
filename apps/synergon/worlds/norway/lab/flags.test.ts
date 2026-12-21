import { expect, test } from "bun:test";
import { read } from "./flags.ts";

const spec = { values: ["--place", "--set"], switches: ["--alone"], repeat: ["--set"] };

test("values, switches, repeated values and the words between them are read", () => {
  const r = read(spec, ["[[\"go\"]]", "--place", "-12,34", "--alone", "--set", "a=1", "--set", "b=2"]);
  expect(r.wrong).toEqual([]); expect(r.help).toBe(false);
  expect(r.opt("--place")).toBe("-12,34"); expect(r.has("--alone")).toBe(true); expect(r.all("--set")).toEqual(["a=1", "b=2"]); expect(r.rest).toEqual(["[[\"go\"]]"]);
});

test("a flag the program does not know, a missing value and a value given twice are wrong; --help is help, not a word", () => {
  expect(read(spec, ["--palce", "Oslo"]).wrong).toEqual(["--palce is not a flag of this program"]);
  expect(read(spec, ["--place"]).wrong).toEqual(["--place needs a value"]);
  expect(read(spec, ["--place", "--alone"]).wrong).toEqual(["--place needs a value"]);
  expect(read(spec, ["--place", "Oslo", "--place", "Lom"]).wrong).toEqual(["--place is given twice"]);
  const h = read(spec, ["--help"]); expect(h.help).toBe(true); expect(h.rest).toEqual([]);
});
