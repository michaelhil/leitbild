// Mistakes planted in the job on the lead pump to see whether the check (shared/job.ts) notices. Planted by whoever wrote the job, so they prove less than those of
// somebody who had not seen it. Those in MISSED it cannot see: only somebody who knows the work can.
import { beforeAll, describe, expect, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { loadRoomLibrary } from "../../server/room-library.ts";
import type { ComponentCard } from "../../shared/component-card.ts";
import { faults, type Job, type JobStep } from "../../shared/job.ts";
import { readJob } from "../../generator/jobs.ts";

const job = readJob(readFileSync(join(import.meta.dir, "change-pump.toml"), "utf8"), "change-pump"); let card: ComponentCard;
beforeAll(async () => { const tmp = mkdtempSync(join(tmpdir(), "synergon-jobs-")); try { card = (await loadRoomLibrary(join(tmp, "build"))).cards.find((c) => c.id === "lead-coolant-pump")!; } finally { rmSync(tmp, { recursive: true, force: true }); } }, 120_000);

const s = (j: Job, id: string): JobStep => { const x = j.steps.find((y) => y.id === id); if (!x) throw new Error(`the job has no step "${id}" any more`); return x; };
const drop = (j: Job, id: string) => { j.steps.splice(j.steps.indexOf(s(j, id)), 1); };
const move = (j: Job, id: string, before: string) => { const [x] = j.steps.splice(j.steps.indexOf(s(j, id)), 1); j.steps.splice(j.steps.indexOf(s(j, before)), 0, x!); };
/** Another phrase in what a step says. The phrase has to be there: a mistake that changes nothing proves nothing. */
const say = (j: Job, id: string, was: string, is: string) => { const x = s(j, id); if (!x.say.includes(was)) throw new Error(`the step "${id}" no longer says "${was}"`); x.say = x.say.replace(was, is); };

const SEEN: [string, (j: Job) => void, RegExp][] = [
  ["the other seven pumps left running", (j) => { delete s(j, "off").hold; }, /"All eight pumps switched off, and the air cooling carries the heat", and no step or hold/],
  ["the motor not locked", (j) => { s(j, "lock").then!.shift(); }, /"Breaker of the motor open, locked and tagged", and no step or hold/],
  ["the flywheel lifted with the motor still on it", (j) => { s(j, "drive").off = ["flywheel"]; }, /cannot come off with the hood of the flywheel still on/],
  ["the pump drawn up with its bolts still in", (j) => move(j, "lift-out", "bolts"), /the column with the head of the pump cannot come off with the bolt of the head still on/],
  ["no flask", (j) => drop(j, "flask"), /"Flask tight on the lid, filled with argon", and no step or hold/],
  ["the scale not read before the lift", (j) => { delete s(j, "lift-out").hold; }, /"Pump hangs free, and its weight in the lead is as calculated", and no step or hold/],
  ["the opening left open while the old pump is carried away", (j) => { delete s(j, "lift-out").on; }, /the opening under the column with the head of the pump is left uncovered/],
  ["a crane that was chosen by what the pump weighs in the lead", (j) => { j.gear!.crane!.carries = 500; }, /can weigh \d+ kg, more than the 500 kg/],
  ["the new pump lowered on a shut slide", (j) => { delete s(j, "lower").off; }, /goes back, and "Slide under the flask, shut over the opening" is still there/],
  ["a cold pump lowered into the lead", (j) => { drop(j, "warm"); delete s(j, "lower").hold; }, /"New pump as warm as the lead, read at three heights", and no step or hold/],
  ["the seat not cleaned", (j) => { delete s(j, "seat").then; }, /"Seat in the lid clean, no frozen lead on it", and no step or hold/],
  ["the clutch not tried by hand", (j) => { delete s(j, "flywheel-on").then; }, /it needs "Turned by hand: free forwards, held backwards by the clutch"/],
  ["power before the argon is measured", (j) => { delete s(j, "bolts-on").then; }, /it needs "Argon tight at the head and at the shaft seal, measured for an hour"/],
  ["the pump handed back without having run", (j) => { drop(j, "slow"); delete s(j, "hand-back").hold; }, /it needs "Lead runs forwards through this pump, read at low speed"/],
];
const MISSED: [string, (j: Job) => void][] = [
  ["no time to run off", (j) => say(j, "lift-out", "Let it hang an hour in the hot gas, above 350 °C, until no more drops fall. Only then draw", "Then draw")],
  ["the scale not read on the way up", (j) => say(j, "lift-out", " and read the scale all the way", "")],
  ["the flask opened while the pump is hot", (j) => say(j, "away", "until the pump is cold: that takes a day or two", "until the pump is in the pit")],
  ["the window turned away from the steam generator", (j) => say(j, "lower", ", with its window towards the steam generator", "")],
  ["the clutch not tried in the lead", (j) => say(j, "slow", "Then switch the new one off once, for five minutes. Its lead turns round, and its shaft has to stand still. Switch it on again.", "")],
];
const spoilt = (spoil: (j: Job) => void) => { const j = structuredClone(job); spoil(j); return faults(j, card); };
test("the job itself has no fault", () => expect(faults(job, card)).toEqual([]));
test("the slide covers the opening in the lid and leaves the seal round it free", () => {
  const size = (file: string, group: string, name: string) => (Bun.TOML.parse(readFileSync(join(import.meta.dir, `../../assets/lead-coolant-pump/params/${file}.toml`), "utf8")) as Record<string, Record<string, { value: number[] }>>)[group]![name]!.value[0]!;
  expect(job.things!.slide!.wide! * 500).toBeWithin(size("around", "lid", "openings"), size("head", "head_bolts", "gasket"));
});
describe("the check sees it", () => { test.each(SEEN)("%s", (_, spoil, says) => expect(spoilt(spoil).join("\n")).toMatch(says)); });
describe("the check cannot see it", () => { test.each(MISSED)("%s", (_, spoil) => expect(spoilt(spoil)).toEqual([])); });
