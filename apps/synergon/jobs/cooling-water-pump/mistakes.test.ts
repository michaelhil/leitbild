// Mistakes planted in the seal job of the cooling water pump to see whether the check (shared/job.ts) notices. Those in MISSED it cannot
// see: only somebody who knows the work can. The list is here so that nobody takes the check for more than it is.
// Planted by the one who wrote the job; somebody else should plant more.
import { beforeAll, describe, expect, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { loadRoomLibrary } from "../../server/room-library.ts";
import type { ComponentCard } from "../../shared/component-card.ts";
import { faults, moves, type Job, type JobStep } from "../../shared/job.ts";
import { readJob } from "../../generator/jobs.ts";

const job = readJob(readFileSync(join(import.meta.dir, "replace-mechanical-seals.toml"), "utf8"), "replace-mechanical-seals"); let card: ComponentCard;
beforeAll(async () => { const tmp = mkdtempSync(join(tmpdir(), "synergon-jobs-")); try { card = (await loadRoomLibrary(join(tmp, "build"))).cards.find((c) => c.id === "cooling-water-pump")!; } finally { rmSync(tmp, { recursive: true, force: true }); } }, 600_000);

const s = (j: Job, id: string): JobStep => { const x = j.steps.find((y) => y.id === id); if (!x) throw new Error(`the job has no step "${id}" any more`); return x; }, at = (j: Job, id: string) => j.steps.indexOf(s(j, id));
const drop = (j: Job, id: string) => { j.steps.splice(at(j, id), 1); };
const move = (j: Job, id: string, before: string) => { const [x] = j.steps.splice(at(j, id), 1); j.steps.splice(at(j, before), 0, x!); };

const SEEN: [string, (j: Job) => void, RegExp][] = [
  ["the motor never locked off", (j) => drop(j, "lock-off"), /"Motor locked off", and no step or hold before this says so/],
  ["the pump never drained", (j) => drop(j, "drain"), /"Pump shut off and drained", and no step or hold before this says so/],
  ["drained before the motor is locked off", (j) => move(j, "drain", "lock-off"), /"Pump shut off and drained" is said before "Motor locked off", which has to come first/],
  ["the upper half lifted with its bolts still in", (j) => move(j, "bolts-out", "rotor-out"), /casing-off: the .+ cannot come off with the .+ still on/],
  ["the rotor lifted with the coupling's claws still in", (j) => drop(j, "claws-back"), /rotor-out: .*"Coupling claws pulled back", and no step or hold before this says so/],
  ["the bearing housings left bolted to their brackets", (j) => drop(j, "unbolt-housings"), /rotor-out: .*"Bearing housings unbolted", and no step or hold before this says so/],
  ["nobody looks at the slings before the rotor comes up", (j) => { delete s(j, "rotor-out").hold; }, /rotor-out: this step is critical, and nobody is asked before it/],
  ["the empty casing left without its sheet", (j) => { s(j, "rotor-out").on = []; }, /rotor-out: the opening under the .+ is left uncovered/],
  ["the rotor lifted by hand", (j) => { delete s(j, "rotor-out").lift; }, /rotor-out: the .+ can weigh \d+ kg, and the step does not say what lifts it/],
  ["a hoist too small for the rotor", (j) => { j.gear!.hoist!.carries = 300; }, /rotor-out: the .+ can weigh \d+ kg, more than the 300 kg/],
  ["one person at the hoist", (j) => { s(j, "rotor-out").who = ["1 fitter"]; }, /rotor-out: something is lifted with gear, and the step does not name at least two people/],
  ["the bearing housings carried off over the shaft end by hand", (j) => { delete s(j, "ends-off").lift; }, /ends-off: the .+ can weigh \d+ kg, and the step does not say what lifts it/],
  ["nobody looks at the new seal faces", (j) => { s(j, "seals-on").hold!.then = ["Sleeve smooth, without scratches"]; }, /seals-on: before the .+ goes back: "Seal faces unwrapped last, clean and dry"/],
  ["the sleeves passed before the old seals are off", (j) => { s(j, "rotor-out").hold!.then.push("Sleeve smooth, without scratches"); }, /"Sleeve smooth, without scratches" is said before the last part has come off/],
  ["the rotor lowered in before it is put together", (j) => move(j, "rotor-in", "ends-on"), /rotor-in: before the .+ goes back: "Rotor put together and turning freely"/],
  ["nobody looks into the casing before the rotor goes in", (j) => { s(j, "rotor-in").hold!.then = []; }, /rotor-in: before the .+ goes back: "Nothing left in the casing"/],
  ["the upper half put on without the new gasket", (j) => { delete s(j, "casing-on").hold; }, /casing-on: .*"Joint faces clean, new gasket on"/],
  ["the sheet left in the casing", (j) => { s(j, "rotor-in").off = []; }, /rotor-in: the .+ goes back, and "Clean sheet over the empty lower half, tied down" is still there/],
  ["the guard forgotten", (j) => drop(j, "guard-on"), /at the end: still off: .*guard/],
  ["the shafts never lined up", (j) => drop(j, "line-up"), /nobody has said yet: "Shafts run true"/],
  ["water let into the pump, and nobody asked whether it is shut and the guard on", (j) => { delete s(j, "fill").hold; }, /nobody has said yet: "Coupling guard on"/],
  ["unlocked before it is filled", (j) => move(j, "start", "fill"), /"Motor locked off" ends before "Pump shut off and drained", which has to end first/],
  ["unlocked with nobody asked", (j) => { delete s(j, "start").hold; }, /start: "Motor locked off" begins or ends here, and nobody is asked before it/],
];
const MISSED: [string, (j: Job) => void][] = [
  ["the wrong pump stopped", (j) => { s(j, "lock-off").hold!.ask = "Is the pump stopped?"; }],
  ["the suction valve closed first, with the pump still running", (j) => { s(j, "lock-off").say = "Close the suction valve, then the discharge valve, then stop the pump."; }],
  ["the water let into the floor drain", (j) => { s(j, "drain").say = "Open the vent and the drains, and let the water run into the floor drain."; }],
  ["the slings on the seal housings", (j) => { s(j, "sling").say = "Lay a sling round each seal housing and hook both to the hoist."; }],
  ["the bearings heated until they are spoilt", (j) => { s(j, "ends-on").say = s(j, "ends-on").say.replace("100 °C", "200 °C"); }],
  ["the joint bolts tightened in one round, one after the other", (j) => { s(j, "bolts-in").say = "Put in the bolts and tighten each nut in turn, to the torque."; }],
  ["the upper half swung sideways at once", (j) => { s(j, "casing-off").say = "Lift the half and swing it aside."; }],
  ["the suction valve opened with its lock still on: the step no longer takes it off", (j) => { s(j, "fill").say = "Close both drains and open the suction valve."; }],
  ["no engineer anywhere", (j) => { for (const x of j.steps) x.who = x.who?.map((w) => (w === "1 engineer" ? "1 fitter" : w)); }],
];
const spoilt = (spoil: (j: Job) => void) => { const j = structuredClone(job); spoil(j); return faults(j, card); };

test("the job itself has no fault", () => expect(faults(job, card)).toEqual([]));
test("wherever the upper half and the rotor are lifted, out or back, it says that their weight is our own reckoning, and the facts say so too", () => {
  const lifts = job.steps.filter((x) => moves(card, x).some((m) => ["casing-upper", "rotor"].includes(m.part.id)));
  expect(lifts.map((x) => x.id)).toEqual(["casing-off", "rotor-out", "rotor-in", "casing-on"]);
  for (const x of lifts) expect(x.say).toContain("Nobody publishes what");
  for (const x of lifts.slice(2)) expect(x.say).toMatch(/the load cell read .+ or for \d+ kg/);
  for (const id of ["casing-upper", "rotor"]) expect(card.parts.find((p) => p.id === id)!.facts.find((f) => f.name === "mass")!.known).toBe("computed");
});
describe("the check sees it", () => { test.each(SEEN)("%s", (_, spoil, says) => expect(spoilt(spoil).join("\n")).toMatch(says)); });
describe("the check cannot see it", () => { test.each(MISSED)("%s", (_, spoil) => expect(spoilt(spoil)).toEqual([])); });
