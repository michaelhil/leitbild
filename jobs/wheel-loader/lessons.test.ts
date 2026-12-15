// Every lesson can be done: hands as quick as keys drive the real run, with no page, and do what the line says until it says "Done". And the mistakes
// a beginner makes are told while they are made.
import { expect, setDefaultTimeout, test } from "bun:test";
import { join } from "node:path";
import { card, facts } from "../../generator/component-cards.ts";
import { drivenJob, readJobs } from "../../generator/jobs.ts";
import { COMMON, read } from "../../shared/components/src/index.ts";
import { open, simulation } from "../../simulations/wheel-loading/model.ts";
import { cycle, ours } from "../../simulations/wheel-loading/table.ts";
import { Lesson } from "../../viewer/src/component-lesson.ts";

setDefaultTimeout(60_000);   // a busy machine takes ten times as long
const lib = read([join(import.meta.dir, "../../simulations"), COMMON]), loader = card(lib, "wheel-loader", ""); loader.simulation = { label: "", values: ours, own: facts(lib, lib.comps.get("wheel-loading")!) };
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
/** Short pushes against the bend it has, towards `to` degrees. */
const bend = (q: Now, to: number, t: number) => ({ steer: Math.abs(q.bend! - to) < 2.5 || t % .6 > .25 ? 0 : Math.sign(to - q.bend!) });
const STEER: Parameters<typeof play>[1] = {
  off: (q) => ({ set: { "parking-brake": "off", direction: "forward" }, levers: pedal(q, 4) }), bend: (q) => ({ levers: { ...pedal(q, 4), steer: -1 } }), "let-go": (q) => ({ levers: pedal(q, 4) }), straight: (q, t) => ({ levers: { ...pedal(q, 4), ...bend(q, 0, t) } }),
  stop: (q) => ({ ...stand(q), view: "rear" }), back: (q) => ({ set: { direction: "reverse" }, levers: { ...pedal(q, 3), steer: q.bend! > -18 ? -1 : 0 } }), end: (q, t) => Math.abs(q.bend!) < 3 ? stand(q) : { levers: { ...pedal(q, 3), ...bend(q, 0, t) } },
};
const BUCKET: Parameters<typeof play>[1] = {
  raise: () => ({ levers: { lift: 1, throttle: 1 } }), tip: () => ({ levers: { tilt: -1, throttle: 1 } }), carry: (q) => ({ levers: { tilt: q.angle! < 44 ? 1 : 0, lift: q.angle! < 20 ? 0 : q.edge! > 1.55 ? -1 : q.edge! < 1.35 ? 1 : 0 } }),
  flat: () => ({ set: { "return-to-dig": "on" } }),
};
const FILL: Parameters<typeof play>[1] = {
  forward: () => ({ set: { direction: "forward" } }), in: (q) => ({ levers: pedal(q, 4.5) }), raise: () => ({ levers: { throttle: 1, lift: 1 } }), "roll-back": () => ({ levers: { throttle: 1, tilt: 1 } }),
  fill: (_, t) => ({ levers: { throttle: 1, [t % .9 < .35 ? "tilt" : "lift"]: 1 } }), out: (q) => ({ view: "rear", set: { direction: "reverse" }, levers: pedal(q, 5) }), carry: (q) => ({ ...stand(q), levers: { brake: 1, lift: q.edge! > 1.55 ? -1 : q.edge! < 1.35 ? 1 : 0 } }),
};
const TIP: Parameters<typeof play>[1] = {
  raise: () => ({ levers: { lift: 1, throttle: 1 } }), in: (q) => q["over-lorry"]! < .9 ? { set: { direction: "forward" }, levers: pedal(q, 2.5) } : { levers: { brake: 1 } }, tip: () => ({ set: { direction: "neutral" }, levers: { tilt: -1 } }),
  out: (q) => q.angle! < 10 && q["over-lorry"]! > 0 ? { levers: { tilt: 1 } } : { view: "rear", set: { direction: "reverse" }, levers: pedal(q, 4) }, down: (q) => stand(q, { "return-to-dig": "on" }),
};
const HANDS: Record<string, typeof DRIVE> = { "1-drive-and-stop": DRIVE, "2-steer": STEER, "3-move-the-bucket": BUCKET, "4-fill-the-bucket": FILL, "5-tip-on-the-lorry": TIP };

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
test("nothing is done by waiting", () => { for (const id of lessons.keys()) expect(play(id, {}, 12).l.at).toBe(0); });
test("a mistake is told while it is made, and the lesson goes on from there", () => {
  const wrong = (id: string, hands: typeof DRIVE) => play(id, { ...HANDS[id]!, ...hands }, 25).told;
  expect(wrong("1-drive-and-stop", { stop: () => ({ set: { direction: "reverse" } }) })).toContain("! It was still rolling. Stand still first, then change direction.");
  expect(wrong("4-fill-the-bucket", { raise: () => ({ levers: { throttle: 1, tilt: 1 } }) })).toContain("! You rolled back too early. Raise first, or the bucket slides out half empty.");
  expect(wrong("4-fill-the-bucket", { in: () => ({ levers: { throttle: 1 } }) })).toContain("! Too fast. Walking pace is enough: the engine does the work, not the run-up.");
});
