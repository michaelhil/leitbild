// Mistakes planted in the job on the relief valve to see whether the check (shared/job.ts) notices. Planted by whoever wrote the job, so they prove less than
// those of somebody who had not seen it. Those in MISSED it cannot see: only somebody who knows the work can.
import { beforeAll, describe, expect, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { loadRoomLibrary } from "../../server/room-library.ts";
import type { ComponentCard } from "../../shared/component-card.ts";
import { faults, type Job, type JobStep } from "../../shared/job.ts";
import { readJob } from "../../generator/jobs.ts";

const job = readJob(readFileSync(join(import.meta.dir, "renew-inside.toml"), "utf8"), "renew-inside"); let card: ComponentCard;
beforeAll(async () => { const tmp = mkdtempSync(join(tmpdir(), "synergon-jobs-")); try { card = (await loadRoomLibrary(join(tmp, "build"))).cards.find((c) => c.id === "pressurizer-relief-valve")!; } finally { rmSync(tmp, { recursive: true, force: true }); } }, 120_000);

const s = (j: Job, id: string): JobStep => { const x = j.steps.find((y) => y.id === id); if (!x) throw new Error(`the job has no step "${id}" any more`); return x; };
const drop = (j: Job, id: string) => { j.steps.splice(j.steps.indexOf(s(j, id)), 1); };
const move = (j: Job, id: string, before: string) => { const [x] = j.steps.splice(j.steps.indexOf(s(j, id)), 1); j.steps.splice(j.steps.indexOf(s(j, before)), 0, x!); };
/** Another phrase in what a step says. The phrase has to be there: a mistake that changes nothing proves nothing. */
const say = (j: Job, id: string, was: string, is: string) => { const x = s(j, id); if (!x.say.includes(was)) throw new Error(`the step "${id}" no longer says "${was}"`); x.say = x.say.replace(was, is); };

const SEEN: [string, (j: Job) => void, RegExp][] = [
  ["the pressurizer not open to air when the work begins", (j) => { j.start = j.start.filter((x) => !x.startsWith("Pressurizer")); }, /"Pressurizer open to air, seen at its vent", and no step or hold/],
  ["the block valve never shut", (j) => drop(j, "shut-block"), /"Block valve shut by its motor", and no step or hold/],
  ["the nitrogen forgotten", (j) => { s(j, "lock").then!.pop(); }, /"Nitrogen of the relief tank shut off from the tailpipe", and no step or hold/],
  ["nobody shows that the relief tank is vented and the air at the valve is good", (j) => { const h = s(j, "nuts-off").hold!; h.then = h.then.filter((x) => !x.startsWith("Relief tank")); }, /"Relief tank without pressure, its vent open; air at the valve measured", and no step or hold/],
  ["nobody looks at the drain before the nuts come off", (j) => { delete s(j, "nuts-off").hold; }, /"Line between the two valves empty, shown at its drain", and no step or hold/],
  ["the bonnet lifted before its nuts are off", (j) => move(j, "open-up", "nuts-off"), /the bonnet with the chamber and the pilot's tube cannot come off with the bonnet stud with its nut still on/],
  ["the coil still on when the bonnet is lifted", (j) => move(j, "coil-off", "seat"), /cannot come off with the coil in its housing still on/],
  ["no cover on the open body", (j) => { delete s(j, "open-up").on; }, /is left uncovered/],
  ["the cover left on when the disc goes back", (j) => { delete s(j, "close-up").off; }, /"Cover plate on the open body, wired on" is still there/],
  ["nobody but the fitters looks inside before it is closed", (j) => { delete s(j, "close-up").hold; }, /"Seat and body clean, seen with a lamp by a second person", and no step or hold/],
  ["the pilot left out when the bonnet goes back", (j) => { s(j, "close-up").on = s(j, "close-up").on!.filter((x) => x !== "pilot"); }, /still off: pilot with its plunger/],
  ["the block valve left shut at the end", (j) => { delete s(j, "open-block").set; }, /J_block does not stand where it stood before the work/],
  ["the noise and the temperature not tested before the line is handed back", (j) => { delete s(j, "signals").then; }, /"Lamp, noise and temperature each tested from the control room"/],
  ["the vent of the pressurizer shut without anybody asking", (j) => { delete s(j, "hand-back").hold; }, /hand-back: this step is critical, and nobody is asked before it/],
];
const MISSED: [string, (j: Job) => void][] = [
  ["the lamp taken as proof that the valve has opened", (j) => say(j, "stroke", "and nothing about the disc", "and the whole valve")],
  ["the second look left to the fitter who did the work", (j) => { s(j, "close-up").hold!.by = "the fitter"; }],
  ["the oxygen meter taken away while the body is open", (j) => say(j, "open-up", "The oxygen meter stays at the open body", "The oxygen meter can go now")],
  ["the coil tested ten times instead of once", (j) => say(j, "stroke", "from the control room, once.", "from the control room, ten times.")],
];
const spoilt = (spoil: (j: Job) => void) => { const j = structuredClone(job); spoil(j); return faults(j, card); };
test("the job itself has no fault", () => expect(faults(job, card)).toEqual([]));
describe("the check sees it", () => { test.each(SEEN)("%s", (_, spoil, says) => expect(spoilt(spoil).join("\n")).toMatch(says)); });
describe("the check cannot see it", () => { test.each(MISSED)("%s", (_, spoil) => expect(spoilt(spoil)).toEqual([])); });
