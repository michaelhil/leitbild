// Mistakes in the wheel loader's seven lessons. These jobs are driven: a step takes no part off and has no hold, so the check of a maintenance job
// (shared/job.ts, faults) has nothing to say about them. What catches a learner's mistake is the sentence a step tells while it is being made (`wrong`,
// `wrong-when`); what catches a writer's mistake is the fit against the run when the cards are built (generator/jobs.ts, drivenJob). Both are tried here:
// a beginner's hands make each mistake in the real run, with no page, and mistakes are planted in the lessons as they are written. Planted by whoever
// wrote this test, so they prove less than those of somebody who had not seen the lessons. Those in MISSED neither sees: only somebody who knows the work can.
import { describe, expect, setDefaultTimeout, test } from "bun:test";
import type { Job, JobStep } from "../../shared/job.ts";
import { fitted, HANDS, lessons, on, pedal, play, written, type Hands, type Now } from "./hands.ts";

setDefaultTimeout(60_000);   // a busy machine takes ten times as long
type Way = Record<string, (q: Now, t: number) => Hands>;
const s = (j: Job, id: string): JobStep => { const x = j.steps.find((y) => y.id === id); if (!x) throw new Error(`the lesson has no step "${id}" any more`); return x; };
/** What a step waits for, or what it takes for a mistake, as it is written: words, before they are held against the run. */
const words = (j: Job, id: string, of: "until" | "wrong-when" = "until") => s(j, id)[of] as unknown as Record<string, string>;
/** Another phrase in a sentence. The phrase has to be there: a mistake that changes nothing proves nothing. */
const reword = (text: string, was: string, is: string) => { if (!text.includes(was)) throw new Error(`nothing says "${was}" any more`); return text.replace(was, is); };
const spoilt = (id: string, spoil: (j: Job) => void) => { const j = structuredClone(written.find((x) => x.id === id)!); spoil(j); return j; };
const blamed = (told: string[]) => told.filter((x) => x.startsWith("!"));
/** Reversing with the eyes ahead. */
const blind = (kmh: number) => (q: Now): Hands => ({ view: "cab", set: { direction: "reverse" }, levers: pedal(q, kmh) });
/** A bucket filled as lesson 4 teaches it, for the round of lesson 6. */
const dig = (q: Now, t: number): Hands => q.load! < .3 ? { set: { direction: "forward" }, levers: pedal(q, 4.5) } : q.height! < .5 || q.load! < 1 ? { levers: { throttle: 1, lift: 1 } } : { levers: { throttle: 1, [t % .9 < .35 ? "tilt" : "lift"]: 1 } };

// Each is: the lesson, the step in which it is made, the mistake, and the hands that make it there. The sentence that has to be told is the step's own.
const TOLD: [string, string, string, Way[string]][] = [
  ["0-one-round", "in", "the bucket raised before the heap", () => on("raise-to-height")],
  ["0-one-round", "back", "backed off straight, and not to the right", () => ({ levers: { go: -1 } })],
  ["0-one-round", "to", "tipped before the lorry is reached", () => on("tip")],
  ["0-one-round", "tip", "tipped while backing away from the lorry", () => on("tip", { go: -1 })],
  ["1-drive-and-stop", "stop", "reverse chosen while it still rolls forward", () => ({ set: { direction: "reverse" } })],
  ["1-drive-and-stop", "look-back", "reversed without a look back", blind(5)],
  ["2-steer", "straight", "steered left until it is bent the other way", (q) => ({ levers: { ...pedal(q, 4), steer: 1 } })],
  ["2-steer", "back", "reversed with the eyes ahead", blind(3)],
  ["4-fill-the-bucket", "in", "into the heap with a run-up", () => ({ levers: { throttle: 1 } })],
  ["4-fill-the-bucket", "raise", "rolled back before it was raised", () => ({ levers: { throttle: 1, tilt: 1 } })],
  ["4-fill-the-bucket", "fill", "rolled all the way back with the bucket half empty", () => ({ levers: { tilt: 1 } })],
  ["4-fill-the-bucket", "out", "backed out of the heap with the eyes ahead", blind(5)],
  ["5-tip-on-the-lorry", "in", "up to the lorry at full speed", () => ({ set: { direction: "forward" }, levers: { throttle: 1 } })],
  ["5-tip-on-the-lorry", "tip", "tipped while backing away, so that it falls beside", () => ({ set: { direction: "reverse" }, levers: { tilt: -1, throttle: 1 } })],
  ["5-tip-on-the-lorry", "out", "backed away from the lorry with the eyes ahead", (q) => q.angle! < 10 && q["over-lorry"]! > 0 ? { levers: { tilt: 1 } } : blind(4)(q)],
  ["6-load-the-lorry", "first", "pushed into the heap with the bucket flat and the pedal down", () => ({ set: { direction: "forward" }, levers: { throttle: 1 } })],
  ["6-load-the-lorry", "first-on", "driven fast with the bucket up", () => ({ view: "rear", set: { direction: "reverse" }, levers: { throttle: 1, lift: 1 } })],
];
/** The hands that bring a lesson to the step in which the mistake is made. Lesson 6 has none of its own in hands.ts: its first bucket is dug as in lesson 4. */
const upTo = (id: string): Way => HANDS[id] ?? { first: dig };

// Each is: the lesson, the mistake its writer makes, how it is planted, and what the fit against the run says.
const REFUSED: [string, string, (j: Job) => void, RegExp][] = [
  ["0-one-round", "it begins where the run has no beginning", (j) => { j.begin = "quarry"; }, /there is no run to drive that begins at "quarry"/],
  ["0-one-round", "it is looked at from a view the page has not", (j) => { j.view = "above"; }, /view: "above" is not one of cab, outside, rear/],
  ["1-drive-and-stop", "a mistake has its condition and no sentence", (j) => { delete s(j, "look-back").wrong; }, /look-back: it says when something is wrong, and not what/],
  ["1-drive-and-stop", "a sentence promises a number that neither the step nor the component has", (j) => { s(j, "forward").do = "Choose forward, {pace}."; }, /forward: "\{pace\}" is neither a limit of this step nor a fact of the component that is one number/],
  ["2-steer", "a step waits for a position the switch has not", (j) => { words(j, "stop").direction = "park"; }, /stop: direction: "park" is not one of/],
  ["2-steer", "a limit that is none", (j) => { words(j, "straight").bend = "about 0 deg"; }, /straight: bend: "about 0 deg" is no limit/],
  ["3-move-the-bucket", "its first step is done before anybody has begun", (j) => { words(j, "raise").edge = "at most 3 m"; }, /raise: it is done, or done wrong, before anybody has begun/],
  ["3-move-the-bucket", "a carrying height that ends before it begins", (j) => { words(j, "carry").edge = "1.6 to 1.3 m"; }, /carry: edge: "1.6 to 1.3 m" ends before it begins/],
  ["4-fill-the-bucket", "a full bucket measured by a fact the component has not", (j) => { words(j, "fill").load = "at least 75 % of shovel-load"; }, /fill: load: "75 % of shovel-load" is no amount with a unit and no fact of the component/],
  ["4-fill-the-bucket", "a step shows a lever the run has not", (j) => { s(j, "in").show = ["throttle", "winch"]; }, /in: the run has no lever or switch "winch"/],
  ["5-tip-on-the-lorry", "a step waits for a reading the run has not", (j) => { words(j, "in").gap = "at most 1 m"; }, /in: gap: the run has no such reading or setting/],
  ["5-tip-on-the-lorry", "a mistake that has to last, for a time that is none", (j) => { words(j, "in", "wrong-when").for = "2 m"; }, /for: "2 m" is no time in seconds/],
  ["6-load-the-lorry", "the brief names a number the component has not", (j) => { j.brief!.push("drivers-age"); }, /brief: there is no fact "drivers-age"/],
  ["6-load-the-lorry", "the score is counted in a reading the run has not", (j) => { (j.score as unknown as Record<string, string>).dust = "at most 1 kg"; }, /score: dust: the run has no such reading or setting/],
];
// Each is: the lesson, what is wrong, how it is planted, and (where hands can show it) the step and the hands of a learner whom nobody tells any more.
const MISSED: [string, string, (j: Job) => void, [string, Way[string]]?][] = [
  ["1-drive-and-stop", "the look back is no longer taught", (j) => { j.steps.splice(j.steps.indexOf(s(j, "look-back")), 1); }, ["back", blind(5)]],
  ["2-steer", "left and right exchanged in what a step says", (j) => { const x = s(j, "bend"); x.do = reword(x.do, "Steer right until the bucket points well to the right", "Steer left until the bucket points well to the left"); }],
  ["3-move-the-bucket", "a carrying height at which nobody sees over the bucket", (j) => { words(j, "carry").edge = "2.6 to 2.9 m"; }],
  ["4-fill-the-bucket", "nobody asks any more whether somebody stands at the heap", (j) => { if (!j.start.includes("Nobody near")) throw new Error("the lesson no longer asks for \"Nobody near\""); j.start = j.start.filter((x) => x !== "Nobody near"); }],
  ["5-tip-on-the-lorry", "a limit so loose that no hurry is told", (j) => { words(j, "in", "wrong-when").speed = "at least 60 km/h"; }, ["in", () => ({ set: { direction: "forward" }, levers: { throttle: 1 } })]],
  ["6-load-the-lorry", "a round that asks for nothing on the lorry", (j) => { (j.score as unknown as Record<string, string>)["on-lorry"] = "at least 0.1 t"; }],
  ["0-one-round", "what it rests on is called a standard", (j) => { j.basis = reword(j.basis, "The round as loaders drive it everywhere.", "The round as the standard prescribes it."); }],
];

test("every sentence that a lesson tells for a mistake is tried here, and the one that has no condition is only read", () => {
  const all = [...lessons].flatMap(([id, j]) => j.steps.filter((x) => x["wrong-when"]).map((x) => `${id}: ${x.id}`));
  expect(TOLD.map(([id, step]) => `${id}: ${step}`).sort()).toEqual(all.sort());
  // "The bucket comes down on the lorry": no reading of the run says so while it happens; it stands in the brief and beside the step, and the score counts the touch
  expect([...lessons].flatMap(([id, j]) => j.steps.filter((x) => x.wrong && !x["wrong-when"]).map((x) => `${id}: ${x.id}`))).toEqual(["6-load-the-lorry: second"]);
});
test("whoever does a lesson well is told no mistake", () => { for (const [id, hands] of Object.entries(HANDS)) expect([id, blamed(play(id, hands).told)]).toEqual([id, []]); });
describe("a learner's mistake is told while it is made", () => {
  test.each(TOLD)("%s, %s: %s", (id, step, _, hands) => {
    const { wrong } = s(lessons.get(id)!, step), { told } = play(id, { ...upTo(id), [step]: hands }, 45);
    expect(blamed(told)).toContain(`! ${wrong}`);
  });
});
describe("the fit against the run sees it", () => { test.each(REFUSED)("%s: %s", (id, _, spoil, says) => expect(() => fitted(spoilt(id, spoil))).toThrow(says)); });
describe("neither sees it", () => {
  // one name and one row each: a row that is shorter than what the test takes is handed a "done" to call, and waits for it
  test.each(MISSED.map((m) => [`${m[0]}: ${m[1]}`, m] as const))("%s", (_, [id, , spoil, hands]) => {
    const j = fitted(spoilt(id, spoil)); if (!hands) return;
    expect(blamed(play(j, { ...upTo(id), [hands[0]]: hands[1] }, 45).told)).toEqual([]);
  });
});
