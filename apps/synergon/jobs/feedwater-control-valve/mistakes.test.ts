// Mistakes planted in the job on the feedwater control valve to see whether the check (shared/job.ts) notices. Planted by whoever wrote the job, so they prove less
// than those of somebody who had not seen it. Those in MISSED it cannot see: only somebody who knows the work can.
import { beforeAll, describe, expect, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { loadRoomLibrary } from "../../server/room-library.ts";
import type { ComponentCard } from "../../shared/component-card.ts";
import { faults, type Job, type JobStep } from "../../shared/job.ts";
import { readJob } from "../../generator/jobs.ts";

const job = readJob(readFileSync(join(import.meta.dir, "renew-diaphragm.toml"), "utf8"), "renew-diaphragm"); let card: ComponentCard;
beforeAll(async () => { const tmp = mkdtempSync(join(tmpdir(), "synergon-jobs-")); try { card = (await loadRoomLibrary(join(tmp, "build"))).cards.find((c) => c.id === "feedwater-control-valve")!; } finally { rmSync(tmp, { recursive: true, force: true }); } }, 120_000);

const s = (j: Job, id: string): JobStep => { const x = j.steps.find((y) => y.id === id); if (!x) throw new Error(`the job has no step "${id}" any more`); return x; };
const drop = (j: Job, id: string) => { j.steps.splice(j.steps.indexOf(s(j, id)), 1); };
const move = (j: Job, id: string, before: string) => { const [x] = j.steps.splice(j.steps.indexOf(s(j, id)), 1); j.steps.splice(j.steps.indexOf(s(j, before)), 0, x!); };
/** Another phrase in what a step says. The phrase has to be there: a mistake that changes nothing proves nothing. */
const say = (j: Job, id: string, was: string, is: string) => { const x = s(j, id); if (!x.say.includes(was)) throw new Error(`the step "${id}" no longer says "${was}"`); x.say = x.say.replace(was, is); };

const SEEN: [string, (j: Job) => void, RegExp][] = [
  ["the air not shut off", (j) => drop(j, "air-off"), /"Air shut off, vented, locked and tagged", and no step or hold/],
  ["nobody measures how hot the valve is", (j) => drop(j, "measure"), /"Body, bonnet and pipe measured, none hotter than 50 °C", and no step or hold/],
  ["the spring still pressed when the bolts come out", (j) => drop(j, "spring-off"), /"Spring relieved, its turns counted", and no step or hold/],
  ["nobody looks at the gauges", (j) => { delete s(j, "bolts-off").hold; }, /"Gauges at zero, the drain of the air open", and no step or hold/],
  ["the upper half lifted before its bolts are out", (j) => move(j, "open-up", "bolts-off"), /cannot come off with the bolt of the casing still on/],
  ["fingers in the joint", (j) => { delete s(j, "open-up").hold; }, /"Two people hold the upper half of the casing, fingers out of the joint", and no step or hold/],
  ["the joint not cleaned", (j) => { delete s(j, "look").then; }, /"Faces of both casings clean and dry, without sealant", and no step or hold/],
  ["an old diaphragm put in unseen", (j) => { delete s(j, "close-up").hold; }, /"New diaphragm checked for type, age and cracks", and no step or hold/],
  ["the diaphragm forgotten when the upper half goes on", (j) => { s(j, "close-up").on = s(j, "close-up").on!.filter((x) => x !== "diaphragm"); }, /diaphragm/],
  ["the bolts not tightened to their torque", (j) => { delete s(j, "bolts-on").then; }, /"Casing bolts tightened crosswise to their torque"/],
  ["the spring not set back", (j) => drop(j, "spring-on"), /"Spring set back by the counted turns"/],
  ["the demand never compared with the stem", (j) => { delete s(j, "stroke").then; }, /"Stem follows the demand, compared at the valve at five places"/],
  ["the valve left standing open", (j) => { delete s(j, "shut-test").set; }, /J_stem does not stand where it stood before the work/],
  ["handed back without anybody asking", (j) => { delete s(j, "hand-back").hold; }, /hand-back: this step is critical, and nobody is asked before it/],
];
const MISSED: [string, (j: Job) => void][] = [
  ["sealant smeared on the joint", (j) => say(j, "look", "No grease, no sealant: they let the rubber slide out of the joint.", "A little sealant helps.")],
  ["the demand read twice, and the stem never", (j) => say(j, "stroke", "reads the pointer", "reads the demand")],
  ["the second look left to the fitter who did the work", (j) => { s(j, "close-up").hold!.by = "the fitter"; }],
  ["a limit three times too hot", (j) => say(j, "measure", "None may be hotter than 50 °C", "None may be hotter than 150 °C")],
  ["the bolts undone from the pipe, without the platform", (j) => say(j, "bolts-off", "work from there, one of you on each side, never from the pipe", "stand on the pipe")],
];
const spoilt = (spoil: (j: Job) => void) => { const j = structuredClone(job); spoil(j); return faults(j, card); };
test("the job itself has no fault", () => expect(faults(job, card)).toEqual([]));
describe("the check sees it", () => { test.each(SEEN)("%s", (_, spoil, says) => expect(spoilt(spoil).join("\n")).toMatch(says)); });
describe("the check cannot see it", () => { test.each(MISSED)("%s", (_, spoil) => expect(spoilt(spoil)).toEqual([])); });
