// Mistakes planted in the job at the cooling water heat exchanger to see whether the check (shared/job.ts, generator/jobs.ts) notices. Those
// in MISSED it cannot see: only somebody who knows the work can. The list is here so that nobody takes the check for more than it is.
// Planted by the one who wrote the job; somebody else should plant more.
import { beforeAll, describe, expect, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { loadRoomLibrary } from "../../server/room-library.ts";
import type { ComponentCard } from "../../shared/component-card.ts";
import { faults, type Job, type JobStep } from "../../shared/job.ts";
import { readJob } from "../../generator/jobs.ts";

const job = readJob(readFileSync(join(import.meta.dir, "open-clean-test.toml"), "utf8"), "open-clean-test"); let card: ComponentCard;
beforeAll(async () => { const tmp = mkdtempSync(join(tmpdir(), "synergon-jobs-")); try { card = (await loadRoomLibrary(join(tmp, "build"))).cards.find((c) => c.id === "cooling-water-heat-exchanger")!; } finally { rmSync(tmp, { recursive: true, force: true }); } }, 600_000);

const s = (j: Job, id: string): JobStep => { const x = j.steps.find((y) => y.id === id); if (!x) throw new Error(`the job has no step "${id}" any more`); return x; }, at = (j: Job, id: string) => j.steps.indexOf(s(j, id));
const drop = (j: Job, ...ids: string[]) => { for (const id of ids) j.steps.splice(at(j, id), 1); };
const move = (j: Job, id: string, before: string) => { const [x] = j.steps.splice(at(j, id), 1); j.steps.splice(at(j, before), 0, x!); };

const SEEN: [string, (j: Job) => void, RegExp][] = [
  ["the guards off with nobody asking whether it is drained", (j) => { delete s(j, "guards-off").hold; }, /guards-off: before the splash guards is lifted: "Both sides shut off and drained, the drains open and dry"/],
  ["the bolts loosened before anybody wrote the pack's length down", (j) => { delete s(j, "short-bolts-out").hold; }, /short-bolts-out: before the short tightening bolts is lifted: "Pack length measured and written down"/],
  ["the plates never numbered", (j) => drop(j, "number"), /test-plates: before the plates with gaskets is lifted: "Plates numbered"/],
  ["the plates numbered only after the cover is back", (j) => move(j, "number", "clean"), /"Cover rolled back and chained to the column" is said before "Plates numbered"/],
  ["the long bolts out before the short ones", (j) => move(j, "long-bolts-out", "short-bolts-out"), /long-bolts-out: the long bolts on the cooling water side cannot come off with the short tightening bolts still on/],
  ["the cover rolled back on its long bolts", (j) => drop(j, "long-bolts-out"), /cover-back: the movable cover cannot come off with the long tightening bolts still on/],
  ["the bolts out with the guards still on", (j) => move(j, "guards-off", "long-bolts-out"), /short-bolts-out: the short bolts on the cooling water side cannot come off with the splash guards still on/],
  ["the cover pushed back by hand", (j) => { delete s(j, "cover-back").lift; }, /cover-back: the movable cover can weigh 6153 kg, and the step does not say what lifts it/],
  ["gear too weak for the cover", (j) => { j.gear!.bar!.carries = 2000; }, /cover-back: the movable cover can weigh 6153 kg, more than the 2000 kg/],
  ["one person at the hoist", (j) => { s(j, "cover-back").who = ["1 fitter"]; }, /cover-back: something is lifted with gear, and the step does not name at least two people/],
  ["plates out with the cover still on them", (j) => move(j, "cover-back", "plates-in"), /test-plates: the plate next to the end plate cannot come off with the movable cover still on/],
  ["plates hung back without looking at them", (j) => { delete s(j, "plates-in").hold; }, /plates-in: before the plates with gaskets goes back: "Plate clean, gasket whole and in its groove"/],
  ["the cover brought forward before the plates are in", (j) => move(j, "plates-in", "long-bolts-in"), /cover-forward: the movable cover goes back before the plate next to the end plate, which then cannot/],
  ["never closed to the measured length", (j) => { delete s(j, "guards-on").hold; }, /nobody has said yet: "Pack closed to its measured length"/],
  ["nobody asks whether the drain stayed dry", (j) => { delete s(j, "fill").hold; }, /nobody has said yet: "Tight between the two waters/],
  ["the guards left off", (j) => { const g = s(j, "guards-on"); delete g.on; }, /at the end: still off: splash guard on the cooling water side/],
  ["filled before the bolts are back", (j) => move(j, "fill", "long-bolts-in"), /fill: "Both sides shut off and drained, the drains open and dry" ends while a part is out that needs it/],
  ["the water left shut off at the end", (j) => { delete s(j, "fill").ends; }, /at the end: "Both sides shut off and drained, the drains open and dry" is still so/],
  ["a fact that is not there", (j) => { s(j, "close-to-length").facts = ["pack-length-closed"]; }, /close-to-length: the component has no fact "pack-length-closed"/],
  ["the first test started with nobody asking who stands beside the pack", (j) => { delete s(j, "first-test").hold; }, /first-test: it needs "Nobody beside the pack, both splash guards on"/],
  ["the second test started with nobody asking whether the guards are on again", (j) => { delete s(j, "second-test").hold; }, /second-test: it needs "Nobody beside the pack, both splash guards on"/],
  ["the cover pushed forward with nobody counted out of the gap", (j) => { delete s(j, "cover-forward").hold; }, /cover-forward: before the movable cover goes back: "Everybody counted out of the gap, by name"/],
  ["the plates said to be clean before the last bad one is out", (j) => { s(j, "clean").then = ["Plate clean, gasket whole and in its groove"]; }, /clean: "Plate clean, gasket whole and in its groove" is said before the last part has come off/],
];
const MISSED: [string, (j: Job) => void][] = [
  ["the nuts turned at the fixed cover, where the pipes are", (j) => { s(j, "short-bolts-out").say = "Turn the nuts at the fixed cover."; }],
  ["closed by torque, past its length", (j) => { s(j, "close-to-length").say = "Tighten every nut to full torque."; }],
  ["a steel brush on titanium", (j) => { s(j, "clean").say = "Brush both faces with a steel brush."; }],
  ["somebody beside the pack in a test", (j) => { s(j, "first-test").say = "Stand beside the pack and watch it."; }],
  ["the chain never taken off", (j) => { delete s(j, "cover-forward").ends; }],
  ["one person brings out a plate 3.9 m tall", (j) => { s(j, "test-plates").who = ["1 fitter"]; }],
  ["the spool piece left off the service water side", (j) => drop(j, "spool-on")],
  ["the test pump left on its vent", (j) => { s(j, "second-test").say = "Fill and vent the cooling water side, wait an hour and watch the drain."; s(j, "fill").hold!.ask = "After an hour, was the open drain still dry?"; }],
  ["the bolts all on one side first", (j) => { s(j, "short-bolts-out").say = "Take the bolts of one side out first, then the other."; }],
];
const spoilt = (spoil: (j: Job) => void) => { const j = structuredClone(job); spoil(j); return faults(j, card); };
test("the job itself has no fault", () => expect(faults(job, card)).toEqual([]));
test("the numbers in its sentences are the component's facts", () => {
  const fact = (n: string) => card.facts.find((f) => f.name === n)!.value as number, part = (id: string, n: string) => card.parts.find((p) => p.id === id)!.facts.find((f) => f.name === n)!.value as number;
  const out = s(job, "short-bolts-out");
  expect(out.wrong).toContain(`${fact("out-of-parallel-sideways")} mm`); expect(out.wrong).toContain(`${fact("out-of-parallel-upright")} mm`);
  expect(out.say).toContain(`${fact("bolt-torque").toLocaleString("en")} N·m`);
  expect(s(job, "drain").say).toContain(`${Math.round(fact("opening-temperature") - 273.15)} °C`);
  const close = s(job, "close-to-length").say!;
  expect(close).toContain(`${fact("pack-evenness")} %`); expect(close).toContain(`${fact("neighbour-evenness")} mm`); expect(close).toContain(`(${Math.round(fact("pack-length") * fact("pack-evenness") / 100)} mm)`);
  expect(s(job, "first-test").wrong).toContain(`${(fact("water-content") / 1000).toFixed(1)} t of water`);
  expect(s(job, "cover-back").wrong).toContain(`${(part("movable-cover", "mass") / 1000).toFixed(1)} t on wheels`);
  expect(s(job, "test-plates").wrong).toContain(`${Math.round(part("plates", "mass"))} kg`);
});
describe("mistakes it sees", () => { for (const [name, spoil, says] of SEEN) test(name, () => expect(spoilt(spoil).join("\n")).toMatch(says)); });
describe("mistakes it cannot see", () => { for (const [name, spoil] of MISSED) test(name, () => expect(spoilt(spoil)).toEqual([])); });
