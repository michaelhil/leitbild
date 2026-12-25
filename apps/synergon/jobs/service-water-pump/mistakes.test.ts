// Mistakes a maintenance planner planted in the job of lifting out the column, to see whether the check (shared/job.ts) notices. Those in
// MISSED it cannot see: only somebody who knows the work can. The list is here so that nobody takes the check for more than it is. The last
// test holds what the job says of the two at the nut, the coupling and the gland to what the model shows they see and reach.
import { beforeAll, describe, expect, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { loadRoomLibrary } from "../../server/room-library.ts";
import type { ComponentCard } from "../../shared/component-card.ts";
import { faults, type Job, type JobStep } from "../../shared/job.ts";
import { scan } from "../../shared/reach.ts";
import { readJob } from "../../generator/jobs.ts";
import { verdict } from "../../viewer/src/component-reach.ts";

const job = readJob(readFileSync(join(import.meta.dir, "lift-out-column.toml"), "utf8"), "lift-out-column"); let card: ComponentCard;
beforeAll(async () => { const tmp = mkdtempSync(join(tmpdir(), "synergon-jobs-")); try { card = (await loadRoomLibrary(join(tmp, "build"))).cards.find((c) => c.id === "service-water-pump")!; } finally { rmSync(tmp, { recursive: true, force: true }); } }, 300_000);

const s = (j: Job, id: string): JobStep => { const x = j.steps.find((y) => y.id === id); if (!x) throw new Error(`the job has no step "${id}" any more`); return x; }, at = (j: Job, id: string) => j.steps.indexOf(s(j, id));
const drop = (j: Job, id: string) => { j.steps.splice(at(j, id), 1); };
const move = (j: Job, id: string, before: string) => { const [x] = j.steps.splice(at(j, id), 1); j.steps.splice(at(j, before), 0, x!); };
/** A safeguard ends with another step than the one the job ends it with. */
const ends = (j: Job, x: string, from: string, to: string) => { s(j, from).ends = s(j, from).ends!.filter((y) => y !== x); (s(j, to).ends ??= []).push(x); };
/** Other words in a step. They have to be there: a text that has changed must not make a mistake vanish unseen. */
const reword = (j: Job, id: string, old: string, now: string) => { const x = s(j, id); if (!x.say.includes(old)) throw new Error(`${id} does not say "${old}" any more`); x.say = x.say.replace(old, now); };
const OUTLET = "Outlet valve locked shut, head empty", WET = "Rubber bearings wetted", SECTIONS = ["section-1-off", "section-2-off", "section-3-off", "section-4-off"];

const SEEN: [string, (j: Job) => void, RegExp][] = [
  ["the leads taken off first, and the motor locked off after", (j) => move(j, "leads-off", "stop"), /leads-off: "Cables off and marked" is said before "Motor locked off", which has to come first/],
  ["the guards off, the rubber blocks left in: the motor lifted with the pump's shaft on its coupling", (j) => { reword(j, "guards-off", " Through a window take the rubber blocks out between the two halves of the coupling.", ""); delete s(j, "guards-off").then; }, /motor-off: before the motor is lifted: "Coupling halves apart"/],
  ["the nut unscrewed without letting the shaft down: 670 kg on its thread", (j) => drop(j, "shaft-down"), /bearing-off: before the thrust bearing in its housing is lifted: "Shaft let down onto its lower seats"/],
  ["a chain hoist of 250 kg, as the coupling half weighs only 90", (j) => { j.gear!.hoist!.carries = 250; }, /bearing-off: the thrust bearing in its housing can weigh 280 kg, more than the 250 kg/],
  ["a crane of 4.5 t, as the pump on the hook weighs 4.4", (j) => { j.gear!.crane!.carries = 4500; }, /motor-off: the motor can weigh 4700 kg, more than the 4500 kg/],
  ["one fitter alone at the hoist on the platform, with the top shaft", (j) => { s(j, "top-shaft-off").who = ["1 fitter"]; }, /top-shaft-off: something is lifted with gear, and the step does not name at least two people/],
  ["the top piece lifted over the standing top shaft, before the shaft is out", (j) => move(j, "top-column-off", "top-shaft-off"), /top-column-off: the top piece of the column cannot come off with the top shaft still on/],
  ["the top shaft hoisted out with the bearing star still in the top piece", (j) => drop(j, "top-star-off"), /top-shaft-off: the top shaft cannot come off with the bearing star under the head still on/],
  ["the head lifted away, and the open pipe not covered", (j) => { delete s(j, "head-off").on; }, /head-off: the opening under the discharge head is left uncovered/],
  ["the motor tried for its direction after the coupling is joined", (j) => move(j, "test-turn", "start"), /couple: "Impellers raised off their seats" is said before "Motor seen to turn the right way, uncoupled"/],
  ["the rubber bearings wetted for the motor's test, and dry again when the pump starts", (j) => { s(j, "test-turn").hold!.then.push(WET); s(j, "start").hold!.then = []; }, /test-turn: "Rubber bearings wetted" is said before "Coupling joined, guards on"/],
  ["the outlet valve opened to fill the pipe as soon as the head is back, the stuffing box still off", (j) => ends(j, OUTLET, "start", "head-on"), /head-on: "Outlet valve locked shut, head empty" ends while a part is out that needs it: stuffing box/],
  ["the bearing and the coupling half back on, the stuffing box still on the floor", (j) => { s(j, "box-in").on = ["thrust-bearing", "coupling-pump-half"]; }, /box-in: the thrust bearing in its housing goes back before the stuffing box, which then cannot/],
  ["the bowls let down into the open hole, and nobody asks whether it is fenced", (j) => { delete s(j, "bowls-in").hold; }, /bowls-in: before the bowl assembly goes back: "Floor opening fenced"/],
  ["the pump never set on the beams: the head unbolted with the pump hanging on the crane", (j) => drop(j, "on-beams"), /head-off: "Head guided clear of the shaft" is said before "Pump stands on the beams", which has to come first/],
  ["the head's drain and vent left open when it starts", (j) => { delete s(j, "head-on").then; }, /start: "Outlet valve locked shut, head empty" ends, and nobody has said yet: "Drain and vent of the head shut"/],
];
const MISSED: [string, (j: Job) => void][] = [
  ["the hold-down nuts and the outlet flange not undone: the crane pulls at the floor and the pipe", (j) => drop(j, "free-head")],
  ["no fence round the hole, and the question whether it is fenced answered yes all the same", (j) => drop(j, "fence")],
  ["no rigger at the lifts of the sections, though it is the rigger who is asked", (j) => { for (const id of SECTIONS) s(j, id).who = ["1 fitter", "1 crane driver"]; }],
  ["the pump left hanging on the hook while the joint below is opened, not let down into the clamp", (j) => reword(j, "top-shaft-off", "raise the pump 0.9 m, clamp right under the first section's upper flange and let it down again", "raise the pump 0.9 m and hold it there on the hook")],
  ["the impellers not raised off their seats, and signed as raised", (j) => reword(j, "couple", " Through the window turn the adjusting nut up until the impellers stand at the maker's height above their seats, and lock it.", "")],
  ["the gland set by one fitter alone, gloves on, beside the turning shaft", (j) => { reword(j, "packing", "no gloves, no rag in the hand,", "gloves on,"); reword(j, "packing", " A second fitter stands at the pump's stop button, in sight of the first, and does nothing else.", ""); s(j, "packing").who = ["1 fitter"]; }],
  ["the gland tightened until it stops dripping", (j) => reword(j, "packing", "It must leak: at least 6 litres an hour, a thin steady trickle into the cup, which drains through the leak-off pipe.", "Tighten it until it no longer drips.")],
];
const spoilt = (spoil: (j: Job) => void) => { const j = structuredClone(job); spoil(j); return faults(j, card); };
test("the job itself has no fault", () => expect(faults(job, card)).toEqual([]));
describe("the check sees it", () => { test.each(SEEN)("%s", (_, spoil, says) => expect(spoilt(spoil).join("\n")).toMatch(says)); });
describe("the check cannot see it", () => { test.each(MISSED)("%s", (_, spoil) => expect(spoilt(spoil)).toEqual([])); });

test("what the job says the two see and reach at the nut, the coupling and the gland is what the model shows", () => {
  const seen = (id: string) => { const w = card.work!.find((x) => x.id === id)!; return verdict(w, scan(w)); }, [nutSee, nutReach] = seen("adjusting-nut"), [rimSee, rimReach] = seen("coupling"), [glandSee, glandReach] = seen("gland");
  expect(nutSee).toContain("small woman sees none"); expect(nutSee).toContain("tall man sees all"); expect(nutReach).toMatch(/small woman's arm is 4 cm too short.*tall man reaches all 3, leaning forward/); expect(s(job, "shaft-down").say).toContain("her arm is 4 cm short");
  expect(rimSee).toContain("both see all"); expect(rimReach).toMatch(/small woman's arm is 6 cm too short.*tall man reaches all 3 without leaning/); expect(s(job, "couple").say).toContain("the small woman's arm is 6 cm short");
  expect(glandSee).toMatch(/small woman may or may not see.*too close to call, the tall man sees all/); expect(glandReach).toMatch(/small woman reaches all 2, leaning forward.*tall man reaches all 2, leaning forward/); expect(s(job, "packing").say).toContain("too close to call, and she reaches them leaning forward");
});
