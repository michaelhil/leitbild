// The run of the oxygen station, held against results of the plant it belongs to (LFR-01, our own simulated plant), against its own account of the oxygen, and against values that cannot be.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { card, facts } from "../../generator/component-cards.ts";
import { simulationValues } from "../../generator/simulations.ts";
import { COMMON, read } from "@shared/components";
import type { Values } from "../../shared/simulation.ts";
import { given, holds, reckoned, simulation, volts } from "./model.ts";

const lib = read([import.meta.dir + "/..", COMMON]), station = card(lib, "lead-oxygen-station", ""), own = facts(lib, lib.comps.get("oxygen-window")!);
const ours = simulationValues(simulation, station, own, lib.words), v = given(ours), HOUR = 3600, DAY = 24 * HOUR;
const begin = (start = "nobody", set: Record<string, string> = {}, values: Values = ours) => { const r = simulation.begin(values, start); if (Object.keys(set).length) r.set(set); return r; };
/** Nobody doses and no air ever comes. */
const quiet = (set: Record<string, string> = {}) => begin("nobody", { dosers: "off", enters: "nothing", sensors: "good", ...set });
const now = (r: ReturnType<typeof begin>) => r.read() as Record<string, number>, told = (r: ReturnType<typeof begin>) => r.notes().map((x) => x.text).join("\n");
const within = (x: number | undefined, at: number, by: number, what = "") => expect(x, what).toBeWithin(at - by, at + by + 1e-9);
/** Hours until something is so. */
const until = (r: ReturnType<typeof begin>, so: (x: Record<string, number>) => boolean, most = 60 * 24) => { while (r.time < most * HOUR) { r.go(60); if (so(now(r))) return r.time / HOUR; } return Infinity; };
/** Runs through rows of hours, oxygen as a multiple of the goal, loose slag and slag in the core in kg. */
const hold = (r: ReturnType<typeof begin>, rows: number[][]) => { for (const [h, x, loose = 0, core = 0] of rows as [number, number, number?, number?][]) { r.go(h * HOUR - r.time); const at = now(r); within(at.oxygen! / v.goal / x, 1, .01, `oxygen at ${h}`); within(at.loose, loose, Math.max(.02 * loose, .01), `loose at ${h}`); within(at.inCore, core, Math.max(.02 * core, .01), `core at ${h}`); } };

describe("against the plant itself", () => {
  // What LFR-01's own oxygen law gave, run alone in steps of a minute. Handed to it: full flow of 7,377 kg/s, coldest lead and core inlet 420 °C, coolest surface
  // 383 °C. No pumps, no core and no gas side ran beside it. The whole plant at full power has 382.2 °C and 7,375.5 kg/s, so its slag begins a little earlier.
  test("no dosing: 14 days", () => hold(quiet(), [[24, .9102], [48, .8212], [96, .6466], [144, .4783], [192, .32], [240, .1793], [288, .072], [336, .0171]]));
  test("no dosing: low alarm after 273 h", () => within(until(quiet(), (x) => x.shown! < .1 * v.goal), 273.4, 1));
  test("one doser stuck: 60 days without slag, high alarm after 159.5 h", () => { hold(begin("stuck"), [[24, 1.619], [48, 2.231], [96, 3.438], [168, 5.208], [240, 6.935], [480, 12.39], [1440, 30.32]]); within(until(begin("stuck"), (x) => x.shown! > 5 * v.goal), 159.5, 1); });
  test("air from the goal: three days", () => hold(begin("air"), [[1, 2.35], [3, 5.048], [6, 9.096], [12, 17.19], [24, 33.38], [28, 36.28, .444, .019], [36, 36.41, 2.049, .393], [48, 36.56, 3.864, 1.554], [60, 36.76, 5.305, 3.08], [72, 36.98, 6.573, 4.774]]));
  test("air: high alarm, slag, a kilogram of it, a third and half of the worst inlet", () => {
    const h = (so: (x: Record<string, number>) => boolean) => until(begin("air"), so);
    within(h((x) => x.shown! > 5 * v.goal), 3.02, .1); within(h((x) => x.loose! > 0), 25.2, .5); within(h((x) => x.loose! > 1), 30.6, .5); within(h((x) => x.shut! > 30), 54.9, .5); within(h((x) => x.shut! > 50), 66.6, .5);
  });
  test("the first start: twelve days without dosing, then air", () => {
    hold(begin(), [[288, .072], [292.8, 6.55], [300, 16.26], [312, 32.46], [324, 36.4, 1.926, .345], [336, 36.55, 3.773, 1.475], [348, 36.74, 5.228, 2.987], [360, 36.96, 6.503, 4.674]]);
    const after = (so: (x: Record<string, number>) => boolean) => { const r = begin(); r.go(288 * HOUR); return until(r, so); };
    within(after((x) => x.shown! > 5 * v.goal), 291.7, .2); within(after((x) => x.loose! > 0), 313.9, .5); within(after((x) => x.shut! > 30), 343.6, .5); within(after((x) => x.shut! > 50), 355.3, .5);
  });
  test("automatic: 60 days between 0.80 and 1.21", () => {
    const r = quiet({ dosers: "auto" }); hold(r, [[24, .9102], [48, .8212], [72, 1.1611], [96, 1.07], [240, .9593], [720, .8784], [1440, 1.1875]]);
    const q = quiet({ dosers: "auto" }); q.go(10 * DAY); let least = 9, most = 0; while (q.time < 60 * DAY) { q.go(600); const x = now(q).oxygen! / v.goal; least = Math.min(least, x); most = Math.max(most, x); } within(least, .8, .02); within(most, 1.203, .02);
  });
  test("hydrogen from five times the goal: back at the goal in 12.3 h less what the way there differs, and it does not stop there", () => {
    // the run has no start at five times the goal: a stuck doser takes the lead there first
    const r = begin("stuck"); while (now(r).oxygen! < 5 * v.goal) r.go(60); r.set({ dosers: "off", enters: "hydrogen" }); const from = r.time; while (now(r).oxygen! > v.goal) r.go(60); within((r.time - from) / HOUR, 12.28, .2); while (now(r).shown! > .1 * v.goal) r.go(60); within((r.time - from) / HOUR, 19.2, .3);
  });
  test("one sensor off by 35 mV shows a third, and the plant's mean hardly moves", () => { const r = quiet({ dosers: "auto", sensors: "one" }), q = quiet({ dosers: "auto" }); r.go(5 * DAY); q.go(5 * DAY); within(now(r).first! / now(q).shown!, .31, .01); within(now(r).shown! / now(q).shown!, 1, .001); });
});

test("oxygen is neither made nor lost", () => {
  for (const { id } of simulation.starts) { const r = begin(id); r.go(20 * DAY); r.set({ enters: "hydrogen", dosers: "auto" }); r.go(20 * DAY); const x = now(r); within(x.balance! / v.goal, 0, 1e-6, id); }
});
describe("the voltage", () => {
  test("255 mV at the goal, 69 more for ten times less, and the way back is the same", () => { within(volts(v, v.goal), 255, .01); within(volts(v, v.goal / 10) - 255, 68.8, .01); for (const g of [.1, 13.3, 400]) within(reckoned(v, volts(v, g)) / g, 1, 1e-9); within(reckoned(v, volts(v, 100, 35)), 31, .3); });
  test("lead of 383 °C holds 466 g, of 327 °C 89", () => { within(holds(v, 656.15), 466, 1); within(holds(v, 600.15), 89.3, .5); });
});
test("a plant that asks only the sensor that is off fills its lead to three times the goal and more, and believes that all is well", () => {
  const r = begin("drift"); r.go(30 * DAY); const x = now(r); expect(x.oxygen! / v.goal).toBeWithin(2.4, 4.2); expect(x.shown! / v.goal).toBeWithin(.75, 1.3); expect(told(r)).toContain("The plant believes in");
  const s = begin("drift", { sensors: "one" }); s.go(30 * DAY); expect(now(s).oxygen! / v.goal).toBeWithin(.75, 1.25);
});

describe("what a visitor sees", () => {
  test("every reading stays on its scale through every start and every setting", () => {
    const off = new Set<string>();
    for (const { id } of simulation.starts) for (const s of simulation.settings) for (const o of s.options) { const r = begin(id); for (let i = 0; i < 30; i++) { if (i === 3) r.set({ [s.id]: o.id }); r.go(DAY); const at = now(r); for (const x of simulation.readings) if (!(at[x.id]! >= x.from - 1e-9 && at[x.id]! <= (x.end ?? x.to) + 1e-9)) off.add(`${id} ${s.id}=${o.id} ${x.id} ${at[x.id]}`); } }
    expect([...off]).toEqual([]);
  });
  test("the picture moves as far as the model has it", () => {
    const size = (file: string, a: string, b: string) => (Bun.TOML.parse(readFileSync(`${import.meta.dir}/../../assets/lead-oxygen-station/params/${file}.toml`, "utf8")) as Record<string, Record<string, { value: number | number[] }>>)[a]![b]!.value, reading = (id: string) => simulation.readings.find((x) => x.id === id)!;
    expect([v.way, v.sinks, v.narrow + v.hides, v.step]).toEqual([size("window", "window", "way"), size("window", "skin", "sinks"), size("window", "slag", "way"), size("around", "beads", "step")] as number[]);
    expect(["ball", "pointer", "skin1", "slag", "beads", "needle"].map((id) => reading(id).to)).toEqual([v.way, v.way, v.sinks, v.narrow + v.hides, v.step, size("around", "meter", "sweep") as number]); within(500 * v.turn, size("around", "meter", "sweep") as number, 1e-9);
    // where the ball stands at the goal and at each edge of the window
    const at = (x: number) => (size("window", "window", "foot") as number) + v.ten * Math.log10(x / v.foot), [, low, high, slag] = size("window", "window", "edges") as number[]; within(at(1) - (size("window", "window", "foot") as number), size("window", "window", "goal") as number, .1); within(at(.1), low!, .2); within(at(5), high!, .2); within(at(v.slagFrom / v.goal), slag!, 1.5); within(v.turn * v.voltage, size("around", "meter", "rest") as number, .01);
  });
  test("the first start, in its first half minute: down in eleven days, up in hours, slag and a third of the inlet shut", () => {
    const second = simulation.speeds![0]!, r = begin(); let x = now(r); within(x.skin, 100, .1); within(x.ball, 761.4, 1); expect(x.shut).toBe(0);
    r.go(23 * second); x = now(r); expect(x.shown!).toBeLessThan(.1 * v.goal); expect(x.skin!).toBeLessThan(56); expect(x.skin2!).toBe(v.sinks); r.go(second); r.go(second / 2); expect(now(r).oxygen!).toBeGreaterThan(5 * v.goal); r.go(30 * second - r.time); x = now(r); expect(x.shut!).toBeGreaterThan(50); expect(x.ball!).toBeGreaterThan(1500);
    for (const words of ["Low alarm", "Now air comes", "High alarm", "Orange slag", "A third", "Half of it"]) expect(told(r)).toContain(words);
  });
  test("whoever says what gets into the lead is not overruled later", () => { const r = begin(); r.go(DAY); r.set({ enters: "nothing" }); r.go(20 * DAY); expect(r.settings.enters).toBe("nothing"); });
});
test("many short calls end where one long one does", () => { const a = begin(), b = begin(); for (let i = 0; i < 1800; i++) a.go(43200 / 60); b.go(1800 * 720); for (const k of ["oxygen", "loose", "shut", "beads"]) within(now(a)[k], now(b)[k]!, 1e-6); });

describe("values that cannot be", () => {
  const why = (change: Record<string, unknown>) => { try { begin("nobody", {}, { ...ours, ...change } as Values); return "ran"; } catch (e) { return (e as Error).message; } };
  test.each([
    ["a goal that nobody states", { goal: undefined }, "is not stated"], ["lead in degrees Celsius", { warm: 420 }, "impossible"], ["a surface warmer than the lead", { cool: 750 }, "cannot be warmer"], ["dosers off before they are on", { ends: 100, begins: 100 }, "follow one another"], ["slag from another temperature", { slagFrom: 900 }, "does not fit"],
  ] as [string, Record<string, unknown>, string][])("%s", (_, change, says) => { expect(why(change)).toContain(says); });
});
