// Every lesson can be done: hands as quick as keys drive the real run, with no page, and do what the line says until it says "Done". And the mistakes
// a beginner makes are told while they are made.
import { expect, setDefaultTimeout, test } from "bun:test";
import { join } from "node:path";
import { card } from "../../generator/component-cards.ts";
import { drivenJob, readJobs } from "../../generator/jobs.ts";
import { COMMON, read } from "../../shared/components/src/index.ts";
import { open, simulation } from "../../simulations/wheel-loading/model.ts";
import { ours } from "../../simulations/wheel-loading/table.ts";
import { Lesson } from "../../viewer/src/component-lesson.ts";

setDefaultTimeout(60_000);   // a busy machine takes ten times as long
const lib = read([COMMON]), loader = card(lib, "wheel-loader", ""); loader.simulation = { label: "", values: ours, own: [] };
const lessons = new Map(readJobs(join(import.meta.dir, "..")).get("wheel-loader")!.filter((j) => j.begin).map((j) => [j.id, drivenJob(j, loader, simulation, lib.words)]));
type Now = Record<string, number>;
/** What the hands do in a step: levers from -1 to 1, switches, and where they look. */
interface Hands { levers?: Record<string, number>; set?: Record<string, string>; view?: string }
/** Plays a lesson, step by step as `hands` say, by the names of the steps; gives the lesson and every sentence that was told, mistakes with a "!". */
function play(id: string, hands: Record<string, (q: Now, t: number) => Hands>, most = 60) {
  const l = new Lesson(lessons.get(id)!, loader, simulation, "#"), { run } = open(ours, l.job.begin!), levers: Record<string, number> = {}, told: string[] = []; let view = "cab";
  while (l.step && run.time < most) {
    const h = hands[l.step.id]?.(run.read() as Now, run.time) ?? {}; if (h.set) run.set(h.set); view = h.view ?? view;
    for (const { signal } of simulation.controls!) { const to = h.levers?.[signal] ?? 0, was = levers[signal] ?? 0, by = 1 / 30 / (Math.abs(to) < Math.abs(was) ? .15 : .35); levers[signal] = Math.abs(to - was) <= by ? to : was + Math.sign(to - was) * by; }
    run.steer!(levers); run.go(1 / 30); l.go(run, view); const say = l.mistake(run.time) ? "! " + l.mistake(run.time) : l.says(); if (say !== told.at(-1)) told.push(say);
  }
  return { l, told };
}
const pedal = (q: Now, kmh: number) => ({ throttle: q.speed! < kmh ? 1 : 0 }), stand = (q: Now, more: Record<string, string> = {}): Hands => ({ levers: { brake: 1 }, ...(q.speed! < .1 ? { set: { direction: "neutral", ...more } } : {}) });
const DRIVE: Parameters<typeof play>[1] = {
  "brake-off": () => ({ set: { "parking-brake": "off" } }), forward: () => ({ set: { direction: "forward" } }), go: () => ({ levers: { throttle: 1 } }), stop: (q) => stand(q), "look-back": () => ({ view: "rear" }), back: (q) => ({ set: { direction: "reverse" }, levers: pedal(q, 5) }), park: (q) => stand(q, { "parking-brake": "on" }),
};
const FILL: Parameters<typeof play>[1] = {
  forward: () => ({ set: { direction: "forward" } }), in: (q) => ({ levers: pedal(q, 4.5) }), raise: () => ({ levers: { throttle: 1, lift: 1 } }), "roll-back": () => ({ levers: { throttle: 1, tilt: 1 } }),
  fill: (_, t) => ({ levers: { throttle: 1, [t % .9 < .35 ? "tilt" : "lift"]: 1 } }), out: (q) => ({ view: "rear", set: { direction: "reverse" }, levers: pedal(q, 5) }), carry: (q) => ({ ...stand(q), levers: { brake: 1, lift: q.edge! > 1.55 ? -1 : q.edge! < 1.35 ? 1 : 0 } }),
};
const HANDS: Record<string, typeof DRIVE> = { "1-drive-and-stop": DRIVE, "4-fill-the-bucket": FILL };

test("every lesson can be done, and done well", () => {
  expect([...lessons.keys()]).toEqual(Object.keys(HANDS));
  for (const [id, hands] of Object.entries(HANDS)) { const { l, told } = play(id, hands); expect([id, l.step?.id, told.at(-1)]).toEqual([id, undefined, expect.not.stringContaining("✗")]); }
});
test("nothing is done by waiting", () => { for (const id of lessons.keys()) expect(play(id, {}, 12).l.at).toBe(0); });
test("a mistake is told while it is made, and the lesson goes on from there", () => {
  const wrong = (id: string, hands: typeof DRIVE) => play(id, { ...HANDS[id]!, ...hands }, 25).told;
  expect(wrong("1-drive-and-stop", { stop: () => ({ set: { direction: "reverse" } }) })).toContain("! It was still rolling. Stand still first, then change direction.");
  expect(wrong("4-fill-the-bucket", { raise: () => ({ levers: { throttle: 1, tilt: 1 } }) })).toContain("! You rolled back too early. Raise first, or the bucket slides out half empty.");
  expect(wrong("4-fill-the-bucket", { in: () => ({ levers: { throttle: 1 } }) })).toContain("! Too fast. Walking pace is enough: the engine does the work, not the run-up.");
});
