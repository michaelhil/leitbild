// Mistakes planted in the job on the shutdown rods to see whether the check (shared/job.ts) notices. Planted by whoever wrote the job, so they prove less than those of
// somebody who had not seen it. Those in MISSED it cannot see: only somebody who knows the work can.
import { beforeAll, describe, expect, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { loadRoomLibrary } from "../../server/room-library.ts";
import type { ComponentCard } from "../../shared/component-card.ts";
import { faults, type Job, type JobStep } from "../../shared/job.ts";
import { readJob } from "../../generator/jobs.ts";

const job = readJob(readFileSync(join(import.meta.dir, "change-drive.toml"), "utf8"), "change-drive"); let card: ComponentCard;
beforeAll(async () => { const tmp = mkdtempSync(join(tmpdir(), "synergon-jobs-")); try { card = (await loadRoomLibrary(join(tmp, "build"))).cards.find((c) => c.id === "lead-shutdown-rods")!; } finally { rmSync(tmp, { recursive: true, force: true }); } }, 120_000);

const s = (j: Job, id: string): JobStep => { const x = j.steps.find((y) => y.id === id); if (!x) throw new Error(`the job has no step "${id}" any more`); return x; };
const drop = (j: Job, id: string) => { j.steps.splice(j.steps.indexOf(s(j, id)), 1); };
const move = (j: Job, id: string, before: string) => { const [x] = j.steps.splice(j.steps.indexOf(s(j, id)), 1); j.steps.splice(j.steps.indexOf(s(j, before)), 0, x!); };
/** Another phrase in what a step says. The phrase has to be there: a mistake that changes nothing proves nothing. */
const say = (j: Job, id: string, was: string, is: string) => { const x = s(j, id); if (!x.say.includes(was)) throw new Error(`the step "${id}" no longer says "${was}"`); x.say = x.say.replace(was, is); };

const SEEN: [string, (j: Job) => void, RegExp][] = [
  ["the other rods not read", (j) => drop(j, "all-in"), /"All twelve shutdown rods in, each read on its own end switch", and no step or hold/],
  ["the magnet not proved dead", (j) => { s(j, "lock").then!.pop(); }, /"Magnet and motor proved dead at the connector", and no step or hold/],
  ["the trip breakers left shut", (j) => { delete s(j, "lock").hold; }, /"Trip breakers open, locked and tagged", and no step or hold/],
  ["the drive lifted with the gate open", (j) => { drop(j, "gate-shut"); delete s(j, "lift-off").hold; }, /"Gate shut and tight, clean argon above it, no pressure left", and no step or hold/],
  ["the drive lifted with its bolts in", (j) => move(j, "lift-off", "bolts"), /cannot come off with the bolt of the drive still on/],
  ["no hook on the drive", (j) => { delete s(j, "lift-off").lift; }, /the step does not say what lifts it/],
  ["no cap on the gate", (j) => { delete s(j, "lift-off").on; }, /the opening under the drive of the heavy rod: housing is left uncovered/],
  ["the new drive set down on the cap", (j) => { delete s(j, "lower").off; }, /goes back, and "Steel cap, bolted on the gate as a second barrier" is still there/],
  ["the seat not cleaned", (j) => { delete s(j, "seat").then; }, /"Seat clean, new seal in place", and no step or hold/],
  ["the new magnet not tried", (j) => { drop(j, "bench"); }, /"New drive tried on the bench: its magnet lets go within 0.2 s", and no step or hold/],
  ["current before the argon is measured", (j) => { s(j, "bolts-on").then!.shift(); }, /it needs "Argon tight at the foot of the drive, measured for an hour"/],
  ["the gate left shut", (j) => drop(j, "gate-open"), /J_gate does not stand where it stood before the work/],
  ["the rod drawn out without a sum", (j) => { delete s(j, "draw-out").hold; }, /it needs "The reactor stays shut down with this rod all the way out/],
  ["handed back without the timed test", (j) => { drop(j, "drop"); delete s(j, "hand-back").hold; }, /it needs "Rod in within 3 s of the order, timed three times"/],
  ["the rod left hanging above", (j) => drop(j, "drop"), /J_heavy does not stand where it stood before the work/],
];
const MISSED: [string, (j: Job) => void][] = [
  ["the rods read on their drives", (j) => say(j, "all-in", "on its own end switch below the core, not on its drive", "on its drive")],
  ["the hook fetched after the bolts are out", (j) => say(j, "bolts", "Hang the drive on the hook first, with the slings just tight, so that it cannot tip: it", "It")],
  ["the scale not read", (j) => say(j, "lift-off", " and read the scale: about 190 kg, and no more", "")],
  ["the spindle not locked open", (j) => say(j, "gate-open", " Lock the spindle there: a slide that creeps shut would catch the rod on its way in.", "")],
  ["the rod timed once only", (j) => say(j, "drop", "fetch the rod and do it twice more. All three times have to be alike within 0.2 s", "and that is all")],
];
const spoilt = (spoil: (j: Job) => void) => { const j = structuredClone(job); spoil(j); return faults(j, card); };
test("the job itself has no fault", () => expect(faults(job, card)).toEqual([]));
test("the cap covers the opening of the gate and leaves the seal round it free; the slide goes as far as the model has it", () => {
  const size = (group: string, name: string) => (Bun.TOML.parse(readFileSync(join(import.meta.dir, "../../assets/lead-shutdown-rods/params/drives.toml"), "utf8")) as Record<string, Record<string, { value: number | number[] }>>)[group]![name]!.value;
  expect(job.things!.cap!.wide! * 500).toBeWithin((size("gate", "ring") as number[])[0]!, (size("drive", "gasket") as number[])[0]!); expect(s(job, "gate-shut").set!.J_gate! * 1000).toBeCloseTo(size("gate", "travel") as number, 6);
});
describe("the check sees it", () => { test.each(SEEN)("%s", (_, spoil, says) => expect(spoilt(spoil).join("\n")).toMatch(says)); });
describe("the check cannot see it", () => { test.each(MISSED)("%s", (_, spoil) => expect(spoilt(spoil)).toEqual([])); });
