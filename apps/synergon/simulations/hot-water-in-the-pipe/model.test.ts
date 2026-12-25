// The run of the heater with live steam, held against results of the plant it belongs to (LFR-01, our own simulated plant), against sums done by hand, against its own account
// of the heat, and against values that cannot be. How much room each number gets was written down before the run was.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { card, facts } from "../../generator/component-cards.ts";
import { simulationValues } from "../../generator/simulations.ts";
import { COMMON, read } from "@shared/components";
import type { Values } from "../../shared/simulation.ts";
import { line } from "../plant-run.ts";
import { BEFORE, given, simulation } from "./model.ts";

const lib = read([import.meta.dir + "/..", COMMON]), unit = card(lib, "live-steam-feedwater-heater", ""), own = facts(lib, lib.comps.get("hot-water-in-the-pipe")!);
const ours = simulationValues(simulation, unit, own, lib.words), v = given(ours);
const begin = (start = "full", values: Values = ours) => simulation.begin(values, start), now = (r: ReturnType<typeof begin>) => { const x = r.read() as Record<string, number>; return { ...x, outC: x.out! - 273.15, thereC: x.there! - 273.15, inC: x.comes! - 273.15, shellC: x.shell! - 273.15 } as Record<string, number>; };
const told = (r: ReturnType<typeof begin>) => r.notes().map((x) => x.text).join("\n");
const within = (x: number | undefined, at: number, by: number, what = "") => expect(x, what).toBeWithin(at - by, at + by + 1e-9);
/** Seconds after the loss when the water at the heater and at the steam generators falls below so many degrees Celsius. */
const falls = (start: string, below = 327, values = ours) => { const r = begin(start, values); r.go(BEFORE); let out = -1, there = -1; for (let t = .1; t < 300 && there < 0; t += .1) { r.go(.1); const x = now(r); if (out < 0 && x.outC! < below) out = t; if (x.thereC! < below) there = t; } return [out, there] as const; };

describe("against the plant itself", () => {
  // What LFR-01's own water and steam circuit gave: seconds after the steam was lost, water that comes in, that leaves the heater, that reaches the generators.
  type Row = readonly (readonly [number, number, number, number])[];
  const full: Row = [[10, 297.64, 333.43, 340], [20, 298.21, 325.99, 339.44], [30, 298.16, 320.17, 334.74], [45, 297.87, 313.75, 325.4], [60, 297.83, 309.11, 317.73], [90, 298.02, 303.61, 308.28], [120, 297.96, 300.92, 303.27]], half: Row = [[10, 255.23, 334.2, 340], [20, 256.44, 326.25, 340], [30, 256.14, 319.33, 339.93], [45, 255.41, 310.43, 337.56], [60, 254.57, 302.82, 331], [90, 253.76, 290.69, 315.23], [120, 253.25, 281.65, 301.9]], off: Row = [[10, 176.59, 331, 340], [20, 176.37, 317.2, 340], [30, 175.87, 304.36, 339.85], [45, 174.55, 287.41, 336.07], [60, 172.63, 272.85, 325.94], [90, 167.51, 248.78, 298.84], [120, 161.56, 229.51, 273.14]];
  const steady = (load: string) => { const r = begin("well"); r.set({ load }); r.go(900); return now(r); };
  test("full load at rest: water, steam, pressure in the shell, heat", () => { const x = steady("full"); within(x.outC, 340, 1); within(x.thereC, 340, 1); within(x.steam, 13.8, .4); within(x.shellC, 345.3, 1.3); within(x.steam! * (3378 - 1634) / 1000, 24.1, .5); });
  test("half load at rest", () => { const x = steady("half"); within(x.outC, 340, 1); within(x.steam, 11.2, .6); });
  test("half load without the turbine at rest", () => { const x = steady("off"); within(x.outC, 340, 1); within(x.steam, 17.6, .6); });
  for (const [start, rows] of [["full", full], ["half", half], ["off", off]] as const) test(`steam lost, ${start}: temperatures along the way`, () => {
    expect(rows.length).toBeGreaterThan(5); const r = begin(start); r.go(BEFORE); let t = 0; for (const [at, comes, out, there] of rows) { r.go(at - t); t = at; const x = now(r); within(x.inC, comes, 5, `comes in at ${at}`); within(x.outC, out, 5, `leaves at ${at}`); within(x.thereC, there, 5, `arrives at ${at}`); }
  });
  test.each([["full", 19, 3, 42, 4], ["half", 19, 3, 68, 5], ["off", 13, 3, 59, 6]] as const)("colder than freezing lead, %s", (start, out, a, there, b) => { const [x, y] = falls(start); within(x, out, a, "at the heater"); within(y, there, b, "at the steam generators"); });
  test("valve wide open at full load: what each pressure of the steam line can do", () => { for (const [bar, C] of [[165, 343], [155, 339], [145, 335], [137, 331]] as const) { /* the water asked for stays just below what such steam can give, or the model refuses the values */ const r = begin("well", { ...ours, header: bar / 10, hot: Math.min(v.hot, line(bar / 10, v.boilP, v.boilT) - .5) } as Values); r.go(1500); const x = now(r); if (x.valve! > 99.5) within(x.outC, C, 1.5, `${bar} bar`); else expect(bar).toBe(165); } });
});

describe("its laws", () => {
  test("the middle of the change comes along the pipe between the time of the water alone and that of water and steel", () => {
    const at = (start: string) => { const r = begin(start); r.go(BEFORE); const a = now(r).outC!, end = v.inFull - 273.15; let out = 0, there = 0; for (let t = .5; t < 400 && !there; t += .5) { r.go(.5); const x = now(r); if (!out && x.outC! < (a + end) / 2) out = t; if (x.thereC! < (a + end) / 2) there = t; } return there - out; };
    const between = at("full"); expect(between).toBeGreaterThan(v.pipeWater / v.feed - 3); expect(between).toBeLessThan((v.pipeWater + v.pipeSteel * v.steelTakes / v.waterTakes) / v.feed + 3);
  });
  test("what the steam gives the water gets, once nothing changes", () => { for (const load of ["full", "half", "off"]) { const r = begin("well"); r.set({ load }); r.go(1500); const x = now(r), flow = v.feed * (load === "full" ? 1 : (load === "half" ? v.half : v.off) / 100), h = (C: number) => { const T = C + 273.15, i = Math.max(1, v.t.findIndex((t) => t >= T)), f = (T - v.t[i - 1]!) / (v.t[i]! - v.t[i - 1]!); return v.h[i - 1]! + f * (v.h[i]! - v.h[i - 1]!); }; within(flow * (h(x.outC!) - h(x.inC!)) / (x.steam! * 1744), 1, .02, load); } });
  test("a pipe half as long leaves less time, and a longer one more", () => { const with_ = (k: number) => falls("full", 327, { ...ours, pipeWater: v.pipeWater * k, pipeSteel: v.pipeSteel * k } as Values)[1]; const [a, b, c] = [with_(.5), with_(1), with_(1.5)]; expect(b - a).toBeGreaterThan(6); expect(c - b).toBeGreaterThan(6); });
  test("the water never gets hotter than the steam at which it turns to water", () => { for (const { id } of simulation.starts) { const r = begin(id); for (let i = 0; i < 100; i++) { r.go(3); expect(now(r).outC).toBeLessThan(350); } } });
});

describe("what a visitor sees", () => {
  test("every reading stays on its scale through every start and every setting", () => {
    const wrong = new Set<string>();
    for (const { id } of simulation.starts) for (const s of simulation.settings) for (const o of s.options) { const r = begin(id); for (let i = 0; i < 200; i++) { if (i === 60) r.set({ [s.id]: o.id }); r.go(2); const at = now(r); for (const x of simulation.readings) if (!(at[x.id]! >= x.from - 1e-9 && at[x.id]! <= x.to + 1e-9)) wrong.add(`${id}, ${s.id} ${o.id}: ${x.id} ${at[x.id]}`); } }
    expect([...wrong]).toEqual([]);
  }, 60_000);
  test("few enough settings and readings", () => { expect(simulation.settings.length).toBeLessThanOrEqual(3); expect(simulation.readings.filter((x) => !x.unseen).length).toBeLessThanOrEqual(7); });
  test("the first start, in its first half minute at its own speed: the heater goes cold, the generators notice nothing for more than 20 seconds, then it is there", () => {
    expect(simulation.starts[0]!.id).toBe("full"); const r = begin(), fast = simulation.speeds![0]!; r.go(BEFORE); within(now(r).outC, 340, 1); let quiet = 0; while (now(r).thereC! > 339 && quiet < 100) { r.go(.5); quiet += .5; } expect(quiet).toBeGreaterThan(20); expect(now(r).outC).toBeLessThan(327);
    r.go(30 * fast - BEFORE - quiet); expect(now(r).thereC).toBeLessThan(327); for (const words of ["it stays shut", "below 335 °C", "full of hot water", "the cold water is at the steam generators"]) expect(told(r)).toContain(words);
  });
  test("colours run from the heater along the pipe, piece after piece", () => { const r = begin(); r.go(BEFORE + 25); const x = now(r); for (let i = 1; i < 10; i++) expect(x[`pipe${i}`]!).toBeLessThanOrEqual(x[`pipe${i + 1}`]! + .5); expect(x.pipe1).toBeLessThan(x.pipe10! - 5); });
  test("the steam given back brings the heat back, and the pipe holds that up as well", () => { const r = begin("half"); r.go(BEFORE + 200); expect(now(r).thereC).toBeLessThan(300); r.set({ valve: "works" }); r.go(20); expect(now(r).outC).toBeGreaterThan(now(r).thereC!); r.go(400); within(now(r).thereC, 340, 1.5); });
  test("whoever sets something first is not overruled by the start", () => { const r = begin(); r.go(1); r.set({ load: "half" }); r.go(100); expect(r.settings).toEqual({ load: "half", valve: "works" }); });
  test("the picture of the steam valve moves as far as the model has it", () => { const j = (Bun.TOML.parse(readFileSync(`${import.meta.dir}/../../assets/live-steam-feedwater-heater/spec/rig.toml`, "utf8"))); expect(JSON.stringify(j)).toContain("J_steam_valve"); expect(v.lift).toBe(45); expect(simulation.readings.find((x) => x.id === "stem")!.to).toBe(v.lift); });
});

test("many short calls end where one long one does", () => { const r = begin(); for (let i = 0; i < 3600; i++) r.go(1 / 60); const a = now(r), b = begin(); b.go(60); for (const k of ["outC", "thereC", "shellC"]) within(a[k], now(b)[k]!, .5); });

describe("values that cannot be", () => {
  const why = (change: Record<string, unknown>) => { try { begin("full", { ...ours, ...change } as Values); return "ran"; } catch (e) { return (e as Error).message; } };
  test.each([
    ["a flow that nobody states", { feed: undefined }, "is not stated"], ["water hotter than its steam", { hot: 630 }, "hotter than the steam"], ["nothing to heat", { inFull: 620, hot: 613 }, "nothing to heat"], ["a table with a point too few", { t: v.t.slice(1) }, "points"], ["a change with a time too few", { upHalf: v.upHalf.slice(1) }, "for each time"], ["an alarm above the other", { urgent: 610 }, "below cold-notice"],
  ] as [string, Record<string, unknown>, string][])("%s", (_, change, says) => { expect(why(change)).toContain(says); });
});
