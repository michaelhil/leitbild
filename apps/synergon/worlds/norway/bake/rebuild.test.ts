import { expect, test } from "bun:test"; import { mkdirSync, mkdtempSync, rmSync, symlinkSync } from "node:fs"; import { tmpdir } from "node:os"; import { join } from "node:path"; import { dayOf, folderOf, plan, STEPS } from "./rebuild.ts";
const names = (s: { name: string }[]) => s.map((x) => x.name), upTo = (n: string) => (s: { name: string }) => STEPS.findIndex((x) => x.name === s.name) < STEPS.findIndex((x) => x.name === n);
test("the steps run in the order of 19 December, the names before the last step", () => expect(names(STEPS)).toEqual(["map", "land", "register", "forest", "tunnels", "names", "finish"]));
test("a run begins at the first step not done, or earlier where asked, and always goes on to the end", () => {
  expect(names(plan(() => false, {}))).toEqual(names(STEPS)); expect(plan(() => true, {})).toEqual([]);
  expect(names(plan(upTo("tunnels"), {}))).toEqual(["tunnels", "names", "finish"]); expect(names(plan(upTo("tunnels"), { from: "land" }))).toEqual(["land", "register", "forest", "tunnels", "names", "finish"]);
  expect(names(plan(upTo("tunnels"), { from: "names" }))).toEqual(["tunnels", "names", "finish"]); expect(names(plan(() => true, { from: "forest" }))).toEqual(["forest", "tunnels", "names", "finish"]);
  expect(() => plan(() => true, { from: "nothing" })).toThrow("no step");
});
test("--finish makes only the last step, and only where every step before it is done", () => {
  expect(names(plan(() => true, { finish: true }))).toEqual(["finish"]); expect(names(plan(upTo("finish"), { finish: true }))).toEqual(["finish"]);
  expect(() => plan(upTo("names"), { finish: true })).toThrow('"names" is not done');
});
test("a source's day is its edition as the record words it, else the day it was fetched", () => {
  expect(dayOf({ edition: "11 December 2026", fetched: "2026-12-17T22:11:06.523Z" })).toBe("2026-12-11"); expect(dayOf({ edition: "31 August 2026" })).toBe("2026-08-31");
  expect(dayOf({ fetched: "2026-12-17T22:21:12.916Z" })).toBe("2026-12-17"); expect(() => dayOf({ edition: "winter 2026" })).toThrow("not a day"); expect(() => dayOf({})).toThrow("neither");
});
test("the folder is refused in the Norway work folder, also by a way round, and taken beside it", () => {
  const top = mkdtempSync(join(tmpdir(), "rebuild-")), work = join(top, "anywhere-norway"); mkdirSync(join(work, "bake"), { recursive: true }); symlinkSync(work, join(top, "link"), "junction");
  try { expect(() => folderOf(join(work, "trial"), work)).toThrow("never writes"); expect(() => folderOf(work, work)).toThrow("never writes"); expect(() => folderOf(join(top, "link", "bake", "new"), work)).toThrow("never writes");
    expect(folderOf(join(top, "drive-lab", "map-trial"), work)).toEndWith(join("drive-lab", "map-trial")); }
  finally { rmSync(top, { recursive: true, force: true }); }
});
