// The run of LFR-01's reactor building: its air against what the plant simulation calculates, its lead against its own account of heat, and how the days go.
import { expect, test } from "bun:test";
import { COMMON, read } from "@shared/components";
import { card, facts } from "../../generator/component-cards.ts";
import { simulationValues } from "../../generator/simulations.ts";
import type { Settings } from "../../shared/simulation.ts";
import { air, decay, given, simulation, storeOf } from "./model.ts";

const lib = read([import.meta.dir + "/..", COMMON]), ours = simulationValues(simulation, card(lib, "lead-plant-reactor-building", ""), facts(lib, lib.comps.get("air-past-the-vessel")!), lib.words), v = given(ours), HOUR = 3600, C0 = 273.15;
type Now = Record<string, number>;
const begin = (set: Settings = {}, start = "power", more: Partial<typeof ours> = {}) => { const run = simulation.begin({ ...ours, ...more } as typeof ours, start); run.set(set); return run; };
const at = (run: ReturnType<typeof begin>, hours: number) => { run.go(hours * HOUR - run.time); return run.read() as Now; };

test("the air takes what LFR-01's plant simulation lets it take", () => {
  // lead °C, share of the dampers open, air outside °C, then what that simulation gives on 25 December 2026: kW, kg/s, °C of the air that leaves
  for (const [lead, damper, outside, kw, flow, leaves] of [[420,1,15,612.3,4.867,139.9], [530,1,15,909.3,5.553,177.6], [400,0.5,15,492.4,2.908,183.1], [400,0,15,99.4,0.256,400], [380,1,-20,612.7,5.308,94.6], [500,1,35,759.8,5.002,185.9]] as number[][]) {
    const a = air(v, lead! + C0, outside! + C0, damper!); expect(Math.abs(a.heat / 1000 / kw! - 1)).toBeLessThan(.01); expect(Math.abs(a.flow / flow! - 1)).toBeLessThan(.01); expect(Math.abs(a.leaves - C0 - leaves!)).toBeLessThan(2);
  }
});
test("the decay heat goes through the points of its table and falls on beyond them", () => {
  for (const [i, s] of v.at.entries()) expect(decay(v, s)).toBeCloseTo(v.share[i]!, 6);
  expect(decay(v, 3e6)).toBeLessThan(v.share.at(-1)!);
});
test("left alone the lead is hottest after half a day, below the warning, and too cold after four to seven days", () => {
  const run = begin(); let top = 0, when = 0, cold = 0;
  for (let h = 1; h < 240; h++) { const { lead } = at(run, h); if (lead! > top) { top = lead!; when = h; } if (!cold && lead! < v.cold) cold = h; }
  expect(top - C0).toBeGreaterThan(515); expect(top).toBeLessThan(v.hot - 40); expect(when).toBeGreaterThan(6); expect(when).toBeLessThan(16); expect(cold / 24).toBeGreaterThan(4); expect(cold / 24).toBeLessThan(7);
  expect(run.notes().some((n) => /hottest at/.test(n.text))).toBe(true); expect(run.notes().some((n) => /close the dampers/.test(n.text))).toBe(true);
});
test("with the dampers shut it gets too hot; wound with care on the third day it stays between the two limits for two days", () => {
  const shut = begin({ dampers: "shut" }); expect(at(shut, 48).lead!).toBeGreaterThan(v.hot); expect(shut.notes().some((n) => n.grave === 2)).toBe(true);
  const run = begin({}, "later"); for (let h = 1; h <= 48; h++) { const { lead } = at(run, h); run.set({ dampers: lead! - C0 > 410 ? "open" : lead! - C0 < 395 ? "shut" : "half" }); expect(lead!).toBeGreaterThan(v.cold); expect(lead! - C0).toBeLessThan(480); }
});
test("the heat closes its account: what the core made and the air did not take is in the lead", () => {
  const run = begin(); let net = 0; const first = (run.read() as Now).lead!;
  for (let k = 0; k < 24 * 60; k++) { const made = v.power * decay(v, run.time); run.go(60); net += (made - (run.read() as Now).taken! * 1e6) * 60; }
  expect(Math.abs(net / storeOf(v) - ((run.read() as Now).lead! - first))).toBeLessThan(.5);
});
test("lead that freezes keeps its temperature until all of it is solid, and melts again", () => {
  const run = begin({ outside: "frost" }, "later"); let h = 0; while ((run.read() as Now).frozen === 0 && h < 400) at(run, ++h);
  expect(h).toBeLessThan(400); expect((run.read() as Now).lead).toBeCloseTo(v.freezing, 6); const more = at(run, h + 24); expect(more.frozen!).toBeGreaterThan(5); expect(more.lead).toBeCloseTo(v.freezing, 6);
  run.set({ dampers: "shut" }); at(run, h + 24 * 12); expect((run.read() as Now).frozen).toBe(0); expect((run.read() as Now).lead!).toBeGreaterThan(v.freezing);
});
test("short calls add up to one long one", () => {
  const long = begin(), short = begin(); long.go(3 * HOUR); for (let i = 0; i < 3 * HOUR / 16; i++) short.go(16); expect((short.read() as Now).lead).toBeCloseTo((long.read() as Now).lead!, 6);
});
test("marks are in the curve's own unit, and an impossible value stops it", () => {
  for (const r of simulation.readings) for (const m of r.marks ?? []) expect(simulation.needs[m.need]!.unit).toBe(r.unit);
  expect(() => begin({}, "power", { hotter: 1e5 })).toThrow("heat-hotter"); expect(() => begin({}, "power", { share: [.1] })).toThrow("decay-share");
});
