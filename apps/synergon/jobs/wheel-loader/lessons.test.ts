// Every lesson can be done: hands as quick as keys drive the real run, with no page, and do what the line says until it says "Done". And the mistakes
// a beginner makes are told while they are made.
import { expect, setDefaultTimeout, test } from "bun:test";
import { open, simulation as table } from "../../simulations/wheel-loading/model.ts";
import { cycle, ours } from "../../simulations/wheel-loading/table.ts";
import { Lesson } from "../../viewer/src/component-lesson.ts";
import { simply } from "../../packages/bar/input.ts"; import { keyed } from "../../packages/bar/levers.ts";
import { GUEST, HANDS, lessons, loader, on, play, type DRIVE, type Hands, type Now } from "./hands.ts";
/** As the page has it: with the keys and the controls of the one list of the house. */ const simulation = keyed(table);

setDefaultTimeout(60_000);   // a busy machine takes ten times as long

test("every lesson can be done, and done well", () => {
  expect([...lessons.keys()]).toEqual([...Object.keys(HANDS), "6-load-the-lorry"]);
  for (const [id, hands] of Object.entries(HANDS)) { const { l, told } = play(id, hands); expect([id, l.step?.id, told.at(-1)]).toEqual([id, undefined, expect.not.stringContaining("✗")]); }
});
/** The yardstick's person begins every round straight before the heap: for the second one the machine is put there, a bucket's width beside the first bite. */
test("the whole round: the trained person of the yardstick drives it twice, parks, and the lesson goes along", () => {
  const l = new Lesson(lessons.get("6-load-the-lorry")!, loader, simulation, "#"), m = open(ours, l.job.begin!), { run } = m, go = run.go.bind(run), told: string[] = [];
  run.go = (s) => { go(s); l.go(run, "cab"); const say = l.mistake(run.time) ? "! " + l.mistake(run.time) : l.says(); if (say !== told.at(-1)) told.push(say); };
  cycle(m, 0); Object.assign(m.state, { x: 6, y: -1, yaw: 0, bend: 0, v: 0, tyres: 0 }); cycle(m, -1); run.steer!({ brake: 1 }); run.go(2); run.set({ direction: "neutral", "parking-brake": "on", "return-to-dig": "on" }); run.go(4); expect([l.step?.id, told.filter((x) => x.startsWith("!")), told.at(-1)]).toEqual([undefined, [], expect.not.stringContaining("✗")]);
});
test("a guest's round: seconds and tonnes at the end; Up taken for Carry, or turned the wrong way, he is told and still gets there; who tips too soon is told to start again", () => {
  const after = (s: number, first: Hands, then: (typeof GUEST)[string]) => { let from = 0; return (q: Now, t: number) => t - (from ||= t) < s ? first : then(q, t); }, end = /^[\d.]+ t on the lorry in \d\d s\.$/;
  const well = play("0-one-round", GUEST), up = play("0-one-round", { ...GUEST, carry: after(4, on("raise-to-height"), () => on("carry")) }), left = play("0-one-round", { ...GUEST, back: after(3, { levers: { go: -1, turn: 1 } }, GUEST.back!) }), straight = play("0-one-round", { ...GUEST, back: after(4, { levers: { go: -1 } }, GUEST.back!) }), soon = play("0-one-round", { ...GUEST, to: after(1, on("tip"), () => ({})) }, 30);
  for (const { told } of [well, up, left]) expect(told.at(-1)).toMatch(end); expect([parseFloat(well.told.at(-1)!) > 5, well.told.filter((x) => x.startsWith("!"))]).toEqual([true, []]);
  expect(up.told.filter((x) => x === "Press Carry and keep driving.").length).toBe(1); for (const { told } of [left, straight]) expect(told).toContain("! Turn right as you back off."); expect([soon.l.step?.id, soon.told.at(-1)]).toEqual(["to", "! The bucket is empty: start again."]);
});
test("nothing is done by waiting", () => { for (const id of lessons.keys()) expect(play(id, {}, 12).l.at).toBe(0); });
test("a mistake is told while it is made, and the lesson goes on from there", () => {
  const wrong = (id: string, hands: typeof DRIVE) => play(id, { ...HANDS[id]!, ...hands }, 25).told;
  expect(wrong("1-drive-and-stop", { stop: () => ({ set: { direction: "reverse" } }) })).toContain("! It was still rolling. Stand still first, then change direction.");
  expect(wrong("4-fill-the-bucket", { raise: () => ({ levers: { throttle: 1, tilt: 1 } }) })).toContain("! You rolled back too early. Raise first, or the bucket slides out half empty.");
  expect(wrong("4-fill-the-bucket", { in: () => ({ levers: { throttle: 1 } }) })).toContain("! Too fast. Walking pace is enough: the engine does the work, not the run-up.");
});
test("every lesson can be finished with the controller alone: each lever and switch that a step waits for has a button or an axis there; and a lesson driven the simple way waits for none", () => {
  const pad = (by: readonly string[] = []) => by.some((x) => /^-?(button|axis)\d/.test(x)), lacks: string[] = []; expect([...lessons].filter(([, j]) => simply(j.steps, simulation.controls!)).map(([id]) => id)).toEqual(["0-one-round"]);
  for (const [id, { steps }] of lessons) for (const { until } of steps) for (const [k, x] of Object.entries(until!.is)) {
    const lever = simulation.controls!.find((c) => c.signal === k), option = simulation.settings.find((c) => c.id === k)?.options.find((o) => o.id === x); if (lever ? !lever.by.every((b, i) => pad(b) || !i && !lever.from) : option && !pad(option.by)) lacks.push(`${id}: ${k}`);
  }
  expect(lacks).toEqual([]);
});
