// Mistakes planted in the job on a damper's drive to see whether the check (shared/job.ts) notices. Planted by whoever wrote the job, so they prove less than those of
// somebody who had not seen it. Those in MISSED it cannot see: only somebody who knows the work can.
import { beforeAll, describe, expect, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { loadRoomLibrary } from "../../server/room-library.ts";
import type { ComponentCard } from "../../shared/component-card.ts";
import { faults, type Job, type JobStep } from "../../shared/job.ts";
import { readJob } from "../../generator/jobs.ts";

const job = readJob(readFileSync(join(import.meta.dir, "change-damper-drive.toml"), "utf8"), "change-damper-drive"); let card: ComponentCard;
beforeAll(async () => { const tmp = mkdtempSync(join(tmpdir(), "synergon-jobs-")); try { card = (await loadRoomLibrary(join(tmp, "build"))).cards.find((c) => c.id === "vessel-air-cooling")!; } finally { rmSync(tmp, { recursive: true, force: true }); } }, 120_000);

const s = (j: Job, id: string): JobStep => { const x = j.steps.find((y) => y.id === id); if (!x) throw new Error(`the job has no step "${id}" any more`); return x; };
const drop = (j: Job, id: string) => { j.steps.splice(j.steps.indexOf(s(j, id)), 1); };
const move = (j: Job, id: string, before: string) => { const [x] = j.steps.splice(j.steps.indexOf(s(j, id)), 1); j.steps.splice(j.steps.indexOf(s(j, before)), 0, x!); };
/** Another phrase in what a step says. The phrase has to be there: a mistake that changes nothing proves nothing. */
const say = (j: Job, id: string, was: string, is: string) => { const x = s(j, id); if (!x.say.includes(was)) throw new Error(`the step "${id}" no longer says "${was}"`); x.say = x.say.replace(was, is); };

const SEEN: [string, (j: Job) => void, RegExp][] = [
  ["the breaker not locked", (j) => drop(j, "lock"), /"Breaker of the drive open, locked and tagged", and no step or hold/],
  ["the plug pulled without measuring", (j) => { delete s(j, "plug").hold; }, /"Cables of the drive measured dead", and no step or hold/],
  ["the leaf not pinned", (j) => drop(j, "pin"), /"Leaf open, held by its spring, and the pin is in", and no step or hold/],
  ["the bolts undone before the hoist holds the drive", (j) => move(j, "bolts", "hook"), /"Hoist holds the drive", and no step or hold/],
  ["the drive drawn off with its bolts still in", (j) => move(j, "drive-off", "bolts"), /the drive cannot come off with the bolt of the drive still on/],
  ["the drive lifted by hand", (j) => { delete s(j, "drive-off").lift; }, /weigh|kg/],
  ["a hoist that is too small", (j) => { j.gear!.hoist!.carries = 40; }, /can weigh \d+ kg, more than the 40 kg/],
  ["the clutch taken off through the drive", (j) => move(j, "clutch-off", "drive-off"), /the magnet clutch cannot come off with the drive still on/],
  ["the new drive put on without a look at its pointer", (j) => { delete s(j, "clutch-on").then; delete s(j, "drive-on").hold; delete s(j, "drive-on").critical; }, /"Drive stands at open, the same as the leaf", and no step or hold/],
  ["power before the plug is locked", (j) => { delete s(j, "plug-on").then; }, /it needs "Bolts of the drive tight, plug locked"/],
  ["power while the pin is still in", (j) => { delete s(j, "power").hold; }, /it needs "People, tools and pin away from the leaf"/],
  ["the spring not tried at the end", (j) => { drop(j, "drop"); }, /J_leaf|already/],
  ["handed back without asking whether the spring opened it", (j) => { delete s(j, "hand-back").hold; delete s(j, "hand-back").critical; }, /it needs "Leaf falls open by its spring when the clutch has no power"/],
  ["the hoist left on the drive", (j) => { delete s(j, "fasten").ends; }, /Hoist holds the drive/],
  ["the damper handed back open", (j) => { delete s(j, "hand-back").set; }, /J_leaf/],
];
const MISSED: [string, (j: Job) => void][] = [
  ["the spring not proved before the work: the motor opens the leaf", (j) => say(j, "fall", "by the spring alone, and", "and")],
  ["the job done in the days after a shutdown", (j) => say(j, "ask", " Then this job has to wait.", "")],
  ["grease on the clutch", (j) => say(j, "clutch-on", " No grease on its faces.", "")],
  ["the neighbour's breaker opened", (j) => say(j, "lock", "Read the number on the breaker and on the drive aloud: four drives look the same. ", "")],
];
const spoilt = (spoil: (j: Job) => void) => { const j = structuredClone(job); spoil(j); return faults(j, card); };
test("the job itself has no fault", () => expect(faults(job, card)).toEqual([]));
describe("the check sees it", () => { test.each(SEEN)("%s", (_, spoil, says) => expect(spoilt(spoil).join("\n")).toMatch(says)); });
describe("the check cannot see it", () => { test.each(MISSED)("%s", (_, spoil) => expect(spoilt(spoil)).toEqual([])); });
