// The jobs (jobs/<component>/*.toml): each one is allowed by its component's facts, and the check sees the mistakes that would hurt someone.
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { loadRoomLibrary, PART } from "../server/room-library.ts";
import type { CardPart, ComponentCard } from "../shared/component-card.ts";
import { after, effort, faults, type Job } from "../shared/job.ts";
import type { ManifestJoint } from "../shared/manifest.ts";
import { drivenJob, readJob, strangeJoints } from "./jobs.ts";
import { COMMON, read } from "@shared/components";
import type { Run, Simulation } from "../shared/simulation.ts";
import { Lesson } from "../viewer/src/component-lesson.ts";

const tmp = mkdtempSync(join(tmpdir(), "synergon-jobs-")); let cards: ComponentCard[];
beforeAll(async () => { cards = (await loadRoomLibrary(join(tmp, "build"))).cards; }, 400_000);   // as in server/room-library.test.ts: it builds every edition, 284 s beside other work
afterAll(() => rmSync(tmp, { recursive: true, force: true }));
/** The whole library has some of it; the one asset of a part check may have none. */
const some = (n: number) => { if (!PART) expect(n).toBeGreaterThan(0); };
/** Those that take something apart; one that is driven is held against its run (below), and has been, or there would be no cards. */
const jobs = () => cards.flatMap((card) => (card.jobs ?? []).filter((job) => !job.begin).map((job) => ({ card, job })));

test("every job is allowed by its component, and ends as it began: everything back on", () => {
  some(jobs().length);
  for (const { card, job } of jobs()) {
    expect(faults(job, card)).toEqual([]);
    const end = after(job, card, job.steps.length); expect([end.out, end.things, end.pose]).toEqual([[], [], { ...job.set, ...job.leaves }]);
    expect(effort(job).clock[1]).toBeGreaterThan(0);
  }
});

describe("a job with a mistake in it is refused", () => {
  /** Each is made in every job that has what it needs; `made` counts them, so that none passes for want of a job. */
  const cases: [string, (job: Job, card: ComponentCard) => boolean][] = [
    ["a hold deleted", (j) => { const s = j.steps.find((x) => x.hold); if (s) delete s.hold; return !!s; }],
    ["every hold moved to the end", (j) => { const held = j.steps.filter((x) => x.hold), last = j.steps.at(-1)!; for (const s of held) if (s !== last) { last.then = [...last.then ?? [], ...s.hold!.then]; delete s.hold; } return held.length > 1; }],
    ["no lifting gear for a heavy part that goes back", (j) => { const s = j.steps.find((x) => x.on && x.lift); if (s) delete s.lift; return !!s; }],
    ["gear that is too weak", (j) => { for (const g of Object.values(j.gear ?? {})) g.carries = 30; return !!j.gear; }],
    ["two steps the wrong way round", (j) => { const a = j.steps.findIndex((x) => x.off); const b = j.steps.findIndex((x, i) => i > a && x.off); if (b < 0) return false; [j.steps[a], j.steps[b]] = [j.steps[b]!, j.steps[a]!]; return true; }],
    ["a part left out that a step takes off", (j) => { const id = j.steps.find((x) => x.off)?.off![0]; if (id) j.without = [id]; return !!id; }],
    ["the last part forgotten", (j) => { const i = j.steps.findLastIndex((x) => x.on); if (i >= 0) j.steps.splice(i, 1); return i >= 0; }],
    ["a cover left on", (j) => { const s = j.steps.find((x) => x.off?.some((id) => j.things?.[id])); if (s) s.off = s.off!.filter((id) => !j.things![id]); return !!s; }],
    ["an opening left uncovered", (j) => { const s = j.steps.find((x) => x.on?.some((id) => j.things?.[id])); if (s) s.on = s.on!.filter((id) => !j.things![id]); return !!s; }],
    ["every critical point deleted", (j) => { const some = j.steps.some((s) => s.critical); for (const s of j.steps) delete s.critical; return some; }],
    ["a joint left where a step put it", (j) => { const x = j.steps.findLast((y) => y.set); if (x) delete x.set; return !!x; }],
    ["a joint that moves, with no word of where it stood", (j) => { const some = !!j.set; delete j.set; return some; }],
    ["what a step needs, said nowhere", (j, card) => { const n = j.steps.flatMap((y) => y.needs ?? [])[0], x = card.facts.find((f) => f.name === n)?.value as string[] | undefined; if (x) for (const y of j.steps) { if (y.then) y.then = y.then.filter((z) => z !== x[0]); if (y.hold) y.hold.then = y.hold.then.filter((z) => z !== x[0]); } return !!x; }],
    ["a step that needs a list its component does not have", (j) => { const x = j.steps.find((y) => y.needs); if (x) x.needs = ["no-such-list"]; return !!x; }],
    ["a part that is not there", (j) => { j.steps[0]!.show = ["no-such-part"]; return true; }],
  ];
  for (const [name, spoil] of cases) test(name, () => {
    let made = 0; for (const { card, job } of jobs()) { const j = structuredClone(job); if (spoil(j, card)) { made++; expect(faults(j, card)).not.toEqual([]); } }
    some(made);
  });
  test("any step left out that changes something", () => {
    for (const { card, job } of jobs()) for (const [i, s] of job.steps.entries()) if (s.off || s.on || s.then || s.ends || s.hold) { const j = structuredClone(job); j.steps.splice(i, 1); expect([s.id, faults(j, card).length > 0]).toEqual([s.id, true]); }
  });
});

test("a job file says what is wrong with it", () => {
  expect(() => readJob('job = "X"\nabout = "a"\nbasis = "b"\nnote = "c"\nstart = ["d"]\ntorque = 3\n[[step]]\nid = "one"\ndo = "One"\nsay = ""\nhours = [4, 2]', "x")).toThrow(/"torque" is not a word here[\s\S]*say: has to be a sentence[\s\S]*hours: has to be least and most/);
});

const SWING = 'job = "X"\nabout = "a"\nbasis = "b"\nnote = "c"\nstart = ["d"]\nset = { J_door = "0 deg", J_drawer = "0 mm" }\n[[step]]\nid = "open"\ndo = "Open"\nsay = "Both."\nset = { J_door = "90 deg", J_drawer = "250 mm" }';
test("a step sets joints of the model, in degrees and millimetres; what the model cannot do is refused", () => {
  const joint = (id: string, upper: number, more: Partial<ManifestJoint> = {}) => ({ id, type: "revolute", lower: 0, upper, unit: "rad", locked: false, ...more }) as ManifestJoint, job = readJob(SWING, "x");
  expect(job.steps[0]!.set).toEqual({ J_door: Math.PI / 2, J_drawer: .25 }); expect(after(job, { parts: [] } as unknown as ComponentCard, 1).pose).toEqual({ J_door: Math.PI / 2, J_drawer: .25 });
  expect(strangeJoints(job, [joint("J_door", 2), joint("J_drawer", .3)])).toEqual([]);
  expect(strangeJoints(job, [joint("J_door", 1, {}), joint("J_drawer", .3, { locked: true })]).join()).toMatch(/open: it sets J_door to [\d.]+: it goes from 0 to 1 rad.*J_drawer to 0: nobody moves it by itself|start: it sets J_drawer/);
  expect(strangeJoints(job, []).length).toBe(4); expect(() => readJob(SWING.replace('"90 deg"', '"a bit"'), "x")).toThrow(/set: has to be joints of the model/);
});

/** A machine that is steered, made up here: a boat with a throttle, an anchor and a depth it counts. */
const BOAT = `job = "First trip"\nabout = "Out and stop."\nbasis = "b"\nnote = "c"\nstart = ["d"]\nbegin = "quay"\nscore = { bumps = "at most 0 count" }
[[step]]\nid = "up"\ndo = "Anchor up."\nsay = "It weighs {mass}."\nuntil = { anchor = "up" }
[[step]]\nid = "go"\ndo = "Go {speed}."\nsay = "Gently."\nshow = ["throttle"]\nuntil = { speed = "20 % of top-speed to 10 km/h", for = "2 s" }\nwrong = "Over {speed}: too fast."\nwrong-when = { speed = "at least 4 m/s" }`;
const VIEWS = ["cab", "outside", "rear"], { words } = read([COMMON]), boat = { id: "boat", parts: [], ports: [], facts: [{ name: "mass", label: "Mass", value: 900, unit: "kg" }, { name: "top-speed", label: "Top speed", value: 5, unit: "m/s" }], simulation: { values: {} } } as unknown as ComponentCard;
function sail() {
  const is = { speed: 0, bumps: 0 }, r = { time: 0, settings: { anchor: "down" } as Record<string, string> }, run = { get time() { return r.time; }, get settings() { return r.settings; }, read: () => is, notes: () => [] } as unknown as Run, seen = (id: string, unit: string) => ({ id, label: id, unit, from: 0, to: 9, digits: 1 });
  return { is, r, run, sim: { starts: [{ id: "quay", label: "Quay" }], controls: [{ signal: "throttle", by: [[], ["KeyW"]] }], settings: [{ id: "anchor", label: "Anchor", options: [{ id: "up", label: "Up" }, { id: "down", label: "Down" }] }], readings: [seen("speed", "km/h"), seen("bumps", "count")], begin: () => run } as unknown as Simulation };
}
test("a driven job goes on when the run says so, and tells a mistake while it is made", () => {
  const { is, r, run, sim } = sail(), job = drivenJob(readJob(BOAT, "x"), boat, sim, words, VIEWS), l = new Lesson(job, boat, sim, "#"), on = (s: number) => { r.time += s; l.go(run, "cab"); }; expect(job.steps[1]!.until).toEqual({ for: 2, is: { speed: { least: 3.6, most: 10 } } });
  on(1); expect([l.at, l.says(), l.uses("anchor", "up"), l.uses("throttle")]).toEqual([0, "Anchor up.", true, false]); r.settings.anchor = "up"; on(1); expect([l.at, l.says(), l.uses("throttle"), l.mistake(r.time)]).toEqual([1, "Go 3.6 to 10 km/h.", true, ""]);
  is.speed = 5; on(1); is.speed = 15; on(1); expect([l.at, l.mistake(r.time)]).toEqual([1, "Over at least 14.4 km/h: too fast."]); is.speed = 5; on(1); on(1.5); expect(l.at).toBe(1); on(3); expect([l.at, l.says()]).toEqual([2, "Done.\n✓ bumps: 0"]);
  l.begin(); is.bumps = 2; on(1); on(1); on(2); expect(l.says()).toBe("Done.\n✗ bumps: 2, wanted at most 0");
  // driven with an arrow key, by somebody who only tries it: the time, and no marks
  const easy = new Lesson(job, boat, { ...sim, controls: [{ ...sim.controls![0]!, by: [[], ["ArrowUp"]] }] }, "#"); r.settings.anchor = "up"; is.speed = 5; r.time = 0; for (let i = 0; i < 6; i++) { r.time++; easy.go(run, "cab"); } expect(easy.says()).toMatch(/^2 bumps in \d s\.$/);
});
test("a driven job that its run cannot answer is refused, with every reason", () => {
  const refused = (from: string, to: string) => { if (!BOAT.includes(from)) throw new Error(from); return () => drivenJob(readJob(BOAT.replace(from, to), "x"), boat, sail().sim, words, VIEWS); };
  for (const [from, to, why] of [['begin = "quay"', 'begin = "sea"', /no run to drive that begins at "sea"/], ['anchor = "up"', 'anchor = "half"', /"half" is not one of up, down/], ['anchor = "up"', 'anchor = "down"', /before anybody has begun/], ['anchor = "up"', 'depth = "at least 1 m"', /no such reading or setting/], ['"at least 4 m/s"', '"at least 4 kg"', /"kg" is a mass, not a speed/],
    ['"at least 4 m/s"', '"4 m/s"', /is no limit/], ["20 % of top-speed", "20 % of depth", /no fact of the component/], ['"throttle"', '"rudder"', /no lever or switch "rudder"/], ["{mass}", "{weight}", /neither a limit of this step nor a fact/], ['"2 s"', '"2 m"', /no time in seconds/], ["to 10 km/h", "to 1 km/h", /ends before it begins/], ['\nwrong = "Over {speed}: too fast."', "", /and not what/], ['say = "Gently."', 'say = "Gently."\noff = ["keel"]', /"off" is not a word here/], ['begin = "quay"', 'begin = "quay"\nbrief = ["mass", "draught"]', /brief: there is no fact "draught"/], ['begin = "quay"', 'begin = "quay"\nview = "mast"', /view: "mast" is not one of cab, outside, rear/]] as const) expect(refused(from, to)).toThrow(why);
});

/** A job of three steps on another component of the library, one that has nothing in common with the first: a screen is swapped. */
test.skipIf(!!PART)("a three-step job on a wall display", () => {
  const { card, job } = screenSwap(cards);
  expect(faults(job, card)).toEqual([]);
  expect(after(job, card, 1).out.map((p) => p.label)).toEqual([card.parts.find((p) => p.id === "panel")!.label]);
  const alone = structuredClone(job); delete alone.steps[0]!.lift; expect(faults(alone, card).join()).toContain("does not say what lifts it");
});
export function screenSwap(all: readonly ComponentCard[]): { card: ComponentCard; job: Job } {
  const card = structuredClone(all.find((c) => c.parts.some((p) => p.id === "panel") && c.parts.some((p) => p.id === "mount"))!), panel = card.parts.find((p) => p.id === "panel")! as CardPart;
  panel.facts.push({ name: "mass", label: "Mass", value: 38, range: 6, unit: "kg", known: "assumed" }, { name: "before-lifting", label: "Before it is lifted", value: ["Screen switched off and unplugged"] });
  card.ways = [{ node: panel.node!, moves: [[-.4, 0, 0], [0, 1.6, 0]], param: "" }];
  const job = readJob(`job = "Swap the screen"
about = "The old screen comes off its bracket and a new one goes on."
basis = "Our own estimate."
note = "An example."
start = ["Screen switched off and unplugged"]
[gear.two]
label = "Two people, each at one end"
carries = "50 kg"
[[step]]
id = "off"
do = "Take the old screen off"
say = "Lift it out of the bracket and carry it aside."
off = ["panel"]
lift = "two"
who = ["2 fitters"]
[[step]]
id = "look"
do = "Look at the bracket"
say = "All four screws tight?"
show = ["mount"]
[[step]]
id = "on"
do = "Hang the new screen"
say = "Set it on the bracket until it clicks."
on = ["panel"]
lift = "two"
who = ["2 fitters"]`, "swap-screen");
  card.jobs = [job]; return { card, job };
}
