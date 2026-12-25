// Mistakes planted in the job on the turbine-driven pump to see whether the check (shared/job.ts) notices. Planted by whoever wrote the job, so they prove less than
// those of somebody who had not seen it. Those in MISSED it cannot see: only somebody who knows the work can.
import { beforeAll, describe, expect, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { loadRoomLibrary } from "../../server/room-library.ts";
import type { ComponentCard } from "../../shared/component-card.ts";
import { faults, type Job, type JobStep } from "../../shared/job.ts";
import { readJob } from "../../generator/jobs.ts";

const job = readJob(readFileSync(join(import.meta.dir, "run-by-hand.toml"), "utf8"), "run-by-hand"); let card: ComponentCard;
beforeAll(async () => { const tmp = mkdtempSync(join(tmpdir(), "synergon-jobs-")); try { card = (await loadRoomLibrary(join(tmp, "build"))).cards.find((c) => c.id === "turbine-driven-feedwater-pump")!; } finally { rmSync(tmp, { recursive: true, force: true }); } }, 120_000);

const s = (j: Job, id: string): JobStep => { const x = j.steps.find((y) => y.id === id); if (!x) throw new Error(`the job has no step "${id}" any more`); return x; };
const drop = (j: Job, id: string) => { j.steps.splice(j.steps.indexOf(s(j, id)), 1); };
const move = (j: Job, id: string, before: string) => { const [x] = j.steps.splice(j.steps.indexOf(s(j, id)), 1); j.steps.splice(j.steps.indexOf(s(j, before)), 0, x!); };
/** Another phrase in what a step says. The phrase has to be there: a mistake that changes nothing proves nothing. */
const say = (j: Job, id: string, was: string, is: string) => { const x = s(j, id); if (!x.say.includes(was)) throw new Error(`the step "${id}" no longer says "${was}"`); x.say = x.say.replace(was, is); };

const SEEN: [string, (j: Job) => void, RegExp][] = [
  ["nobody tries the radio", (j) => drop(j, "call"), /open: it needs "Control room answers on the radio"/],
  ["a hand in the lever while nobody has looked whether the valve is shut", (j) => drop(j, "still"), /lift: it needs "Trip valve seen shut, shaft seen standing still"/],
  ["a hand in the lever with nobody at the trip valve", (j) => { delete s(j, "lift").hold; }, /lift: it needs "A second person stays at the trip valve/],
  ["the trip valve's motor left on while a hand is in the lever", (j) => { s(j, "latch").then!.pop(); }, /lift: it needs "Breaker of the trip valve's motor open, locked and tagged"/],
  ["the steam line not drained", (j) => { drop(j, "drain"); drop(j, "drain-shut"); }, /open: it needs "Steam line blown dry, its drain shut"/],
  ["the drain left open", (j) => { delete s(j, "drain-shut").set; }, /J_drain does not stand where it stood/],
  ["the stem never looked at", (j) => drop(j, "lift"), /open: it needs "Stem of the governor valve shows two inches"/],
  ["steam before the pressure to aim at is known", (j) => move(j, "pressure", "stop"), /open: it needs "Highest generator pressure known"/],
  ["the lever lifted after the trip valve is open", (j) => move(j, "lift", "hold"), /open: it needs "Stem of the governor valve shows two inches"/],
  ["nobody asks whether hands are out before steam comes", (j) => { delete s(j, "open").hold; }, /open: it needs "Nobody at the shaft, the lever or the exhaust"/],
  ["one person alone opens the valve", (j) => { s(j, "open").who = ["1 operator"]; }, /open: this step is critical, and it does not name at least two people/],
  ["the trip valve left shut at the end", (j) => drop(j, "stand-by"), /J_trip is not where the work is meant to leave it/],
  ["the tags left on the supply valves", (j) => { s(j, "hand-back").ends!.pop(); }, /"Steam supply valves shut and tagged" is still so/],
  ["the normal control supply forgotten", (j) => { s(j, "ready").then!.pop(); }, /"Normal control supply on again"/],
];
const MISSED: [string, (j: Job) => void][] = [
  ["the wheel turned the wrong way", (j) => say(j, "open", "anticlockwise", "clockwise")],
  ["a bar on the hand wheel when the disc does not come", (j) => say(j, "open", "Do not force it, and never put a bar on the wheel.", "Put a bar on the wheel.")],
  ["the wheel turned from the floor, 2.16 m up", (j) => say(j, "gauge", "Climb onto the platform beside the valve, 0.8 m high, as the trip-and-throttle valve of this library has it.", "Reach up for it.")],
  ["the valve opened in one go", (j) => say(j, "open", "a little at a time, and wait each time", "all the way, and wait")],
  ["the pump held below the pressure of the generators", (j) => say(j, "hold", "more than the highest generator", "less than the highest generator")],
];
const spoilt = (spoil: (j: Job) => void) => { const j = structuredClone(job); spoil(j); return faults(j, card); };
test("the job itself has no fault", () => expect(faults(job, card)).toEqual([]));
describe("the check sees it", () => { test.each(SEEN)("%s", (_, spoil, says) => expect(spoilt(spoil).join("\n")).toMatch(says)); });
describe("the check cannot see it", () => { test.each(MISSED)("%s", (_, spoil) => expect(spoilt(spoil)).toEqual([])); });
