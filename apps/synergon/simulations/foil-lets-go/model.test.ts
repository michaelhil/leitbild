// The run of the relief system over the lead, held against results of the plant it belongs to (LFR-01, our own simulated plant), against its own account of gas and heat, against the
// sizes of the picture, and against values that cannot be.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { card, facts } from "../../generator/component-cards.ts";
import { simulationValues } from "../../generator/simulations.ts";
import { COMMON, read } from "@shared/components";
import type { Values } from "../../shared/simulation.ts";
import { BEFORE, advance, given, pressure, quiet, simulation, tankPressure } from "./model.ts";

const lib = read([import.meta.dir + "/..", COMMON]), unit = card(lib, "lead-relief-system", ""), own = facts(lib, lib.comps.get("foil-lets-go")!);
const ours = simulationValues(simulation, unit, own, lib.words), v = given(ours);
const begin = (start = "isolated", values: Values = ours) => simulation.begin(values, start), now = (r: ReturnType<typeof begin>) => { const x = r.read() as Record<string, number>; return { ...x, tankC: x.tank! - 273.15 } as Record<string, number>; };
const told = (r: ReturnType<typeof begin>) => r.notes().map((x) => x.text).join("\n");
/** So many seconds after the tube has broken. */
const after = (start = "isolated", seconds = 0, values = ours) => { const r = begin(start, values); r.go(BEFORE + seconds); return r; };
const within = (x: number | undefined, at: number, by: number, what = "") => expect(x, what).toBeWithin(at - by, at + by + 1e-9);
/** Seconds after the break until something is so, to a tenth. */
const until = (r: ReturnType<typeof begin>, so: (x: Record<string, number>) => boolean, most = 60) => { r.go(BEFORE); let t = 0; for (; !so(now(r)) && t < most; t += .1) r.go(.1); return t; };

describe("against the plant itself", () => {
  // What LFR-01 gave, one tube of one of its eight units broken right through at full load, the unit shut off by itself: seconds after the break,
  // gas over the lead in bar, argon left over it in mol, water of the tank in kg and in degrees Celsius, steam let in in kg. The room for each was fixed before the run was written.
  const whole = [[3, 1.498, 387.6, 5001.34, 25.27, 7.38], [5, 1.389, 261.9, 5004.01, 25.76, 11.40], [10, 1.189, 103.7, 5011.46, 27.02, 20.07], [20, 1.081, 36.4, 5020.38, 28.47, 29.39], [30, 1.073, 26.9, 5023.02, 28.89, 32.20]] as const;
  test("pressure, argon, steam and the water of the tank, second by second", () => {
    const r = after(); let t = 0; for (const [at, bar, mol, water, warm, came] of whole) { r.go(at - t); t = at; const x = now(r); within(x.pressure, bar, .04, `bar at ${at}`); within(x.argon! / .04, mol, .1 * 506, `argon at ${at}`); within(x.came, came, 3.3, `steam at ${at}`); within(x.tankC, warm, .5, `tank at ${at}`); expect(water).toBeGreaterThan(5000); }
  });
  test("the steam that stays in the water, as in the plant", () => { const g = quiet(v); for (let i = 0; i < 300; i++) advance(v, g, i / 10, 0, true); expect(g.water).toBeCloseTo(5000, 6); const x = now(after("isolated", 30)); within((x.tankC! - 25) / (28.89 - 25), 1, .1); });
  test("shutdown, foil and peak come when they come there", () => { within(until(begin(), (x) => x.pressure! >= 1.3), 1, .3); within(until(begin(), (x) => x.foil! > 0), 1.7, .3); const r = begin(); r.go(BEFORE); let most = 0; for (let i = 0; i < 300; i++) { r.go(.1); most = Math.max(most, now(r).pressure!); } within(most, 1.498, .05); });
  test("minutes later, without the steam that turns to water in the pipe, which the plant does not have: the lead cools, the supply fills up", () => { const r = after("isolated", 0, { ...ours, condenses: 0 }); let t = 0; for (const [at, bar] of [[60, 1.073], [120, 1.055], [240, 1.018], [300, 1.013]] as const) { r.go(at - t); t = at; within(now(r).pressure, bar, .04, `bar at ${at}`); } });
  test("the steam valve stays open: its water is too hot when it is there", () => { const r = after("sticks"); let t = 0; for (const [at, warm] of [[60, 41.04], [120, 57.37], [180, 72.99]] as const) { r.go(at - t); t = at; within(now(r).tankC, warm, 1.5, `tank at ${at}`); } within(until(begin("sticks"), (x) => x.tankC! >= 80, 400), 208, 10); });
  // The plant's gas law by itself, its lead held as at the start (550 and 420 degrees, so gas of 476.8): 10 kg/s for as long as one likes, both foils burst; 2.3 kg/s, only the first.
  const alone = (kg: number, rows: readonly (readonly [number, number])[]) => { const w = given({ ...ours, hotLead: v.hotLead.map(() => 823.15), stillLead: v.stillLead.map(() => 693.15), allLead: v.allLead.map(() => v.mean) }), g = quiet(w); let i = 0; for (const [at, bar] of rows) { for (; i < at * 10; i++) advance(w, g, 0, kg, true); within(pressure(w, g, 0) / 1e5, bar, .05, `${kg} kg/s at ${at}`); } return g; };
  test("ten kilograms a second open both foils; for some seconds the gas is a little above the lid's limit, there as here", () => expect(alone(10, [[.8, 1.726], [1, 1.798], [2, 2.024], [3, 2.047], [5, 1.897], [10, 1.758], [20, 1.750], [30, 1.750]]).burst).toEqual([true, true]));
  // Whole tubes broken in the same second, as LFR-01 gave them on 25 December 2026: three 1.80 bar, four 2.02. The page claims three.
  test("three broken tubes stay below the lid's limit, four come to it", () => {
    for (const [tubes, bar] of [[3, 1.80], [4, 2.02]] as const) { const g = quiet(v); let most = 0; for (let i = 0; i < 100; i++) { advance(v, g, 0, tubes * v.first[0]!, true); most = Math.max(most, pressure(v, g, 0) / 1e5); } within(most, bar, .08, `${tubes} tubes`); expect(g.burst).toEqual([true, true]); if (tubes === 3) expect(most).toBeLessThan(v.limit - .1); }
  });
  test("2.3 kg/s open only the first", () => expect(alone(2.3, [[3, 1.467], [10, 1.298], [30, 1.233]]).burst).toEqual([true, false]));
});

describe("its laws", () => {
  test("in every start the second foil stays whole", () => { for (const { id } of simulation.starts) { const r = begin(id); r.go(400); expect(told(r)).not.toContain("second foil bursts"); } });
  test("the heat that the steam loses is in the tank's water", () => {
    // a warm tank keeps its water warm: what came in, times 4.19 kJ from its own temperature on, is in the balance
    const g = quiet(v), was = g.waterC; let kj = 0; for (let i = 0; i < 300; i++) { const water = g.water, warm = g.waterC; advance(v, g, i / 10, i < 60 ? 2.3 : 0, true); kj += (g.waterC - warm) * g.water * 4.19; expect(g.water).toBeGreaterThanOrEqual(water); } within(kj / g.kj, 1, .01); within((g.waterC - was) * g.water * 4.19 / g.kj, 1, .01);
  });
  test("argon is not lost on the way: what is left, what went out and what came in", () => { const g = quiet(v), had = g.argon; for (let i = 0; i < 100; i++) advance(v, g, i / 10, 2.3, true); within((g.argon + g.gone) / had, 1, .02); });
  test("the water stands as high as the pressures say: a metre for each tenth of a bar", () => { const r = begin("stuck"); r.go(200); const x = now(r), g = tankPressure(v, quiet(v)) / 1e5; within(x.climbs! * 1000 * 9.81 / 1e5, g - x.pressure!, .01 * g); });
  test("the flap stuck: the water climbs by more than half a metre within five minutes; with the flap it never does", () => {
    const stuck = begin("stuck"); stuck.go(300); expect(now(stuck).climbs).toBeGreaterThan(.5);
    const works = begin("isolated"); let most = -1; for (let i = 0; i < 400; i++) { works.go(1); most = Math.max(most, now(works).climbs!); } expect(most).toBeLessThan(.15);
  });
  test("how fast the steam turns to water is our own guess: with a third of it the water climbs slower, with three times as much faster, and it never comes near the bend by itself", () => {
    const [slow, mid, fast] = [1 / 3, 1, 3].map((x) => { const r = begin("stuck", { ...ours, condenses: v.condenses * x }); r.go(300); return now(r).climbs!; }); expect(slow!).toBeLessThan(mid!); expect(mid!).toBeLessThan(fast!); expect(fast!).toBeLessThan(4.6);
  });
});

describe("what a visitor sees", () => {
  test("every reading stays on its scale through every start and every setting", () => {
    const off = new Set<string>();
    for (const { id } of simulation.starts) for (const s of simulation.settings) for (const o of s.options) { const r = begin(id); for (let i = 0; i < 300; i++) { if (i === 40) r.set({ [s.id]: o.id }); r.go(i < 60 ? .5 : 2); const at = now(r); for (const x of simulation.readings) if (!(at[x.id]! >= x.from - 1e-9 && at[x.id]! <= (x.end ?? x.to) + 1e-9)) off.add(`${id}, ${s.id} ${o.id}: ${x.id} ${at[x.id]}`); } }
    expect([...off]).toEqual([]);
  }, 60_000);
  test("the picture moves as far as the model has it", () => {
    const size = (file: string, a: string, b: string, i?: number) => { const x = (Bun.TOML.parse(readFileSync(`${import.meta.dir}/../../assets/lead-relief-system/params/${file}.toml`, "utf8")) as Record<string, Record<string, { value: number | number[] }>>)[a]![b]!.value; return Array.isArray(x) ? x[i!]! : x; };
    expect([v.step * 1000, v.bubble, ...v.away, v.sheet[0]!, v.sheet[1]!, v.level * 1000]).toEqual([size("around", "beads", "step"), size("around", "bubbles", "lead_step"), ...[0, 1, 2].map((i) => size("around", "beads", "away", i)), size("around", "climb", "most"), size("around", "climb", "rest"), size("fittings", "water", "level")]);
    within(v.leaf * 180 / Math.PI, size("pipes", "foil", "open"), .001); within(v.swing * 180 / Math.PI, size("fittings", "breaker", "swing"), .001);
  });
  test("the first start, in its first half minute at its own speed: quiet, then the foil, then the argon is gone and the foil stays open", () => {
    expect(simulation.starts[0]!.id).toBe("isolated"); expect(simulation.speeds![0]).toBe(1); const r = begin(); r.go(BEFORE - .5); expect(now(r).foil).toBe(0); expect(now(r).beadsAway).toBeGreaterThan(0); r.go(3.5); expect(now(r).foil).toBeGreaterThan(1.3); expect(now(r).beadsAway).toBe(0);
    r.go(30 - 3 - BEFORE); const x = now(r); expect(x.argon).toBeLessThan(5); expect(x.foil).toBeGreaterThan(1.4); for (const words of ["breaks right through", "The reactor shuts itself down", "The first foil bursts", "The rush is over"]) expect(told(r)).toContain(words);
  });
  test("the beads say how much still flows: all of them in the rush, then every other one, and none when the text says the rush is over", () => {
    const seen = (s: number) => { const x = now(after("isolated", s - BEFORE)); return [x.beadsAway, x.moreAway, x.ventAway, x.steamAway].map((far) => far === 0); };
    expect(seen(1 + BEFORE)).toEqual([false, false, false, true]); expect(seen(10)).toEqual([true, true, true, true]); expect(seen(20).slice(0, 2)).toEqual([true, false]); expect(seen(30)).toEqual([false, false, false, false]);
  });
  test("a flap set free lets the water down again", () => { const r = begin("stuck"); r.go(240); expect(now(r).climbs).toBeGreaterThan(.4); r.set({ flap: "works" }); r.go(20); expect(now(r).climbs).toBeLessThan(.15); expect(told(r)).toContain("gone back down"); });
  test("the steam valve shut by hand stops it", () => { const r = after("sticks", 60); r.set({ valve: "shuts" }); r.go(60); expect(now(r).flow).toBeLessThan(.05); const warm = now(r).tankC!; r.go(100); within(now(r).tankC, warm, .5); });
  test("whoever sets something first is not overruled by the start", () => { const r = begin(); r.go(1); r.set({ flap: "stuck" }); r.go(50); expect(r.settings).toEqual({ valve: "shuts", flap: "stuck" }); });
});

test("many short calls end where one long one does", () => { const r = begin(); for (let i = 0; i < 1800; i++) r.go(1 / 60); const a = now(r), b = begin(); b.go(30); for (const k of ["pressure", "argon", "tankC"]) within(a[k], now(b)[k]!, .05); });

describe("values that cannot be", () => {
  const why = (change: Record<string, unknown>) => { try { begin("isolated", { ...ours, ...change } as Values); return "ran"; } catch (e) { return (e as Error).message; } };
  test.each([
    ["a room that nobody states", { gas: undefined }, "is not stated"], ["a foil that bursts before the shutdown", { one: 1.25 }, "before the reactor is shut down"], ["two foils alike", { two: 1.51 }, "at once"], ["more water than tank", { water: 9 }, "no room left"], ["a table with a point too few", { hotLead: v.hotLead.slice(1) }, "points"], ["one number for a list", { after: 1 }, "a list of numbers"], ["water in degrees Celsius", { cold: 25 }, "impossible"],
  ] as [string, Record<string, unknown>, string][])("%s", (_, change, says) => { expect(why(change)).toContain(says); });
});
