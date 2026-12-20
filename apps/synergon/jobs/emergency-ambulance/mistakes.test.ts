// Mistakes planted in the oxygen job to see whether the check (shared/job.ts) notices. Those in MISSED it cannot see: only somebody who
// knows the work can. The list is here so that nobody takes the check for more than it is.
import { beforeAll, describe, expect, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { loadRoomLibrary } from "../../server/room-library.ts";
import type { ComponentCard } from "../../shared/component-card.ts";
import { faults, type Job, type JobStep } from "../../shared/job.ts";
import type { ManifestWork } from "../../shared/manifest.ts";
import { answer, BODIES } from "../../shared/reach.ts";
import { readJob } from "../../generator/jobs.ts";

const job = readJob(readFileSync(join(import.meta.dir, "change-oxygen-cylinder.toml"), "utf8"), "change-oxygen-cylinder"); let card: ComponentCard;
beforeAll(async () => { const tmp = mkdtempSync(join(tmpdir(), "synergon-jobs-")); try { card = (await loadRoomLibrary(join(tmp, "build"))).cards.find((c) => c.id === "emergency-ambulance")!; } finally { rmSync(tmp, { recursive: true, force: true }); } }, 120_000);

const s = (j: Job, id: string): JobStep => { const x = j.steps.find((y) => y.id === id); if (!x) throw new Error(`the job has no step "${id}" any more`); return x; }, at = (j: Job, id: string) => j.steps.indexOf(s(j, id));
const drop = (j: Job, id: string) => { j.steps.splice(at(j, id), 1); };
const move = (j: Job, id: string, before: string) => { const [x] = j.steps.splice(at(j, id), 1); j.steps.splice(at(j, before), 0, x!); };
/** Other words in a step, or in what is asked before it; they have to be there, or the mistake is none. */
const swap = (id: string, text: string, from: string, to: string) => { if (!text.includes(from)) throw new Error(`step "${id}" no longer says "${from}"`); return text.replace(from, to); };
const reword = (j: Job, id: string, from: string, to: string) => { const x = s(j, id); x.say = swap(id, x.say, from, to); }, reask = (j: Job, id: string, from: string, to: string) => { const h = s(j, id).hold!; h.ask = swap(id, h.ask, from, to); };
/** What is asked before a step no longer settles this. */
const unsaid = (j: Job, id: string, what: string) => { const h = s(j, id).hold!; if (!h.then.includes(what)) throw new Error(`nobody is asked "${what}" before "${id}"`); h.then = h.then.filter((x) => x !== what); };
const DUTY = "Ambulance off duty, no patient in it", LABEL = "Full cylinder: medical oxygen, valve closed";

const SEEN: [string, (j: Job) => void, RegExp][] = [
  ["the straps opened before the regulator is off", (j) => move(j, "cylinder-out", "regulator-off"), /cylinder cannot come off with the .*regulator.* still on/],
  ["the valve left open: no step shuts it", (j) => { delete s(j, "let-off").then; }, /"Valve of the empty cylinder closed", and no step or hold/],
  ["the whole step left out that shuts the valve and lets the pressure off", (j) => drop(j, "let-off"), /"Valve of the empty cylinder closed", and no step or hold/],
  ["the line not let off: nobody asks what the gauge says", (j) => { delete s(j, "regulator-off").hold; }, /"Pressure let off, gauge at zero", and no step or hold/],
  ["the pressure let off first and the valve shut after", (j) => { s(j, "get-ready").then = s(j, "regulator-off").hold!.then; }, /"Pressure let off, gauge at zero" is said before "Valve of the empty cylinder closed"/],
  ["done with a patient on board", (j) => { j.start = j.start.filter((x) => x !== DUTY); }, /"Ambulance off duty, no patient in it", and no step or hold/],
  ["the straps opened and nobody holds the cylinder", (j) => { delete s(j, "cylinder-out").hold; }, /"Regulator off, a hand on the cylinder", and no step or hold/],
  ["nobody reads the label of the full cylinder", (j) => { delete s(j, "cylinder-in").hold; }, /"Full cylinder: medical oxygen, valve closed", and no step or hold/],
  ["the label read at the start, and not again when the two cylinders lie side by side", (j) => { delete s(j, "cylinder-in").hold; s(j, "get-ready").then = [LABEL]; }, /get-ready: "Full cylinder.*when nobody can know it yet/],
  ["the full cylinder left unstrapped", (j) => { delete s(j, "uncap").hold; }, /"New cylinder strapped in", and no step or hold/],
  ["the regulator screwed on while the cylinder still stands on the ground", (j) => move(j, "regulator-on", "cylinder-in"), /goes back before the .*cylinder/],
  ["nobody looks at the sealing ring", (j) => { delete s(j, "regulator-on").hold; }, /"Sealing ring whole, no grease on it", and no step or hold/],
  ["taking off what held back pressure, no longer called critical", (j) => { delete s(j, "regulator-off").critical; }, /regulator-off: the .* held back pressure/],
  ["the new cylinder opened, and nobody asked whether the outlets are closed", (j) => { delete s(j, "open").hold; }, /open: this step is critical, and nobody is asked/],
  ["the new cylinder never opened: it drives with its valve shut", (j) => drop(j, "open"), /nobody has said yet: "Regulator on, all outlets closed"/],
  ["back on duty with the regulator still on the cloth", (j) => { s(j, "cylinder-in").ends = [DUTY]; delete s(j, "hand-back").ends; }, /ends while a part is out that needs it: .*regulator/],
  ["the regulator forgotten", (j) => drop(j, "regulator-on"), /still off: .*regulator/],
  ["nobody reads the gauges before it drives", (j) => unsaid(j, "hand-back", "Both gauges read"), /nobody has said yet: "Both gauges read"/],
  ["nobody asks which cylinder is the empty one", (j) => { delete s(j, "let-off").hold; }, /"Both agree which cylinder is empty", and no step or hold/],
  ["nobody sees oxygen come out of the new cylinder", (j) => unsaid(j, "hand-back", "Oxygen flows from the new cylinder"), /nobody has said yet: "Oxygen flows from the new cylinder"/],
  // these three need three rules of the check: a step does not show a part that is off; what is asked before a part comes off can be known by then; a critical step names two people
  ["the new cylinder opened before the regulator is on it", (j) => move(j, "open", "regulator-on"), /^open: it shows the regulator.*, which is off/m],
  ["regulator and cylinder taken out together, and everything asked at once", (j) => { const r = s(j, "regulator-off"), c = s(j, "cylinder-out"); r.off!.push(...c.off!); r.hold!.then.push(...c.hold!.then); drop(j, "cylinder-out"); }, /^regulator-off: "Regulator off, a hand on the cylinder" is asked before this step/m],
  ["one person alone opens the new cylinder, and nobody is there to answer", (j) => { s(j, "open").who = ["1 crew"]; }, /^open: this step is critical, and it does not name at least two people/m],
];
const MISSED: [string, (j: Job) => void][] = [
  ["the new cylinder opened in one quick turn", (j) => reword(j, "open", "Turn the hand wheel a little and wait until the gauge has stopped rising, then open it all the way.", "Open the hand wheel all the way at once.")],
  ["a leaking joint tightened under pressure", (j) => reword(j, "open", "Never tighten a joint under pressure.", "If it still leaks, tighten the nut.")],
  ["the changeover valve turned before the gauge stands at zero", (j) => reword(j, "let-off", "See that the changeover valve points at this cylinder.", "Turn the changeover valve to the other cylinder.")],
  ["the outlet left open, and nobody asks", (j) => { reword(j, "let-off", "Then close the outlet.", ""); reask(j, "regulator-off", "Is the outlet closed? ", ""); }],
  ["the worker in line with the joint when it is opened", (j) => reword(j, "regulator-off", "your whole body to the right of the joint's line: it points to the rear", "right behind the joint")],
  ["the cylinder lifted by its valve", (j) => reword(j, "cylinder-out", "Never lift by the valve or the cap.", "The valve makes a good handle.")],
  ["one person alone lifts it out and in: it weighs less than one person may lift", (j) => { for (const id of ["cylinder-out", "cylinder-in"]) s(j, id).who = ["1 crew"]; }],
  ["who does the work also says go", (j) => { for (const x of j.steps) if (x.hold) x.hold.by = "the one who did it"; }],
  ["grease on the joint", (j) => reword(j, "regulator-on", "No grease, no tape, no sealant.", "A little grease helps.")],
  ["opening the valve no longer called critical", (j) => { delete s(j, "open").critical; }],
  ["the valve of the other cylinder shut, the one that feeds the outlets", (j) => reword(j, "let-off", "turns the hand wheel shut", "turns the hand wheel of the other cylinder shut")],
  ["the pressure let off by loosening the nut", (j) => reword(j, "let-off", "opens an oxygen outlet until the hiss has stopped", "loosens the nut until the hiss has stopped")],
  ["the full cylinder known by its colour, its label not read", (j) => { s(j, "cylinder-in").hold!.ask = "Is the cylinder white?"; }],
  ["the first step left out: grease on the hands, somebody smokes, no leak spray", (j) => drop(j, "get-ready")],
  ["the new cylinder shut again after the tests: its gauge reads full, and no oxygen comes", (j) => reword(j, "open", "Then turn the changeover valve back.", "Then turn the changeover valve back and shut the hand wheel.")],
];
const spoilt = (spoil: (j: Job) => void) => { const j = structuredClone(job); spoil(j); return faults(j, card); };
test("the job itself has no fault", () => expect(faults(job, card)).toEqual([]));
test("what it says of the work platform and of the ground is what see and reach works out", () => {
  const [regulator, cylinder, straps] = ["oxygen-regulator", "oxygen-cylinder", "oxygen-straps"].map((id) => { const w = card.work!.find((x) => x.id === id); if (!w) throw new Error(`see and reach has no "${id}"`); return w; }) as [ManifestWork, ManifestWork, ManifestWork];
  for (const w of [regulator, cylinder, straps]) for (const b of BODIES) expect(answer(w, b, w.stand!.at[2])).toMatchObject({ sight: "yes", reach: "yes" });
  expect([regulator, cylinder, straps].map((w) => w.stand!.on)).toEqual(["work platform", "work platform", "ground"]);
  // the hand wheel, over the cylinder's axis: the line in which the joint points
  const wheel = cylinder.points.reduce((a, p) => p[2] > a[2] ? p : a);
  const aside = wheel[1] - cylinder.stand!.at[1]; expect(regulator.stand!.at).toEqual(cylinder.stand!.at); expect(s(job, "get-ready").say).toContain(`about ${aside.toFixed(2)} m to the right of the line in which the joint points`);
  expect(s(job, "regulator-off").say).toContain("your whole body to the right of the joint's line"); expect(s(job, "open").say).toContain("Stand as in step 3."); for (const id of ["let-off", "regulator-off", "uncap"]) expect(s(job, id).say).toContain("on the work platform"); expect(s(job, "cylinder-out").say).toContain("both stand on the ground");
  // the hand wheel from the ground, right before it and as near as for the straps
  const ground: ManifestWork = { ...cylinder, points: [wheel], stand: { on: "ground", at: [straps.stand!.at[0], wheel[1], 0] }, sight: { ...cylinder.sight, stand: [-10] } };
  expect(BODIES.map((b) => answer(ground, b, 0).reach)).toEqual(["no", "yes"]); expect(s(job, "get-ready").say).toContain("From the ground a small person does not reach the hand wheel.");
});
describe("the check sees it", () => { test.each(SEEN)("%s", (_, spoil, says) => expect(spoilt(spoil).join("\n")).toMatch(says)); });
describe("the check cannot see it", () => { test.each(MISSED)("%s", (_, spoil) => expect(spoilt(spoil)).toEqual([])); });
