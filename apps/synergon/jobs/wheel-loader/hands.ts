// The hands that drive the loader's lessons in the tests, with no page: as quick as keys, they do in each step what its line says. lessons.test.ts drives every
// lesson to its end with them; mistakes.test.ts puts a beginner's mistake in the place of a step. Neither the page nor the build reads this file.
import { join } from "node:path";
import { card, facts } from "../../generator/component-cards.ts";
import { drivenJob, readJobs } from "../../generator/jobs.ts";
import { COMMON, read } from "@shared/components";
import { open, simulation } from "../../simulations/wheel-loading/model.ts";
import { ours } from "../../simulations/wheel-loading/table.ts";
import type { Job } from "../../shared/job.ts";
import { HAND } from "../../shared/simulation.ts";
import { LORRY } from "../../simulations/wheel-loading/today.ts";
import { Lesson } from "../../viewer/src/component-lesson.ts";

export const lib = read([join(import.meta.dir, "../../simulations"), COMMON]), loader = card(lib, "wheel-loader", ""); loader.simulation = { label: "", values: ours, own: facts(lib, lib.comps.get("wheel-loading")!) };
/** The lessons as they are written; `fitted`: one as the cards carry it, held against the run (it throws where the lesson does not fit the run). */
export const written = readJobs(join(import.meta.dir, "..")).get("wheel-loader")!.filter((j) => j.begin), fitted = (j: Job) => drivenJob(j, loader, simulation, lib.words, ["cab", "outside", "rear"]), lessons = new Map(written.map((j) => [j.id, fitted(j)]));
export type Now = Record<string, number>;
/** What the hands do in a step: levers from -1 to 1, switches, and where they look. */
export interface Hands { levers?: Record<string, number>; set?: Record<string, string>; view?: string }
/** Plays a lesson (by its name, or one that is given), step by step as `hands` say, by the names of the steps; gives the lesson and every sentence that was told, mistakes with a "!". */
export function play(id: string | Job, hands: Record<string, (q: Now, t: number) => Hands>, most = 60) {
  const l = new Lesson(typeof id === "string" ? lessons.get(id)! : id, loader, simulation, "#"), { run } = open(ours, l.job.begin!), levers: Record<string, number> = {}, told: string[] = []; let view = "cab";
  while (l.step && run.time < most) {
    const h = hands[l.step.id]?.({ ...run.read(), ...run.place!() } as Now, run.time) ?? {}; if (h.set) run.set(h.set); view = h.view ?? view;
    for (const { signal } of simulation.controls!) { const to = h.levers?.[signal] ?? 0, was = levers[signal] ?? 0, by = 1 / 30 / (Math.abs(to) < Math.abs(was) ? HAND.fall : HAND.rise); levers[signal] = Math.abs(to - was) <= by ? to : was + Math.sign(to - was) * by; }
    run.steer!(levers); run.go(1 / 30); l.go(run, view); const say = l.mistake(run.time) ? "! " + l.mistake(run.time) : l.says(); if (say !== told.at(-1)) told.push(say);
  }
  return { l, told };
}
export const pedal = (q: Now, kmh: number) => ({ throttle: q.speed! < kmh ? 1 : 0 }), stand = (q: Now, more: Record<string, string> = {}): Hands => ({ levers: { brake: 1 }, ...(q.speed! < .1 ? { set: { direction: "neutral", ...more } } : {}) });
export const DRIVE: Parameters<typeof play>[1] = {
  "brake-off": () => ({ set: { "parking-brake": "off" } }), forward: () => ({ set: { direction: "forward" } }), go: () => ({ levers: { throttle: 1 } }), stop: (q) => stand(q), "look-back": () => ({ view: "rear" }), back: (q) => ({ set: { direction: "reverse" }, levers: pedal(q, 5) }), park: (q) => stand(q, { "parking-brake": "on" }),
};
/** Short pushes against the bend it has, towards `to` degrees. */
export const bend = (q: Now, to: number, t: number) => ({ steer: Math.abs(q.bend! - to) < 2.5 || t % .6 > .25 ? 0 : Math.sign(to - q.bend!) });
export const STEER: Parameters<typeof play>[1] = {
  off: (q) => ({ set: { "parking-brake": "off", direction: "forward" }, levers: pedal(q, 4) }), bend: (q) => ({ levers: { ...pedal(q, 4), steer: -1 } }), "let-go": (q) => ({ levers: pedal(q, 4) }), straight: (q, t) => ({ levers: { ...pedal(q, 4), ...bend(q, 0, t) } }),
  stop: (q) => ({ ...stand(q), view: "rear" }), back: (q) => ({ set: { direction: "reverse" }, levers: { ...pedal(q, 3), steer: q.bend! > -18 ? -1 : 0 } }), end: (q, t) => Math.abs(q.bend!) < 3 ? stand(q) : { levers: { ...pedal(q, 3), ...bend(q, 0, t) } },
};
export const BUCKET: Parameters<typeof play>[1] = {
  raise: () => ({ levers: { lift: 1, throttle: 1 } }), tip: () => ({ levers: { tilt: -1, throttle: 1 } }), carry: (q) => ({ levers: { tilt: q.angle! < 44 ? 1 : 0, lift: q.angle! < 20 ? 0 : q.edge! > 1.55 ? -1 : q.edge! < 1.35 ? 1 : 0 } }),
  flat: () => ({ set: { "return-to-dig": "on" } }),
};
export const FILL: Parameters<typeof play>[1] = {
  forward: () => ({ set: { direction: "forward" } }), in: (q) => ({ levers: pedal(q, 4.5) }), raise: () => ({ levers: { throttle: 1, lift: 1 } }), "roll-back": () => ({ levers: { throttle: 1, tilt: 1 } }),
  fill: (_, t) => ({ levers: { throttle: 1, [t % .9 < .35 ? "tilt" : "lift"]: 1 } }), out: (q) => ({ view: "rear", set: { direction: "reverse" }, levers: pedal(q, 5) }), carry: (q) => ({ ...stand(q), levers: { brake: 1, lift: q.edge! > 1.55 ? -1 : q.edge! < 1.35 ? 1 : 0 } }),
};
export const TIP: Parameters<typeof play>[1] = {
  raise: () => ({ levers: { lift: 1, throttle: 1 } }), in: (q) => q["over-lorry"]! < .9 ? { set: { direction: "forward" }, levers: pedal(q, 2.5) } : { levers: { brake: 1 } }, tip: () => ({ set: { direction: "neutral" }, levers: { tilt: -1 } }),
  out: (q) => q.angle! < 10 && q["over-lorry"]! > 0 ? { levers: { tilt: 1 } } : { view: "rear", set: { direction: "reverse" }, levers: pedal(q, 4) }, down: (q) => stand(q, { "return-to-dig": "on" }),
};
/** A guest, who knows the arrows and four switches. He steers at the lorry's middle, left or right or not at all. */
export const aim = (q: Now) => { const e = Math.atan2(LORRY.y - q.y!, LORRY.x - q.x!) - q.yaw! - q.bend! * Math.PI / 360, a = Math.atan2(Math.sin(e), Math.cos(e)); return Math.abs(a) < .08 ? 0 : Math.sign(a); }, on = (id: string, levers: Record<string, number> = {}): Hands => ({ set: { [id]: "on" }, levers });
export const GUEST: Parameters<typeof play>[1] = { in: () => ({ levers: { go: 1 } }), carry: (q) => q.angle! < 5 ? on("carry", { go: 1 }) : { levers: { go: 1 } }, back: () => ({ levers: { go: -1, turn: -1 } }), up: (q) => q.speed! > .2 || q.edge! > 2 ? {} : on("raise-to-height"), to: (q) => ({ levers: { go: 1, turn: aim(q) } }), tip: (q) => q.speed! > .2 || q.angle! < 0 ? {} : on("tip") };
export const HANDS: Record<string, typeof DRIVE> = { "0-one-round": GUEST, "1-drive-and-stop": DRIVE, "2-steer": STEER, "3-move-the-bucket": BUCKET, "4-fill-the-bucket": FILL, "5-tip-on-the-lorry": TIP };
