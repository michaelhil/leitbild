// Mistakes a maintenance planner could make in the heater job, planted to see whether the check (shared/job.ts) notices. Those in MISSED it
// cannot see: only somebody who knows the work can. The list is here so that nobody takes the check for more than it is.
import { beforeAll, describe, expect, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { loadRoomLibrary } from "../../server/room-library.ts";
import type { ComponentCard } from "../../shared/component-card.ts";
import { faults, type Job, type JobStep } from "../../shared/job.ts";
import { readJob } from "../../generator/jobs.ts";

const job = readJob(readFileSync(join(import.meta.dir, "replace-heater.toml"), "utf8"), "replace-heater"); let card: ComponentCard;
beforeAll(async () => { const tmp = mkdtempSync(join(tmpdir(), "synergon-jobs-")); try { card = (await loadRoomLibrary(join(tmp, "build"))).cards.find((c) => c.id === "coolant-pressurizer")!; } finally { rmSync(tmp, { recursive: true, force: true }); } }, 600_000);

const s = (j: Job, id: string): JobStep => { const x = j.steps.find((y) => y.id === id); if (!x) throw new Error(`the job has no step "${id}" any more`); return x; }, at = (j: Job, id: string) => j.steps.indexOf(s(j, id));
const drop = (j: Job, id: string) => { j.steps.splice(at(j, id), 1); };
const move = (j: Job, id: string, before: string) => { const [x] = j.steps.splice(at(j, id), 1); j.steps.splice(at(j, before), 0, x!); };
/** Other words in a step. They have to be there: a text that has changed must not make a mistake vanish unseen. */
const reword = (j: Job, id: string, old: string, now: string) => { const x = s(j, id); if (!x.say.includes(old)) throw new Error(`${id} does not say "${old}" any more`); x.say = x.say.replace(old, now); };
const LOCK = "Heater breakers locked off", DRY = "Vessel drained and dry";

const SEEN: [string, (j: Job) => void, RegExp][] = [
  ["nobody asks whether the vent is open before the manway", (j) => { delete s(j, "studs-off").hold; }, /cover-off: before the manway cover is lifted: "No pressure in the vessel, proved at an open vent"/],
  ["the cover lifted with its studs still in", (j) => drop(j, "studs-off"), /cover-off: the manway cover cannot come off with the manway studs still on/],
  ["a chain hoist for 500 kg, as the cover weighs 440", (j) => { j.gear!.jib!.carries = 500; }, /cover-off: the manway cover can weigh 540 kg, more than the 500 kg/],
  ["the manway left open while the entry is fetched", (j) => { delete s(j, "cover-off").on; s(j, "dry-and-shut").on = ["guarded-entry"]; }, /cover-off: the opening under the manway cover is left uncovered/],
  ["somebody goes in, and nobody asks about spray, filling and nitrogen", (j) => { s(j, "dry-and-shut").hold!.then = [LOCK]; }, /heater-out: before the one heater is lifted: "Every line that can bring water or gas in locked off"/],
  ["the way to the loop not shut: chips run into it", (j) => { s(j, "dry-and-shut").then = [DRY]; delete s(j, "open-way").ends; }, /heater-out: before the one heater is lifted: "Surge nozzle shuttered"/],
  ["a plug pulled because a lock was seen: nobody tests its cable", (j) => { delete s(j, "unplug").hold; }, /unplug: before the plug of the heater is lifted: "Cables of this heater and its neighbours tested dead at their plugs"/],
  ["the heater drawn out with its plug still on", (j) => move(j, "unplug", "sleeve"), /heater-out: the one heater cannot come off with the plug of the heater still on/],
  ["nobody asks which heater it is before the cut", (j) => { delete s(j, "heater-out").hold; }, /heater-out: this step is critical, and nobody is asked before it/],
  ["the open sleeve left without a cap over night", (j) => { delete s(j, "heater-out").on; delete s(j, "heater-in").off; }, /heater-out: the opening under the one heater is left uncovered/],
  ["the new heater tested on the day it came, and not again", (j) => { j.start.push("New heater tested on the bench"); }, /start: "New heater tested on the bench" is said before the last part has come off/],
  ["the shutter forgotten over the screen", (j) => drop(j, "open-way"), /cover-on: before the manway cover goes back: "Surge nozzle open again"/],
  ["the cover on, and nobody counted who came out", (j) => { s(j, "cover-on").hold!.then = [LOCK]; }, /cover-on: before the manway cover goes back: "Nothing left inside, and nobody"/],
  ["the weld not X-rayed", (j) => { delete s(j, "weld").then; }, /"Every new weld tested and accepted"/],
  ["no pressure test, as the weld was X-rayed", (j) => drop(j, "pressure"), /"Vessel tight under test pressure"/],
  ["the shields taken down under a vessel that nobody has let down", (j) => { s(j, "clear").hold!.then = [LOCK]; }, /"Pressure let down again, proved at an open vent"/],
  ["one fitter alone at the way in, and nobody to watch", (j) => { s(j, "dry-and-shut").who = ["1 fitter"]; }, /dry-and-shut: this step is critical, and it does not name at least two people/],
  ["the locks taken off when the heater is plugged in, with people still inside", (j) => { delete s(j, "power-test").ends; s(j, "plug-in").ends = [LOCK]; }, /plug-in: "Heater breakers locked off" (ends before "Vessel drained and dry"|begins or ends here)/],
  ["the heaters tried before the water is over them", (j) => { s(j, "power-test").hold!.then = [LOCK]; }, /"Water above the heaters"/],
];
const MISSED: [string, (j: Job) => void][] = [
  ["the sleeve accepted without a look for cracks", (j) => drop(j, "sleeve")],
  ["the heater named from the list, and never measured", (j) => drop(j, "find")],
  ["the X-ray taken without asking who is still inside", (j) => reword(j, "weld", "Before the X-ray everybody leaves both places of work, and somebody checks that they have. ", "")],
  ["the old gasket used again", (j) => reword(j, "cover-on", "lay in a new gasket", "lay in the gasket")],
  ["one round with the tensioner instead of three", (j) => reword(j, "studs-on", "in three rounds", "in one round")],
  ["nobody but the crew is there while somebody is inside", (j) => { s(j, "dry-and-shut").who = ["3 fitters"]; }],
  ["the four locks taken off by whoever is there, in any order", (j) => reword(j, "pressure", ", each taken off by the person who hung it and reported to the control room by its number: the nitrogen of the relief tank and the two sprays, and last the filling of the loops", "")],
  ["no free height left under the heater", (j) => reword(j, "set-up", "Leave a gap in it under the heater, down to the floor: the rod comes out in one piece and needs 2.9 m. ", "")],
  ["the test pressure on loops nobody has closed", (j) => reword(j, "pressure", "they are closed and filled first, and ", "")],
  ["the vessel put under pressure while it is cold", (j) => { s(j, "pressure").hold!.ask = "Do the measured lengths of the studs show the right pull?"; }],
];
const spoilt = (spoil: (j: Job) => void) => { const j = structuredClone(job); spoil(j); return faults(j, card); };
test("the job itself has no fault", () => expect(faults(job, card)).toEqual([]));
test("the way to the loop is shut before the vessel is cut", () => expect(at(job, "dry-and-shut")).toBeLessThan(job.steps.findIndex((x) => x.off?.includes("heater"))));
describe("the check sees it", () => { test.each(SEEN)("%s", (_, spoil, says) => expect(spoilt(spoil).join("\n")).toMatch(says)); });
describe("the check cannot see it", () => { test.each(MISSED)("%s", (_, spoil) => expect(spoilt(spoil)).toEqual([])); });
