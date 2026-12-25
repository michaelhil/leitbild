// Mistakes planted in the job on the safety injection pump to see whether the check (shared/job.ts) notices. Planted by whoever wrote the job, so they prove less than
// those of somebody who had not seen it. Those in MISSED it cannot see: only somebody who knows the work can.
import { beforeAll, describe, expect, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { loadRoomLibrary } from "../../server/room-library.ts";
import type { ComponentCard } from "../../shared/component-card.ts";
import { faults, type Job, type JobStep } from "../../shared/job.ts";
import { readJob } from "../../generator/jobs.ts";

const job = readJob(readFileSync(join(import.meta.dir, "change-inside.toml"), "utf8"), "change-inside"); let card: ComponentCard;
beforeAll(async () => { const tmp = mkdtempSync(join(tmpdir(), "synergon-jobs-")); try { card = (await loadRoomLibrary(join(tmp, "build"))).cards.find((c) => c.id === "safety-injection-pump")!; } finally { rmSync(tmp, { recursive: true, force: true }); } }, 120_000);

const s = (j: Job, id: string): JobStep => { const x = j.steps.find((y) => y.id === id); if (!x) throw new Error(`the job has no step "${id}" any more`); return x; };
const drop = (j: Job, id: string) => { j.steps.splice(j.steps.indexOf(s(j, id)), 1); };
const move = (j: Job, id: string, before: string) => { const [x] = j.steps.splice(j.steps.indexOf(s(j, id)), 1); j.steps.splice(j.steps.indexOf(s(j, before)), 0, x!); };
/** Another phrase in what a step says. The phrase has to be there: a mistake that changes nothing proves nothing. */
const say = (j: Job, id: string, was: string, is: string) => { const x = s(j, id); if (!x.say.includes(was)) throw new Error(`the step "${id}" no longer says "${was}"`); x.say = x.say.replace(was, is); };

const SEEN: [string, (j: Job) => void, RegExp][] = [
  ["the pump taken away without a word to the control room", (j) => { delete s(j, "off").hold; }, /"Control room has released this pump, and the other one stands ready", and no step or hold/],
  ["the pump never switched off", (j) => drop(j, "off"), /"Breaker of the motor open, locked and tagged", and no step or hold/],
  ["the barrel not emptied", (j) => drop(j, "empty"), /"Barrel empty, vent and drain open and dry", and no step or hold/],
  ["the start switch not tried", (j) => { s(j, "empty").then!.pop(); }, /"Motor checked dead: start switch turned, and nothing moves", and no step or hold/],
  ["the bearing drawn off with the coupling still on", (j) => move(j, "bearing", "coupling"), /cannot come off with the coupling half on the pump's shaft still on/],
  ["the inside drawn out before the bolts are off", (j) => move(j, "draw-out", "bolts"), /the inner casing, lower half cannot come off with the bolts of the outer cover, with their nuts still on/],
  ["560 kg lifted by hand", (j) => { delete s(j, "draw-out").lift; }, /can weigh \d+ kg, and the step does not say what lifts it/],
  ["a crane that carries too little", (j) => { j.gear!.crane!.carries = 500; }, /more than the 500 kg/],
  ["nobody but the fitters looks inside and at the nut", (j) => { delete s(j, "put-in").hold; }, /"Locknut of the new shaft locked, seen by a second person", and no step or hold/],
  ["the guard left off the coupling", (j) => drop(j, "guard-on"), /at the end: still off: coupling guard/],
  ["the pump not vented", (j) => { s(j, "fill").then!.shift(); }, /"Pump filled, and vented until no more gas comes"/],
  ["the return line left shut", (j) => { delete s(j, "fill").set; }, /J_return does not stand where it stood before the work/],
  ["nobody looks at the return valve itself", (j) => { s(j, "fill").then!.pop(); }, /"Return line open, seen at the valve itself"/],
  ["the motor's power back before the pump is full", (j) => move(j, "power-on", "fill"), /it needs "Pump filled, and vented until no more gas comes"/],
  ["the pump handed back without its test", (j) => drop(j, "test"), /it needs "Test run passed: the pump stays cool on its return line"/],
];
const MISSED: [string, (j: Job) => void][] = [
  ["no lid on the open barrel", (j) => say(j, "draw-out", " Then bolt the lid on the barrel.", "")],
  ["the slings not moved when the inside is half out", (j) => say(j, "draw-out", "move the slings so that it hangs level on two, and only then draw", "and draw")],
  ["the test ended when the lamp is on and the pressure is right", (j) => say(j, "test", "Lay a hand on it every minute", "Look at the lamp every minute")],
  ["the shaft measured at one end", (j) => say(j, "bearing-on", "at each end", "at one end")],
  ["the nut looked at by the fitter who locked it", (j) => { s(j, "put-in").hold!.by = "the fitter"; }],
  ["the guard set before the pump is vented, so that nobody can turn the shaft", (j) => move(j, "guard-on", "fill")],
  ["the oil of the outer bearing forgotten", (j) => say(j, "bearing-on", "connect the oil pipes of both bearings and fill both with fresh oil", "connect the oil pipes and fill in fresh oil")],
];
const spoilt = (spoil: (j: Job) => void) => { const j = structuredClone(job); spoil(j); return faults(j, card); };
test("the job itself has no fault", () => expect(faults(job, card)).toEqual([]));
describe("the check sees it", () => { test.each(SEEN)("%s", (_, spoil, says) => expect(spoilt(spoil).join("\n")).toMatch(says)); });
describe("the check cannot see it", () => { test.each(MISSED)("%s", (_, spoil) => expect(spoilt(spoil)).toEqual([])); });
