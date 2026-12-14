// Mistakes a maintenance planner planted in the cell job to see whether the check (shared/job.ts) notices. Those in MISSED it cannot
// see: only somebody who knows the work can. The list is here so that nobody takes the check for more than it is.
import { beforeAll, describe, expect, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { loadRoomLibrary } from "../../server/room-library.ts";
import type { ComponentCard } from "../../shared/component-card.ts";
import { faults, type Job, type JobStep } from "../../shared/job.ts";
import { readJob } from "../../generator/jobs.ts";

const job = readJob(readFileSync(join(import.meta.dir, "replace-cell.toml"), "utf8"), "replace-cell"); let card: ComponentCard;
beforeAll(async () => { const tmp = mkdtempSync(join(tmpdir(), "synergon-jobs-")); try { card = (await loadRoomLibrary(join(tmp, "build"))).cards.find((c) => c.id === "vital-battery")!; } finally { rmSync(tmp, { recursive: true, force: true }); } }, 120_000);

const s = (j: Job, id: string): JobStep => { const x = j.steps.find((y) => y.id === id); if (!x) throw new Error(`the job has no step "${id}" any more`); return x; }, at = (j: Job, id: string) => j.steps.indexOf(s(j, id));
const drop = (j: Job, id: string) => { j.steps.splice(at(j, id), 1); };
const move = (j: Job, id: string, before: string) => { const [x] = j.steps.splice(at(j, id), 1); j.steps.splice(at(j, before), 0, x!); };
/** A safeguard ends with another step than the one the job ends it with. */
const ends = (j: Job, x: string, from: string, to: string) => { s(j, from).ends = s(j, from).ends!.filter((y) => y !== x); (s(j, to).ends ??= []).push(x); };
/** Other words in a step. They have to be there: a text that has changed must not make a mistake vanish unseen. */
const reword = (j: Job, id: string, old: string, now: string) => { const x = s(j, id); if (!x.say.includes(old)) throw new Error(`${id} does not say "${old}" any more`); x.say = x.say.replace(old, now); };
const BOARDS = "Front posts under boards", BELT = "Belt under the jar, cell hangs level", LOCK = "Battery switch open and locked", JOINTS = "Joints tight and their resistance measured";

const SEEN: [string, (j: Job) => void, RegExp][] = [
  ["the switch opened first, and the other battery put on after", (j) => { s(j, "other-battery").hold!.then.push(...s(j, "switch-open").hold!.then); delete s(j, "switch-open").hold; move(j, "switch-open", "other-battery"); }, /switch-open: "Battery switch open and locked" is said before "Another battery carries the loads"/],
  ["the other battery joined to the loads, and nobody asks which of its ends is plus", (j) => { delete s(j, "other-battery").hold; }, /connectors-off: before the connectors of the cell is lifted: "Plus and minus of the other battery agree with the supply's"/],
  ["the boards laid only for the lift: eight joints undone over a live front row without them", (j) => move(j, "boards-on", "rails-off"), /connectors-off: before the connectors of the cell is lifted: "Front posts under boards"/],
  ["nobody asks whether a current flows before the joints are opened", (j) => { delete s(j, "connectors-off").hold; }, /connectors-off: before the connectors of the cell is lifted: "No current in the battery, other posts capped"/],
  ["the old cell lifted over the rails, to save taking them off", (j) => { drop(j, "rails-off"); s(j, "rails-on").on = ["foam-at-cell"]; }, /cell-out: the cell to be replaced cannot come off with the side rails before the back row still on/],
  ["somebody looks at the belt only when the cell is down", (j) => { const h = s(j, "cell-out").hold!; h.then = h.then.filter((x) => x !== BELT); s(j, "clean").then = [BELT]; }, /cell-out: before the cell to be replaced is lifted: "Belt under the jar, cell hangs level"/],
  ["a truck for 125 kg, as it was enough for the last battery", (j) => { j.gear!.truck!.carries = 125; }, /cell-out: the cell to be replaced can weigh 140 kg, more than the 125 kg/],
  ["one rigger alone at the truck", (j) => { for (const x of j.steps) if (x.lift) x.who = ["1 rigger"]; }, /cell-out: something is lifted with gear, and the step does not name at least two people/],
  ["the boards taken away when the old cell is down, and the new one lifted over live posts without them", (j) => ends(j, BOARDS, "cover-on", "clean"), /clean: "Front posts under boards" ends while a part is out that needs it: cell to be replaced/],
  ["the new cell checked on the day it came, and not again", (j) => { j.start.push(...s(j, "cell-in").hold!.then); delete s(j, "cell-in").hold; }, /start: "New cell charged and checked" is said before the last part has come off/],
  ["nobody asked before the second lift, as it is the same as the first", (j) => { s(j, "clean").then = s(j, "cell-in").hold!.then; delete s(j, "cell-in").hold; }, /cell-in: this step is critical, and nobody is asked before it/],
  ["the foam back in, and not a word of the rails", (j) => { s(j, "rails-on").on = ["foam-at-cell"]; }, /at the end: still off: .*rails with their clamps/],
  ["the open joint not measured, only cleaned", (j) => { s(j, "connectors-on").hold!.then = ["Contact faces clean and greased"]; }, /connectors-on: before the connectors of the cell goes back: "No voltage across the open joint"/],
  ["the switch closed with the boards and the tools still on the rack", (j) => move(j, "switch-closed", "cover-on"), /switch-closed: "Battery switch open and locked" ends before "Front posts under boards"/],
  ["the lock taken off when the new cell stands, with its joints still open", (j) => ends(j, LOCK, "switch-closed", "rails-on"), /rails-on: "Battery switch open and locked" ends while a part is out that needs it: connectors of the cell/],
  ["the whole battery not measured, as every joint was good", (j) => { drop(j, "whole-battery"); delete s(j, "cover-on").hold; }, /hand-back: "Another battery carries the loads" ends, and nobody has said yet: "Whole battery measured, no cell reversed"/],
];
const MISSED: [string, (j: Job) => void][] = [
  ["three steps struck out to save a day, and their results signed all the same", (j) => { for (const id of ["whole-battery", "match-voltage", "charge"]) drop(j, id); }],
  ["the joints signed as tight and measured before a single bar is on", (j) => { s(j, "connectors-on").hold!.then.push(JOINTS); drop(j, "joint-resistance"); }],
  ["one electrician alone, bent over live posts", (j) => { for (const id of ["connectors-off", "connectors-on"]) s(j, id).who = ["1 electrician"]; }],
  ["the hook on the posts, and the belt signed for all the same", (j) => reword(j, "belt", "Hook on and lift", "Hook on to its posts and lift")],
  ["the truck not tried: its 250 kg are true close to its mast, not 0.82 m out", (j) => reword(j, "set-up", "Bring the lifting truck into the aisle and lift 150 kg with it once: its hook has to go up to 2.1 m and reach 0.82 m in over the rack.", "Bring the lifting truck into the aisle.")],
  ["the second lift, and nobody asks whether the path is clear", (j) => { s(j, "cell-in").hold!.ask = "Is it the same type, charged, and plus on the right side?"; }],
  ["no cleaning: acid stays on the rail, under the new cell", (j) => drop(j, "clean")],
  ["who does the work also says go", (j) => { for (const x of j.steps) if (x.hold) x.hold.by = "The electrician who did it"; }],
];
const spoilt = (spoil: (j: Job) => void) => { const j = structuredClone(job); spoil(j); return faults(j, card); };
test("the job itself has no fault", () => expect(faults(job, card)).toEqual([]));
describe("the check sees it", () => { test.each(SEEN)("%s", (_, spoil, says) => expect(spoilt(spoil).join("\n")).toMatch(says)); });
describe("the check cannot see it", () => { test.each(MISSED)("%s", (_, spoil) => expect(spoilt(spoil)).toEqual([])); });
