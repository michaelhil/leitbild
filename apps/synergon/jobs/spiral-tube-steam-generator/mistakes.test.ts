// Mistakes planted in the job on the lead-heated steam generator to see whether the check (shared/job.ts) notices. Planted by whoever wrote the job, so they prove less than
// those of somebody who had not seen it. Those in MISSED it cannot see: only somebody who knows the work can.
import { beforeAll, describe, expect, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { loadRoomLibrary } from "../../server/room-library.ts";
import type { ComponentCard } from "../../shared/component-card.ts";
import { faults, type Job, type JobStep } from "../../shared/job.ts";
import { readJob } from "../../generator/jobs.ts";

const job = readJob(readFileSync(join(import.meta.dir, "plug-ten-tubes.toml"), "utf8"), "plug-ten-tubes"); let card: ComponentCard;
beforeAll(async () => { const tmp = mkdtempSync(join(tmpdir(), "synergon-jobs-")); try { card = (await loadRoomLibrary(join(tmp, "build"))).cards.find((c) => c.id === "spiral-tube-steam-generator")!; } finally { rmSync(tmp, { recursive: true, force: true }); } }, 120_000);

const s = (j: Job, id: string): JobStep => { const x = j.steps.find((y) => y.id === id); if (!x) throw new Error(`the job has no step "${id}" any more`); return x; };
const drop = (j: Job, id: string) => { j.steps.splice(j.steps.indexOf(s(j, id)), 1); };
const move = (j: Job, id: string, before: string) => { const [x] = j.steps.splice(j.steps.indexOf(s(j, id)), 1); j.steps.splice(j.steps.indexOf(s(j, before)), 0, x!); };
/** Another phrase in what a step says. The phrase has to be there: a mistake that changes nothing proves nothing. */
const say = (j: Job, id: string, was: string, is: string) => { const x = s(j, id); if (!x.say.includes(was)) throw new Error(`the step "${id}" no longer says "${was}"`); x.say = x.say.replace(was, is); };

const SEEN: [string, (j: Job) => void, RegExp][] = [
  ["the pumps left running", (j) => { delete s(j, "pumps").hold; }, /"All eight pumps switched off, no unit fed, and the air cooling carries the heat"/],
  ["the valves believed and not proved", (j) => drop(j, "locks"), /"Two feedwater valves and two steam valves shut, locked and proved", and no step or hold/],
  ["the argon not looked at before the first opening", (j) => { drop(j, "argon"); delete s(j, "collector-cap").hold; }, /"Argon in the tubes, above the pressure of the lead", and no step or hold/],
  ["the collector opened in the open air", (j) => drop(j, "tall-chamber"), /"Argon chamber tight over the cap of the collector", and no step or hold/],
  ["nobody asked before the collector is opened", (j) => { delete s(j, "collector-cap").hold; }, /collector-cap: this step is critical, and nobody is asked/],
  ["the group named by one person", (j) => { delete s(j, "find").then; }, /"Leaking group named twice, by two people", and no step or hold/],
  ["the red cap off before the leak is found", (j) => move(j, "find", "ten-holes"), /"Leaking group named twice, by two people"/],
  ["the red cap opened in the open air", (j) => drop(j, "small-chamber"), /"Argon chamber tight over the cap of that feed pipe", and no step or hold/],
  ["the plugs of the collector forgotten", (j) => drop(j, "ten-holes"), /plugs/i],
  ["the plug of the feed pipe forgotten", (j) => drop(j, "feed-pipe"), /J_feed_plug/],
  ["the caps back on before the plugs are tried", (j) => move(j, "caps", "try"), /"Ten holes and the feed pipe plugged, both ends tight under argon", and no step or hold/],
  ["a tool left in the collector", (j) => { s(j, "try").then!.pop(); }, /"Tools and plugs counted, none missing", and no step or hold/],
  ["the red cap left off", (j) => { s(j, "caps").on = ["collector-cap"]; }, /still off: cap of the feed pipe/],
  ["the caps not measured for an hour", (j) => { delete s(j, "chambers-off").then; }, /"Both caps back on, tight for an hour under argon"/],
  ["the tall chamber left standing", (j) => { s(j, "chambers-off").off = ["small-chamber"]; }, /Tall argon chamber/],
  ["the pumps not started again", (j) => { delete s(j, "hand-over").ends; }, /"All eight pumps switched off, no unit fed, and the air cooling carries the heat" is still so/],
  ["handed over without a look at the locks", (j) => { delete s(j, "hand-over").hold; }, /"Unit dry, under argon and still locked"/],
];
const MISSED: [string, (j: Job) => void][] = [
  ["the pumps off before the feedwater", (j) => { const x = s(j, "pumps"); x.do = "Switch off all eight lead pumps, then shut the feedwater of the other units"; }],
  ["argon at less than the lead's pressure", (j) => say(j, "argon", "have to show 5 bar", "have to show 3 bar")],
  ["a chamber with gloves at 5 bar", (j) => say(j, "tall-chamber", "Nobody reaches into it: rods that pass its wall in tight glands turn the bolts and move the tools.", "Two gloves in its wall reach the bolts and the tools.")],
  ["helium into the ring that feeds all eight groups", (j) => say(j, "find", "Press it on one line and let in", "Leave it hanging, and let into the feed ring")],
  ["the ten holes of the neighbouring group", (j) => say(j, "ten-holes", "turn it to the angle on the drawing, ", "")],
  ["the plug of the feed pipe above its branch", (j) => say(j, "feed-pipe", "just below the branch", "just above the branch")],
  ["the plug of the feed pipe tried like a small one", (j) => say(j, "try", "at the one in the feed pipe with 7", "at the one in the feed pipe too")],
  ["water let in a week after shutdown", (j) => say(j, "hand-over", "when the reactor is at power again", "the same evening")],
];
const spoilt = (spoil: (j: Job) => void) => { const j = structuredClone(job); spoil(j); return faults(j, card); };
test("the job itself has no fault", () => expect(faults(job, card)).toEqual([]));
describe("the check sees it", () => { test.each(SEEN)("%s", (_, spoil, says) => expect(spoilt(spoil).join("\n")).toMatch(says)); });
describe("the check cannot see it", () => { test.each(MISSED)("%s", (_, spoil) => expect(spoilt(spoil)).toEqual([])); });
