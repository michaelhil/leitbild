// Mistakes a planner planted in the overhaul of the safety valve to see whether the check (shared/job.ts) notices. They were planted by a
// fresh agent that read the job and the valve's facts, not the check. Those in MISSED it cannot see: only somebody who knows the work can.
// Four of them were moved with the job when its cover over the nozzle became a plug, taken out only as the disc goes back. Since the spring is
// proved slack by hand in a hold of its own before the nuts, the check sees the first three by the spindle height that nobody wrote down; the
// fourth after them, ours, leaves out that proof. The last six of those it sees came with the end of the job: the line is heated with the cap
// off, the cap goes on after the test, and the gags of the other valves are counted off in a last step. The list is here so that nobody takes
// the check for more than it is.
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

const job = readJob(readFileSync(join(import.meta.dir, "overhaul.toml"), "utf8"), "overhaul"); let card: ComponentCard;
beforeAll(async () => { const tmp = mkdtempSync(join(tmpdir(), "synergon-jobs-")); try { card = (await loadRoomLibrary(join(tmp, "build"))).cards.find((c) => c.id === "main-steam-safety-valve")!; } finally { rmSync(tmp, { recursive: true, force: true }); } }, 120_000);

const s = (j: Job, id: string): JobStep => { const x = j.steps.find((y) => y.id === id); if (!x) throw new Error(`the job has no step "${id}" any more`); return x; }, at = (j: Job, id: string) => j.steps.indexOf(s(j, id));
const drop = (j: Job, id: string) => { j.steps.splice(at(j, id), 1); };
const move = (j: Job, id: string, before: string) => { const [x] = j.steps.splice(at(j, id), 1); j.steps.splice(at(j, before), 0, x!); };
const SLACK = /before the nut of the yoke is lifted: "How far the spindle stands above the screw/;

const SEEN: [string, (j: Job) => void, RegExp][] = [
  ["the nuts of the yoke undone before the spring is made slack", (j) => move(j, "nuts-off", "slacken"), SLACK],
  ["the spring never made slack: the step is left out", (j) => drop(j, "slacken"), SLACK],
  ["the spring made slack only after the nuts are off and the yoke is lifted", (j) => move(j, "slacken", "plates-off"), SLACK],
  ["nobody proves the spring slack by lifting its plate before the nuts come off", (j) => { delete s(j, "nuts-off").hold; }, /before the nut of the yoke is lifted: "The upper spring plate turns and lifts by hand: the spring is slack"/],
  ["nobody asked whether the spindle height is written down before the slackening", (j) => { delete s(j, "slacken").hold; }, /slacken: this step is critical, and nobody is asked before it/],
  ["the spring lifted by hand, no hoist", (j) => { delete s(j, "spring-off").lift; }, /the spring can weigh 103 kg, and the step does not say what lifts it/],
  ["one fitter alone to lift the yoke", (j) => { s(j, "yoke-off").who = ["1 fitter"]; }, /yoke-off: something is lifted with gear, and the step does not name at least two people/],
  ["the nozzle never plugged when the lower ring comes off", (j) => { delete s(j, "lower-ring-out").on; }, /"nozzle-plug" is not there to take away/],
  ["the plug left in the nozzle when the disc goes back", (j) => { delete s(j, "spindle-in").off; }, /the disc goes back, and "Plug in the nozzle" is still there/],
  ["the lower ring never put back", (j) => { delete s(j, "lower-ring-in").on; }, /still off: lower ring/],
  ["the depths of the guide ring not asked for when the guide comes out", (j) => { delete s(j, "guide-out").hold; }, /before the guide with the upper ring is lifted: "Place of the ring measured and marked"/],
  ["nobody looks into the nozzle with a lamp before the disc goes back", (j) => { delete s(j, "spindle-in").hold; }, /"Nothing in the nozzle: seen with a lamp by a second person", and no step or hold/],
  ["a fact about the ring pin said already in the setting up", (j) => { s(j, "set-up").then = ["Pin of the lower ring out"]; }, /"Pin of the lower ring out" is said before "Notches up to the seat counted and written down"/],
  ["the lower plate named instead of the upper one when the plates come off", (j) => { s(j, "plates-off").off = ["thrust_bearing", "lower_spring_washer"]; }, /off already: lower spring plate/],
  ["nobody asked whether the gags are off when the valve is handed back", (j) => { delete s(j, "hand-back").hold; }, /set-test: it needs "Gags off every valve of this line, each one shown" \(before-heating\), and no step or hold/],
  ["the line heated without anybody asked whether all are away from the valve", (j) => { delete s(j, "set-test").hold; }, /set-test: it needs "Nobody near the valve or its outlet while the line heats[^"]*" \(before-heating\)/],
  ["the other valves gagged for the test, and the step that takes the gags off left out", (j) => drop(j, "gags-off"), /at the end: "Other valves of the line gagged for the test" is still so/],
  ["the gags taken off, and nobody asked whether they are all there", (j) => { delete s(j, "gags-off").hold; }, /at the end: "Every gag off again after the test: each one shown, and as many as were put on", which it needs to run/],
  ["the gagging never written as over", (j) => { delete s(j, "gags-off").ends; }, /at the end: "Other valves of the line gagged for the test" is still so/],
  ["the valve left without its seals", (j) => { delete s(j, "gags-off").then; }, /"Other valves of the line gagged for the test" ends, and nobody has said yet: "Cap and ring pins sealed"/],
  ["the cap put on before the test, where the device has to sit", (j) => move(j, "cap-on", "set-test"), /cap-on: "lift-device" is not there to take away/],
  ["the yoke lowered before the plates and the thrust bearing are back", (j) => move(j, "yoke-on", "plates-on"), /the yoke with its screw goes back before the upper spring plate, which then cannot/],
  ["the spindle lifted out before the cover is off", (j) => move(j, "spindle-out", "cover-off"), /the spindle cannot come off with the cover plate still on/],
];
const MISSED: [string, (j: Job) => void][] = [
  ["a typo in the torque of the nuts when they are done up", (j) => { s(j, "nuts-on").say = s(j, "nuts-on").say.replace("1,152 to 1,491", "1,125 to 1,419"); }],
  ["the slackening no longer written as critical", (j) => { delete s(j, "slacken").critical; }],
  ["the lamp check left to the fitter who did the work, not a second person", (j) => { s(j, "spindle-in").hold!.by = "the fitter who refitted the disc"; }],
  ["the gags counted by the person who put them on", (j) => { s(j, "gags-off").hold!.by = "the valve engineer"; }],
  ["the torque at the compression screw given ten times too small", (j) => { s(j, "slacken").say = s(j, "slacken").say.replace("about 670 N·m", "about 67 N·m"); }],
  ["the free length of the spring given with the wrong upper limit", (j) => { s(j, "inspect").say = s(j, "inspect").say.replace("516 to 526", "516 to 562"); }],
];
const spoilt = (spoil: (j: Job) => void) => { const j = structuredClone(job); spoil(j); return faults(j, card); };
test("the job itself has no fault", () => expect(faults(job, card)).toEqual([]));
test("what it says of sight and reach at the nuts of the yoke is what see and reach works out", () => {
  const w = card.work!.find((x) => x.id === "yoke-nuts")!, [see, reach] = verdict(w, scan(w)), say = s(job, "nuts-off").say;
  expect(see).toContain("both see all 2 nuts"); expect(say).toContain("a small and a tall person both see the two nuts");
  expect(reach).toContain("too close to call"); expect(say).toContain("too close to call");
});
describe("the check sees it", () => { test.each(SEEN)("%s", (_, spoil, says) => expect(spoilt(spoil).join("\n")).toMatch(says)); });
describe("the check cannot see it", () => { test.each(MISSED)("%s", (_, spoil) => expect(spoilt(spoil)).toEqual([])); });
