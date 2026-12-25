// Mistakes planted in the job at the service water strainer to see whether the check (shared/job.ts, generator/jobs.ts) notices. Those in
// MISSED it cannot see: only somebody who knows the work can. The list is here so that nobody takes the check for more than it is.
// Planted by the one who wrote the job; somebody else should plant more.
import { beforeAll, describe, expect, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { loadRoomLibrary } from "../../server/room-library.ts";
import type { ComponentCard } from "../../shared/component-card.ts";
import { faults, type Job, type JobStep } from "../../shared/job.ts";
import { readJob } from "../../generator/jobs.ts";

const job = readJob(readFileSync(join(import.meta.dir, "clean-the-screen.toml"), "utf8"), "clean-the-screen"); let card: ComponentCard;
beforeAll(async () => { const tmp = mkdtempSync(join(tmpdir(), "synergon-jobs-")); try { card = (await loadRoomLibrary(join(tmp, "build"))).cards.find((c) => c.id === "service-water-strainer")!; } finally { rmSync(tmp, { recursive: true, force: true }); } }, 600_000);

const s = (j: Job, id: string): JobStep => { const x = j.steps.find((y) => y.id === id); if (!x) throw new Error(`the job has no step "${id}" any more`); return x; }, at = (j: Job, id: string) => j.steps.indexOf(s(j, id));
const drop = (j: Job, ...ids: string[]) => { for (const id of ids) j.steps.splice(at(j, id), 1); };
const move = (j: Job, id: string, before: string) => { const [x] = j.steps.splice(at(j, id), 1); j.steps.splice(at(j, before), 0, x!); };

const SEEN: [string, (j: Job) => void, RegExp][] = [
  ["the bolts loosened with the drive not isolated", (j) => drop(j, "isolate-drive"), /bolts-out: before the [^:]* is lifted: "Drive isolated, locked and proved dead"/],
  ["the bolts loosened before anybody saw that it is drained", (j) => { delete s(j, "bolts-out").hold; }, /bolts-out: this step is critical, and nobody is asked before it/],
  ["the cable forgotten", (j) => { delete s(j, "isolate-drive").then; }, /cover-off: before the [^:]* is lifted: "Motor cable disconnected"/],
  ["the cover lifted with the bolts still in their slots", (j) => drop(j, "bolts-out"), /cover-off: the [^:]* cannot come off with the [^:]* still on/],
  ["the cover lifted without asking whether all bolts hang clear", (j) => { delete s(j, "cover-off").hold; }, /cover-off: before the [^:]* is lifted: "All swing bolts hang clear"/],
  ["the cover lifted without lifting gear", (j) => { delete s(j, "cover-off").lift; }, /cover-off: the [^:]* can weigh \d+ kg, and the step does not say what lifts it/],
  ["one person at the crane", (j) => { s(j, "cover-off").who = ["1 crane driver"]; }, /cover-off: something is lifted with gear, and the step does not name at least two people/],
  ["the dome lifted before the cover stands firm", (j) => { delete s(j, "cover-off").then; }, /dome-off: before the [^:]* is lifted: "Cover stands on trestles under the ring"/],
  ["the bolts of the ring out before the slings hold the dome", (j) => { delete s(j, "dome-off").hold; }, /dome-off: before the [^:]* is lifted: "Slings on the dome, slack taken"/],
  ["the dome lifted with the bolts of the ring still in", (j) => { s(j, "dome-off").off = ["cover/dome"]; s(j, "dome-on").on = ["cover/dome"]; }, /dome-off: the [^:]* cannot come off with the [^:]* still on/],
  ["the dome put back over a screen nobody passed", (j) => { delete s(j, "dome-on").hold; }, /dome-on: before the [^:]* goes back: "Screen clean and undamaged"/],
  ["the dome lowered over hands without a stop", (j) => { delete s(j, "dome-on").hold; }, /dome-on: this step is critical, and nobody is asked before it/],
  ["the old rubber ring used again", (j) => drop(j, "ring-in"), /cover-on: before the [^:]* goes back: "New rubber ring in its groove"/],
  ["the cover put back on the sheet", (j) => { delete s(j, "cover-on").off; }, /cover-on: the [^:]* goes back, and "Sheet over the open body" is still there/],
  ["the sheet taken away while the cover stands aside", (j) => { s(j, "ring-in").off = ["body-sheet"]; delete s(j, "cover-on").off; }, /ring-in: without "Sheet over the open body" there is an opening/],
  ["the cover closed without a last look into the body", (j) => { delete s(j, "cover-on").hold; }, /cover-on: before the [^:]* goes back: "Nothing left in the body"/],
  ["filled without the operator's stop", (j) => { delete s(j, "fill").hold; }, /"Drive isolated, locked and proved dead" ends, and nobody has said yet: "Arm turned once by hand"/],
  ["filled before the bolts are back", (j) => move(j, "fill", "bolts-in"), /fill: "Shut off and drained" ends while a part is out that needs it/],
  ["the locks off before it is filled", (j) => move(j, "reconnect", "fill"), /reconnect: "Drive isolated, locked and proved dead" ends before "Shut off and drained", which has to end first/],
  ["the job ends with the drive still isolated", (j) => drop(j, "reconnect"), /at the end: "Drive isolated, locked and proved dead" is still so/],
  ["the pump's breaker never locked before the strainer is opened", (j) => { delete s(j, "drain").then; }, /fill: "Pump of this train stopped, its breaker locked open and tagged" is not so, and cannot end/],
  ["the pump's breaker left locked when the job ends", (j) => { s(j, "fill").ends = ["Shut off and drained"]; }, /at the end: "Pump of this train stopped, its breaker locked open and tagged" is still so/],
  ["the bolts loosened by one person alone", (j) => { s(j, "bolts-out").who = ["1 fitter"]; }, /bolts-out: this step is critical, and it does not name at least two people/],
];
const MISSED: [string, (j: Job) => void][] = [
  ["drained before the drive is isolated, so that the arm turns dry", (j) => move(j, "drain", "isolate-drive")],
  ["the drive only switched off at its controller", (j) => { s(j, "isolate-drive").say = "Switch the controller to off and lock its switch."; }],
  ["the joint broken before the slings are on", (j) => { s(j, "bolts-out").say = "Loosen the nuts and swing the bolts out; then hang the slings."; }],
  ["the arm never turned by hand, though the operator is told it was", (j) => drop(j, "turn-arm")],
  ["the screen hosed from the inside out, driving the dirt into the slots", (j) => { s(j, "clean").say = "Hose the screen from the inside out."; }],
  ["the valves' locks left on, or the gauge left shut", (j) => { s(j, "fill").say = "Let water in slowly by the inlet valve."; }],
  ["the clean side not drained", (j) => { s(j, "drain").say = "Close the valves and open the drain at the bottom."; }],
  ["no rinse before it stops", (j) => drop(j, "rinse")],
  ["the cover moved aside before it is clear of the body", (j) => { s(j, "cover-off").say = "Lift the cover and swing it aside."; }],
  ["somebody climbs into the body", (j) => { s(j, "body-look").say = "Climb in and clean the body out by hand."; }],
  ["the screen scraped with a wire brush", (j) => { s(j, "clean").say = "Scrape the screen with a wire brush."; }],
  ["the wrench left on the shaft", (j) => { s(j, "turn-arm").say = "Turn the arm once round with a wrench on the shaft."; }],
  ["filled fast", (j) => { s(j, "fill").say = "Open the inlet fully."; }],
  ["no way up to the top of the cover: the step platform left out of what must be there", (j) => { j.start = j.start.filter((x) => !x.startsWith("A step platform")); }],
  ["the go-ahead given by the one who did the work", (j) => { for (const x of j.steps) if (x.hold) x.hold.by = "the fitter at the work"; }],
];
const spoilt = (spoil: (j: Job) => void) => { const j = structuredClone(job); spoil(j); return faults(j, card); };
test("the job itself has no fault", () => expect(faults(job, card)).toEqual([]));
test("the numbers in its sentences are the component's facts", () => {
  const fact = (n: string, part?: string) => (part ? card.parts.find((p) => p.id === part)!.facts : card.facts).find((f) => f.name === n)!.value as number;
  expect(s(job, "rinse").say).toContain(`at least ${fact("rinse-before-stop")} minutes`);
  expect(s(job, "bolts-out").say).toContain(`${fact("nut-height") / 1000} m`);
  expect(s(job, "cover-off").say).toContain(`by ${fact("removal-height") - fact("height")} mm`);
  expect(s(job, "cover-off").say).toContain(`about ${fact("mass", "cover")} kg`);
  // the second lift: computed, and the job says so where it is lifted
  const lift = card.parts.find((p) => p.id === "cover")!.facts.find((f) => f.name === "mass-without-screen")!, [v, r] = [lift.value as number, lift.range!];
  for (const id of ["dome-off", "dome-on"]) expect(s(job, id).say).toContain(`about ${v - r} to ${v + r} kg: worked out from the parts, not published`);
});
describe("mistakes it sees", () => { for (const [name, spoil, says] of SEEN) test(name, () => expect(spoilt(spoil).join("\n")).toMatch(says)); });
describe("mistakes it cannot see", () => { for (const [name, spoil] of MISSED) test(name, () => expect(spoilt(spoil)).toEqual([])); });
