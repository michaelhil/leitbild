// Mistakes planted in the job on the oxygen sensor to see whether the check (shared/job.ts) notices. Planted by whoever wrote the job, so they prove less than those of
// somebody who had not seen it. Those in MISSED it cannot see: only somebody who knows the work can.
import { beforeAll, describe, expect, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { loadRoomLibrary } from "../../server/room-library.ts";
import type { ComponentCard } from "../../shared/component-card.ts";
import { faults, type Job, type JobStep } from "../../shared/job.ts";
import { readJob } from "../../generator/jobs.ts";

const job = readJob(readFileSync(join(import.meta.dir, "change-sensor.toml"), "utf8"), "change-sensor"); let card: ComponentCard;
beforeAll(async () => { const tmp = mkdtempSync(join(tmpdir(), "synergon-jobs-")); try { card = (await loadRoomLibrary(join(tmp, "build"))).cards.find((c) => c.id === "lead-oxygen-station")!; } finally { rmSync(tmp, { recursive: true, force: true }); } }, 120_000);

const s = (j: Job, id: string): JobStep => { const x = j.steps.find((y) => y.id === id); if (!x) throw new Error(`the job has no step "${id}" any more`); return x; };
const drop = (j: Job, id: string) => { j.steps.splice(j.steps.indexOf(s(j, id)), 1); };
const move = (j: Job, id: string, before: string) => { const [x] = j.steps.splice(j.steps.indexOf(s(j, id)), 1); j.steps.splice(j.steps.indexOf(s(j, before)), 0, x!); };
/** Another phrase in what a step says. The phrase has to be there: a mistake that changes nothing proves nothing. */
const say = (j: Job, id: string, was: string, is: string) => { const x = s(j, id); if (!x.say.includes(was)) throw new Error(`the step "${id}" no longer says "${was}"`); x.say = x.say.replace(was, is); };

const SEEN: [string, (j: Job) => void, RegExp][] = [
  ["the sensor still counted while it is unplugged", (j) => { delete s(j, "hand").hold; }, /"Sensor 1 taken out of the mean, written in the log", and no step or hold/],
  ["the heater not proved dead", (j) => { s(j, "hand").then!.pop(); delete s(j, "draw-up").hold; }, /"The heater of this doser proved dead", and no step or hold/],
  ["no sleeve", (j) => { drop(j, "sleeve-on"); }, /"Sleeve tight on the valve, tried at 2 bar for half an hour", and no step or hold/],
  ["the air left in the sleeve", (j) => { s(j, "sleeve-on").then!.pop(); }, /"Air washed out of the sleeve with argon, less than 0.01 % of oxygen left", and no step or hold/],
  ["the sensor drawn with its clamp on", (j) => move(j, "draw-up", "unclamp"), /the sensor cannot come off with the clamp that holds the sensor down still on/],
  ["the sleeve lifted off over an open slide", (j) => { drop(j, "slide-shut"); delete s(j, "sleeve-off").hold; }, /it needs "Slide shut behind the sensor, and tight for ten minutes"/],
  ["the sleeve set down on the cap", (j) => { delete s(j, "sleeve-back").off; }, /goes back, and "Steel cap on the neck of the valve, as a second barrier" is still there/],
  ["the new sensor not tried", (j) => drop(j, "bench"), /"New sensor tried in the workshop: its ceramic is whole and it gives a voltage", and no step or hold/],
  ["the second sleeve not washed", (j) => { s(j, "sleeve-back").then!.pop(); delete s(j, "slide-open").hold; }, /it needs "Air washed out of the sleeve again, less than 0.01 % of oxygen left"/],
  ["nobody asked before the slide opens", (j) => { delete s(j, "slide-open").hold; }, /this step is critical, and nobody is asked before it/],
  ["the slide left shut", (j) => drop(j, "slide-open"), /J_valve does not stand where it stood before the work/],
  ["the new sensor believed at once", (j) => { drop(j, "believe"); delete s(j, "hand-back").hold; }, /"New sensor warm for a day, its voltage no longer creeps"/],
  ["the clamp forgotten", (j) => drop(j, "clamp-on"), /still off: clamp that holds the sensor down/],
  ["the fuse left out", (j) => { delete s(j, "plug-on").ends; }, /"Fuse of this heater out and tagged"/],
];
const MISSED: [string, (j: Job) => void][] = [
  ["the doser beside the new sensor taken for the comparison", (j) => say(j, "believe", "a doser of the other station by hand, for the one here would reach this sensor first", "the doser here by hand")],
  ["a sleeve with gloves over the open hole", (j) => say(j, "sleeve-on", " It has no gloves: it is now the wall of the reactor.", " Two mechanics put their hands into its gloves.")],
  ["the sensor hung on a wire, which cannot hold it down", (j) => say(j, "unclamp", "to the rack, a toothed rod that holds both ways", "to the wire of a small winch")],
  ["the cap forgotten", (j) => { delete s(j, "sleeve-off").on; delete s(j, "sleeve-back").off; }],
  ["the sensor expected to hang, not to rise", (j) => say(j, "unclamp", " The sensor does not fall when the clamp is off: it wants to rise. The lead pushes it up with 77 N, as much as 8 kg weigh.", "")],
  ["the new sensor dipped cold", (j) => say(j, "lower", ", and leave it there for an hour, so that the ceramic gets warm", "")],
  ["the new sensor compared at one level only", (j) => say(j, "believe", " Then switch on a doser of the other station by hand, for the one here would reach this sensor first. Wait until the two sensors in the middle of the lid have risen by a fifth too, and see whether the new one goes along.", "")],
  ["the hot sensor taken into the air", (j) => say(j, "sleeve-off", "Wait until the foot of the sensor is below 100 °C; that takes about two hours. ", "")],
];
const spoilt = (spoil: (j: Job) => void) => { const j = structuredClone(job); spoil(j); return faults(j, card); };
test("the job itself has no fault", () => expect(faults(job, card)).toEqual([]));
test("the cap covers the bore of the neck and no more than the neck; the slide goes as far as the model has it; the sleeve is as high as the sensor drawn", () => {
  const size = (group: string, name: string) => (Bun.TOML.parse(readFileSync(join(import.meta.dir, "../../assets/lead-oxygen-station/params/station.toml"), "utf8")) as Record<string, Record<string, { value: unknown }>>)[group]![name]!.value;
  const [bore, out] = size("valve", "neck") as number[], tip = (size("tip", "ceramic") as number[])[2]!, top = (size("sensor", "head") as number[][]).at(-1)![1]!;
  expect(job.things!.cap!.wide! * 500).toBeWithin(bore!, out! + .1); expect(s(job, "slide-shut").set!.J_valve! * 1000).toBeCloseTo(size("valve", "travel") as number, 6); expect(job.things!.sleeve!.high! * 1000).toBeGreaterThan(top - tip);
});
describe("the check sees it", () => { test.each(SEEN)("%s", (_, spoil, says) => expect(spoilt(spoil).join("\n")).toMatch(says)); });
describe("the check cannot see it", () => { test.each(MISSED)("%s", (_, spoil) => expect(spoilt(spoil)).toEqual([])); });
