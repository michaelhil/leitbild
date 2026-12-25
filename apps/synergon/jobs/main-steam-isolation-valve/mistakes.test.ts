// Mistakes planted in the job on the main steam isolation valve to see whether the check (shared/job.ts) notices. Planted by whoever wrote the job, so they prove
// less than those of somebody who had not seen it. Those in MISSED it cannot see: only somebody who knows the work can.
import { beforeAll, describe, expect, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { loadRoomLibrary } from "../../server/room-library.ts";
import type { ComponentCard } from "../../shared/component-card.ts";
import { faults, type Job, type JobStep } from "../../shared/job.ts";
import { readJob } from "../../generator/jobs.ts";

const job = readJob(readFileSync(join(import.meta.dir, "renew-dump-valve.toml"), "utf8"), "renew-dump-valve"); let card: ComponentCard;
beforeAll(async () => { const tmp = mkdtempSync(join(tmpdir(), "synergon-jobs-")); try { card = (await loadRoomLibrary(join(tmp, "build"))).cards.find((c) => c.id === "main-steam-isolation-valve")!; } finally { rmSync(tmp, { recursive: true, force: true }); } }, 120_000);

const s = (j: Job, id: string): JobStep => { const x = j.steps.find((y) => y.id === id); if (!x) throw new Error(`the job has no step "${id}" any more`); return x; };
const drop = (j: Job, id: string) => { j.steps.splice(j.steps.indexOf(s(j, id)), 1); };
const move = (j: Job, id: string, before: string) => { const [x] = j.steps.splice(j.steps.indexOf(s(j, id)), 1); j.steps.splice(j.steps.indexOf(s(j, before)), 0, x!); };
/** Another phrase in what a step says. The phrase has to be there: a mistake that changes nothing proves nothing. */
const say = (j: Job, id: string, was: string, is: string) => { const x = s(j, id); if (!x.say.includes(was)) throw new Error(`the step "${id}" no longer says "${was}"`); x.say = x.say.replace(was, is); };

const SEEN: [string, (j: Job) => void, RegExp][] = [
  ["the steam pipe not shown to be empty", (j) => { j.start = j.start.filter((x) => !x.startsWith("Steam pipe")); }, /"Steam pipe without pressure, shown at an open drain", and no step or hold/],
  ["the work begun with the gate up", (j) => drop(j, "shut"), /"Valve shut, seen at the stem", and no step or hold/],
  ["the gas not let off", (j) => drop(j, "vent-gas"), /"Gas let off, its vent open and tagged", and no step or hold/],
  ["the gas let off without asking where the hose ends", (j) => { delete s(j, "vent-gas").hold; }, /vent-gas: this step is critical, and nobody is asked before it/],
  ["the trains not locked", (j) => { s(j, "lock").then!.pop(); }, /"Power of both trains off, locked and tagged", and no step or hold/],
  ["the pump locked only after the valve is off", (j) => move(j, "lock", "clean"), /"Power of the oil pump off, locked and tagged", and no step or hold/],
  ["nobody looks at the oil drain", (j) => { delete s(j, "off").hold; }, /"Oil side without pressure, shown at its open drain", and no step or hold/],
  ["the cover left on when the new valve goes on", (j) => { delete s(j, "on").off; }, /"Cover plate over the open hole in the cylinder" is still there/],
  ["nobody but the fitters looks at the face", (j) => { delete s(j, "on").hold; }, /"Face and hole clean, new rings laid in, seen by a second person", and no step or hold/],
  ["the valve lifted by hand", (j) => { delete s(j, "off").lift; }, /can weigh 110 kg, and the step does not say what lifts it/],
  ["no waiting for a day", (j) => { delete s(j, "gas").then; }, /"Gas filled and its pressure the same after a day"/],
  ["train B not tested", (j) => drop(j, "shut-b"), /"Valve shut by each train alone, all the way, within its time"/],
  ["the lamps not compared with the gate", (j) => { delete s(j, "raise-last").then; }, /"Lamps compared with the gate itself, at both ends"/],
  ["the valve left shut at the end", (j) => { delete s(j, "raise-last").set; }, /J_gate does not stand where it stood before the work/],
];
const MISSED: [string, (j: Job) => void][] = [
  ["the open hole never covered", (j) => { delete s(j, "off").on; delete s(j, "on").off; }],
  ["the full charge of an open valve filled into a shut one", (j) => say(j, "gas", "about 9 MPa now, not 17.2", "17.2 MPa")],
  ["both trains left on in the test of one", (j) => say(j, "shut-a", "switch the power of train B off again: it must not help", "leave both switched on")],
  ["the second look left to the fitter who did the work", (j) => { s(j, "on").hold!.by = "the fitter"; }],
  ["the dump valve changed from a ladder", (j) => say(j, "off", "Work from the middle deck", "Work from a ladder")],
  ["the cable taken off without a test that it is dead", (j) => say(j, "lock", "tests that the cable of train B is dead, with a tester tried on a live circuit before and after, and only then takes it off", "takes the cable of train B off")],
];
const spoilt = (spoil: (j: Job) => void) => { const j = structuredClone(job); spoil(j); return faults(j, card); };
test("the job itself has no fault", () => expect(faults(job, card)).toEqual([]));
describe("the check sees it", () => { test.each(SEEN)("%s", (_, spoil, says) => expect(spoilt(spoil).join("\n")).toMatch(says)); });
describe("the check cannot see it", () => { test.each(MISSED)("%s", (_, spoil) => expect(spoilt(spoil)).toEqual([])); });
