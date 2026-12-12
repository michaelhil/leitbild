// The physics of one pump, held against what was measured in a plant, against its own energy account, and against values that cannot be.
import { describe, expect, test } from "bun:test";
import { card, facts } from "../../generator/component-cards.ts";
import { simulationValues } from "../../generator/simulations.ts";
import { COMMON, read } from "../../shared/components/src/index.ts";
import type { Values } from "../../shared/simulation.ts";
import { given, moment, settled, simulation, step, type Inputs, type State } from "./model.ts";

const lib = read([import.meta.dir + "/..", COMMON]), pump = card(lib, "reactor-coolant-pump", ""), own = facts(lib, lib.comps.get("coolant-pump")!);
const ours = simulationValues(simulation, pump, own, lib.words), RPM = Math.PI / 30;
const ON: Inputs = { volts: 1, lift: false, cooled: true, injected: true, outside: 0 }, OFF = { ...ON, volts: 0 };
/** The pump of the plant that was measured: 88,500 US gallons a minute, 277 feet, six poles on 60 Hz (a training manual of the US
 *  regulator, tables 3.2-8 and 3.2-9); its inertia of 82,000 lb·ft² is seen in a search extract only. */
const theirs: Values = { ...ours, flow: 4187.6, rise: 621e3, speed: 1189, efficiency: 0.8, inertia: 3455, frequency: 60, pairs: 3, power: 4.39e6 };
/** Share of full flow after a trip, read by eye (±0.01) from a startup test report of 1976, figures 3.5 (all four pumps) and 3.4 (one of
 *  four), https://www.nrc.gov/docs/ML1002/ML100271789.pdf. The first figure is scaled from 1.05. */
const ALL = [[0, 1.05], [1, 1.01], [2, 0.95], [3, 0.875], [4, 0.825], [5, 0.76], [6, 0.725], [7, 0.685], [8, 0.643], [9, 0.61], [10, 0.58], [11, 0.555], [12, 0.533], [14, 0.493], [16, 0.45], [18, 0.425], [20, 0.388], [22, 0.362], [24, 0.335]].map(([t, f]) => [t!, f! / 1.05] as const);
const ONE = [[0, 1], [1, 0.986], [2, 0.971], [5, 0.924], [10, 0.862], [15, 0.829], [17, 0.814]] as const;
/** The states every second. */
const run = (values: Values, s: State, u: Inputs, seconds: number, dt = 0.05) => { const v = given(values), out = [s]; for (let t = 0; t < seconds; t++) { for (let i = 0; i < Math.round(1 / dt); i++) s = step(s, u, v, dt); out.push(s); } return out; };
const rms = (xs: readonly number[]) => Math.sqrt(xs.reduce((a, x) => a + x * x, 0) / xs.length);

describe("against the plant that was measured", () => {
  test("all four pumps tripped: that plant's pump follows its flow, with nothing fitted; ours was chosen to", () => {
    const off = (values: Values) => { const r = run(values, settled(given(values), true), OFF, 24); return rms(ALL.map(([t, f]) => r[t]!.flow / r[0]!.flow - f)); };
    expect(off(theirs)).toBeLessThan(0.016); expect(off(ours)).toBeLessThan(0.016);
  });
  test("one of four tripped: the plant's flow follows, the water runs backwards through the pump, and the rotor stands still", () => {
    // four copies of the same step share one vessel, which takes a thirtieth of what one loop takes, for each square of the flow
    const full = given(theirs).rise, vessel = 350 / 650 / 16, v = { ...given(theirs) }; let s = [0, 1, 2, 3].map(() => settled(v, true)); const sums: number[] = [], sum = () => s.reduce((a, x) => a + x.flow, 0);
    for (let i = 0; i <= 120 * 20; i++) { if (i % 20 === 0) sums.push(sum()); const q = sum() / v.flow; s = s.map((x, k) => step(x, { ...(k ? ON : OFF), outside: full * (16 * vessel * (x.flow / v.flow) * Math.abs(x.flow / v.flow) - vessel * q * Math.abs(q)) }, v)); }
    expect(rms(ONE.map(([t, f]) => sums[t]! / sums[0]! - f))).toBeLessThan(0.01);
    expect(sums[120]! / sums[0]!).toBeWithin(0.71, 0.75); // the same plant states 0.73 with three of four
    expect(s[0]!.speed).toBe(0); expect(s[0]!.flow).toBeLessThan(-500);
  });
});

describe("our pump", () => {
  const v = given(ours), hot = settled(v, true), cold = settled(v, false);
  test("runs at its rated point, and stays there", () => {
    expect(Math.abs(hot.flow / v.flow - 1)).toBeLessThan(0.005); expect(Math.abs(hot.speed / RPM / v.speed - 1)).toBeLessThan(0.005);
    const later = run(ours, hot, ON, 600).at(-1)!; expect(later.speed).toBeCloseTo(hot.speed, 6); expect(later.oil).toBeCloseTo(hot.oil, 2); expect(later.winding).toBeCloseTo(hot.winding, 2);
  });
  test("starts in the time the library states, slower on a weak supply, and not at all on a very weak one", () => {
    const time = (volts: number) => run(ours, cold, { ...ON, volts, lift: true }, 120).findIndex((s) => s.speed / RPM > 0.95 * 1500);
    expect(time(1)).toBeWithin(11, 15); expect(time(0.8)).toBeWithin(20, 29); expect(time(0.5)).toBe(-1);
  });
  test("accounts for its energy: what goes in and does not come out is in the rotor, the water, the windings and the oil", () => {
    const held = (s: State) => v.inertia * s.speed ** 2 / 2 + v.inertance * s.flow ** 2 / 2 / v.density + v.windingHeat * s.winding + v.oilHeat * s.oil;
    for (const [start, u] of [[cold, { ...ON, lift: true }], [cold, ON], [hot, OFF], [hot, { ...ON, cooled: false }], [hot, { ...OFF, outside: -3e5 }]] as const) {
      let s = start, net = 0, through = 0; const dt = 0.01;
      for (let i = 0; i < 4000; i++) { const a = moment(s, u, v), next = step(s, u, v, dt), b = moment(next, u, v); net += (a.in - a.out + b.in - b.out) / 2 * dt; through += Math.abs(a.in + b.in) / 2 * dt + Math.abs(a.out + b.out) / 2 * dt; s = next; }
      expect(Math.abs(held(s) - held(start) - net) / through).toBeLessThan(2e-4);
    }
  });
  test("loses energy in the pump at every angle between speed and flow", () => {
    for (let d = -90; d <= 90; d += 2.5) { const a = Math.cos(d * Math.PI / 180), q = Math.sin(d * Math.PI / 180), m = moment({ ...hot, speed: a * v.speed * RPM, flow: q * v.flow }, OFF, v); expect(m.load * a * v.speed * RPM - m.rise * q * v.flow / v.density).toBeGreaterThan(0); }
  });
  test("gives the same with steps five times shorter", () => {
    for (const [s, u] of [[cold, { ...ON, lift: true }], [hot, OFF], [hot, { ...OFF, cooled: false, injected: false }]] as const) {
      const a = run(ours, s, u, 300).filter((_, i) => i % 10 === 0), b = run(ours, s, u, 300, 0.01).filter((_, i) => i % 10 === 0);
      for (const [i, x] of a.entries()) { expect(Math.abs(x.speed - b[i]!.speed) / RPM).toBeLessThan(0.5); expect(Math.abs(x.flow - b[i]!.flow)).toBeLessThan(2); for (const k of [0, 1]) expect(Math.abs(x.seals[k]!.at(-1)! - b[i]!.seals[k]!.at(-1)!)).toBeLessThan(500); }
    }
  });
});

describe("what a person sees", () => {
  const begin = (start: string) => simulation.begin(ours, start);
  const until = (r: ReturnType<typeof begin>, yes: () => boolean, most = 7200) => { while (!yes() && r.time < most) r.go(1); return r.time; };
  test("without cooling water the bearing reaches its alarm and then its stop, in a quarter of an hour or so", () => {
    const r = begin("running"); r.set({ water: "injected" });
    expect(until(r, () => r.says().some((x) => /alarm/.test(x)))).toBeWithin(600, 1200); expect(until(r, () => r.says().some((x) => /Stop the pump/.test(x)))).toBeWithin(900, 1800);
    expect(r.read().seal).toEqual([expect.closeTo(328, 0), expect.closeTo(328, 0)]);
  });
  test("without any seal cooling there are two minutes, and the seal heats up in one to thirteen", () => {
    const r = begin("running"); r.set({ water: "none" }); expect(r.says()[0]).toContain("2 min left"); r.go(30); expect(r.says()[0]).toContain("1 min 30 s left"); r.set({ motor: "off" }); expect(r.says().join()).not.toContain("left");
    const band = () => r.read().seal as readonly [number, number];
    expect(until(r, () => band()[1] > 355)).toBeWithin(30, 120); expect(until(r, () => band()[0] > 355)).toBeWithin(300, 780);
    r.go(600); r.set({ water: "both" }); expect(r.says().join()).toContain("shock");
  });
  test("a dead supply opens the breaker, and nobody closes it by itself", () => {
    const r = begin("running"); r.set({ supply: "none" }); expect(r.settings.motor).toBe("off"); r.set({ motor: "on" }); expect(r.settings.motor).toBe("off"); r.set({ supply: "normal" }); expect(r.settings.motor).toBe("off"); r.go(60); expect(r.read().speed).toBeLessThan(400);
  });
  test("many short calls add up to one long one, whatever a screen draws in a second", () => {
    const long = begin("running"); long.set({ motor: "off" }); long.go(10);
    for (const each of [1 / 120, 1 / 60, 0.033, 0.1]) { const r = begin("running"); r.set({ motor: "off" }); for (let t = 0; t < 10 - 1e-9; t += each) r.go(Math.min(each, 10 - t)); expect(r.time).toBeCloseTo(10, 1); expect(r.read().speed as number).toBeCloseTo(long.read().speed as number, -1); }
  });
  test("every reading is read, every setting can be set, and what they name is there", () => {
    for (const s of simulation.starts) for (const [set, o] of simulation.settings.flatMap((x) => x.options.map((o) => [x.id, o.id] as const))) {
      const r = begin(s.id); expect(Object.keys(r.settings)).toContain(set); r.set({ [set]: o }); expect(r.settings[set]).toBe(o);
      for (let i = 0; i < 20; i++) { r.go(30); for (const x of simulation.readings) for (const y of [r.read()[x.id]!].flat() as number[]) expect(Number.isFinite(y)).toBeTrue();
    } }
    for (const x of simulation.readings) for (const m of x.marks ?? []) expect(ours[m.need] as number).toBeWithin(x.from, x.to);
    for (const p of [...simulation.turns!.parts, ...simulation.readings.map((x) => x.part!)]) expect(pump.parts.map((x) => x.id)).toContain(p);
    { { }
    }
  });
});

describe("values that cannot be", () => {
  const why = (change: Record<string, unknown>) => { try { simulation.begin({ ...ours, ...change } as Values, "running"); return "ran"; } catch (e) { return (e as Error).message; } };
  test.each([
    ["missing", { inertia: undefined, hot: undefined }, /rated-temperature \(K\) is not stated\n.*rotor-inertia \(kg.m2\) is not stated/],
    ["no number", { inertia: NaN }, /rotor-inertia: NaN/], ["typed in percent", { efficiency: 84 }, /efficiency: 84 1 is impossible/], ["one number for a list", { head: 1 }, /characteristic-head: a list of numbers/],
    ["a curve that is too short", { torque: [0, 1] }, /characteristic-torque has 2 points/], ["a curve that turns back", { slips: [0, 0.01, 0.02, 0.05, 0.1, 0.2, 0.6, 0.4, 0.8, 1] }, /slip-curve does not rise/],
    ["faster than the motor's field", { speed: 1500 }, /not below the 1500 rpm/], ["a motor too weak", { power: 2e6 }, /2.0 MW cannot drive/], ["too quick", { inertia: 110 }, /too quick for steps/],
  ] as [string, Record<string, unknown>, RegExp][])("%s", (_, change, says) => { expect(why(change)).toMatch(says); });
  test("the build refuses them with the component's name, all at once", () => {
    const broken = structuredClone(pump), f = (n: string) => broken.facts.find((x) => x.name === n)!; delete f("rotor-inertia").value; f("rated-speed").unit = "m"; f("efficiency").fault = "out of limits";
    expect(() => simulationValues(simulation, broken, own, lib.words)).toThrow(/reactor-coolant-pump: .*rated-speed: "m" is a length.*efficiency: out of limits.*rotor-inertia is not stated/s);
  });
});
