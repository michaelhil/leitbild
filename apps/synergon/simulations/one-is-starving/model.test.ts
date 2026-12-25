// The run of the assembly that starves, held against results of the plant it belongs to (LFR-01, our own simulated plant), beside a published calculation, and against values that cannot be.
import { describe, expect, test } from "bun:test";
import { card, facts } from "../../generator/component-cards.ts";
import { simulationValues } from "../../generator/simulations.ts";
import { COMMON, read } from "@shared/components";
import type { Settings, Values } from "../../shared/simulation.ts";
import { afterglow, closed, coreFlow, coreLoses, given, settled, simulation } from "./model.ts";

const lib = read([import.meta.dir + "/..", COMMON]), one = card(lib, "lead-core-assembly", ""), own = facts(lib, lib.comps.get("one-is-starving")!);
const ours = simulationValues(simulation, one, own, lib.words), v = given(ours), ZERO = 273.15;
const begin = (start = "slag", values: Values = ours) => simulation.begin(values, start), now = (r: ReturnType<typeof begin>) => r.read() as Record<string, number>;
const told = (r: ReturnType<typeof begin>) => r.notes().map((x) => x.text).join("\n");
const within = (x: number | undefined, at: number, by: number, what = "") => expect(x, what).toBeWithin(at - by, at + by + 1e-9);
const after = (start: string, minutes: number, set: Settings = {}) => { const r = begin(start); r.set(set); r.go(minutes * 60); return r; };
/** Minutes until a note says this. */
const when = (r: ReturnType<typeof begin>, words: RegExp) => { for (let i = 0; i < 60 * 180; i++) { r.go(1); const x = r.notes().find((y) => words.test(y.text)); if (x) return x.t / 60; } return Infinity; };

describe("against the plant itself", () => {
  // What LFR-01's own laws of core and slag gave, run alone: lead of 420 °C comes in, heat and flow are held, nothing dissolves, and no neutron answers.
  // Heat and flow as shares, slag in kg; then the lead of this assembly as a share of its own full flow, the mean outlet in °C, this one above it in K, the hottest steel in °C.
  const table = [
    [1, 1, 0, 1, 550, 0, 574.8], [1, 1, 1, .9684, 550, 4.25, 579.7], [1, 1, 2, .9226, 550, 10.91, 587.2], [1, 1, 2.4, .899, 550, 14.6, 591.3], [1, 1, 3, .8567, 550, 21.74, 599.4], [1, 1, 4, .763, 550, 40.37, 620.4], [1, 1, 5, .6326, 550, 75.48, 659.9], [1, 1, 6, .4586, 550, 153.45, 747.4],
    [.75, 1, 4, .7626, 517.5, 30.34, 570.5], [.75, .75, 4, .5731, 550, 40.11, 618.1], [.5, 1, 2.4, .8987, 485.01, 7.33, 505.8], [.5, 1, 4, .7622, 485.01, 20.27, 520.5], [.5, .5, 2.4, .4505, 550, 14.29, 586.9], [.5, .5, 4, .3836, 550, 39.43, 615.1], [.5, .5, 6, .2336, 550, 148.24, 737],
    [.015, .2, 4, .1528, 429.76, 3.01, 434.5], [.015, .2, 7, .0489, 429.76, 30.12, 464.9], [.015, .2, 8, .0124, 429.76, 146.98, 595.7],
  ] as const;
  test.each(table.map((x) => [...x]))("heat %d, flow %d, %d kg: flow, mean, difference and steel are the plant's", (heat, core, kg, share, mean, over, steel) => {
    const s = settled(v, kg!, heat!, core!), slow = core === .2;
    within(s.share, share!, slow ? .002 : .01, "flow"); within(s.mean - ZERO, mean!, .3, "mean"); within(s.over, over!, Math.max(.5, over! * (slow ? .05 : .03)), "difference"); within(s.steel - ZERO, steel!, Math.max(4, over! * .05), "steel");
  });
  test("the whole loss and the whole flow, at each speed of the pumps", () => {
    for (const [kg, loss] of [[1, 1.0267], [2.4, 1.0704], [4, 1.132], [6, 1.2333], [8, 1.3552]] as const) within(coreLoses(v, kg), loss, .0005);
    for (const [speed, ...rest] of [[1, .9649, .9371, .896, .8529], [.5, .9574, .9298, .8891, .8463], [.2, .9554, .9279, .8872, .8446]] as const) [2.4, 4, 6, 8].forEach((kg, i) => within(coreFlow(v, kg, speed) / speed, rest[i], .012, `${speed} ${kg}`));
  });
  // The whole plant with nobody at the desk: slag at 6 kg an hour, a little of it dissolves, the rods hold the mean at 550 °C, and after the shutdown the lead that comes in gets warmer for a while (here it does not).
  test("the whole unit: alarm and shutdown at the same minute, the mean unmoved, and the difference that comes back", () => {
    const r = begin(); let t = 0; const go = (m: number) => { r.go((m - t) * 60); t = m; return now(r); };
    for (const [m, over] of [[5, 1.84], [10, 4.17], [20, 10.69], [30, 21.13], [40, 38.73]] as const) { const x = go(m); within(x.over, over, Math.max(.7, over * .1), `${m} min`); within(x.mean! - ZERO, 550, 1); }
    within(when(begin(), /^Alarm/), 29.13, 1.5); within(when(begin(), /shuts itself down/), 44.4, 1.5);
    for (const [m, over, mw] of [[60, 14.96, 2.91], [70, 28.96, 2.55], [80, 77.51, 2.31]] as const) { const x = go(m); within(x.over, over, over * .15, `${m} min`); within(x.heat, mw, mw * .05, `${m} min`); }
    within(coreFlow(v, 80 / 60 * 6 * .97, .2) * 100, 17.85, 1.5);
  });
  // The same with the slag stopped after 32 minutes and half the load asked: 24.3 K at full load, 22.6 at 53 %, both with pumps that follow.
  test("half the heat with pumps that follow gains no more than there; with fast pumps the difference is halved", () => {
    const before = now(begin("follow")).over!, follow = now(after("follow", 35)).over!, fast = now(after("follow", 35, { pumps: "fast" })).over!;
    expect(follow / before).toBeWithin(22.6 / 24.3 - .02, 1); within(fast / before, .5, .04);
  });
  test("full pumps by hand after the shutdown bring it down", () => {
    const r = after("shut", 45); expect(now(r).over).toBeGreaterThan(60); r.set({ pumps: "fast" }); r.go(600); expect(now(r).over).toBeLessThan(50);
  });
});
test("beside a published calculation: a third shut does little, nine tenths leave little lead; ours falls later, because the foot takes a smaller part of the loss", () => {
  const left = (share: number) => settled(v, share * 8, 1, 1).share;
  expect(left(.3)).toBeGreaterThan(.88); expect(left(.6)).toBeWithin(.5, .75); expect(settled(v, .9 * 8, .02, .2).share / .2).toBeWithin(.1, .25);
  let half = .5; while (left(half) > .5) half += .005; within(half, .72, .01);
});
describe("what somebody sees", () => {
  test("within thirty seconds, untouched: the mean says fine, this one passes alarm and shutdown", () => {
    const r = begin(), speed = simulation.speeds![0]!; let worst = 0, off = 0; for (let s = 0; s < 120; s++) { r.go(speed / 4); const x = now(r); if (x.heat! > 100) { worst = Math.max(worst, x.over!); off = Math.max(off, Math.abs(x.mean! - ZERO - 550)); } }
    expect(worst).toBeGreaterThan(48); expect(off).toBeLessThan(1); expect(told(r)).toMatch(/Alarm: [\s\S]*Limit: [\s\S]*shuts itself down/);
    expect(when(begin(), /^Alarm/) * 60 / speed).toBeLessThan(10);
    // what a control room does see: the heat falls a little, and no number says where
    const before = begin(); before.go(44 * 60); expect(now(before).heat).toBeWithin(128, 132);
  });
  test("the picture says it too: this one turns red, its neighbours do not", () => {
    const r = begin(), from = now(r); r.go(43 * 60); const x = now(r), { from: a, to: b } = simulation.warmth!, k = (t: number) => (t - a) / (b - a);
    within(k(from.this!), .5, .01); expect(k(x.this!)).toBeGreaterThan(.7); within(k(x.mean!), .5, .01); expect([1, 2, 3, 4, 5].every((i) => x[`this${i}`]! > x[`next${i}`]!)).toBe(true);
  });
  test("a piece for each eighth of the foot, one after the other", () => { const r = after("slag", 25), x = now(r); expect(simulation.about.split(" ").length).toBeLessThan(51); expect([x.piece1, x.piece2, x.piece4]).toEqual([225, 225, 0]); expect(x.piece3).toBeWithin(1, 224); expect(Object.values(now(after("shut", 60))).every(Number.isFinite)).toBe(true); });
  test("without slag nothing happens at any setting, and the mean is where the heat and the pumps put it", () => {
    for (const pumps of ["follow", "fast"]) for (const heat of ["full", "three", "half"]) { const x = now(after("slag", 40, { slag: "none", pumps, heat })); within(x.over, 0, .01); within(x.mean! - ZERO, pumps === "follow" ? 550 : 420 + 130 * x.heat! / 140, .5); }
  });
  test("slag that stops slowly dissolves; it never gets more than there was", () => {
    const r = begin(); r.go(30 * 60); r.set({ slag: "none" }); const was = now(r).closed!; r.go(3600); expect(now(r).closed! / was).toBeWithin(.95, .97);
    const long = begin(); long.go(4 * 3600); expect(now(long).closed).toBe(97); expect(long.cannot("slag", "double")).toBe("all of it has come"); expect(long.cannot("heat", "half")).toBe("the reactor is shut down");
  });
  test("every start begins in balance, and each setting is told", () => {
    for (const { id } of simulation.starts) { const r = begin(id), a = now(r); r.go(1); if (id !== "shut") within(now(r).over, a.over!, .2, id); expect(r.notes().length).toBeGreaterThan(0); }
    const r = begin(); r.set({ slag: "double" }); r.set({ pumps: "fast" }); r.set({ heat: "half" }); expect(told(r)).toMatch(/12 kg of slag[\s\S]*full speed[\s\S]*50 %/);
  });
  test("no temperature leaves the range in which whole rods are certain", () => { for (const slag of ["usual", "double"]) { const r = begin(); r.set({ slag }); for (let i = 0; i < 180; i++) { r.go(60); expect(now(r).steel! - ZERO, `${slag} ${i}`).toBeLessThan(900); } } });
});
test("short calls add up to a long one, and the heat that is left follows the plant", () => {
  const a = begin(), b = begin(); a.go(1800); for (let i = 0; i < 3600; i++) b.go(.5); within(now(a).over, now(b).over!, 1e-6);
  const glow = afterglow(v); let t = 0; for (const [until, step, mw] of [[3600, 1, 1.9644], [86400, 60, .7596], [90 * 86400, 600, .1124]] as const) { for (; t < until; t += step) glow.age(0, step); within(glow.heat() * 140, mw, mw * .01, `${until} s`); }
  expect(closed(v, 100)).toBe(.97);
});
test("facts that cannot be are refused", () => {
  for (const [change, says] of [[{ outlet: 690 }, /leave hotter/], [{ trip: 15 }, /alarm has to come first/], [{ across: .017 }, /follow one another/], [{ rates: [1, 2] }, /23 groups and 2 rates/], [{ share: 9 }, /impossible/]] as [Record<string, unknown>, RegExp][]) expect(() => given({ ...ours, ...change } as Values)).toThrow(says);
});
