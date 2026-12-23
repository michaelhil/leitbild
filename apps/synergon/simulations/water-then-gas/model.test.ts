// The run of the accumulator, held against published measurements and one real event that it was not given, against the facts of the tank, against its own account of
// water and gas, and against values that cannot be.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { card, facts } from "../../generator/component-cards.ts";
import { simulationValues } from "../../generator/simulations.ts";
import { COMMON, read } from "@shared/components";
import type { Settings, Values } from "../../shared/simulation.ts";
import { type Gas, gasAfter, given, height, pressure, simulation, touched, waterFlow } from "./model.ts";

const lib = read([import.meta.dir + "/..", COMMON]), tank = card(lib, "safety-injection-accumulator", ""), own = facts(lib, lib.comps.get("water-then-gas")!);
const ours = simulationValues(simulation, tank, own, lib.words), v = given(ours), fact = <T = number>(name: string) => tank.facts.find((f) => f.name === name)!.value as T;
const begin = (start = "breaks", values: Values = ours) => simulation.begin(values, start), now = (r: ReturnType<typeof begin>) => r.read() as Record<string, number>, told = (r: ReturnType<typeof begin>) => r.notes().map((x) => x.text).join("\n");
const after = (start: string, set: Settings, seconds: number, values: Values = ours) => { const r = begin(start, values); r.set(set); r.go(seconds); return r; };
/** Runs on until it is so, and says when. */
const until = (r: ReturnType<typeof begin>, so: (x: Record<string, number>) => boolean, most = 2e4) => { while (!so(now(r))) { if (r.time > most) throw new Error("it never came to be so"); r.go(.5); } return r.time; };

describe("against published measurements", () => {
  const times = fact<number[]>("measured-times"), levels = fact<number[]>("measured-levels"), measured = fact<number[]>("measured-pressures"), [first, last] = fact<number[]>("measured-gas") as [number, number];
  /** The pressure of the test tank's gas, MPa, at each measured time: its water leaves as it was measured, and only the pressure is worked out. */
  const worked = (stirs: number) => {
    const across = (last - first) / (levels[0]! - levels.at(-1)!), wide = Math.sqrt(4 / Math.PI * across), law = { ...v, stirs, temperature: 305 }, N = 2000; let room = first, g: Gas = { m: measured[0]! * 1e6 * first / (v.r * law.temperature), t: law.temperature };
    return times.map((t, i) => { if (i) for (let k = 0; k < N; k++) { const more = across * (levels[i - 1]! - levels[i]!) / N; g = gasAfter(law, g, room, more, 0, Math.PI * wide * room / across + 2 * across, (t - times[i - 1]!) / N); room += more; } return pressure(v, g, room) / 1e6; });
  };
  // The heat from the wall is a textbook law with a textbook number. Neither it nor anything else was fitted to this tank.
  test("a small tank that emptied in 15 minutes: the pressure stays within 3.5 % of the measured one, a little below it", () => { worked(v.stirs).forEach((p, i) => { if (i) expect(p / measured[i]!).toBeWithin(.965, 1.0); }); });
  test("without that heat it would end more than a fifth too low", () => expect(worked(0).at(-1)! / measured.at(-1)!).toBeLessThan(.8));
  test("a big break: the gas of this tank expands as the report on small test plants expects for a plant's, with an exponent between 1.3 and 1.4", () => {
    const r = begin(), p0 = now(r).tank!; until(r, (x) => x.water! < .1); expect(Math.log(p0 / now(r).tank!) / Math.log(v.volume / (v.volume - v.water))).toBeWithin(1.3, 1.4);
  });
  test("the event of 1989: with the valve open for 70 s and the pressure of the gas that was found, about as much nitrogen comes in", () => {
    const p = fact("event-pressure"), r = begin("breaks", { ...ours, breakTimes: [0, .1, 600], breakPressures: [15.5e6, p * 1e6 * 1.0001, p * 1e6] }); r.go(fact("event-time")); const kg = now(r).gas! * p * 1e6 / (v.r * 427.3);
    expect(kg / fact("event-gas")).toBeWithin(.85, 1.25);
  });
});

test("the water stands where the facts say, and an empty and a full tank are empty and full", () => { expect(height(v, v.water)).toBeCloseTo(fact("water-level"), 1); expect(height(v, 0)).toBe(0); expect(height(v, v.volume)).toBeCloseTo(v.width + v.straight, 1); expect(touched(v, 0)).toBeCloseTo(Math.PI * v.width * (v.width + v.straight), 1); });
test("the most water it can push is what the facts state", () => expect(waterFlow(v, v.filled, 0, 1) / fact("peak-flow")).toBeWithin(.99, 1.01));
test("water and gas add up: what has gone out is what is missing", () => {
  const r = begin(); let out = 0; for (let i = 0; i < 2000; i++) { r.go(.02); out += now(r).flow! * .02; } expect(out / v.density / (v.water - now(r).water!)).toBeWithin(.999, 1.001);
  // at the end the tank holds gas of the reactor's pressure, and all the rest has gone in
  r.go(600); const x = now(r), left = v.breakPressures.at(-1)! * v.volume / (v.r * v.temperature), gone = x.gas! * x.reactor! * 1e6 / (v.r * 412); expect((left + gone) / fact("gas-mass")).toBeWithin(.95, 1.05);
});
test("the tubes hold what the steam generator of this library has", () => { const g = card(lib, "recirculating-steam-generator", ""), at = (n: string) => g.facts.find((f) => f.name === n)!.value as number; expect(at("tube-count") * Math.PI / 4 * ((at("tube-diameter") - 2 * at("tube-wall")) / 1000) ** 2 * at("tube-length")).toBeCloseTo(v.tubes, 0); });

describe("what a visitor sees", () => {
  test("every reading, and every mark on it, stays on its scale through all starts: so each is in the unit the page writes", () => {
    const off = new Set<string>(); for (const { id } of simulation.starts) { const r = begin(id); for (let i = 0; i < 1500; i++) { const at = now(r); for (const x of simulation.readings) if (!(at[x.id]! >= x.from && at[x.id]! <= x.to)) off.add(`${id}: ${x.id} ${at[x.id]}`); r.go(id === "cools" ? 6 : .2); } }
    expect([...off]).toEqual([]); for (const x of simulation.readings) for (const m of x.marks ?? []) expect((ours as Record<string, number>)[m.need]!).toBeWithin(x.from, x.to);
  });
  test("the first start: nothing until the reactor has less than the gas, then water, empty within a minute, then gas", () => {
    expect(simulation.starts[0]!.id).toBe("breaks"); const r = begin(), opens = until(r, (x) => x.flow! > 1); expect(opens).toBeWithin(10, 20); expect(now(r).reactor).toBeLessThan(4.4); expect(now(r).swing).toBeGreaterThan(0);
    const empty = until(r, (x) => x.water === 0); expect(empty - opens).toBeWithin(20, 60); r.go(5); expect(now(r).gas).toBeGreaterThan(10); expect(now(r).flow).toBe(0); expect(told(r)).toContain("Nitrogen follows");
  });
  test("a line with less resistance: the tank is empty about 5 s sooner, as the page says", () => { const soon = (resists: number) => until(begin("breaks", { ...ours, resists }), (x) => x.water === 0); expect(soon(7) - soon(5)).toBeWithin(4, 6); });
  test("above its pressure nothing comes, whoever wants it", () => { const r = after("cools", { reactor: "holds" }, 3600); expect(now(r)).toMatchObject({ flow: 0, swing: 0 }); expect(now(r).water).toBe(v.water); expect(told(r)).toContain("whoever wants it"); });
  test("slow cooling: the page warns ten minutes before the gas comes; without power the valve does not shut, and the gas fills the tubes", () => {
    const r = begin("cools"), warned = until(r, () => told(r).includes("Nearly empty")); expect(r.cannot("valve", "shut")).toBeDefined(); r.set({ valve: "shut" }); const gas = until(r, (x) => x.water === 0); expect(gas - warned).toBeWithin(500, 800); r.go(1500); expect(now(r).gas).toBeGreaterThan(v.tubes); expect(told(r)).toContain("tubes of a whole steam generator");
  });
  test("with power it shuts in time: the gas stays in the tank, and the last of the water too", () => { const r = begin("cools"); until(r, () => told(r).includes("Nearly empty")); r.set({ power: "on", valve: "shut" }); r.go(v.strokeTime + 1); expect(now(r).valve).toBe(0); const { water } = now(r); r.go(3600); expect(now(r)).toMatchObject({ gas: 0, water, flow: 0 }); });
  test("the valve left shut: level and pressure do not change, no water comes; with power and the order to open it comes late", () => {
    const r = after("forgotten", {}, 40); expect(now(r)).toMatchObject({ water: v.water, flow: 0, valve: 0 }); expect(now(r).tank).toBeCloseTo(v.filled / 1e6, 2); expect(told(r)).toContain("Only the lamp");
    r.set({ power: "on", valve: "open" }); r.go(v.strokeTime); expect(now(r).flow).toBeGreaterThan(300);
  });
  test("a broken pipe does not mend", () => { const r = after("breaks", {}, 5); expect(r.cannot("reactor", "holds")).toBeDefined(); r.set({ reactor: "holds" }); expect(r.settings.reactor).toBe("breaks"); });
  test("the beads are as far apart as the model has them, and the level begins where its water stands", () => {
    const size = (file: string) => Bun.TOML.parse(readFileSync(`${import.meta.dir}/../../assets/safety-injection-accumulator/params/${file}.toml`, "utf8")) as Record<string, Record<string, { value: number | number[] }>>;
    expect((size("line").beads!.at!.value as number[])[1]! / 1000).toBe(v.beads); expect(size("tank").water!.level!.value).toBeCloseTo(height(v, v.water), 1);
  });
});

test("many short calls end where one long one does", () => { const r = begin(); for (let i = 0; i < 1800; i++) r.go(1 / 60); expect(Math.abs(now(r).water! - now(after("breaks", {}, 30)).water!)).toBeLessThan(.02); });
test("every start, every setting and every reading holds, and nothing leaves what its joint can do", () => {
  for (const { id } of simulation.starts) for (const s of simulation.settings) for (const o of s.options) {
    const r = after(id, { power: "on", [s.id]: o.id }, 0);
    for (let i = 0; i < 12; i++) { r.go(37.3); const is = now(r); for (const x of simulation.readings) expect(Number.isFinite(is[x.id])).toBe(true); expect(is.valve).toBeWithin(0, v.stroke * 1000 + 1e-9); expect(is.swing).toBeWithin(0, v.swing * 180 / Math.PI + 1e-9); expect(is.surface).toBeWithin(0, fact("water-level") * 1000); expect(is.beads).toBeWithin(0, v.beads * 1000); }
  }
});

describe("values that cannot be", () => {
  const why = (change: Record<string, unknown>) => { try { simulation.begin({ ...ours, ...change } as Values, "breaks"); return "ran"; } catch (e) { return (e as Error).message; } };
  test.each([
    ["a room that nobody states", { volume: undefined }, "volume (m3) is not stated"], ["a pressure in MPa", { filled: 4.4 }, "impossible"], ["more water than room", { water: 40 }, "no room is left"], ["a tank longer than its room", { straight: 6 }, "not what the stated width"], ["a level that is not the water's", { level: 3 }, "not where the stated water"],
    ["a gas stronger than the reactor", { service: 1e7, filled: 1.2e7 }, "empty itself"], ["a slow start below the gas", { slowFrom: 4e6 }, "slow start has to begin"], ["a broken loop whose pressure rises", { breakPressures: [15e6, 1e6, 2e6, 1e6, .9e6, .8e6, .7e6, .6e6] }, "only falls"],
    ["a table that is too short", { ts: [300, 400] }, "2 points"], ["one number for a table", { breakTimes: 5 }, "a list of numbers is needed"], ["no number", { bore: NaN }, "impossible"],
  ] as [string, Record<string, unknown>, string][])("%s", (_, change, says) => { expect(why(change)).toContain(says); });
});
