// The job on the control rod drive: mistakes a planner could write into it, each planted here. What the check cannot see is written down too.
import { beforeAll, describe, expect, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { loadRoomLibrary } from "../../server/room-library.ts";
import type { ComponentCard } from "../../shared/component-card.ts";
import { faults, type Job, type JobStep } from "../../shared/job.ts";
import { readJob } from "../../generator/jobs.ts";

const job = readJob(readFileSync(join(import.meta.dir, "change-coil-stack.toml"), "utf8"), "change-coil-stack"); let card: ComponentCard;
beforeAll(async () => { const tmp = mkdtempSync(join(tmpdir(), "synergon-jobs-")); try { card = (await loadRoomLibrary(join(tmp, "build"))).cards.find((c) => c.id === "control-rod-drive")!; } finally { rmSync(tmp, { recursive: true, force: true }); } }, 120_000);

const s = (j: Job, id: string): JobStep => { const x = j.steps.find((y) => y.id === id); if (!x) throw new Error(`the job has no step "${id}" any more`); return x; };
const drop = (j: Job, id: string) => { j.steps.splice(j.steps.indexOf(s(j, id)), 1); };
const move = (j: Job, id: string, before: string) => { const [x] = j.steps.splice(j.steps.indexOf(s(j, id)), 1); j.steps.splice(j.steps.indexOf(s(j, before)), 0, x!); };
/** Another phrase in what a step says. The phrase has to be there: a mistake that changes nothing proves nothing. */
const say = (j: Job, id: string, was: string, is: string) => { const x = s(j, id); if (!x.say.includes(was)) throw new Error(`the step "${id}" no longer says "${was}"`); x.say = x.say.replace(was, is); };

const SEEN: [string, (j: Job) => void, RegExp][] = [
  ["nobody reads the position indicator before the breakers open", (j) => { delete s(j, "lock").hold; }, /"Every rod on the bottom, read on the position indicator", and no step or hold/],
  ["the fuses forgotten", (j) => drop(j, "fuses"), /"Fuses of this drive out", and no step or hold/],
  ["the cable not proved dead", (j) => { delete s(j, "unplug").hold; }, /"Cable proved dead at all six pins", and no step or hold/],
  ["the connectors opened before the breakers", (j) => move(j, "unplug", "lock"), /"Trip breakers open, locked and tagged", and no step or hold/],
  ["the stack pulled up under the coils of the indicator", (j) => move(j, "stack-off", "indicator-off"), /the coil stack cannot come off with the coils of the position indicator still on/],
  ["the stack lifted by hand", (j) => { delete s(j, "stack-off").lift; }, /the coil stack can weigh 265 kg, and the step does not say what lifts it/],
  ["nobody asked before the stack is lifted", (j) => { delete s(j, "stack-off").hold; }, /"Nobody under the load, nothing hooked on the housing", and no step or hold/],
  ["the housing not looked at", (j) => drop(j, "look"), /"Housing clean and dry, seen all round", and no step or hold/],
  ["the new stack goes up without a test", (j) => drop(j, "test-new"), /"New stack tested: resistance, insulation, direction of the three coils", and no step or hold/],
  ["current while somebody is on the platform or on the head", (j) => { delete s(j, "power").hold; }, /power: .*nobody has said yet: "Nobody on the platform over the drives or on the reactor's head"/],
  ["the coils of the indicator left off", (j) => drop(j, "indicator-on"), /still off: coils of the position indicator/],
  ["no look at counter and indicator after ten steps", (j) => { delete s(j, "ten-steps").then; }, /"Counter and indicator agree after ten steps" \(before-startup\)/],
  ["the rod moved before the reactor engineer has said that the reactor stays shut down", (j) => { delete s(j, "ten-steps").hold; }, /ten-steps: .*"The reactor stays shut down with this rod all the way out, confirmed by the reactor engineer"/],
  ["the fall not timed", (j) => { delete s(j, "fall").then; }, /"Cold fall timed: under 2.7 s" \(before-startup\)/],
  ["the rod left at the top", (j) => { delete s(j, "fall").set!.J_rod; }, /J_rod does not stand where it stood before the work/],
];
const MISSED: [string, (j: Job) => void][] = [
  ["the counter read where the indicator is meant", (j) => { s(j, "lock").hold!.ask = "Does the counter say zero for every one of the 53 rods?"; }],
  ["the resistance measured while the stationary coil has current", (j) => say(j, "find", "Nothing is measured on the coils yet", "Measure their resistance from the cabinet now")],
  ["the stack lifted by its box of leads, with no lifting eyes", (j) => say(j, "stack-off", "screw two lifting eyes into opposite corners of the top of the stack, and hang them on the small beam of the hoist", "hook the hoist on the box of the leads")],
  ["somebody climbs down between the drives to look", (j) => say(j, "look", "Lower a camera with a lamp on a pole from the platform, and look", "Climb down between the drives with a lamp, and look")],
  ["the clock started by the button", (j) => say(j, "fall", "when the voltage of the coil goes, not when somebody presses the button", "when somebody presses the button")],
  ["a cold stack over a hot housing", (j) => say(j, "stack-on", "The housing is cold today.", "The housing is hot today.")],
];
const spoilt = (spoil: (j: Job) => void) => { const j = structuredClone(job); spoil(j); return faults(j, card); };
test("the job itself has no fault", () => expect(faults(job, card)).toEqual([]));
describe("the check sees it", () => { test.each(SEEN)("%s", (_, spoil, says) => expect(spoilt(spoil).join("\n")).toMatch(says)); });
describe("the check cannot see it", () => { test.each(MISSED)("%s", (_, spoil) => expect(spoilt(spoil)).toEqual([])); });
