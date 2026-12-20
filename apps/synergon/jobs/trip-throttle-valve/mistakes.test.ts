// Mistakes planted in the job of resetting the trip valve by hand, to see whether the check (shared/job.ts) notices. Those in MISSED it cannot
// see: only somebody who knows the work can. Planted by the one who wrote the job; somebody else should add more. The numbers the job speaks
// are held to the valve's facts, and what it says of reaching the wheel, the rod and the knob to see and reach.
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

const job = readJob(readFileSync(join(import.meta.dir, "reset-trip.toml"), "utf8"), "reset-trip"); let card: ComponentCard;
beforeAll(async () => { const tmp = mkdtempSync(join(tmpdir(), "synergon-jobs-")); try { card = (await loadRoomLibrary(join(tmp, "build"))).cards.find((c) => c.id === "trip-throttle-valve")!; } finally { rmSync(tmp, { recursive: true, force: true }); } }, 120_000);

const s = (j: Job, id: string): JobStep => { const x = j.steps.find((y) => y.id === id); if (!x) throw new Error(`the job has no step "${id}" any more`); return x; }, at = (j: Job, id: string) => j.steps.indexOf(s(j, id));
const drop = (j: Job, id: string) => { j.steps.splice(at(j, id), 1); }, move = (j: Job, id: string, before: string) => { const [x] = j.steps.splice(at(j, id), 1); j.steps.splice(at(j, before), 0, x!); };

const SEEN: [string, (j: Job) => void, RegExp][] = [
  ["nobody asks the control room about a start signal", (j) => { delete s(j, "talk").hold; }, /rod: it needs "Control room asked whether a start signal is still there"/],
  ["the steam valves before it never seen shut", (j) => { s(j, "talk").hold!.then = s(j, "talk").hold!.then.filter((x) => !x.startsWith("Steam valves")); }, /rod: it needs "Steam valves before it shut and seen shut/],
  ["the breaker of the motor never locked", (j) => { delete s(j, "breaker").then; delete s(j, "motor").ends; }, /rod: it needs "Breaker of the valve's motor opened, locked and tagged"/],
  ["nobody agrees not to press trip", (j) => { delete s(j, "breaker").hold; delete s(j, "look-latch").ends; }, /rod: it needs "Control room: nobody presses trip while hands are in the linkage"/],
  ["the agreement not to trip never lifted", (j) => { delete s(j, "look-latch").ends; }, /at the end: "Control room: nobody presses trip while hands are in the linkage" is still so/],
  ["no gloves", (j) => { s(j, "look").then = ["Trip valve seen shut, shaft seen standing still"]; }, /rod: it needs "Gloves and long sleeves on; no knee or arm against body, flanges or cover nuts"/],
  ["valve and shaft looked at before anybody agreed not to trip", (j) => move(j, "look", "breaker"), /"Trip valve seen shut, shaft seen standing still" was said before "Control room: nobody presses trip while hands are in the linkage"/],
  ["hands in the linkage, and the step not called critical", (j) => { delete s(j, "rod").critical; }, /rod: it may only be done when a whole list is so, and the step does not call it critical/],
  ["hands in the linkage without asking whether the shaft stands", (j) => { delete s(j, "rod").hold; }, /rod: this step is critical, and nobody is asked before it/],
  ["the linkage never reset", (j) => drop(j, "tappet"), /open: it needs "Linkage in the reset position, tappet down"/],
  ["the tappet left up", (j) => { delete s(j, "tappet").set; }, /at the end: J_tappet is not where the work is meant to leave it/],
  ["the latch never looked at", (j) => drop(j, "look-latch"), /open: it needs "Lever up and lying on the hook, seen"/],
  ["the latch said to be seen before the linkage is reset", (j) => move(j, "look-latch", "rod"), /"Lever up and lying on the hook, seen" was said before "Linkage in the reset position, tappet down"/],
  ["the governor never looked at", (j) => drop(j, "governor"), /open: it needs "Governor ready, no fault on it"/],
  ["nobody at the trip knob", (j) => { s(j, "open").hold!.then = ["Steam line drained, water at the pump, guards on"]; }, /open: it needs "One person at the trip knob, nobody at the shaft or the exhaust"/],
  ["opened without asking anybody", (j) => { delete s(j, "open").hold; }, /open: this step is critical, and nobody is asked before it/],
  ["the wheel never turned shut, so nothing catches", (j) => { delete s(j, "latch").set; }, /at the end: J_nut is not where the work is meant to leave it/],
  ["the valve left shut", (j) => { delete s(j, "open").set; }, /at the end: J_screw is not where the work is meant to leave it/],
  ["left on the hand wheel", (j) => drop(j, "motor"), /at the end: "Drive changed back to its motor, lock and tag off its breaker", which it needs to run/],
  ["no second look at the latch and the linkage", (j) => drop(j, "check"), /motor: "Breaker of the valve's motor opened, locked and tagged" ends, and nobody has said yet: "Lever lies on the hook, stem is up: seen at the valve"/],
  ["the stem pulled out on the way", (j) => { s(j, "look").off = ["valve-stem"]; }, /cannot come off with the .+ still on/],
  ["the hook not said where it stands at the start", (j) => { delete j.set!.J_hook; }, /rod: it moves J_hook, and the job does not say where that stands before the first step/],
  ["the rod pushed to where it already is", (j) => { s(j, "rod").set = { ...s(j, "rod").set, J_rod: j.set!.J_rod! }; }, /rod: J_rod stands there already/],
  ["a part that is not there", (j) => { s(j, "latch").show = ["latch"]; }, /no part "latch"/],
  ["a fact that is not there", (j) => { s(j, "latch").facts = ["turns"]; }, /no fact "turns"/],
  ["nothing said of how it stands at the start", (j) => { j.start = []; }, /does not say what must be so/],
  ["the breaker left locked at the end", (j) => { delete s(j, "motor").ends; }, /at the end: "Breaker of the valve's motor opened, locked and tagged" is still so/],
  ["lock and tag off without asking the control room", (j) => { delete s(j, "motor").hold; }, /motor: "Breaker of the valve's motor opened, locked and tagged" begins or ends here, and nobody is asked before it/],
  ["lock and tag off before the trip lamp is seen out", (j) => { s(j, "motor").hold!.then = []; }, /motor: "Breaker of the valve's motor opened, locked and tagged" ends, and nobody has said yet: "Control room sees the trip lamp out"/],
  ["one person alone at the opening, nobody at the knob", (j) => { s(j, "open").who = ["1 operator"]; }, /open: this step is critical, and it does not name at least two people/],
];
const MISSED: [string, (j: Job) => void][] = [
  ["the wheel turned open first, the wrong way", (j) => { s(j, "latch").say = s(j, "latch").say.replace("turn the wheel shut, clockwise", "turn the wheel open, anticlockwise"); }],
  ["the rod pushed towards the turbine", (j) => { s(j, "rod").say = s(j, "rod").say.replace("towards the valve", "towards the turbine"); }],
  ["the lamp trusted instead of the latch", (j) => { s(j, "look-latch").say = "Ask the control room whether the lamp shows it shut."; }],
  ["a bar allowed on the wheel", (j) => { s(j, "open").wrong = "Use a bar if it is heavy."; }],
  ["standing on the insulation", (j) => { s(j, "look").say = s(j, "look").say.replace("never on the insulation of the pipe", "on the insulation of the pipe if that is easier"); }],
  ["opened fast against steam", (j) => { s(j, "open").say = s(j, "open").say.replace("open it a little at a time, while the control room calls out the speed", "open it in one go"); }],
  ["the control room kept from tripping while the valve is opened", (j) => { delete s(j, "look-latch").ends; s(j, "motor").ends = ["Control room: nobody presses trip while hands are in the linkage", ...s(j, "motor").ends!]; }],
  ["the tappet taken as reset with its nut on the nose", (j) => { s(j, "tappet").say = s(j, "tappet").say.replace("its nut stands beside the head lever's nose, not on it", "its nut sits on the head lever's nose"); }],
  ["a knee against the hot body", (j) => { s(j, "look").say = s(j, "look").say.replace("no knee, thigh or arm against them", "lean on them if it helps"); }],
];
const spoilt = (spoil: (j: Job) => void) => { const j = structuredClone(job); spoil(j); return faults(j, card); };
test("the job itself has no fault", () => expect(faults(job, card)).toEqual([]));
describe("the check sees", () => { test.each(SEEN)("%s", (_, spoil, says) => expect(spoilt(spoil).join("\n")).toMatch(says)); });
describe("the check does not see, and a person has to", () => { test.each(MISSED)("%s", (_, spoil) => expect(spoilt(spoil)).toEqual([])); });

test("the numbers it speaks are the valve's facts", () => {
  const of = (n: string) => card.facts.find((f) => f.name === n)!.value as number, says = (id: string) => s(job, id).say;
  expect(s(job, "latch").do).toContain(`about ${of("wheel-turns")} turns`); expect(says("open")).toContain(`about ${of("wheel-turns")} turns`);
  expect(says("open")).toContain(`about ${Math.round(of("wheel-force") / 10) * 10} N at the rim`); expect(says("open")).toContain(`in ${of("valve-opening-time")} s`);
  expect(says("look")).toContain(`${Math.round(of("valve-temperature") - 273.15)} °C`); expect(says("look")).toContain(`up to ${Math.round(of("casing-temperature") - 273.15)} °C`);
  expect(s(job, "open").hold!.ask).toContain(`past ${of("turbine-speed").toLocaleString("en")} rpm`); expect(says("governor")).toContain(`${Math.round((of("mechanical-trip-speed") / of("turbine-speed")) * 100)} %`);
  expect(says("look-latch")).toContain(`${(of("latch-height") / (of("latch-height") > 100 ? 1000 : 1)).toFixed(2)} m above the floor`);
});
test("what it says of reaching the wheel, the rod and the knob is what see and reach finds", () => {
  const [, wheel] = verdict(card.work!.find((x) => x.id === "hand-wheel")!, scan(card.work!.find((x) => x.id === "hand-wheel")!)), [, rod] = verdict(card.work!.find((x) => x.id === "trip-rod")!, scan(card.work!.find((x) => x.id === "trip-rod")!));
  expect(wheel).toMatch(/whether the small woman reaches them all, leaning forward, is too close to call/); expect(s(job, "latch").say).toContain("whether a small person reaches the far side of the rim is too close to call");
  expect(rod).toMatch(/small woman reaches all \d+, leaning forward/); expect(s(job, "rod").say).toContain("A small person reaches the collar only leaning forward");
  const knob = card.work!.find((x) => x.id === "trip-knob-platform")!, [seen, reach] = verdict(knob, scan(knob)), spare = /the small woman reaches all 1, leaning forward, with (\d+) cm to spare; the tall man reaches all 1, leaning forward, with (\d+) cm to spare/.exec(reach);
  expect(seen).toMatch(/both see none/); expect(s(job, "open").say).toContain("but neither sees the face they push"); expect(spare).not.toBeNull(); expect(s(job, "open").say).toContain(`with ${spare![1]} and ${spare![2]} cm to spare`);
});
