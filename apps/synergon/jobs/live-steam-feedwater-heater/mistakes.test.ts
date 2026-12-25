// Mistakes planted in the job on the live-steam feedwater heater to see whether the check (shared/job.ts) notices. Planted by whoever wrote the job, so they prove less than
// those of somebody who had not seen it. Those in MISSED it cannot see: only somebody who knows the work can.
import { beforeAll, describe, expect, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { loadRoomLibrary } from "../../server/room-library.ts";
import type { ComponentCard } from "../../shared/component-card.ts";
import { faults, type Job, type JobStep } from "../../shared/job.ts";
import { readJob } from "../../generator/jobs.ts";

const job = readJob(readFileSync(join(import.meta.dir, "plug-one-tube.toml"), "utf8"), "plug-one-tube"); let card: ComponentCard;
beforeAll(async () => { const tmp = mkdtempSync(join(tmpdir(), "synergon-jobs-")); try { card = (await loadRoomLibrary(join(tmp, "build"))).cards.find((c) => c.id === "live-steam-feedwater-heater")!; } finally { rmSync(tmp, { recursive: true, force: true }); } }, 120_000);

const s = (j: Job, id: string): JobStep => { const x = j.steps.find((y) => y.id === id); if (!x) throw new Error(`the job has no step "${id}" any more`); return x; };
const drop = (j: Job, id: string) => { j.steps.splice(j.steps.indexOf(s(j, id)), 1); };
const move = (j: Job, id: string, before: string) => { const [x] = j.steps.splice(j.steps.indexOf(s(j, id)), 1); j.steps.splice(j.steps.indexOf(s(j, before)), 0, x!); };
/** Another phrase in what a step says. The phrase has to be there: a mistake that changes nothing proves nothing. */
const say = (j: Job, id: string, was: string, is: string) => { const x = s(j, id); if (!x.say.includes(was)) throw new Error(`the step "${id}" no longer says "${was}"`); x.say = x.say.replace(was, is); };

const SEEN: [string, (j: Job) => void, RegExp][] = [
  ["the steam generators still at work", (j) => { delete s(j, "ask").hold; }, /"Valves to the steam generators shut and tagged", and no step or hold/],
  ["the valves shut and not locked", (j) => { delete s(j, "shut").hold; }, /"Feedwater, steam and drain shut, locked and tagged", and no step or hold/],
  ["the heater opened while it is hot", (j) => { s(j, "empty").then = ["Drained, and the cocks of both sides left open"]; }, /"Heater colder than 40 °C", and no step or hold/],
  ["nobody proves that it is empty", (j) => { delete s(j, "empty").hold; delete s(j, "nuts").hold; delete s(j, "cover").hold; }, /"Both sides proved empty: no steam, no water, no pressure", and no step or hold/],
  ["the cover drawn off with its nuts still on", (j) => move(j, "cover", "nuts"), /cannot come off with the nut of the cover still on/],
  ["half a tonne lifted by hand", (j) => { delete s(j, "cover").lift; }, /cover of the channel can weigh \d+ kg, and the step does not say what lifts it/],
  ["the air not measured", (j) => drop(j, "air"), /"Air in the channel measured, good to breathe", and no step or hold/],
  ["the tube named by one person", (j) => { delete s(j, "plug").hold; }, /"Leaking tube named twice, by two people" \(before-plugging\)/],
  ["the plugs forgotten", (j) => drop(j, "plug"), /plugs/i],
  ["the cover back on before the plugs are tried", (j) => { drop(j, "try"); }, /"Both ends of the same tube plugged, and tight under air from the shell", and no step or hold/],
  ["the small door left in its bag", (j) => drop(j, "door-back"), /still off: small door in that wall/],
  ["the cover back on before the small door", (j) => move(j, "door-back", "press"), /goes back before the small door in that wall/],
  ["no test with cold water", (j) => drop(j, "press"), /"Channel closed, tight under the full pressure of the feedwater"/],
  ["nobody told that the locks are still on", (j) => { delete s(j, "hand-over").hold; }, /"Heater cold, its locks still on, and those who start the plant know it" \(before-running\)/],
];
const MISSED: [string, (j: Job) => void][] = [
  ["the wooden ring closed in", (j) => say(j, "cover-back", "Take the wooden ring away. ", "")],
  ["the drain not shut off", (j) => say(j, "shut", ", and two in the drain pipe: the heater before this one can send steam back through it", "")],
  ["the relief valve shut as well", (j) => say(j, "shut", "The relief valve stays as it is, free, to the end.", "Shut the relief valve as well.")],
  ["only one valve in the steam pipe", (j) => say(j, "shut", "Shut two valves in the steam pipe, one behind the other", "Shut one valve in the steam pipe")],
  ["warmed within an hour", (j) => say(j, "hand-over", "no faster than 40 °C an hour", "no faster than 300 °C an hour")],
  ["the second person has seen the marks", (j) => say(j, "prove", "who has not seen the pen marks: wipe them off, and keep the note outside", "who follows the pen marks")],
  ["full steam pressure to look for the leak", (j) => say(j, "find", "until it stands 5 bar above the air of the hall", "until it stands 150 bar above the air of the hall")],
  ["ice-cold water for the test", (j) => say(j, "press", "at least 20 °C", "about 2 °C")],
];
const spoilt = (spoil: (j: Job) => void) => { const j = structuredClone(job); spoil(j); return faults(j, card); };
test("the job itself has no fault", () => expect(faults(job, card)).toEqual([]));
describe("the check sees it", () => { test.each(SEEN)("%s", (_, spoil, says) => expect(spoilt(spoil).join("\n")).toMatch(says)); });
describe("the check cannot see it", () => { test.each(MISSED)("%s", (_, spoil) => expect(spoilt(spoil)).toEqual([])); });
