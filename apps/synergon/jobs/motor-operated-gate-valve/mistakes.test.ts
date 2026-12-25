// Mistakes planted in the job of opening the valve by hand, to see whether the check (shared/job.ts) notices. Those in MISSED it cannot see: only
// somebody who knows the work can. Planted by the one who wrote the job; somebody else should add more. The numbers the job speaks are
// held to the valve's facts and to its run, and what it says of the two at the wheel to see and reach.
import { beforeAll, describe, expect, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { readJob } from "../../generator/jobs.ts";
import { loadRoomLibrary } from "../../server/room-library.ts";
import type { ComponentCard } from "../../shared/component-card.ts";
import { faults, type Job, type JobStep } from "../../shared/job.ts";
import { scan } from "../../shared/reach.ts";
import { given, simulation } from "../../simulations/valve-stroke/model.ts";
import { verdict } from "../../viewer/src/component-reach.ts";

const job = readJob(readFileSync(join(import.meta.dir, "open-by-hand.toml"), "utf8"), "open-by-hand"); let card: ComponentCard;
beforeAll(async () => { const tmp = mkdtempSync(join(tmpdir(), "synergon-jobs-")); try { card = (await loadRoomLibrary(join(tmp, "build"))).cards.find((c) => c.id === "motor-operated-gate-valve")!; } finally { rmSync(tmp, { recursive: true, force: true }); } }, 300_000);

const s = (j: Job, id: string): JobStep => { const x = j.steps.find((y) => y.id === id); if (!x) throw new Error(`the job has no step "${id}" any more`); return x; }, at = (j: Job, id: string) => j.steps.indexOf(s(j, id));
const drop = (j: Job, id: string) => { j.steps.splice(at(j, id), 1); }, move = (j: Job, id: string, before: string) => { const [x] = j.steps.splice(at(j, id), 1); j.steps.splice(at(j, before), 0, x!); };
const without = (j: Job, says: string) => { const h = s(j, "give-back").hold!; h.then = h.then.filter((x) => x !== says); };

const SEEN: [string, (j: Job) => void, RegExp][] = [
  ["the question at the valve struck out", (j) => { delete s(j, "look").hold; }, /look: "Actuator locked off" begins or ends here, and nobody is asked before it/],
  ["nobody asks at the valve whether it is the right one and locked", (j) => drop(j, "look"), /"Actuator locked off" is not so, and cannot end/],
  ["the breaker left locked at the end", (j) => { delete s(j, "give-back").ends; }, /at the end: "Actuator locked off" is still so/],
  ["the lock taken off while people still turn", (j) => { s(j, "turn").ends = ["Actuator locked off"]; delete s(j, "give-back").ends; }, /turn: "Actuator locked off" ends, and nobody has said yet: "Nobody's hand at the wheel/],
  ["nobody asked before the motor may run again", (j) => { delete s(j, "give-back").hold; }, /give-back: "Actuator locked off" ends, and nobody has said yet: "Nobody's hand at the wheel/],
  ["hands at the wheel forgotten in the last question", (j) => without(j, "Nobody's hand at the wheel, safety tags cleared"), /nobody has said yet: "Nobody's hand at the wheel/],
  ["no word of a dripping gland", (j) => without(j, "Gland dry, no drips"), /"Gland dry, no drips"/],
  ["no word of a clamp on the stem", (j) => without(j, "Stem clean and greased, no clamp on it"), /"Stem clean and greased, no clamp on it"/],
  ["the motor never tried again", (j) => { delete s(j, "give-back").then; }, /"Stroked once by motor and timed"/],
  ["the valve never given back", (j) => drop(j, "give-back"), /at the end: "Actuator locked off" is still so/],
  ["tried by motor before anybody is asked whether hands are off", (j) => { s(j, "report").then = ["Stroked once by motor and timed"]; }, /report: "Stroked once by motor and timed" is said before/],
  ["a hold that asks for something the valve does not need", (j) => { s(j, "lever").hold = { ask: "Is everything fine?", by: "the operator", then: ["Everything fine"] }; }, /asked for by no part/],
  ["a part that is not there", (j) => { s(j, "lever").show = ["actuator/lever"]; }, /no part "actuator\/lever"/],
  ["a fact that is not there", (j) => { s(j, "turn").facts = ["turns"]; }, /no fact "turns"/],
  ["the whole actuator lifted off on the way, by hand", (j) => { s(j, "lever").off = ["actuator"]; }, /can weigh \d+ kg, and the step does not say what lifts it/],
  ["nothing said of how it stands at the start", (j) => { j.start = []; }, /does not say what must be so/],
  ["the pipe behind never asked about", (j) => drop(j, "pressure"), /loose: it needs "Pipe behind the valve ready for water"/],
  ["the answer on the pipe behind not waited for", (j) => { delete s(j, "pressure").hold; }, /loose: it needs "Pipe behind the valve ready for water"/],
  ["the control room not asked before the pull", (j) => { delete s(j, "loose").hold; }, /loose: this step is critical, and nobody is asked|loose: it needs "Control room told/],
  ["the pull not called critical", (j) => { delete s(j, "loose").critical; }, /loose: it may only be done when a whole list is so/],
  ["the valve left only cracked open", (j) => { delete s(j, "turn").set; }, /at the end: J_stem is not where the work is meant to leave it/],
  ["the stem said to stand where it cannot", (j) => { j.set = {}; }, /it moves J_stem, and the job does not say where that stands before the first step/],
  ["one person alone where two are needed", (j) => { s(j, "loose").who = ["1 operator"]; }, /loose: this step is critical, and it does not name at least two people/],
];
const MISSED: [string, (j: Job) => void][] = [
  ["the breaker never locked, while the question whether it is still stands", (j) => drop(j, "breaker")],
  ["the wheel turned before the lever is pressed", (j) => move(j, "lever", "top")], ["the wrong way round", (j) => { s(j, "loose").say = s(j, "loose").say.replace("anticlockwise", "clockwise"); }],
  ["a bar allowed on the wheel", (j) => { s(j, "loose").wrong = "Use a bar if it is stuck."; }],
  ["the lock on the breaker said to stay when the valve is given back", (j) => { s(j, "give-back").ends = ["Actuator locked off"]; }],
  ["the control room never told", (j) => drop(j, "report")], ["the pressure in front lowered", (j) => { s(j, "pressure").say = "Ask the control room to stop the pump in front of the valve."; }], ["the valve not compared with the order", (j) => { s(j, "look").say = "Go to the valve."; }],
];
const spoilt = (spoil: (j: Job) => void) => { const j = structuredClone(job); spoil(j); return faults(j, card); };
test("the job itself has no fault", () => expect(faults(job, card)).toEqual([]));
describe("the check sees", () => { test.each(SEEN)("%s", (_, spoil, says) => expect(spoilt(spoil).join("\n")).toMatch(says)); });
describe("the check does not see, and a person has to", () => { test.each(MISSED)("%s", (_, spoil) => expect(spoilt(spoil)).toEqual([])); });

test("the numbers it speaks are the valve's facts, and what its run shows", () => {
  const of = (n: string) => card.facts.find((f) => f.name === n)!.value as number, says = (id: string) => s(job, id).say, near = (x: number) => String(Math.round(x / 10) * 10);
  expect(says("loose")).toContain(`about ${near(of("hand-force-break"))} N at the rim against the full pressure difference`); expect(says("turn")).toContain(`about ${near(of("hand-force-running"))} N`); expect(s(job, "turn").do).toContain(`${of("hand-turns")} turns`); expect(job.about).toContain(`then ${of("hand-turns")} turns, easy once the pressures are equal`);
  expect(says("turn")).toContain(`${of("hand-time")} minutes`); expect(says("give-back")).toContain(`about ${of("stroke-time")} s`); expect(says("look")).toContain(`${Math.round(of("water-temperature") - 273.15)} °C`); expect(of("stroke") / of("hand-turns")).toBeCloseTo(.5, 2);      // half a millimetre a turn
  const values = card.simulation!.values, run = simulation.begin(values, "shut"); run.set({ supply: "none", difference: "none", hand: "open" }); run.go(5); const [, asks, gives] = /asks for (\d+) N at its rim, and an average person gives (\d+)/.exec(run.notes().map((n) => n.text).join(" "))!;
  expect(says("loose")).toContain(`about ${asks} N, with or without pressure`); expect(says("loose")).toContain(`pulls about ${gives} N`); expect(says("loose")).toContain(`give at best about ${near(2 * given(values).handForce)} N`); run.set({ hand: "two" }); run.go(5); expect(run.read().travel as number).toBeGreaterThan(0);
});
test("both people see and reach the wheel and the lever from the floor", () => { for (const id of ["hand-wheel", "declutch-lever"]) { const w = card.work!.find((x) => x.id === id)!, [see, reach] = verdict(w, scan(w)); expect(see).toContain("both see all"); expect(reach).toMatch(/small woman reaches all .* tall man reaches all/); } });
