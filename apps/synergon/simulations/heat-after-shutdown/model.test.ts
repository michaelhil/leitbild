// The run of the reactor vessel: its heat against a regulator's table, its water against tests with heated rods and a published calculation, and what a visitor sees.
import { expect, test } from "bun:test";
import { existsSync, readFileSync } from "node:fs";
import { COMMON, read } from "@shared/components";
import { card, facts } from "../../generator/component-cards.ts";
import { simulationValues } from "../../generator/simulations.ts";
import type { Run, Settings } from "../../shared/simulation.ts";
import { along, boiling, decay, given, simulation, spell, swollen } from "./model.ts";

const lib = read([import.meta.dir + "/..", COMMON]);
const ours = simulationValues(simulation, card(lib, "reactor-pressure-vessel", ""), facts(lib, lib.comps.get("heat-after-shutdown")!), lib.words), v = given(ours);
type Read = Record<string, number>;
const begin = (start: string, set: Settings = {}, more: Partial<typeof ours> = {}) => { const run = simulation.begin({ ...ours, ...more } as typeof ours, start); run.set(set); return run; };
const at = (run: Run, seconds: number) => { run.go(seconds - run.time); return run.read() as Read; }, told = (run: Run, text: RegExp) => run.notes().find((n) => text.test(n.text));

// Shares of full power after so many seconds, from the table of the regulator's paper: a standard for endless operation, and a computer code for fuel after three cycles.
const PUBLISHED: [number, number, number][] = [[10, .05141, .0438], [60, .03796, .0331], [100, .0344, .0303], [200, .03009, .0264], [600, .02431, .0214], [1000, .02162, .019], [2000, .0179, .0157], [4000, .01449, .0127], [6000, .01285, .0113], [10000, .01115, .00988]];
test("the heat that stays lies between the code for used fuel and the standard for endless operation, as the page says", () => {
  for (const [t, standard, code] of PUBLISHED) {
    const us = decay(v, t); expect(us / standard).toBeGreaterThan(.855); expect(us / standard).toBeLessThan(.95);
    expect(Math.abs(us / code - 1)).toBeLessThan(t < 60 ? .11 : .05);
  }
});

// Tests with 336 heated rods, 4.17 m long, 0.0318 m² of water between them: pressure, kPa; heat, MW; stated height of the water without bubbles when the froth reaches the top, m.
const BUNDLE: [number, number, number][] = [[5371, .603, 2.9], [5344, .252, 3.51], [5488, .905, 2.59], [5509, 1.258, 2.29], [2717, .267, 3.51], [2724, .615, 2.9], [2717, .914, 2.59], [2724, 1.264, 2.13], [2724, .614, 2.9], [662, .252, 3.2], [662, .599, 2.44], [662, .857, 2.13], [669, 1.247, 1.98],
  [345, .596, 2.13], [345, .25, 2.9], [345, .894, 1.68], [345, 1.244, 1.37], [104, .254, 2.59], [109, .6, 1.83], [111, .9, 1.52], [115, 1.249, 1.37], [105, .253, 2.59]];
const LONG = 4.17, BETWEEN = .0318, pieces = 24, upTo = (z: number) => along(v.peak).reduce((s, q, i) => s + q / pieces * Math.max(0, Math.min(1, z / LONG * pieces - i)), 0);
/** The height of the water without bubbles at which its froth just reaches `high`. */
const still = (kPa: number, mw: number, high: number) => {
  const w = boiling(v, Math.max(.101, kPa / 1000)), rises = mw * 1000 / (w.hs - w.hw) / w.steam / BETWEEN; let lo = 0, hi = LONG;
  for (let k = 0; k < 30; k++) { const m = (lo + hi) / 2; if (swollen(m, LONG, (z) => rises * upTo(z), w.bubbles) > high) hi = m; else lo = m; } return lo;
};
test("bubbles lift the water as in 22 tests with heated rods, from 0.1 to 5.5 MPa: always 0.2 to 0.7 m less water", () => {
  const off = BUNDLE.map(([kPa, mw, seen]) => still(kPa, mw, LONG) - seen), mean = off.reduce((a, b) => a + b, 0) / off.length;
  for (const x of off) { expect(x).toBeLessThan(-.2); expect(x).toBeGreaterThan(-.7); }
  expect(mean).toBeGreaterThan(-.45); expect(mean).toBeLessThan(-.35);
  expect(Math.sqrt(off.reduce((s, x) => s + (x - mean) ** 2, 0) / off.length)).toBeLessThan(.12);   // what is left is one step for all of them, at every pressure
});

test("the plant of the published calculation: 3,250 MW, two and a half hours after the shutdown", () => {
  const run = begin("later", {}, { power: 3250, pressure: 16.4, later: 9157 }); let dry = 0, hot = 0, burns = 0;
  for (let i = 0; !burns && i < 800; i++) { run.go(5); const r = run.read() as Read; if (!dry && r.level! < 0) dry = run.time; if (!hot && r.fuel! > 1000) hot = run.time; if (r.fuel! > 1273) burns = run.time; }
  // 1,521 s there, from the first hot steam to the first burning metal; no water drains in here, so it goes faster, but not many times faster
  expect(burns - dry).toBeGreaterThan(1521 / 2); expect(burns - dry).toBeLessThan(1521); expect(hot - dry).toBeGreaterThan(1521 / 3);
});

test("the first start shows it within half a minute of watching: the level falls into the fuel, the dry fuel turns red, and much water saves it", () => {
  const first = simulation.starts[0]!.id, watched = (seconds: number) => seconds * simulation.speeds![0]!, red = simulation.warmth!, share = (k: number) => (k - red.from) / (red.to - red.from);
  const run = begin(first), at0 = run.read() as Read; expect(first).toBe("later"); expect(at0.level).toBeCloseTo(ours.over as number, 2); expect(share(at0.top!)).toBeLessThan(.25);
  run.go(.5); expect(Math.abs((run.read() as Read).level! - at0.level!)).toBeLessThan(.02);   // it begins as it was already boiling, without a jump
  const five = at(run, watched(5)); expect(told(run, /top of the fuel stands dry/)).toBeTruthy(); expect(five.level).toBeLessThan(-.5);
  const half = at(run, watched(30)); expect(half.level).toBeLessThan(-v.long / 2); expect(share(half.top!)).toBeGreaterThan(.95); expect(half.fuel).toBeLessThan(v.limit);
  run.set({ water: "40" }); const saved = at(run, watched(70)); expect(saved.level).toBeGreaterThan(.4); expect(share(saved.top!)).toBeLessThan(.25); expect(told(run, /The run ends/)).toBeUndefined();
});

test("a shutdown shows it within a minute: the rods are in, and the heat is not gone", () => {
  const run = begin("shutdown");
  expect((run.read() as Read).heat).toBeCloseTo(v.power, 0);
  const five = at(run, 6); expect(five.rods).toBeCloseTo(v.travel, 2); expect(told(run, /All rods are in/)!.t).toBeLessThan(6); expect(five.heat! / v.power).toBeLessThan(.25);
  const minute = at(run, 60); expect(minute.heat).toBeGreaterThan(130); expect(minute.heat).toBeLessThan(170); expect(minute.decay! / minute.heat!).toBeGreaterThan(.7);
  expect(told(run, /A minute after/)!.t).toBeLessThan(60);
  // the chain reaction ends for good, and what is left is the heat that stays
  const hour = at(run, 3602); expect(hour.heat! - hour.decay!).toBeLessThan(.01); expect(hour.heat! / v.power).toBeCloseTo(.013, 3); expect(hour.level).toBe(v.brim);
});

test("the late neutrons die away as a chain reaction does: at last one third in 80 seconds", () => {
  const run = begin("shutdown"), chain = (t: number) => { const r = at(run, t); return r.heat! - r.decay!; }, x = chain(500), y = chain(580.6);
  expect(y / x).toBeGreaterThan(.33); expect(y / x).toBeLessThan(.4);
});

test("the water leaves full power 35 K hotter than it comes", () => {
  const r = begin("power").read() as Read; expect(r.outlet! - r.inlet!).toBeGreaterThan(33); expect(r.outlet! - r.inlet!).toBeLessThan(39); expect(r.fuel).toBeGreaterThan(r.outlet!); expect(r.fuel).toBeLessThan(620);
});

test("in a full power start nothing happens until the rods are let go, and they do not come out again", () => {
  const run = begin("power"); expect(at(run, 100).heat).toBeCloseTo(v.power, 0); run.set({ rods: "in" }); const r = at(run, 106); expect(r.rods).toBeCloseTo(v.travel, 2); expect(r.heat! / v.power).toBeLessThan(.25);
  expect(run.cannot!("rods", "out")).toBeTruthy(); run.set({ rods: "out" }); expect(run.settings.rods).toBe("in"); expect(run.cannot!("water", "20")).toBeTruthy(); run.set({ water: "20" }); expect(run.settings.water).toBe("0");
});

test("no water sent in: the level sinks, covered fuel stays at the water's temperature, dry fuel does not", () => {
  const run = begin("later"); let before = Infinity;
  while (run.time < 30) { run.go(5); const r = run.read() as Read; expect(r.fuel! - r.outlet!).toBeLessThan(3); expect(r.level).toBeLessThanOrEqual(before); before = r.level!; }
  at(run, 90); expect(told(run, /top of the fuel stands dry/)!.t).toBeGreaterThan(20); expect(told(run, /top of the fuel stands dry/)!.t).toBeLessThan(60);
  const r = at(run, 400); expect(r.top).toBeGreaterThan(750); expect(r.low! - r.outlet!).toBeLessThan(3);
  run.go(3000); expect(run.time).toBeLessThan(1700); expect(told(run, /The run ends here/)).toBeTruthy(); const end = run.time; run.go(100); expect(run.time).toBe(end);
});

test("sending in as much as boils away keeps the fuel covered; half of it does not; and a day later much less is enough", () => {
  const lowest = (start: string, water: string, seconds: number) => { const run = begin(start, { water }); let low = 9; for (let t = 0; t < seconds; t += 20) { run.go(20); low = Math.min(low, (run.read() as Read).level!); } return low; };   // the clock of a run that has ended stands still
  expect(lowest("later", "40", 7200)).toBeGreaterThan(-.7); { const run = begin("later", { water: "20" }); expect(at(run, 900).level).toBeGreaterThan(1); expect((run.read() as Read).fuel! - (run.read() as Read).outlet!).toBeLessThan(3); } expect(lowest("later", "10", 7200)).toBeLessThan(-.5); expect(lowest("next-day", "5", 14400)).toBeGreaterThan(0); expect(lowest("next-day", "0", 14400)).toBeLessThan(-1);
  // water that comes back in time covers and cools the fuel again
  const run = begin("later"); at(run, 480); expect((run.read() as Read).fuel).toBeGreaterThan(800); run.set({ water: "40" }); const r = at(run, 3000); expect(r.fuel! - r.outlet!).toBeLessThan(3); expect(told(run, /stands dry/)!.over).toBeGreaterThan(480);
});

test("nothing is lost: the heat of the first minutes is in the steam that left", () => {
  const run = begin("later", {}, { over: v.nozzles }), w = boiling(v, v.pressure); let steam = 0, heat = 0;
  for (let i = 0; i < 2000; i++) { run.go(.1); const r = run.read() as Read; steam += r.boil! * .1; heat += r.heat! * .1; }
  expect(steam * (w.hs - w.hw) / 1000 / heat).toBeGreaterThan(.98); expect(steam * (w.hs - w.hw) / 1000 / heat).toBeLessThan(1.01);
});

test("many short calls and one long one tell the same story", () => {
  for (const { id } of simulation.starts) { const a = begin(id, { water: "5" }), b = begin(id, { water: "5" }); for (let i = 0; i < 700; i++) a.go(.7); b.go(490); expect(a.time).toBeCloseTo(b.time, 5); for (const [k, x] of Object.entries(a.read())) expect(x as number).toBeCloseTo((b.read() as Read)[k]!, 4); expect(a.notes()).toEqual(b.notes()); }
});

test("every start with every setting stays finite and on the scale of each reading, in the unit the page writes", () => {
  const rows = new Map(simulation.readings.map((r) => [r.id, r]));
  for (const { id } of simulation.starts) for (const { id: water } of simulation.settings.find((s) => s.id === "water")!.options!) {
    const run = begin(id, { water }); for (let i = 0; i < 60; i++) { run.go(120); for (const [k, x] of Object.entries(run.read())) { expect(Number.isFinite(x as number)).toBe(true); const row = rows.get(k)!; expect(row).toBeTruthy(); { expect(x as number).toBeGreaterThanOrEqual(row.from! - 1e-9); expect(x as number).toBeLessThanOrEqual(row.to! + 1e-9); } } }
  }
});

test("every mark lies on the scale it is drawn on", () => { for (const r of simulation.readings) for (const m of r.marks ?? []) { const x = (ours as Record<string, number>)[m.need]!; expect(x).toBeGreaterThan(r.from!); expect(x).toBeLessThan(r.to!); } });

test("at most three settings and seven curves", () => { expect(simulation.settings.length).toBeLessThanOrEqual(3); expect(simulation.readings.filter((r) => !r.unseen).length).toBeLessThanOrEqual(7); });

test("impossible values are refused by name", () => {
  const no = (more: object, text: RegExp) => expect(() => given({ ...ours, ...more } as typeof ours)).toThrow(text);
  no({ power: 0 }, /thermal-power/); no({ pressure: 5 }, /would boil in service/); no({ yields: [.5, .1, .1, .1, .1, .05] }, /delayed-yields/); no({ froth: [1, 1] }, /froth/); no({ cooled: 372.9 }, /cooled/); no({ shares: [.01, .02] }, /decay-times|decay-shares/); no({ limit: 600 }, /cladding-limit|cladding/);
});

test("time is said as a person says it", () => { expect(spell(42)).toBe("42 seconds"); expect(spell(1200)).toBe("20 minutes"); expect(spell(8640)).toBe("2.4 hours"); });

const params = import.meta.dir + "/../../assets/reactor-pressure-vessel/params/";
test.skipIf(!existsSync(params + "water.toml"))("the joints reach as far as the readings go", () => {
  const water = Bun.TOML.parse(readFileSync(params + "water.toml", "utf8")) as { water: Record<string, { value: number }>; beads: Record<string, { value: number }> }, row = (id: string) => simulation.readings.find((r) => r.id === id)!;
  expect(row("level").from).toBe(-water.water.low!.value); expect(row("level").to).toBe(water.water.full!.value); expect(row("beads").to).toBe(water.beads.apart!.value); expect(row("rods").to).toBeGreaterThanOrEqual(v.travel - .01);
});
