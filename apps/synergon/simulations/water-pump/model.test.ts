// The run of a water pump, held against the maker's published chart, against its own energy account, and against values that cannot be.
import { describe, expect, test } from "bun:test";
import { card, facts } from "../../generator/component-cards.ts";
import { simulationValues } from "../../generator/simulations.ts";
import { COMMON, read } from "@shared/components";
import type { Simulation, Values } from "../../shared/simulation.ts";
import { given, headOf, inputs, load, settled, step, type Pump, type State } from "./model.ts";
import { cooling, coolingWater, service, serviceWater } from "./rows.ts";

const lib = read([import.meta.dir + "/..", COMMON]), own = facts(lib, lib.comps.get("water-pump")!), RPM = Math.PI / 30, G = 9.81;
const pumps: [string, Pump, Simulation, Values][] = ([["cooling-water-pump", cooling, coolingWater], ["service-water-pump", service, serviceWater]] as const).map(([id, p, sim]) => [id, p, sim, simulationValues(sim, card(lib, id, ""), own, lib.words)]);
const RUN = { motor: "on", outlet: "open", water: "full", supply: "normal" };

for (const [id, p, sim, values] of pumps) describe(id, () => {
  const v = given(p, values), after = (change: Record<string, string>, seconds: number, start = "running") => { const r = sim.begin(values, start); r.set(change); r.go(seconds); return r; }, said = (r: ReturnType<typeof after>) => r.notes().map((n) => n.text).join(" | ");
  test("gives the head of the maker's chart at every published flow, within 2 %", () => {
    for (const [i, q] of v.flows.entries()) expect(Math.abs(headOf(v, { speed: v.speed * RPM, flow: q }, v.offered) / v.heads[i]! - 1)).toBeLessThan(.02);
  });
  test("runs at its rated point: flow, head, speed, and the power and current its page states", () => {
    const r = after({}, 60).read() as Record<string, number>; expect(Math.abs(r.flow! / 3600 / v.flow - 1)).toBeLessThan(.02); expect(Math.abs(r.head! / v.head - 1)).toBeLessThan(.03); expect(Math.abs(r.speed! / v.speed - 1)).toBeLessThan(.003);
    const states = card(lib, id, "").facts.find((f) => f.name === "shaft-power")!.value as number; expect(Math.abs(r.power! / states - 1)).toBeLessThan(.03); expect(r.current!).toBeWithin(.7 * v.current, v.current);
  });
  test("every reading, and every mark on it, lies on its scale: so each is in the unit the page writes", () => {
    const r = after({}, 60).read() as Record<string, number>; expect(sim.readings.filter((x) => !(r[x.id]! >= x.from && r[x.id]! <= x.to)).map((x) => `${x.id} ${r[x.id]}`)).toEqual([]);
    for (const x of sim.readings) for (const m of x.marks ?? []) expect(values[m.need] as number).toBeWithin(x.from, (x.end ?? x.to) + 1);
    expect(r.flow!).toBeGreaterThan(sim.readings[0]!.to / 2); expect(r.power!).toBeGreaterThan(sim.readings.find((x) => x.id === "power")!.to / 2);
  });
  test("throttled it gives less water at a higher head, and shut none: then the water in it heats up to its limit within the hour", () => {
    const [open, half, nearly] = ["open", "half", "nearly"].map((outlet) => after({ outlet }, 120).read() as Record<string, number>); expect(half!.flow! / open!.flow!).toBeWithin(.55, .85); expect(nearly!.flow! / open!.flow!).toBeWithin(.08, .25); expect(nearly!.head!).toBeGreaterThan(half!.head!); expect(half!.head!).toBeGreaterThan(open!.head!);
    const shut = after({ outlet: "shut" }, 3600); expect(shut.read().flow).toBe(0); expect(shut.read().water as number).toBeGreaterThan(v.hot); expect(said(shut)).toContain("hotter than it may be");
  });
  test("starts within seconds, stops within seconds, and lets no water back", () => {
    const r = after({ motor: "on" }, 20, "standing"); expect(r.read().speed as number).toBeGreaterThan(.98 * v.speed); const t = Number(/Up to speed after ([\d.]+) s/.exec(said(r))![1]); expect(t).toBeWithin(.3, 6);
    r.set({ motor: "off" }); r.go(120); expect(r.read()).toMatchObject({ speed: 0, flow: 0, current: 0 });
  });
  test("with too little water in front of it, it says so and gives less; without a supply it does not start", () => {
    const low = after({ water: "low" }, 60); expect(low.read().flow as number).toBeLessThan(.95 * v.flow * 3600); expect(low.read().spare as number).toBeLessThan(.1); expect(said(low)).toContain("Too little");
    const none = after({ supply: "none" }, 60); expect(none.settings.motor).toBe("off"); expect(none.cannot("motor", "on")).toBe("no supply");
  });
  test("accounts for its energy: what the shaft takes is in the water's pressure and in its warmth", () => {
    const u = inputs(v, RUN), s = settled(v, u), head = headOf(v, s, u.offered), shaft = load(v, s.speed, s.flow, head) * s.speed, warm = 997 * s.flow * 4180 * (s.water - v.comes);
    expect(Math.abs((997 * G * s.flow * head + warm) / shaft - 1)).toBeLessThan(.002);
  });
  test("gives the same with steps five times shorter", () => {
    for (const [from, set] of [["standing", RUN], ["running", { ...RUN, motor: "off" }], ["running", { ...RUN, outlet: "nearly" }]] as const) {
      const u = inputs(v, set), go = (dt: number) => { let s: State = from === "running" ? settled(v, inputs(v, RUN)) : { speed: 0, flow: 0, valve: 0, water: v.comes }; for (let i = 0; i < Math.round(40 / dt); i++) s = step(v, s, u, dt); return s; }, a = go(.05), b = go(.01);
      expect(Math.abs(a.speed - b.speed) / v.speed / RPM).toBeLessThan(.01); expect(Math.abs(a.flow - b.flow) / v.flow).toBeLessThan(.01); expect(Math.abs(a.water - b.water)).toBeLessThan(.2);
    }
  });
  test("refuses values that cannot be, and says which", () => {
    for (const [change, why] of [[{ power: 1e5 }, /cannot drive/], [{ heads: v.heads.toReversed() }, /does not fall/], [{ motorSpeed: 1600 }, /motor's field/], [{ low: 50 }, /not lower/], [{ flow: undefined }, /not stated/]] as const) expect(() => given(p, { ...values, ...change } as Values)).toThrow(why);
  });
});
