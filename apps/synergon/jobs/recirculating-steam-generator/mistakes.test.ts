// Mistakes a maintenance planner could make in the tube job, planted to see whether the check (shared/job.ts) notices. Those in MISSED it
// cannot see: only somebody who knows the work can. The list is here so that nobody takes the check for more than it is.
import { beforeAll, describe, expect, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { loadRoomLibrary } from "../../server/room-library.ts";
import type { ComponentCard } from "../../shared/component-card.ts";
import { faults, type Job, type JobStep } from "../../shared/job.ts";
import { readJob } from "../../generator/jobs.ts";
import { simulation } from "../../simulations/swell-and-shrink/model.ts";

const job = readJob(readFileSync(join(import.meta.dir, "plug-tube.toml"), "utf8"), "plug-tube"); let card: ComponentCard;
beforeAll(async () => { const tmp = mkdtempSync(join(tmpdir(), "synergon-jobs-")); try { card = (await loadRoomLibrary(join(tmp, "build"))).cards.find((c) => c.id === "recirculating-steam-generator")!; } finally { rmSync(tmp, { recursive: true, force: true }); } }, 600_000);

const s = (j: Job, id: string): JobStep => { const x = j.steps.find((y) => y.id === id); if (!x) throw new Error(`the job has no step "${id}" any more`); return x; }, at = (j: Job, id: string) => j.steps.indexOf(s(j, id));
const drop = (j: Job, id: string) => { j.steps.splice(at(j, id), 1); };
const move = (j: Job, id: string, before: string) => { const [x] = j.steps.splice(at(j, id), 1); j.steps.splice(at(j, before), 0, x!); };
/** Other words in a step, or no sentence in a list of it. They have to be there: what has changed must not make a mistake vanish unseen. */
const reword = (j: Job, id: string, old: string, now: string, where: "say" | "ask" = "say") => {
  const x = s(j, id), of = where === "say" ? x : x.hold!, was = where === "say" ? x.say : x.hold!.ask; if (!was.includes(old)) throw new Error(`${id} does not say "${old}" any more`);
  Object.assign(of, { [where]: was.replace(old, now) });
};
const unsaid = (j: Job, id: string, list: "then" | "ends", what: string) => { const x = s(j, id), all = x[list] ?? []; if (!all.includes(what)) throw new Error(`${id} does not say "${what}" any more`); x[list] = all.filter((y) => y !== what); };
/** Nobody is asked before a step that has somebody to ask. */
const unasked = (j: Job, id: string) => { if (!s(j, id).hold) throw new Error(`nobody is asked before ${id} any more`); delete s(j, id).hold; };
const PUMP = "Coolant pump of this loop locked off", EMPTY = "Loop without pressure, drained below the tube sheet", VALVES = "Steam and feedwater valves of this generator shut and locked", VENT = "Vent path out of the reactor vessel open", DOSE = "Dose measured, time for each person set";

const SEEN: [string, (j: Job) => void, RegExp][] = [
  ["the pump not locked: nobody asks", (j) => { unasked(j, "locks"); }, /hot-studs-off: before the hot-side manway: studs is lifted: "Coolant pump of this loop locked off"/],
  ["nobody asks whether the water may go down", (j) => { unasked(j, "let-down"); }, /hot-studs-off: before the hot-side manway: studs is lifted: "Water may go down, the reactor is cooled in another way"/],
  ["nobody looks again before the first stud", (j) => { unasked(j, "hot-studs-off"); }, /hot-studs-off: before the hot-side manway: studs is lifted: "Pressure, water and locks looked at again today"/],
  ["nobody proves that the pressure and the water are down", (j) => { unasked(j, "set-up"); }, /hot-studs-off: before the hot-side manway: studs is lifted: "Loop without pressure, drained below the tube sheet"/],
  ["the steam side left open to the plant", (j) => unsaid(j, "set-up", "then", VALVES), /hot-studs-off: before .* is lifted: "Steam and feedwater valves of this generator shut and locked"/],
  ["no vent path before the first manway", (j) => unsaid(j, "set-up", "then", VENT), /hot-studs-off: before .* is lifted: "Vent path out of the reactor vessel open"/],
  ["nobody has measured the dose", (j) => unsaid(j, "set-up", "then", DOSE), /hot-studs-off: before .* is lifted: "Dose measured, time for each person set"/],
  ["the cover swung off with its studs in", (j) => drop(j, "hot-studs-off"), /hot-cover-off: the hot-side manway: cover cannot come off with the hot-side manway: studs still on/],
  ["the arm for 250 kg, as the cover weighs about that", (j) => { j.gear!.arm!.carries = 250; }, /hot-cover-off: the hot-side manway: cover can weigh 310 kg, more than the 250 kg/],
  ["the cover taken off by hand", (j) => { delete s(j, "hot-cover-off").lift; }, /hot-cover-off: .* can weigh 310 kg, and the step does not say what lifts it/],
  ["radiation protection not asked before the head is opened", (j) => unasked(j, "hot-open"), /hot-open: before .* is lifted: "Air drawn out of the hot side, the minutes of each person counted"/],
  ["the opening left without its shielding door", (j) => { delete s(j, "hot-open").on; delete s(j, "hot-shut").off; }, /hot-open: the opening under the hot-side manway: insert plate and gasket is left uncovered/],
  ["the cold side opened first", (j) => { for (const id of ["cold-studs-off", "cold-cover-off", "cold-open"]) move(j, id, "hot-studs-off"); }, /cold-studs-off: the cold-side manway: studs cannot come off with the hot-side manway: insert plate and gasket still on/],
  ["one fitter alone at the open head", (j) => { s(j, "cold-open").who = ["1 fitter"]; }, /cold-open: this step is critical, and it does not name at least two people/],
  ["nobody compares the two numbers before the plug goes in", (j) => unasked(j, "plug"), /plug: this step is critical, and nobody is asked before it[\s\S]*cold-shut: before .* goes back: "Leaking tube named twice, the same on both sides"/],
  ["the curve of the plugs read by nobody", (j) => { s(j, "pipes-open").hold!.then = [PUMP]; }, /cold-shut: before .* goes back: "Plugs in both ends of the tube, each checked"/],
  ["the covers forgotten in the pipes", (j) => drop(j, "pipes-open"), /cold-shut: before .* goes back: "Covers of the pipe openings out, the hot side first"[\s\S]*at the end: "Cover in the pipe opening of the hot side" is still there/],
  ["the head shut before the tools are counted", (j) => { s(j, "cold-shut").hold!.then = [PUMP]; }, /cold-shut: before .* goes back: "Tools and parts counted, none missing"/],
  ["the hot side shut first", (j) => move(j, "hot-shut", "cold-shut"), /hot-shut: the hot-side manway: insert plate and gasket goes back before the cold-side manway: studs/],
  ["the cover put on with the door still there", (j) => { delete s(j, "hot-shut").off; }, /hot-shut: .* goes back, and "Shielding door on the hot-side manway" is still there/],
  ["the plugged tube not written down", (j) => drop(j, "map"), /"Plugged tube written into the tube map"/],
  ["the loop filled before the studs are measured", (j) => { unsaid(j, "hot-shut", "then", "Both lower manways shut, their studs stretched to the right pull"); s(j, "fill").hold!.then = [PUMP]; }, /"Both lower manways shut, their studs stretched to the right pull"/],
  ["the vent path shut while a manway is still open", (j) => { unsaid(j, "fill", "ends", VENT); s(j, "count").ends = [VENT]; }, /count: "Vent path out of the reactor vessel open" ends while a part is out that needs it/],
  ["the pump unlocked before the loop is full", (j) => { unsaid(j, "unlock", "ends", PUMP); s(j, "map").ends = [PUMP]; }, /map: "Coolant pump of this loop locked off" ends before "Vent path out of the reactor vessel open"/],
  ["given back without a look at the manways under pressure", (j) => { s(j, "unlock").hold!.then = [PUMP]; }, /"Manways tight under pressure"/],
];
const MISSED: [string, (j: Job) => void][] = [
  ["the level read off one gauge only", (j) => reword(j, "let-down", "two instruments that work in different ways agree", "the level gauge says so")],
  ["the hot pipe shut before the cold one", (j) => reword(j, "pipes-shut", "the cold side first, the hot side last", "the hot side first, the cold side last")],
  ["nobody asks for the vent when the hot pipe is shut", (j) => reword(j, "pipes-shut", "Is the vent path at the top of the reactor vessel open, has somebody seen it today, and will it stay open as long as the hot side is shut?", "Are the covers ready?", "ask")],
  ["the row counted by one person, who tells it to the other", (j) => reword(j, "find", "They write their numbers down apart, and only then compare. ", "")],
  ["the leaking tube never looked for with a probe", (j) => drop(j, "find")],
  ["the dose not measured again when the head is open", (j) => reword(j, "hot-open", " Then the radiation protection technician measures again, through the hatch, and corrects the minutes.", "")],
  ["the crew of the hot side goes on at the cold one", (j) => reword(j, "cold-studs-off", ", and has everybody here minutes left?", "?", "ask")],
  ["the old gasket used again", (j) => reword(j, "cold-shut", "with a new gasket", "with its gasket")],
  ["one round with the tensioner instead of three", (j) => reword(j, "cold-shut", "in three rounds", "in one round")],
  ["the studs put back without a look", (j) => reword(j, "cold-shut", "Look at each stud before it goes in: clean, without a crack, its thread oiled. ", "")],
  ["the pressure not raised at all", (j) => drop(j, "pressure")],
  ["the test pressure left on the steam side while the tube is plugged", (j) => reword(j, "find", " Let that pressure off again as soon as the end is found: nobody plugs a tube with water pressing through it.", "")],
  ["the drain of the head left open when the loop is filled", (j) => { reword(j, "fill", " Shut the drain of the head that was opened in step 2.", ""); reword(j, "fill", ", is the drain of the head shut again, seen by somebody on the spot,", ",", "ask"); }],
  ["the steam side locked and never proved shut", (j) => reword(j, "set-up", " Then open a vent on the steam side and see that nothing comes out of it: that is the proof that they hold.", "")],
];
const spoilt = (spoil: (j: Job) => void) => { const j = structuredClone(job); spoil(j); return faults(j, card); };
test("the job itself has no fault", () => expect(faults(job, card)).toEqual([]));
test("radiation protection is asked or stands by wherever the head is opened, is open, or is shut", () => {
  const open = job.steps.slice(at(job, "hot-studs-off"), at(job, "hot-shut") + 1); expect(open.length).toBeGreaterThan(8);
  expect(open.filter((x) => !x.who?.some((w) => w.includes("radiation protection"))).map((x) => x.id)).toEqual([]);
});
test("all locks are on before anything is loosened", () => { const before = job.steps.slice(0, at(job, "hot-studs-off")).flatMap((x) => [...x.hold?.then ?? [], ...x.then ?? []]); for (const x of [PUMP, EMPTY, VALVES, VENT, DOSE]) expect(before).toContain(x); });
test("what the run colours is in the model, and the water it colours or moves is not drawn on the drained vessel", () => {
  const parts = simulation.warmth!.of.flatMap((x) => x.parts.map((p) => p.split(":")[0]!)), moved = card.parts.filter((p) => Object.values(card.simulation!.joints!).some((j) => j.node === p.node)).map((p) => p.id);
  const ids = card.parts.map((p) => p.id); for (const p of parts) expect(ids).toContain(p);
  expect(moved.length).toBe(2); expect(job.without).toEqual(expect.arrayContaining([...moved, "coolant", "sinking_water", "water_surface", "beads_up"]));
});
describe("the check sees it", () => { test.each(SEEN)("%s", (_, spoil, says) => expect(spoilt(spoil).join("\n")).toMatch(says)); });
describe("the check cannot see it", () => { test.each(MISSED)("%s", (_, spoil) => expect(spoilt(spoil)).toEqual([])); });
