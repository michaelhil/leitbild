// Mistakes a maintenance planner could make in the job on the reactor vessel, planted to see whether the check (shared/job.ts) notices. Those in MISSED it
// cannot see: only somebody who knows the work can. The list is here so that nobody takes the check for more than it is.
import { beforeAll, describe, expect, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { loadRoomLibrary } from "../../server/room-library.ts";
import type { ComponentCard } from "../../shared/component-card.ts";
import { faults, type Job, type JobStep } from "../../shared/job.ts";
import { readJob } from "../../generator/jobs.ts";

const job = readJob(readFileSync(join(import.meta.dir, "lift-head-and-fuel.toml"), "utf8"), "lift-head-and-fuel"); let card: ComponentCard;
beforeAll(async () => { const tmp = mkdtempSync(join(tmpdir(), "synergon-jobs-")); try { card = (await loadRoomLibrary(join(tmp, "build"))).cards.find((c) => c.id === "reactor-pressure-vessel")!; } finally { rmSync(tmp, { recursive: true, force: true }); } }, 600_000);

const s = (j: Job, id: string): JobStep => { const x = j.steps.find((y) => y.id === id); if (!x) throw new Error(`the job has no step "${id}" any more`); return x; }, at = (j: Job, id: string) => j.steps.indexOf(s(j, id));
const drop = (j: Job, id: string) => { j.steps.splice(at(j, id), 1); };
const move = (j: Job, id: string, before: string) => { const [x] = j.steps.splice(at(j, id), 1); j.steps.splice(at(j, before), 0, x!); };
/** Other words in a step. They have to be there: a text that has changed must not make a mistake vanish unseen. */
const reword = (j: Job, id: string, old: string, now: string) => { const x = s(j, id); if (!x.say.includes(old)) throw new Error(`${id} does not say "${old}" any more`); x.say = x.say.replace(old, now); };
/** One sentence that a step no longer makes true, by its hold or by its work. */
const unsaid = (j: Job, id: string, text: string) => {
  const x = s(j, id), held = x.hold?.then?.includes(text), done = x.then?.includes(text); if (!held && !done) throw new Error(`${id} does not say "${text}" any more`);
  if (held) x.hold!.then = x.hold!.then!.filter((y) => y !== text); if (done) x.then = x.then!.filter((y) => y !== text);
};
const LOCK = "Rod drives locked off", OVER = "Water raised over the open vessel";

const SEEN: [string, (j: Job) => void, RegExp][] = [
  ["the cables pulled before anybody has locked the drives", (j) => move(j, "cables-off", "lock"), /cables-off: before the cables and vent of the drives is lifted: "Rod drives locked off"/],
  ["the plugs pulled because a lock was seen: nobody tests the cables", (j) => { delete s(j, "cables-off").hold; }, /cables-off: before the cables and vent of the drives is lifted: "Cables of the drives tested dead at their plugs"/],
  ["nobody asks whether the vent is open before the studs", (j) => unsaid(j, "studs-off", "Water cooler than 60 °C and no pressure, proved at an open vent"), /studs-off: before the head studs with their nuts is lifted: "Water cooler than 60 °C and no pressure, proved at an open vent"/],
  ["one sample of boron missing", (j) => unsaid(j, "studs-off", "Enough boron in the water, proved by two samples"), /studs-off: before the head studs with their nuts is lifted: "Enough boron in the water, proved by two samples"/],
  ["the head lifted with its studs in", (j) => drop(j, "studs-off"), /head-off: the vessel head cannot come off with the head studs with their nuts still on/],
  ["the gap round the vessel left open when the water comes", (j) => unsaid(j, "ready", "Gap round the vessel sealed, drains shut"), /head-off: before the vessel head is lifted: "Gap round the vessel sealed, drains shut"/],
  ["the head lifted, and nobody asks whether the water is ready and who is still there", (j) => unsaid(j, "head-off", "Enough water with boron ready, everybody out who is not needed"), /head-off: before the vessel head is lifted: "Enough water with boron ready, everybody out who is not needed"/],
  ["the head lifted first, and the water let in the day after", (j) => { delete s(j, "head-off").on; s(j, "shafts-off").on = ["cavity-water"]; }, /head-off: the opening under the vessel head is left uncovered/],
  ["the upper internals lifted into the dry", (j) => unsaid(j, "head-off", OVER), /internals-off: before the upper internals is lifted: "Water raised over the open vessel"/],
  ["the shafts not let go: rods come up with the internals", (j) => drop(j, "shafts-off"), /internals-off: before the upper internals is lifted: "Every drive shaft let go of its rods, proved by weighing"/],
  ["the internals lifted, and nobody asks how high the water stands", (j) => unsaid(j, "internals-off", "Water at its full height, neutrons counted"), /internals-off: before the upper internals is lifted: "Water at its full height, neutrons counted"/],
  ["fuel moved three days after the shutdown", (j) => unsaid(j, "fuel-out", "Shut down for at least 100 hours"), /fuel-out: before the one fuel assembly is lifted: "Shut down for at least 100 hours"/],
  ["fuel moved, and nobody asks whether the cooling runs", (j) => unsaid(j, "fuel-out", "Cooling runs and is watched all the time"), /fuel-out: before the one fuel assembly is lifted: "Cooling runs and is watched all the time"/],
  ["the fuel reached for with the internals still in", (j) => move(j, "fuel-out", "internals-off"), /fuel-out: the one fuel assembly cannot come off with the upper internals still on/],
  ["nobody counts neutrons while fuel moves", (j) => unsaid(j, "fuel-out", "Neutrons counted, heard on the spot"), /fuel-out: before the one fuel assembly is lifted: "Neutrons counted, heard on the spot"/],
  ["the assembly lifted by a hoist for half a tonne", (j) => { j.gear!["fuel-crane"]!.carries = 500; }, /fuel-out: the one fuel assembly can weigh 698 kg, more than the 500 kg/],
  ["the internals set back on a gap: the assembly still hangs on the crane", (j) => drop(j, "fuel-in"), /internals-on: the upper internals goes back before the one fuel assembly/],
  ["nobody looks for lost things before the internals go back", (j) => unsaid(j, "internals-on", "Nothing left inside, seen by camera"), /internals-on: before the upper internals goes back: "Nothing left inside, seen by camera"/],
  ["the old rings used again", (j) => unsaid(j, "head-on", "Seats clean, new sealing rings in"), /head-on: before the vessel head goes back: "Seats clean, new sealing rings in"/],
  ["the water let off while the internals are still out", (j) => { s(j, "head-on").ends = []; s(j, "look").ends = [OVER]; }, /look: "Water raised over the open vessel" ends while a part is out that needs it/],
  ["the drives never joined to their rods again", (j) => unsaid(j, "shafts-on", "Every drive joined to its rods again, proved by weighing"), /"Every drive joined to its rods again, proved by weighing"/],
  ["no test under pressure", (j) => drop(j, "pressure"), /"Vessel tight under pressure, proved between its two rings"/],
  ["the drives unlocked while the vessel is filled", (j) => { s(j, "unlock").ends = []; s(j, "studs-on").ends = [LOCK]; }, /studs-on: "Rod drives locked off" (begins or ends here|ends, and nobody has said yet)/],
];
const MISSED: [string, (j: Job) => void][] = [
  ["the head lifted in one go, without the stop after 30 cm", (j) => reword(j, "head-off", "Lift the head about 30 cm and stop.", "Lift the head.")],
  ["all studs let go on one side first", (j) => reword(j, "studs-off", "all studs a little and then all of them quite", "one side quite and then the other")],
  ["the water lowered as far as the pipes of the cooling", (j) => reword(j, "ready", "just below the flange, no further", "the middle of the nozzles")],
  ["the assembly tilted on its way", (j) => reword(j, "fuel-out", "slowly, upright, into", "quickly into")],
  ["the crane without its stop under the water", (j) => reword(j, "fuel-out", ": the crane stops there by itself", "")],
  ["the gripper opened before anybody looks whether the assembly is right down", (j) => reword(j, "fuel-in", "When the scale shows nothing any more, look at the height: only an assembly that is right down has its upper end level with the others. Then open", "Open")],
  ["the empty place never looked into", (j) => reword(j, "look", "Look into the empty place, too. ", "")],
  ["the vessel put under pressure while it is cold", (j) => reword(j, "pressure", ", and never faster than the steel's temperature allows", "")],
  ["the guide pins left in their holes", (j) => reword(j, "studs-on", "take the three guide pins out, count them, and ", "")],
  ["the instruments left down in their tubes", (j) => reword(j, "cables-on", " From below, push the instruments up into the fuel again, each as far as its mark.", "")],
  ["the rods not timed", (j) => reword(j, "unlock", ", and measures the time: about three seconds, or less", "")],
];
const spoilt = (spoil: (j: Job) => void) => { const j = structuredClone(job); spoil(j); return faults(j, card); };
test("the job itself has no fault", () => expect(faults(job, card)).toEqual([]));
test("the water is over the vessel before anything is lifted out of it", () => expect(at(job, "head-off")).toBeLessThan(job.steps.findIndex((x) => x.off?.includes("upper-internals"))));
describe("the check sees it", () => { test.each(SEEN)("%s", (_, spoil, says) => expect(spoilt(spoil).join("\n")).toMatch(says)); });
describe("the check cannot see it", () => { test.each(MISSED)("%s", (_, spoil) => expect(spoilt(spoil)).toEqual([])); });
