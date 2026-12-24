// Mistakes a maintenance planner planted in the seal job to see whether the check (shared/job.ts) notices. Those in MISSED it cannot
// see: only somebody who knows the work can. The list is here so that nobody takes the check for more than it is.
import { beforeAll, describe, expect, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { loadRoomLibrary } from "../../server/room-library.ts";
import type { ComponentCard } from "../../shared/component-card.ts";
import { faults, type Job, type JobStep } from "../../shared/job.ts";
import { readJob } from "../../generator/jobs.ts";
import { verdict } from "../../viewer/src/component-reach.ts";
import { scan } from "../../shared/reach.ts";

const job = readJob(readFileSync(join(import.meta.dir, "replace-shaft-seal.toml"), "utf8"), "replace-shaft-seal"); let card: ComponentCard;
beforeAll(async () => { const tmp = mkdtempSync(join(tmpdir(), "synergon-jobs-")); try { card = (await loadRoomLibrary(join(tmp, "build"))).cards.find((c) => c.id === "reactor-coolant-pump")!; } finally { rmSync(tmp, { recursive: true, force: true }); } }, 120_000);

const s = (j: Job, id: string): JobStep => { const x = j.steps.find((y) => y.id === id); if (!x) throw new Error(`the job has no step "${id}" any more`); return x; }, at = (j: Job, id: string) => j.steps.indexOf(s(j, id));
const drop = (j: Job, id: string) => { j.steps.splice(at(j, id), 1); };
const move = (j: Job, id: string, before: string) => { const [x] = j.steps.splice(at(j, id), 1); j.steps.splice(at(j, before), 0, x!); };
const last = (j: Job, id: string, x: string) => { s(j, id).ends = s(j, id).ends!.filter((y) => y !== x); };
const WATER = "Water under the shaft kept low by the control room";

const SEEN: [string, (j: Job) => void, RegExp][] = [
  ["the shaft lowered first, and its height measured after", (j) => { move(j, "shaft-down", "measure"); move(j, "spool-out", "measure"); }, /said before "Shaft height and run-out recorded"/],
  ["all holds made one, when the guard comes off", (j) => { const all = j.steps.flatMap((x) => x.hold?.then ?? []); for (const x of j.steps) delete x.hold; s(j, "guard-off").hold = { ask: "Is everything ready?", by: "Supervisor", then: all }; }, /when nobody can know it yet/],
  ["every hold made a plain statement: nobody is asked", (j) => { for (const [i, x] of j.steps.entries()) if (x.hold) { const p = j.steps[i - 1] ?? x; p.then = [...p.then ?? [], ...x.hold.then]; delete x.hold; } }, /critical, and nobody is asked/],
  ["the shaft said to be down before the work starts", (j) => { j.start.push("Shaft on its backseat", WATER); drop(j, "shaft-down"); delete s(j, "spool-out").hold; }, /start: "Water under the shaft kept low by the control room" is said before/],
  ["the control room asked only after the shaft is down", (j) => { s(j, "pipes-off").hold = s(j, "shaft-down").hold!; delete s(j, "shaft-down").hold; }, /Water under the shaft/],
  ["the water raised with the shaft still down and loose", (j) => { s(j, "spool-in").ends = [WATER]; last(j, "hand-back", WATER); }, /ends before "Shaft on its backseat"/],
  ["the loop put under pressure with the seals out", (j) => { s(j, "clean").ends = ["Loop cold and almost without pressure"]; }, /while a part is out that needs it/],
  ["the water raised with the seals out", (j) => { s(j, "clean").ends = [WATER]; last(j, "hand-back", WATER); }, /while a part is out that needs it/],
  ["the motor unlocked before the seals have water", (j) => { s(j, "guard-on").ends = ["Motor locked off"]; last(j, "hand-back", "Motor locked off"); }, /nobody has said yet: "Seals filled and tight"/],
  ["water let in before the shaft is up", (j) => move(j, "fill", "shaft-up"), /ends before "Shaft on its backseat"/],
  ["water let in with the spool piece out", (j) => move(j, "fill", "spool-in"), /ends before "Shaft on its backseat"/],
  ["the cover put on one step late", (j) => { delete s(j, "first-seal-out").on; s(j, "clean").on = ["opening-cover"]; }, /first-seal-out: the opening under the first seal is left uncovered/],
  ["the cover taken off for cleaning, and left off", (j) => { s(j, "clean").off = ["opening-cover"]; delete s(j, "first-seal-in").off; }, /clean: .*(opening)/],
  ["no setting up: nobody has surveyed the place", (j) => drop(j, "set-up"), /"Area surveyed and released", and no step or hold/],
  ["the guard on, and the shaft lifted behind it", (j) => move(j, "guard-on", "shaft-up"), /"Shafts run true" is said before "Seals bolted/],
  ["both seals in one lift, on a hoist for one", (j) => { j.gear!["stand-hoist"]!.carries = 1000; const x = s(j, "first-seal-out"); x.off = ["seal-package"]; drop(j, "cartridge-out"); }, /seal package can weigh 1200 kg, more than the 1000 kg/],
  ["one fitter alone on every lift", (j) => { for (const x of j.steps) if (x.lift) x.who = ["1 fitter"]; }, /at least two people/],
  ["only one half of the guard off", (j) => { s(j, "guard-off").off = ["guard_half_1"]; }, /coupling guard still on/],
  ["only the cooling pipes put back", (j) => { s(j, "pipes-on").on = ["cooling_pipes"]; }, /still off: .*pipes/],
  ["the pipes off before the shaft is down", (j) => { move(j, "pipes-off", "shaft-down"); }, /before the small pipes to the seals is lifted: "Shaft on its backseat"/],
  ["the second and third seal forgotten until the pipes are on", (j) => move(j, "pipes-on", "cartridge-in"), /goes back before|which then cannot/],
  ["the cover over the wrong place", (j) => { j.things!["opening-cover"]!.over = "seal-package/cartridge"; }, /opening under the first seal/],
  ["no first step: the motor is never made dead, the water never shut off", (j) => drop(j, "isolate"), /before the coupling guard is lifted: "Motor locked off", and no step or hold/],
  ["the water lines proved shut only after the small pipes are off", (j) => move(j, "isolate", "coupling-off"), /before the small pipes to the seals is lifted: "Injected and cooling water shut off and drained"/],
  ["a tool count that comes after the locks are off", (j) => { const h = s(j, "hand-back"); h.hold!.then = ["Seals filled and tight"]; }, /Tools and parts counted/],
];
const MISSED: [string, (j: Job) => void][] = [
  ["no cleaning, and the inspector accepts the seat all the same", (j) => drop(j, "clean")],
  ["who does the work also says go", (j) => { for (const x of j.steps) if (x.hold) x.hold.by = "The fitter who did it"; }],
  ["the pipes never capped", (j) => { s(j, "pipes-off").say = "Undo the pipes."; }],
  ["a hoist that carries ten times as much, by a slip of the pen", (j) => { j.gear!["stand-hoist"]!.carries = 20000; }],
  ["no fire watch at the hot work", (j) => { for (const id of ["coupling-off", "coupling-on"]) s(j, id).who = ["2 fitters"]; }],
  ["the first seal lifted with its nuts still on: no word of them or of the tensioner", (j) => { s(j, "first-seal-out").say = "Lift it the same way."; }],
  ["the deck laid where nobody sees the nuts", (j) => { s(j, "set-up").say = s(j, "set-up").say.replace(/[\d.]+ to [\d.]+ m/, "0.20 to 0.30 m"); }],
  ["the motor and the water taken as safe from the start: no step makes them so, and nobody is asked", (j) => { j.start.push(...s(j, "isolate").hold!.then); drop(j, "isolate"); }],
  ["the drains never watched: the first step shuts the valves and asks at once", (j) => { s(j, "isolate").say = "Shut the valves and lock them."; }],
  ["a step no longer called critical", (j) => { for (const id of ["shaft-down", "shaft-up"]) delete s(j, id).critical; }],
];
const spoilt = (spoil: (j: Job) => void) => { const j = structuredClone(job); spoil(j); return faults(j, card); };
test("the job itself has no fault", () => expect(faults(job, card)).toEqual([]));
test("what it says of the deck, of sight and of reach is what see and reach works out", () => {
  const of = (id: string) => { const w = card.work!.find((x) => x.id === id)!; return verdict(w, scan(w)); }, [see, reach] = of("first-seal-bolts"), deck = /[\d.]+ to [\d.]+ m below/;
  expect(see).toContain("both see all 12 nuts"); expect(s(job, "set-up").say.match(deck)![0]).toBe(see.match(deck)![0]);
  expect(reach).toMatch(/^Nobody reaches/); expect(s(job, "first-seal-out").say).toContain("nobody reaches them by hand");
  expect(of("upper-seal-bolts")[1]).toContain("too close to call"); expect(s(job, "cartridge-out").say).toContain("too close to call");
});
describe("the check sees it", () => { test.each(SEEN)("%s", (_, spoil, says) => expect(spoilt(spoil).join("\n")).toMatch(says)); });
describe("the check cannot see it", () => { test.each(MISSED)("%s", (_, spoil) => expect(spoilt(spoil)).toEqual([])); });
