// The physics of one pump, held against what was measured in a plant, against its own energy account, and against values that cannot be.
import { describe, expect, test } from "bun:test";
import { card, facts } from "../../generator/component-cards.ts";
import { simulationValues } from "../../generator/simulations.ts";
import { COMMON, read } from "../../shared/components/src/index.ts";
import type { Values } from "../../shared/simulation.ts";
import { cooler, given, moment, settled, simulation, step, type Inputs, type State } from "./model.ts";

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
  test("starts in the times the library states for full and for 80 % voltage, and not at all on a very weak supply", () => {
    const time = (volts: number) => run(ours, cold, { ...ON, volts, lift: true }, 120).findIndex((s) => s.speed / RPM >= 0.95 * v.speed);
    expect(simulation.begin(ours, "standing").read().speed).toBe(0); const [full, weak] = pump.facts.find((x) => x.name === "start-times")!.value as [number, number]; expect(Math.abs(time(1) - full)).toBeLessThan(1.1); expect(Math.abs(time(0.8) - weak)).toBeLessThan(1.1); expect(time(0.5)).toBe(-1);
  });
  test("accounts for its energy: what goes in and does not come out is in the rotor, the water, the windings and the oil", () => {
    const held = (s: State) => v.inertia * s.speed ** 2 / 2 + v.inertance * s.flow ** 2 / 2 / v.density + v.windingHeat * s.winding + v.oilHeat * s.oil;
    for (const [start, u] of [[cold, { ...ON, lift: true }], [cold, ON], [hot, OFF], [hot, { ...ON, cooled: false }], [hot, { ...OFF, outside: -3e5 }]] as const) {
      let s = start, net = 0, through = 0; const dt = 0.01;
      for (let i = 0; i < 4000; i++) { const a = moment(s, u, v), next = step(s, u, v, dt), b = moment(next, u, v); net += (a.in - a.out + b.in - b.out) / 2 * dt; through += Math.abs(a.in + b.in) / 2 * dt + Math.abs(a.out + b.out) / 2 * dt; s = next; }
      expect(Math.abs(held(s) - held(start) - net) / through).toBeLessThan(2e-4);
    }
  });
  test("accounts for the heat of the water below the seals: what comes up, less what the thermal barrier takes, and what leaks", () => {
    for (const u of [ON, { ...ON, injected: false }, { ...ON, injected: false, cooled: false }]) {
      let s = hot, net = 0, through = 0; const of = (x: State) => x.seals[3]!.reduce((a, h) => a + h * v.masses[3]! / 8, 0);
      for (let i = 0; i < 4000; i++) { const a = moment(s, u, v).seals[3]!, next = step(s, u, v), b = moment(next, u, v).seals[3]!; net += (a.in - a.out + b.in - b.out) / 2 * 0.05; through += (a.in + b.in) / 2 * 0.05; s = next; }
      expect(Math.abs(of(s) - of(hot) - net) / through).toBeLessThan(1e-4);
    }
  });
  test("loses energy in the pump at every angle between speed and flow", () => {
    for (let d = -90; d <= 90; d += 2.5) { const a = Math.cos(d * Math.PI / 180), q = Math.sin(d * Math.PI / 180), m = moment({ ...hot, speed: a * v.speed * RPM, flow: q * v.flow }, OFF, v); expect(m.load * a * v.speed * RPM - m.rise * q * v.flow / v.density).toBeGreaterThan(0); }
  });
  test("gives the same with steps five times shorter", () => {
    for (const [s, u] of [[cold, { ...ON, lift: true }], [hot, OFF], [hot, { ...OFF, cooled: false, injected: false }]] as const) {
      const a = run(ours, s, u, 300).filter((_, i) => i % 10 === 0), b = run(ours, s, u, 300, 0.01).filter((_, i) => i % 10 === 0);
      for (const [i, x] of a.entries()) { expect(Math.abs(x.speed - b[i]!.speed) / RPM).toBeLessThan(0.5); expect(Math.abs(x.flow - b[i]!.flow)).toBeLessThan(2); for (const k of [0, 6, 11]) expect(Math.abs(x.seals[k]!.at(-1)! - b[i]!.seals[k]!.at(-1)!)).toBeLessThan(500); }
    }
  });
});

describe("what a person reads", () => {
  const begin = (start: string) => simulation.begin(ours, start), C = (k: unknown) => (k as number) - 273.15, top = (x: unknown) => C((x as number[])[1]), low = (x: unknown) => C((x as number[])[0]);
  const settle = (change: Record<string, string>, seconds = 5400) => { const r = begin("running"); r.set(change); r.go(seconds); return r.read(); };
  const until = (r: ReturnType<typeof begin>, yes: () => boolean, most = 7200) => { while (!yes() && r.time < most) r.go(1); return r.time; };
  test("running: its rated speed and flow, a little less than the motor's rated current, oil and windings warm", () => {
    const r = settle({}); expect(r.speed).toBeWithin(1485, 1492); expect(r.flow).toBeWithin(4235, 4285); expect(r.current).toBeWithin(480, 550); expect(C(r.oil)).toBeWithin(50, 60); expect(C(r.winding)).toBeWithin(82, 96); expect(low(r.seal)).toBeCloseTo(55, 0); expect(top(r.seal)).toBeCloseTo(55, 0);
    expect(r.leak).toEqual([expect.closeTo(0.21, 1), expect.closeTo(0.21, 1)]);
  });
  test("on 80 % voltage: nearly the same speed, more current, hotter windings", () => { const r = settle({ supply: "low" }), full = settle({}); expect(r.speed).toBeWithin(1470, 1488); expect((r.current as number) / (full.current as number)).toBeWithin(1.08, 1.3); expect(C(r.winding) - C(full.winding)).toBeWithin(3.5, 6); });
  test("without injected water the thermal barrier keeps the seals cool; with neither, the water there gets as hot as the loop", () => {
    const r = settle({ injected: "off" }); expect(top(r.seal)).toBeWithin(37.2, 38.2); expect(low(r.seal)).toBeCloseTo(top(r.seal), 0);
    const none = settle({ injected: "off", cooling: "off", motor: "off" }); expect(low(none.seal)).toBeGreaterThan(280); expect((none.leak as readonly number[])[0]).toBeGreaterThan(1);
  });
  test("a cooler passes no more than its smaller stream can carry, and nothing jumps where both are equal", () => {
    expect(cooler(1e9, 100, 300)).toBeCloseTo(100, 6); expect(cooler(1, 1e6, 2e6)).toBeCloseTo(1, 4); expect(cooler(100, 100, 100)).toBeCloseTo(50, 6); expect(cooler(100, 100, 100.5)).toBeCloseTo(50, 0);
  });
  test("the oil lift and the shaft's own weight decide how hard it is to start turning", () => {
    const pull = (lift: boolean, volts: number) => moment(settled(given(ours), false), { ...ON, lift, volts }, given(ours)).rate.speed;
    expect(pull(true, 1)).toBeGreaterThan(pull(false, 1)); expect((pull(true, 1) - pull(false, 1)) * (ours.inertia as number)).toBeCloseTo((ours.dry as number) - (ours.lifted as number), 3); expect(pull(false, 0.15)).toBe(0); expect(pull(true, 0.15)).toBeGreaterThan(0);
  });
  test("the band holds every amount of water there can be, also when water comes back in between", () => {
    const r = begin("running"); r.set({ injected: "off", cooling: "off" }); r.go(200); r.set({ injected: "on", cooling: "on" }); r.go(35);
    const v = given({ ...ours, below: [59.9, 60.1] }); let s = settled(v, true); for (let i = 0; i < 4000; i++) s = step(s, { ...ON, cooled: false, injected: false }, v); for (let i = 0; i < 700; i++) s = step(s, ON, v);
    const one = moment(s, ON, v).seals[0]!.temperature - 273.15; expect(one).toBeWithin(low(r.read().seal) - 30, top(r.read().seal) + 30); expect(one).toBeGreaterThan(200);
  });

  /** [when, words, weight, when over] of all that happened. */
  const told = (r: ReturnType<typeof begin>) => r.notes().map((n) => [Math.round(n.t), n.text, n.grave ?? 0, n.over === undefined ? "still" : Math.round(n.over)] as const), find = (r: ReturnType<typeof begin>, like: RegExp) => told(r).find((n) => like.test(n[1]));
  test("without cooling water: first the windings and the bearing's alarm, then its stop, in a quarter of an hour or so", () => {
    const r = begin("running"); r.set({ cooling: "off" }); r.go(2400); expect(find(r, /Nothing takes the heat/)![0]).toBe(0);
    const [alarm, stop] = [/has reached its alarm, because no cooling water/, /bearing is too hot. Stop/].map((x) => find(r, x)!); expect(alarm![0]).toBeWithin(600, 1200); expect(alarm![2]).toBe(1); expect(stop![0]).toBeWithin(alarm![0] + 120, 1800); expect(stop![2]).toBe(2);
    expect(find(r, /windings are hotter/)![0]).toBeWithin(900, 2400); expect(find(r, /seal/)).toBeUndefined();
    r.set({ motor: "off" }); expect(find(r, /bearing is too hot. Stop/)![3]).toBe(2400); expect(find(r, /too hot to start/)![0]).toBe(2400); r.set({ cooling: "on" }); r.go(3 * 3600); expect(told(r).filter((n) => n[2] && n[3] === "still").map((n) => n[1])).toEqual([]);
  });
  test("without any water: two minutes, unless the seals are too hot before; nobody is told to bring cold water back", () => {
    const r = begin("running"); r.set({ injected: "off", cooling: "off" }); r.go(300);
    expect(find(r, /Stop the motor within 2 min/)![0]).toBe(0); expect(find(r, /seal may have reached its alarm/)![0]).toBeWithin(30, 70); const hot = find(r, /Stop the motor now, and bring no cold water back/)!; expect(hot[0]).toBeWithin(40, 90); expect(hot[2]).toBe(2); expect(find(r, /^2 min without any water/)!.slice(0, 3)).toEqual([120, expect.any(String), 2]);
    expect(until(r, () => low(r.read().seal) > 82)).toBeWithin(300, 780);
    r.set({ motor: "off" }); expect(find(r, /^2 min without/)![3]).toBe(r.time); expect(find(r, /Motor off.*The seals go on heating/)![0]).toBe(r.time); expect(find(r, /too hot. Bring no cold/)![3]).toBe("still");
    r.set({ injected: "on" }); expect(told(r).at(-1)!.slice(1, 3)).toEqual([expect.stringContaining("the shock can crack them"), 2]);
  });
  test("after ten seconds without water no shock, but the hot water that rose meanwhile still reaches the seals", () => {
    const r = begin("running"); r.set({ injected: "off", cooling: "off" }); r.go(10); r.set({ injected: "on", cooling: "on" }); expect(told(r).at(-1)![1]).toContain("on again"); r.go(300); const grave = told(r).filter((n) => n[2]);
    expect(grave.length).toBe(1); expect(grave[0]![1]).toContain("hot water that rose before is still on its way"); expect(grave[0]![0]).toBeWithin(40, 90); expect(grave[0]![3]).toBeWithin(60, 150);
  });
  test("a moment of water does not give two more minutes", () => {
    const r = begin("running"); r.set({ injected: "off", cooling: "off" }); r.go(90); r.set({ injected: "on" }); r.go(0.25); r.set({ injected: "off" }); r.go(40); expect(find(r, /^2 min without/)![0]).toBe(120);
  });
  test("a start: how long it took, and whether the bearing rubbed", () => {
    const dry = begin("standing"); dry.set({ motor: "on" }); dry.go(40); const rubs = find(dry, /rubs/)!; expect(rubs[0]).toBe(0); expect(rubs[3]).toBeWithin(1, 5); expect(find(dry, /Up to speed after 1[1-4] s/)).toBeDefined();
    const eased = begin("standing"); eased.set({ lift: "on" }); eased.set({ motor: "on" }); eased.go(40); expect(find(eased, /rubs/)).toBeUndefined();
    const weak = begin("standing"); weak.set({ supply: "low" }); weak.set({ lift: "on", motor: "on" }); weak.go(60); expect(find(weak, /twice as long/)).toBeDefined(); expect(find(weak, /Up to speed after 2\d s/)).toBeDefined();
  });
  test("a trip: the shaft slows down, rubs at the end, and stands", () => {
    const r = begin("running"); r.set({ motor: "off" }); r.go(400); expect(find(r, /Motor off/)![0]).toBe(0); const rubs = find(r, /rubs/)!, stands = find(r, /stands still/)!; expect(stands[0]).toBeWithin(120, 240); expect(rubs[0]).toBeWithin(60, stands[0] - 1); expect(rubs[3]).toBe(stands[0]); expect(r.read().speed).toBe(0); expect(r.read().current).toBe(0);
  });
  test("what is flicked on and off a hundred times does not fill the list with limits", () => { const r = begin("running"); for (let i = 0; i < 100; i++) { r.set({ injected: i % 2 ? "on" : "off", cooling: i % 2 ? "on" : "off" }); r.go(3); } expect(told(r).filter((n) => n[2]).length).toBeLessThan(40); });
  test("a dead supply opens the breaker, and nobody closes it by itself", () => {
    const r = begin("running"); r.set({ supply: "none" }); expect(r.settings.motor).toBe("off"); expect(r.cannot("motor", "on")).toBe("no supply"); r.set({ motor: "on" }); expect(r.settings.motor).toBe("off"); r.set({ supply: "normal" }); expect(r.cannot("motor", "on")).toBeUndefined(); expect(r.settings.motor).toBe("off"); r.go(60); expect(r.read().speed).toBeLessThan(400);
  });
  test("many short calls add up to one long one, whatever a screen draws in a second", () => {
    const long = begin("running"); long.set({ motor: "off" }); long.go(10);
    for (const each of [1 / 120, 1 / 60, 0.033, 0.1]) { const r = begin("running"); r.set({ motor: "off" }); for (let t = 0; t < 10 - 1e-9; t += each) r.go(Math.min(each, 10 - t)); expect(r.time).toBeCloseTo(10, 1); expect(r.read().speed as number).toBeCloseTo(long.read().speed as number, -1); }
  });
  test("every reading is read, every setting can be set, and what they name is there", () => {
    for (const s of simulation.starts) for (const [set, o] of simulation.settings.flatMap((x) => x.options.map((o) => [x.id, o.id] as const))) {
      const r = begin(s.id); expect(Object.keys(r.settings)).toContain(set); r.set({ [set]: o }); expect(r.settings[set]).toBe(o);
      for (let i = 0; i < 20; i++) { r.go(30); for (const x of simulation.readings) for (const y of [r.read()[x.id]!].flat() as number[]) expect(Number.isFinite(y)).toBeTrue(); }
    }
    for (const x of simulation.readings) for (const m of x.marks ?? []) expect(ours[m.need] as number).toBeWithin(x.from, x.to);
    for (const p of [...simulation.turns!.flatMap((t) => t.parts), ...simulation.readings.map((x) => x.part!)]) expect(pump.parts.map((x) => x.id)).toContain(p);
  });
});

describe("values that cannot be", () => {
  const why = (change: Record<string, unknown>) => { try { simulation.begin({ ...ours, ...change } as Values, "running"); return "ran"; } catch (e) { return (e as Error).message; } };
  test.each([
    ["missing", { inertia: undefined, hot: undefined }, /rated-temperature \(K\) is not stated\n.*rotor-inertia \(kg.m2\) is not stated/],
    ["no number", { inertia: NaN }, /rotor-inertia: NaN/], ["typed in percent", { efficiency: 84 }, /efficiency: 84 1 is impossible/], ["one number for a list", { head: 1 }, /characteristic-head: a list of numbers/],
    ["a curve that is too short", { torque: [0, 1] }, /characteristic-torque has 2 points/], ["a curve that turns back", { slips: (ours.slips as number[]).map((x, i, all) => i === 40 ? all[41]! : i === 41 ? all[40]! : x) }, /slip-curve does not rise/],
    ["faster than the motor's field", { speed: 1500 }, /not below the 1500 rpm/], ["a motor too weak", { power: 2e6 }, /2.0 MW cannot drive/], ["a motor for another speed", { pairs: 1 }, /it would run at \d+ rpm/], ["a curve for another pump", { head: (ours.head as number[]).map((x) => 2 * x) }, /it would run at .* kg\/s/], ["windings nothing cools", { windingCooling: 100 }, /windings would always be above the limit/],
    ["an alarm after the stop", { oilAlarm: 370 }, /bearing-alarm is not below/], ["a table that ends too soon", { hot: 619 }, /table of water has to reach/], ["a cliff in the motor's curve", { slips: (ours.slips as number[]).map((x, i, all) => i === 3 ? all[2]! + 0.001 : x), torques: (ours.torques as number[]).map((x, i) => i === 3 ? x + 1.5 : x) }, /too quick for steps/], ["too quick", { inertia: 110 }, /too quick for steps/],
  ] as [string, Record<string, unknown>, RegExp][])("%s", (_, change, says) => { expect(why(change)).toMatch(says); });
  test("the build refuses them with the component's name, all at once", () => {
    const broken = structuredClone(pump), f = (n: string) => broken.facts.find((x) => x.name === n)!; delete f("rotor-inertia").value; f("rated-speed").unit = "m"; f("efficiency").fault = "out of limits";
    expect(() => simulationValues(simulation, broken, own, lib.words)).toThrow(/reactor-coolant-pump: .*rated-speed: "m" is a length.*efficiency: out of limits.*rotor-inertia is not stated/s);
  });
});
