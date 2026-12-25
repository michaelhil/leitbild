// Mistakes planted in the job on the accumulator's check valve to see whether the check (shared/job.ts) notices. Planted by whoever wrote the job, so they prove less
// than those of somebody who had not seen it. Those in MISSED it cannot see: only somebody who knows the work can.
import { beforeAll, describe, expect, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { loadRoomLibrary } from "../../server/room-library.ts";
import type { ComponentCard } from "../../shared/component-card.ts";
import { faults, type Job, type JobStep } from "../../shared/job.ts";
import { readJob } from "../../generator/jobs.ts";

const job = readJob(readFileSync(join(import.meta.dir, "open-check-valve.toml"), "utf8"), "open-check-valve"); let card: ComponentCard;
beforeAll(async () => { const tmp = mkdtempSync(join(tmpdir(), "synergon-jobs-")); try { card = (await loadRoomLibrary(join(tmp, "build"))).cards.find((c) => c.id === "safety-injection-accumulator")!; } finally { rmSync(tmp, { recursive: true, force: true }); } }, 600_000);

const s = (j: Job, id: string): JobStep => { const x = j.steps.find((y) => y.id === id); if (!x) throw new Error(`the job has no step "${id}" any more`); return x; };
const drop = (j: Job, id: string) => { j.steps.splice(j.steps.indexOf(s(j, id)), 1); };
const move = (j: Job, id: string, before: string) => { const [x] = j.steps.splice(j.steps.indexOf(s(j, id)), 1); j.steps.splice(j.steps.indexOf(s(j, before)), 0, x!); };
/** Another phrase in what a step says. The phrase has to be there: a mistake that changes nothing proves nothing. */
const say = (j: Job, id: string, was: string, is: string) => { const x = s(j, id); if (!x.say.includes(was)) throw new Error(`the step "${id}" no longer says "${was}"`); x.say = x.say.replace(was, is); };

const SEEN: [string, (j: Job) => void, RegExp][] = [
  ["the isolation valve never shut", (j) => drop(j, "shut"), /"Isolation valve shut", and no step or hold/],
  ["its breaker not locked", (j) => drop(j, "lock"), /"Its breaker open, locked and tagged", and no step or hold/],
  ["the gas left in the tank behind one shut valve", (j) => drop(j, "vent"), /"No pressure in the tank, proved at its gauge and at the open vent", and no step or hold/],
  ["nobody looks at the test connections before the nuts come off", (j) => { delete s(j, "drain").hold; }, /"Pipe empty, shown at both test connections", and no step or hold/],
  ["the air not measured", (j) => { delete s(j, "nuts-off").hold; }, /"Air measured, enough oxygen", and no step or hold/],
  ["loop and tank can be filled while the body is open", (j) => { s(j, "drain").hold!.then.shift(); }, /"Valves that could refill the loop or the tank shut, locked and tagged", and no step or hold/],
  ["the cover lifted before its nuts are off", (j) => move(j, "open-up", "nuts-off"), /cannot come off with the check valve, stud[^\n]*still on/],
  ["no plate on the open body", (j) => { delete s(j, "open-up").on; }, /is left uncovered/],
  ["the plate left on when the flap goes back", (j) => { delete s(j, "close-up").off; }, /"Plate on the open body, wired on" is still there/],
  ["nobody but the fitters looks inside before it is closed", (j) => { delete s(j, "close-up").hold; }, /"Seat and flap clean, seen with a lamp by a second person", and no step or hold/],
  ["the leak test forgotten", (j) => drop(j, "leak-test"), /"Check valve lets nothing back, tested with pressure from the loop"/],
  ["nobody looks at the new joint while pressure stands on it", (j) => { const x = s(j, "leak-test"); x.then = x.then!.filter((y) => y !== "New joint of the cover dry with pressure on it"); }, /hand-back: it needs "New joint of the cover dry with pressure on it" \(before-running\)/],
  ["the isolation valve left shut", (j) => drop(j, "open"), /J_isolation does not stand where it stood before the work/],
  ["the valve open, and its breaker left closed", (j) => { delete s(j, "hand-back").hold; }, /"Its breaker open and locked again"/],
];
const MISSED: [string, (j: Job) => void][] = [
  ["the nitrogen let out into the room", (j) => say(j, "vent", "into the exhaust air of the building, not into the room", "into the room")],
  ["the lamp believed instead of the stem", (j) => say(j, "open", "look at the stem, not at the lamp", "look at the lamp")],
  ["the new joint looked at only while no pressure reaches it", (j) => say(j, "leak-test", " While that pressure stands on the flap, somebody, or a camera, looks at the new joint of the cover: it is the first pressure it gets, and a drop is a leak.", "")],
  ["the valve shut when the reactor already has less pressure than the gas", (j) => say(j, "shut", "while the reactor still has more pressure than", "when the reactor has less pressure than")],
];
const spoilt = (spoil: (j: Job) => void) => { const j = structuredClone(job); spoil(j); return faults(j, card); };
test("the job itself has no fault", () => expect(faults(job, card)).toEqual([]));
describe("the check sees it", () => { test.each(SEEN)("%s", (_, spoil, says) => expect(spoilt(spoil).join("\n")).toMatch(says)); });
describe("the check cannot see it", () => { test.each(MISSED)("%s", (_, spoil) => expect(spoilt(spoil)).toEqual([])); });
