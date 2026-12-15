// Mistakes planted in the job of changing one injector, to see whether the check (shared/job.ts) notices. Those in MISSED it cannot see: only
// somebody who knows the work can. Planted by the one who wrote the job; somebody else should add more. The numbers the job speaks are
// held to the set's and the injector's facts, and what it says of sight and reach to see and reach.
import { beforeAll, describe, expect, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { readJob } from "../../generator/jobs.ts";
import { loadRoomLibrary } from "../../server/room-library.ts";
import type { ComponentCard } from "../../shared/component-card.ts";
import { faults, type Job, type JobStep } from "../../shared/job.ts";
import { scan } from "../../shared/reach.ts";
import { verdict } from "../../viewer/src/component-reach.ts";

const job = readJob(readFileSync(join(import.meta.dir, "change-injector.toml"), "utf8"), "change-injector"); let card: ComponentCard;
beforeAll(async () => { const tmp = mkdtempSync(join(tmpdir(), "synergon-jobs-")); try { card = (await loadRoomLibrary(join(tmp, "build"))).cards.find((c) => c.id === "emergency-diesel-generator")!; } finally { rmSync(tmp, { recursive: true, force: true }); } }, 120_000);

const s = (j: Job, id: string): JobStep => { const x = j.steps.find((y) => y.id === id); if (!x) throw new Error(`the job has no step "${id}" any more`); return x; }, at = (j: Job, id: string) => j.steps.indexOf(s(j, id));
const drop = (j: Job, id: string) => { j.steps.splice(at(j, id), 1); }, move = (j: Job, id: string, before: string) => { const [x] = j.steps.splice(at(j, id), 1); j.steps.splice(at(j, before), 0, x!); };

const SEEN: [string, (j: Job) => void, RegExp][] = [
  ["the set never locked out", (j) => drop(j, "lock-out"), /pipe-off: before the injection pipe to be taken off is lifted: "Starting locked out"/],
  ["locked out without asking whether another set is ready", (j) => { delete s(j, "lock-out").hold; }, /lock-out: this step is critical, and nobody is asked before it/],
  ["the fuel left on", (j) => drop(j, "fuel-off"), /pipe-off: before the injection pipe to be taken off is lifted: "Fuel shut off and drained"/],
  ["the cocks left shut", (j) => drop(j, "cocks-open"), /injector-out: before the injector to be changed is lifted: "Indicator cocks open"/],
  ["the open pipe ends not capped", (j) => drop(j, "caps"), /injector-out: before the injector to be changed is lifted: "Pipe ends capped"/],
  ["the injector pulled with its pipe still on", (j) => move(j, "injector-out", "pipe-off"), /cannot come off with the injection pipe to be taken off still on/],
  ["the seat never looked at", (j) => drop(j, "seat"), /before the injector to be changed goes back: "Seat in the cylinder head clean, no old ring left in it"/],
  ["the new injector not tested on the bench", (j) => drop(j, "bench"), /before the injector to be changed goes back: "New injector tested on the bench"/],
  ["tested before the seat is looked at", (j) => move(j, "bench", "seat"), /"New injector tested on the bench" is said before "Seat in the cylinder head clean/],
  ["tested before the old one is out, when nobody can know the seat yet", (j) => move(j, "seat", "injector-out"), /"Seat in the cylinder head clean, no old ring left in it" is said before the last part has come off/],
  ["the pipe never put back", (j) => drop(j, "pipe-on"), /at the end: still off: injection pipe to be taken off/],
  ["the pipe put back before the injector", (j) => move(j, "pipe-on", "injector-in"), /goes back before the injector to be changed, which then cannot/],
  ["the fuel never opened again", (j) => drop(j, "fuel-on"), /"Starting locked out" ends before "Fuel shut off and drained", which has to end first/],
  ["turned over before anybody asks whether all is tight and clear", (j) => { delete s(j, "turn-over").hold; }, /turn-over: this step is critical, and nobody is asked before it/],
  ["the cocks left open at the end", (j) => { delete s(j, "test-run").ends; }, /at the end: "Indicator cocks open" is still so/],
  ["the set never put back into readiness", (j) => drop(j, "ready"), /at the end: "Set out of readiness, started only by hand" is still so/],
  ["put back into readiness without asking whether the test run was dry", (j) => { delete s(j, "ready").hold; }, /ready: "Set out of readiness, started only by hand" begins or ends here, and nobody is asked before it/],
  ["put back into readiness before the test run", (j) => move(j, "ready", "test-run"), /"Set out of readiness, started only by hand" ends before "Indicator cocks open", which has to end first/],
  ["a cylinder head taken off by hand on the way", (j) => { s(j, "seat").off = ["cylinder-heads"]; }, /can weigh \d+ kg, and the step does not say what lifts it/],
  ["a part that is not there", (j) => { s(j, "bench").show = ["injector/needle"]; }, /no part "injector\/needle"/],
  ["a fact of the injector asked of the set", (j) => { s(j, "flange-nuts").facts = ["flange-torque"]; }, /no fact "flange-torque"/],
  ["nothing said of how it stands at the start", (j) => { j.start = []; }, /does not say what must be so/],
];
const MISSED: [string, (j: Job) => void][] = [
  ["the cocks opened without telling anybody", (j) => { delete s(j, "cocks-open").hold; s(j, "cocks-open").then = ["Indicator cocks open"]; }],
  ["the cocks shut before the engine is turned over", (j) => { s(j, "turn-over").ends = ["Starting locked out", "Indicator cocks open"]; delete s(j, "test-run").ends; }],
  ["a hand on the running pipe to find the bad injector", (j) => { s(j, "find").say = "Feel the pipes while it runs: the bad one does not pulse."; }],
  ["the control room asked something that does not matter", (j) => { s(j, "lock-out").hold!.ask = "Is the set stopped?"; }],
  ["the flange nuts tightened one after the other", (j) => { s(j, "flange-nuts").say = "Tighten the near nut fully, then the far one."; }],
  ["no waiting for the engine to cool", (j) => drop(j, "cool")],
  ["the injector levered out at its arm", (j) => { s(j, "injector-out").wrong = "If it sticks, lever it out at its arm."; }],
  ["one person alone on the platform, leaning over the hot pipe", (j) => { s(j, "clean").who = ["1 fitter"]; }],
  ["the turning gear left in when the air comes back", (j) => { s(j, "turn-over").say = "Give back the air and the battery and turn it once."; }],
];
const spoilt = (spoil: (j: Job) => void) => { const j = structuredClone(job); spoil(j); return faults(j, card); };
test("the job itself has no fault", () => expect(faults(job, card)).toEqual([]));
describe("the check sees", () => { test.each(SEEN)("%s", (_, spoil, says) => expect(spoilt(spoil).join("\n")).toMatch(says)); });
describe("the check does not see, and a person has to", () => { test.each(MISSED)("%s", (_, spoil) => expect(spoilt(spoil)).toEqual([])); });

test("the numbers it speaks are the set's and the injector's facts", () => {
  const fact = (facts: ComponentCard["facts"], n: string) => facts.find((f) => f.name === n)!, says = (id: string) => s(job, id).say;
  const injector = card.parts.find((p) => p.id === "injector")!, own = (n: string) => fact(injector.facts, n);
  expect(says("pipe-on")).toContain(`about ${fact(card.facts, "pipe-tightening-force").value} N at its end`);
  expect(says("injector-out")).toContain(`It weighs about ${own("mass").value} kg: computed`); expect(own("mass").known).toBe("computed");
  expect(says("flange-nuts")).toContain(`${own("flange-torque").value} N·m`);
  const [lo, hi] = own("opening-pressure").value as number[]; expect(says("bench")).toContain(`between ${lo} and ${hi} MPa`);
  expect(says("bench")).toContain(`at ${own("drop-test-pressure").value} MPa no drop may form within ${own("drop-test-time").value} seconds`);
  expect(Math.round((fact(card.facts, "work-temperature").value as number) - 273.15)).toBe(50); expect(says("cool")).toContain("40 to 50 °C");
});
test("what it says of sight and reach is what see and reach works out", () => {
  const w = card.work!.find((x) => x.id === "injector")!, [see, reach] = verdict(w, scan(w));
  expect(see).toContain("the small woman sees 1 of the 3 nuts, the tall man sees 2 of the 3 nuts"); expect(s(job, "injector-out").say).toContain("a tall man sees the injector's end and its nearer flange nut, a small woman only the end");
  expect(reach).toMatch(/small woman reaches them all, leaning forward, is too close to call; the tall man reaches all 3, leaning forward, with (1[5-9]|2[0-4]) cm to spare/);
  expect(s(job, "injector-out").say).toContain("a tall man reaches all three with about 20 cm to spare; for a small woman it is too close to call");
});
