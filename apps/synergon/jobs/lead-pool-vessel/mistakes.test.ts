// Mistakes planted in the job on the lead heater to see whether the check (shared/job.ts) notices. Planted by whoever wrote the job, so they prove less than those of
// somebody who had not seen it. Those in MISSED it cannot see: only somebody who knows the work can.
import { beforeAll, describe, expect, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { loadRoomLibrary } from "../../server/room-library.ts";
import type { ComponentCard } from "../../shared/component-card.ts";
import { faults, type Job, type JobStep } from "../../shared/job.ts";
import { readJob } from "../../generator/jobs.ts";

const job = readJob(readFileSync(join(import.meta.dir, "change-heater.toml"), "utf8"), "change-heater"); let card: ComponentCard;
beforeAll(async () => { const tmp = mkdtempSync(join(tmpdir(), "synergon-jobs-")); try { card = (await loadRoomLibrary(join(tmp, "build"))).cards.find((c) => c.id === "lead-pool-vessel")!; } finally { rmSync(tmp, { recursive: true, force: true }); } }, 120_000);

const s = (j: Job, id: string): JobStep => { const x = j.steps.find((y) => y.id === id); if (!x) throw new Error(`the job has no step "${id}" any more`); return x; };
const drop = (j: Job, id: string) => { j.steps.splice(j.steps.indexOf(s(j, id)), 1); };
const move = (j: Job, id: string, before: string) => { const [x] = j.steps.splice(j.steps.indexOf(s(j, id)), 1); j.steps.splice(j.steps.indexOf(s(j, before)), 0, x!); };
/** Another phrase in what a step says. The phrase has to be there: a mistake that changes nothing proves nothing. */
const say = (j: Job, id: string, was: string, is: string) => { const x = s(j, id); if (!x.say.includes(was)) throw new Error(`the step "${id}" no longer says "${was}"`); x.say = x.say.replace(was, is); };

const SEEN: [string, (j: Job) => void, RegExp][] = [
  ["a sixth of the heat taken away without asking whether the lead stays warm", (j) => { delete s(j, "off").hold; }, /"The other five heaters hold the lead warm without this one", and no step or hold/],
  ["the breaker not locked", (j) => { s(j, "lock").hold!.then.shift(); }, /"Breaker of the heater open, locked and tagged", and no step or hold/],
  ["the cables not measured dead", (j) => { s(j, "lock").hold!.then.pop(); }, /"Cables at the heater measured dead", and no step or hold/],
  ["the well not proved tight before the cartridge comes out", (j) => { delete s(j, "tight").hold; }, /"Well tight: the pressure of the helium stands still for an hour", and no step or hold/],
  ["the bolts loosened with helium under pressure", (j) => { delete s(j, "gas").then; }, /"Helium let out, and the gauge at the pressure of the air", and no step or hold/],
  ["the cartridge pulled with its bolts still in", (j) => move(j, "lift-out", "bolts"), /cannot come off with the bolt of the heater still on/],
  ["the head taken off with the cable still in it", (j) => { s(j, "head").off = ["heater-head"]; }, /cannot come off with the cable plug still on/],
  ["the inner circle of bolts not marked", (j) => { delete s(j, "bolts").hold; }, /"Inner circle of bolts marked, and checked by a second person", and no step or hold/],
  ["the camera forgotten in the well", (j) => { delete s(j, "lower").hold; }, /"Camera and all tools out of the well, counted", and no step or hold/],
  ["the well left open", (j) => { delete s(j, "lift-out").on; }, /is left uncovered/],
  ["the cartridge lifted by hand", (j) => { delete s(j, "lift-out").lift; }, /the heater can weigh \d+ kg, and the step does not say what lifts it/],
  ["nobody looks into the well", (j) => { delete s(j, "look").then; }, /"Well dry and empty, looked at with a camera", and no step or hold/],
  ["the new cartridge not measured", (j) => drop(j, "measure"), /"Insulation of the new heater measured, cold", and no step or hold/],
  ["the new cartridge lowered on the cover", (j) => { delete s(j, "lower").off; }, /goes back, and "Cover on the open well" is still there/],
  ["power before anybody knows which gas is in the gap", (j) => { s(j, "helium").then!.shift(); }, /it needs "Gap filled with helium, and the gas measured"/],
  ["handed back without having heated", (j) => drop(j, "try"), /it needs "Heater draws its full current and settles below its limit"/],
  ["the lock left on the breaker", (j) => { delete s(j, "power").ends; }, /Breaker of the heater open, locked and tagged/],
];
const MISSED: [string, (j: Job) => void][] = [
  ["the outer circle of bolts not named", (j) => say(j, "bolts", "The outer one holds the well down.", "The outer one can come off too.")],
  ["a climbing pressure not told from a falling one", (j) => say(j, "tight", " If it climbs, there is one low down, and lead comes in.", "")],
  ["the hot cartridge not named hot", (j) => say(j, "lift-out", "It is as hot as the lead, 400 °C, over nearly 7 m: ", "")],
  ["a damp cartridge not dried", (j) => say(j, "measure", "With less, dry it at 120 °C for six hours or more, let it cool and measure again. ", "")],
  ["no room left for the new cartridge to grow", (j) => say(j, "look", "has to be 80 mm shorter", "may be as long as that")],
  ["the dose not measured", (j) => say(j, "lift-out", "Measure the dose while it comes up, and stop at the agreed limit. ", "")],
  ["the old seal laid in again", (j) => say(j, "seal", "Then lay the new ring in.", "Then lay the ring in again.")],
];
const spoilt = (spoil: (j: Job) => void) => { const j = structuredClone(job); spoil(j); return faults(j, card); };
test("the job itself has no fault", () => expect(faults(job, card)).toEqual([]));
test("no step touches the bolts that hold the well down, or the well", () => expect(job.steps.flatMap((x) => [...x.off ?? [], ...x.on ?? []]).filter((x) => x === "well-bolts" || x === "heater-well")).toEqual([]));
const size = (group: string, name: string) => (Bun.TOML.parse(readFileSync(join(import.meta.dir, "../../assets/lead-pool-vessel/params/heaters.toml"), "utf8")) as Record<string, Record<string, { value: number[] | number }>>)[group]![name]!.value as number[];
test("the cartridge is drawn with the room under it that the facts state, and that is more than it grows", () => {
  const free = size("heater", "cartridge")[4]! - size("heater", "well")[2]! - (size("heater", "well_floor") as unknown as number), stated = card.facts.find((f) => f.name === "foot-gap")!.value as number;
  expect(free).toBeCloseTo(stated, 6);
  // steel grows by 0.0175 mm for each metre and kelvin: 4.6 m from 20 to 606 °C, the 2.3 m above them by 160 K
  expect(free).toBeGreaterThan(1.2 * .0175 * (4.6 * 586 + 2.3 * 160));
});
test("the cover closes the well and leaves the seal round it free", () => {
  expect(job.things!.cover!.wide! * 500).toBeWithin(size("heater", "well")[1]!, size("heater", "seal")[1]!);
});
describe("the check sees it", () => { test.each(SEEN)("%s", (_, spoil, says) => expect(spoilt(spoil).join("\n")).toMatch(says)); });
describe("the check cannot see it", () => { test.each(MISSED)("%s", (_, spoil) => expect(spoilt(spoil)).toEqual([])); });
