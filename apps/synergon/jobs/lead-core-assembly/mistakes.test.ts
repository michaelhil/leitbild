// Mistakes planted in the job on the fuel assembly in lead to see whether the check (shared/job.ts) notices. Planted by whoever wrote the job, so they prove less than those of
// somebody who had not seen it. Those in MISSED it cannot see: only somebody who knows the work can.
import { beforeAll, describe, expect, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { loadRoomLibrary } from "../../server/room-library.ts";
import type { ComponentCard } from "../../shared/component-card.ts";
import { faults, type Job, type JobStep } from "../../shared/job.ts";
import { readJob } from "../../generator/jobs.ts";

const job = readJob(readFileSync(join(import.meta.dir, "lift-out.toml"), "utf8"), "lift-out"); let card: ComponentCard;
beforeAll(async () => { const tmp = mkdtempSync(join(tmpdir(), "synergon-jobs-")); try { card = (await loadRoomLibrary(join(tmp, "build"))).cards.find((c) => c.id === "lead-core-assembly")!; } finally { rmSync(tmp, { recursive: true, force: true }); } }, 120_000);

const s = (j: Job, id: string): JobStep => { const x = j.steps.find((y) => y.id === id); if (!x) throw new Error(`the job has no step "${id}" any more`); return x; };
const drop = (j: Job, id: string) => { j.steps.splice(j.steps.indexOf(s(j, id)), 1); };
/** Another phrase in what a step says. The phrase has to be there: a mistake that changes nothing proves nothing. */
const say = (j: Job, id: string, was: string, is: string) => { const x = s(j, id); if (!x.say.includes(was)) throw new Error(`the step "${id}" no longer says "${was}"`); x.say = x.say.replace(was, is); };

const SEEN: [string, (j: Job) => void, RegExp][] = [
  ["the reactor not proved shut down", (j) => drop(j, "shut-down"), /"The reactor stays shut down with this place empty/],
  ["the pumps left on", (j) => drop(j, "pumps"), /"All eight pumps switched off, locked and tagged"/],
  ["the pumps locked and nobody asked", (j) => { delete s(j, "pumps").hold; }, /nobody is asked before it/],
  ["lifted too early, still too hot", (j) => { s(j, "pumps").hold!.then = []; s(j, "plug-off").hold!.then = []; }, /"Ninety days since the shutdown", and no step or hold/],
  ["drawn into the open hall", (j) => { drop(j, "flask-on"); delete s(j, "grip").hold; }, /"Flask bolted on, full of argon, its inner wall at 380 °C", and no step or hold/],
  ["drawn up with nobody asked whether the mast holds it", (j) => { delete s(j, "draw").hold; }, /"The mast holds this assembly down, and its scale has been tried", and no step or hold/],
  ["the mast never tried", (j) => drop(j, "grip"), /"Flask bolted on, full of argon, its inner wall at 380 °C", and no step or hold/],
  ["the plug taken off with the pumps not locked", (j) => { const x = j.steps.splice(j.steps.indexOf(s(j, "plug-off")), 1)[0]!; j.steps.splice(j.steps.indexOf(s(j, "pumps")), 0, x); delete x.hold; }, /before the fingers of the lid.s plug, with the thermometers is lifted: "All eight pumps/],
  ["lifted by hand", (j) => { delete s(j, "draw").lift; }, /can weigh 425 kg, and the step does not say what lifts it/],
  ["a mast that is too weak", (j) => { j.gear!.mast!.carries = 400; }, /more than the 400 kg/],
  ["the full flask forgotten on the lid", (j) => drop(j, "flask-off"), /"flask" is there already/],
  ["the empty place not felt", (j) => drop(j, "feel"), /"The place is free and the claws are whole, felt with the gauge", and no step or hold/],
  ["the new one put in cold and wet", (j) => { delete s(j, "bring-new").then; }, /"New assembly dry, clean and at 380 °C in argon", and no step or hold/],
  ["no new one put in", (j) => drop(j, "lower"), /still off: fuel assembly/],
  ["pumps before the latch is pulled at", (j) => { delete s(j, "lower").then; }, /it needs "New assembly latched: pulled at with 2 kN, and it stayed"/],
  ["the pumps never given back", (j) => drop(j, "pumps-back"), /"All eight pumps switched off, locked and tagged" is still so/],
  ["pumps before the plug is back", (j) => { delete s(j, "plug-on").then; }, /it needs "Plug back on, its fingers press on all assemblies, every thermometer gives a reading"/],
  ["the shutdown rods not tried", (j) => drop(j, "fall"), /it needs "All shutdown rods let go and in within 3 s, by the clock"/],
  ["one man alone at the mast", (j) => { s(j, "draw").who = ["1 mast crew"]; }, /does not name at least two people/],
];
const MISSED: [string, (j: Job) => void][] = [
  ["the wrong kind of assembly put in", (j) => say(j, "bring-new", "Two people read its number and compare its kind with what belongs in this place of the core: in lead nobody can read it again. ", "")],
  ["the blower forgotten", (j) => say(j, "hang", "Switch a blower on and go on, ", "")],
  ["nobody works out how much heat it makes", (j) => say(j, "shut-down", "let a second person repeat the sum", "file it")],
  ["nobody proves at low power that the foot is open", (j) => drop(j, "hand-back")],
  ["a light absorber not pinned down", (j) => say(j, "plug-off", "So first pin each of them into its tube from above, with a key as long as the drive, pull at each, and let a second person count the pins. ", "")],
  ["the absorbers read on nothing", (j) => say(j, "shut-down", "Read every absorber on its own switch below the core, all sixteen.", "See that the absorbers are in.")],
  ["the gripper not tried", (j) => say(j, "grip", "First pull with half a kilonewton: the gripper holds. Then press", "Press")],
  ["nobody told to stop when the dose rises", (j) => say(j, "hang", "At more than 0.1 millisievert an hour the mast stops and goes back down into the lead. ", "")],
  ["the lead not left to run out", (j) => say(j, "hang", "until the scale shows less than 440 kg and has not moved for half an hour", "for a moment")],
  ["the new strainer not blown through", (j) => say(j, "bring-new", "Then blow argon through it, from the foot up, and measure the loss of pressure: it has to be what the maker measured. ", "")],
  ["a rope instead of the mast", (j) => { j.gear!.mast!.label = "Rope of the crane"; }],
];
const spoilt = (spoil: (j: Job) => void) => { const j = structuredClone(job); spoil(j); return faults(j, card); };
test("the job itself has no fault", () => expect(faults(job, card)).toEqual([]));
test("the forces and weights that the steps name follow from the facts", () => {
  const f = (name: string) => card.facts.find((x) => x.name === name)!.value as number, within = (id: string, joint: string, kN: number) => expect(s(job, id).set![joint]! * 10).toBeCloseTo(kN, 1), has = (id: string, text: string) => expect(s(job, id).say).toContain(text);
  has("unlatch", `about ${(f("latch-force") - f("float-force")).toFixed(1)}`); has("lower", `that is ${(2 + f("float-force")).toFixed(1)} on the latch`); expect(2 + f("float-force")).toBeLessThan(f("latch-force"));
  has("pumps", `as much as ${f("pump-force")} kN`); has("hang", `${f("lead-inside")} kg of lead`); within("hang", "J_scale", f("mass") * .00981); within("grip", "J_scale", -2); within("unlatch", "J_scale", f("latch-force") - f("float-force")); within("unlatch", "J_scale_jump", -f("latch-force")); has("lower", `${f("mass")} kg`); has("draw", `After ${f("lift-height")} m`);
});
describe("the check sees it", () => { test.each(SEEN)("%s", (_, spoil, says) => expect(spoilt(spoil).join("\n")).toMatch(says)); });
describe("the check cannot see it", () => { test.each(MISSED)("%s", (_, spoil) => expect(spoilt(spoil)).toEqual([])); });
