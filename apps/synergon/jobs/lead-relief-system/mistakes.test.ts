// Mistakes planted in the job on the relief system to see whether the check (shared/job.ts) notices. Planted by whoever wrote the job, so they prove less than
// those of somebody who had not seen it. Those in MISSED it cannot see: only somebody who knows the work can.
import { beforeAll, describe, expect, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { loadRoomLibrary } from "../../server/room-library.ts";
import type { ComponentCard } from "../../shared/component-card.ts";
import { faults, type Job, type JobStep } from "../../shared/job.ts";
import { readJob } from "../../generator/jobs.ts";

const job = readJob(readFileSync(join(import.meta.dir, "new-foil.toml"), "utf8"), "new-foil"); let card: ComponentCard;
beforeAll(async () => { const tmp = mkdtempSync(join(tmpdir(), "synergon-jobs-")); try { card = (await loadRoomLibrary(join(tmp, "build"))).cards.find((c) => c.id === "lead-relief-system")!; } finally { rmSync(tmp, { recursive: true, force: true }); } }, 120_000);

const s = (j: Job, id: string): JobStep => { const x = j.steps.find((y) => y.id === id); if (!x) throw new Error(`the job has no step "${id}" any more`); return x; };
const drop = (j: Job, id: string) => { j.steps.splice(j.steps.indexOf(s(j, id)), 1); };
const move = (j: Job, id: string, before: string) => { const [x] = j.steps.splice(j.steps.indexOf(s(j, id)), 1); j.steps.splice(j.steps.indexOf(s(j, before)), 0, x!); };
/** Another phrase in what a step says. The phrase has to be there: a mistake that changes nothing proves nothing. */
const say = (j: Job, id: string, was: string, is: string) => { const x = s(j, id); if (!x.say.includes(was)) throw new Error(`the step "${id}" no longer says "${was}"`); x.say = x.say.replace(was, is); };

const SEEN: [string, (j: Job) => void, RegExp][] = [
  ["the steam not shut off", (j) => { s(j, "gas").hold!.then.shift(); }, /"All steam generators shut off and without pressure", and no step or hold/],
  ["the gas over the lead not brought to the pressure of the tent", (j) => { s(j, "bolts").hold!.then.shift(); }, /"Tent and gas over the lead at the same pressure", and no step or hold/],
  ["gas and tent made equal before there is a tent", (j) => { s(j, "gas").hold!.then.push(s(j, "bolts").hold!.then[0]!); }, /is said before "Argon tent tight round the first holder", which has to come first/],
  ["nobody asked before the hole is opened", (j) => { delete s(j, "spool").hold; }, /spool: this step is critical, and nobody is asked before it/],
  ["nobody tries whether the stopper holds", (j) => { delete s(j, "foil-out").hold; }, /"Stopper tight in the standpipe", and no step or hold/],
  ["nobody says that the stopper is out", (j) => { delete s(j, "foil-in").ends; }, /at the end: "Stopper tight in the standpipe" is still so/],
  ["the second foil not read", (j) => { s(j, "gas").hold!.then.pop(); s(j, "bolts").hold!.then.pop(); }, /"Second foil whole, its wire read", and no step or hold/],
  ["the heating cable left live", (j) => drop(j, "cable"), /"Heating cable of the first holder dead and tagged, the holder cooled", and no step or hold/],
  ["the holder opened without the tent", (j) => drop(j, "tent"), /"Argon tent tight round the first holder", and no step or hold/],
  ["nobody asked before the bolts come out", (j) => { delete s(j, "bolts").critical; delete s(j, "bolts").hold; }, /held back pressure, and the step does not call it critical/],
  ["the pipe lifted by hand", (j) => { delete s(j, "spool").lift; }, /can weigh \d\d kg, and the step does not say what lifts it/],
  ["the ring lifted by hand", (j) => { delete s(j, "ring").lift; }, /can weigh \d\d kg, and the step does not say what lifts it/],
  ["the hole over the lead left open", (j) => { delete s(j, "foil-out").on; s(j, "foil-in").off = []; }, /left uncovered/],
  ["the pieces of the old foil not counted", (j) => drop(j, "clean"), /"Seats clean, and no piece of the old foil missing", and no step or hold/],
  ["the new foil's number read by nobody", (j) => { delete s(j, "foil-in").hold; }, /"New foil in, hollow side down, its number read by two people", and no step or hold/],
  ["the pipe back on before the ring", (j) => move(j, "spool-back", "ring-back"), /goes back before the upper ring/],
  ["the stopper forgotten under the new foil", (j) => { s(j, "foil-in").off = []; }, /is still there/],
  ["no leak test", (j) => drop(j, "tight"), /"New foil tight, and watched for an hour"/],
  ["the cable left locked", (j) => drop(j, "warm"), /"Heating cable of the first holder dead and tagged, the holder cooled"/],
  ["the tent taken away before the tank is looked at", (j) => move(j, "ready", "tank"), /"Tank at 5 m³ and colder than 40 °C"/],
  ["the bolts left in the tray", (j) => { s(j, "spool-back").on = ["first-spool"]; }, /still off: bolt/],
];
const MISSED: [string, (j: Job) => void][] = [
  ["gas at the pressure of the air outside", (j) => say(j, "gas", "Two hundredths of a bar more than outside is enough while the pipe is closed", "Exactly the pressure outside is best")],
  ["the pipe to the tank left without a cap", (j) => say(j, "spool", "put the cap on the pipe that leads to the tank", "leave the pipe that leads to the tank open")],
  ["the foil the wrong way round", (j) => say(j, "foil-in", "the arrow has to point up", "the arrow has to point down")],
  ["the foil of the second holder", (j) => say(j, "new-foil", "0.50 bar at 200 °C", "0.70 bar at 200 °C")],
  ["hands in the gloves while the hole is open", (j) => say(j, "foil-in", ", and take all hands out of the gloves", "")],
  ["the cap left in the pipe to the tank", (j) => say(j, "spool-back", "Take the cap off the pipe to the tank first, and look through it with a lamp. ", "")],
];
const spoilt = (spoil: (j: Job) => void) => { const j = structuredClone(job); spoil(j); return faults(j, card); };
test("the job itself has no fault", () => expect(faults(job, card)).toEqual([]));
describe("the check sees it", () => { test.each(SEEN)("%s", (_, spoil, says) => expect(spoilt(spoil).join("\n")).toMatch(says)); });
describe("the check cannot see it", () => { test.each(MISSED)("%s", (_, spoil) => expect(spoilt(spoil)).toEqual([])); });
