// The run of the containment: its steam against the steam tables, its tank against the published three days, its heat against its own account.
import { expect, test } from "bun:test";
import { COMMON, read } from "@shared/components";
import { card, facts } from "../../generator/component-cards.ts";
import { simulationValues } from "../../generator/simulations.ts";
import type { Settings } from "../../shared/simulation.ts";
import { boils, broken, decay, given, inside, latent, outside, simulation, steamIn, water } from "./model.ts";

const lib = read([import.meta.dir + "/..", COMMON]), table = Object.fromEntries(facts(lib, lib.comps.get("water-and-steam")!).map((f) => [f.name, f.value as number[]]));
const ours = simulationValues(simulation, card(lib, "containment-building", ""), facts(lib, lib.comps.get("cooled-by-air")!), lib.words), v = given(ours), HOUR = 3600;
type Now = Record<string, number>;
const begin = (set: Settings = {}, start = "break", more: Partial<typeof ours> = {}) => { const run = simulation.begin({ ...ours, ...more } as typeof ours, start); run.set(set); return run; };
const at = (run: ReturnType<typeof begin>, hours: number) => { run.go(hours * HOUR - run.time); return run.read() as Now; };

test("steam is as the steam tables have it from 0.1 to 0.5 MPa", () => {
  for (const [i, t] of table["boiling-temperature"]!.entries()) if (table["boiling-pressure"]![i]! <= .5) {
    expect(boils(t) / 1e6 / table["boiling-pressure"]![i]!).toBeCloseTo(1, 2);
    expect(Math.abs(latent(t) / 1000 / (table["steam-heat"]![i]! - table["boiling-water-heat"]![i]!) - 1)).toBeLessThan(.02);
    expect(Math.abs(steamIn(t) / table["steam-density"]![i]! - 1)).toBeLessThan(.06);   // an ideal gas is a little too thin
  }
});
test("the decay heat goes through the points of its table and falls on beyond them", () => {
  for (const [i, s] of v.at.entries()) expect(decay(v, s)).toBeCloseTo(v.share[i]!, 6);
  const day = decay(v, 24 * HOUR), three = decay(v, 72 * HOUR); expect(day).toBeLessThan(v.share.at(-1)!); expect(three / day).toBeGreaterThan(.65); expect(three / day).toBeLessThan(.85);
});
test("right after the break the pressure is below what the vessel is designed for, and about a third of the coolant is steam", () => {
  const t = broken(v), part = steamIn(t) * v.room / v.coolant; expect(inside(v, t) / 1e5).toBeLessThan(v.design); expect(inside(v, t) / 1e5).toBeGreaterThan(.5 * v.design); expect(part).toBeGreaterThan(.3); expect(part).toBeLessThan(.42);
});
test("the roof tank lasts the published three days, and by then the building has calmed down", () => {
  const run = begin(), day = at(run, 24), rest = at(run, 66); expect(day.pressure!).toBeLessThan(v.design / 2); expect(rest.left!).toBeGreaterThan(0);
  at(run, 80); const dry = run.notes().find((n) => /tank is empty/.test(n.text))!; expect(Math.abs(dry.t / HOUR - 72)).toBeLessThan(4);
  expect(run.notes().some((n) => n.grave === 2 && n.t < dry.t)).toBe(false);
});
test("without water the pressure passes the limit within hours; with the tank topped up it never does; covered inlets leave it higher", () => {
  const dry = begin({ water: "none" }), kept = begin({ water: "more" }), stuffy = begin({ inlets: "covered" }), plain = begin();
  expect(at(dry, 5).pressure!).toBeGreaterThan(v.design); expect(at(kept, 120).pressure!).toBeLessThan(1); expect(at(stuffy, 48).pressure!).toBeGreaterThan(at(plain, 48).pressure! + .3);
});
test("the draught closes its account: air is pushed by its lightness, and carries off no more water than runs down", () => {
  for (const [flow, wet] of [water(v, v.tank), water(v, .2 * v.tank), [0, 0]] as [number, number][]) for (const wall of [330, 360, 390]) {
    const o = outside(v, wall, flow, wet, 1), again = outside(v, wall, flow, wet, 1); expect(o).toEqual(again); expect(o.steam).toBeLessThanOrEqual(flow); expect(o.speed).toBeGreaterThan(.5); expect(o.speed).toBeLessThan(6);
    expect(outside(v, wall, flow, wet, .1).speed).toBeLessThan(o.speed / 2); expect(outside(v, wall + 10, flow, wet, 1).heat).toBeGreaterThan(o.heat);
  }
});
test("once it is calm, the heat taken away and what the concrete still soaks up are the heat made", () => {
  const run = begin(), a = at(run, 40), t = a.warm!, soaked = v.concrete * v.soaks * (t - v.before) / Math.sqrt(Math.PI * 40 * HOUR) / 1e6; expect(Math.abs(a.taken! + soaked - a.made!) / a.made!).toBeLessThan(.05);
});
test("short calls add up to one long one, and the third day begins where the first run would be", () => {
  const long = begin(), short = begin(); long.go(2 * HOUR); for (let i = 0; i < 2 * HOUR / 1.6; i++) short.go(1.6); expect(short.read().pressure).toBeCloseTo(long.read().pressure as number, 3);
  const later = begin({}, "later").read() as Now, there = at(begin(), 60); expect(later.left).toBeCloseTo(there.left!, 3); expect(later.pressure).toBeCloseTo(there.pressure!, 6);
});
test("the mark on the pressure curve is in the curve's own unit", () => { const r = simulation.readings.find((x) => x.id === "pressure")!; expect(simulation.needs[r.marks![0]!.need]!.unit).toBe(r.unit); });
test("an impossible value stops it", () => { expect(() => begin({}, "break", { gap: 30 })).toThrow("gap"); expect(() => begin({}, "break", { flows: [1, 2] })).toThrow("flows"); });
