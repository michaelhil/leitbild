// Mistakes planted in the job at the switchgear to see whether the check (shared/job.ts, generator/jobs.ts) notices. Those in MISSED it
// cannot see: only somebody who knows the work can. The list is here so that nobody takes the check for more than it is.
// Planted by the one who wrote the job; somebody else should plant more.
import { beforeAll, describe, expect, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { loadRoomLibrary } from "../../server/room-library.ts";
import type { ComponentCard } from "../../shared/component-card.ts";
import { after, faults, type Job, type JobStep } from "../../shared/job.ts";
import { readJob } from "../../generator/jobs.ts";

const job = readJob(readFileSync(join(import.meta.dir, "rack-out-and-in.toml"), "utf8"), "rack-out-and-in"); let card: ComponentCard;
beforeAll(async () => { const tmp = mkdtempSync(join(tmpdir(), "synergon-jobs-")); try { card = (await loadRoomLibrary(join(tmp, "build"))).cards.find((c) => c.id === "switchgear-cubicle")!; } finally { rmSync(tmp, { recursive: true, force: true }); } }, 600_000);

const s = (j: Job, id: string): JobStep => { const x = j.steps.find((y) => y.id === id); if (!x) throw new Error(`the job has no step "${id}" any more`); return x; }, at = (j: Job, id: string) => j.steps.indexOf(s(j, id));
const drop = (j: Job, ...ids: string[]) => { for (const id of ids) j.steps.splice(at(j, id), 1); };
const move = (j: Job, id: string, before: string) => { const [x] = j.steps.splice(at(j, id), 1); j.steps.splice(at(j, before), 0, x!); };
const unsay = (j: Job, id: string, x: string) => { const h = s(j, id).hold!; h.then = h.then.filter((y) => y !== x); };

const SEEN: [string, (j: Job) => void, RegExp][] = [
  ["the breaker wound back without having been switched off", (j) => drop(j, "switch-off"), /rack-out: it needs "Breaker switched off/],
  ["nobody looks at the sign of the breaker", (j) => drop(j, "sign-open"), /rack-out: it needs "Breaker open, seen on its sign"/],
  ["switched off after it was wound back", (j) => move(j, "switch-off", "lock-crank"), /rack-out: it needs "Breaker switched off/],
  ["the door not looked at before winding", (j) => unsay(j, "rack-out", "Breaker door shut"), /rack-out: it needs "Breaker door shut"/],
  ["the lamps never seen alight", (j) => { s(j, "switch-off").hold!.then = ["Breaker switched off from the control room, its control switch blocked and tagged, its control supply left on"]; }, /earth: it needs "Lamps seen alight before switching off"/],
  ["earthed with the breaker still in", (j) => drop(j, "rack-out"), /earth: it needs "Breaker in the test position, or out"/],
  ["nobody asked before the earthing switch is closed", (j) => { delete s(j, "earth").hold; }, /earth: this step is critical, and nobody is asked before it/],
  ["the cable room opened before the cable is earthed", (j) => move(j, "open-cable-door", "earth"), /open-cable-door: it needs "Earthing switch closed, locked and tagged"/],
  ["the crank hole not locked while people work", (j) => { delete s(j, "lock-crank").then; }, /open-cable-door: it needs "Breaker in the test position, its crank hole locked and tagged"/],
  ["the cable ends handed over without a test", (j) => drop(j, "test-dead"), /hand-over: it needs "Tester checked on its proving unit, before and after"/],
  ["nobody asks what the tester said", (j) => { delete s(j, "hand-over").hold; }, /hand-over: this step is critical, and nobody is asked[\s\S]*Cable ends found dead/],
  ["opening the cable room no longer called critical", (j) => { delete s(j, "open-cable-door").critical; }, /open-cable-door: it may only be done when a whole list is so/],
  ["the earthing switch forgotten on the way back", (j) => drop(j, "unearth"), /rack-in: it needs "Earthing switch open"/],
  ["the cable door left open", (j) => drop(j, "close-cable-door"), /before the work|Cable door shut/],
  ["the tools not counted", (j) => { s(j, "close-cable-door").hold!.then = ["Cable door shut"]; }, /nobody has said yet: "Tools and earths counted/],
  ["the tag off the control switch before the breaker is in", (j) => move(j, "hand-back", "rack-in"), /nobody has said yet: "Breaker in the service position"/],
  ["the lock off the crank hole with the cable still earthed", (j) => move(j, "crank-on-again", "unearth"), /ends before "Earthing switch closed, locked and tagged"/],
  ["the breaker left in test at the end", (j) => { delete s(j, "rack-in").set; }, /at the end: J_breaker does not stand where it stood/],
  ["the sign read once, before the breaker could have been closed again", (j) => { s(j, "lock-crank").ends = ["Breaker open, seen on its sign"]; s(j, "rack-in").hold!.then = ["Breaker door shut"]; }, /rack-in: it needs "Breaker open, seen on its sign"/],
  ["live again with the insulation of cable and motor never measured", (j) => drop(j, "insulation"), /nobody has said yet: "Insulation of cable and motor measured with the earthing switch open"/],
  ["one person alone", (j) => { for (const x of j.steps) x.who = ["1 electrician"]; }, /rack-out: this step is critical, and it does not name at least two people/],
];
const MISSED: [string, (j: Job) => void][] = [
  ["the wrong cubicle", (j) => { s(j, "lamps-alight").say = "Look at the three lamps."; }],
  ["nobody dressed against an arc", (j) => { s(j, "rack-out").hold!.ask = "Is everything ready?"; }],
  ["the crank turned until something breaks", (j) => { s(j, "rack-out").wrong = "It turns hard: pull harder."; }],
  ["the lever turned the wrong way", (j) => { s(j, "earth").say = "Turn the lever anticlockwise."; }],
  ["who turns the crank also says go", (j) => { for (const x of j.steps) if (x.hold) x.hold.by = "The one at the crank"; }],
  ["a tester never checked on its proving unit", (j) => { s(j, "test-dead").say = "Test the three ends."; }],
];
const spoilt = (spoil: (j: Job) => void) => { const j = structuredClone(job); spoil(j); return faults(j, card); };
test("the job itself has no fault", () => expect(faults(job, card)).toEqual([]));
test("the door of the breaker stays shut all the time, and while the cable room is open the breaker is back and the cable earthed", () => {
  const poses = job.steps.map((_, i) => after(job, card, i + 1).pose); expect(poses.filter((p) => "J_breaker_door" in p)).toEqual([]);
  const open = poses.filter((p) => p.J_cable_door! > 0); expect(open.length).toBeGreaterThan(0);
  for (const p of open) { expect(p.J_breaker).toBeCloseTo(.2, 9); expect(p.J_earthing).toBeGreaterThan(1); expect(p.J_contacts).toBe(0); }
});
test("the numbers in its sentences are the component's facts", () => {
  const fact = (n: string) => card.facts.find((f) => f.name === n)!.value as number & number[], out = s(job, "rack-out"), back = s(job, "rack-in");
  for (const x of [out, back]) expect(x.say).toContain(`about ${fact("crank-turns")} turns`);
  expect(out.wrong).toContain(`more than ${fact("crank-torque-limit")} N·m`); expect(job.about).toContain(`${fact("breaker-stops")[1]} mm`); expect(out.set!.J_breaker! * 1000).toBeCloseTo(fact("breaker-stops")[1]!, 6);
  expect(job.about).toContain(`${fact("system-voltage")} kV`); expect(s(job, "switch-off").say).toContain(`${Math.round(job.set!.J_contacts! * 1000)} mm`);
});
describe("mistakes it sees", () => { for (const [name, spoil, says] of SEEN) test(name, () => expect(spoilt(spoil).join("\n")).toMatch(says)); });
describe("mistakes it cannot see", () => { for (const [name, spoil] of MISSED) test(name, () => expect(spoilt(spoil)).toEqual([])); });
