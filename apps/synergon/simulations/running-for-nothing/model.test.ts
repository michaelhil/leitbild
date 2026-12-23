// The run of the safety injection pump, held against a published table it was not given, against published times, against its own account of heat and flow, and against
// values that cannot be.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { card, facts } from "../../generator/component-cards.ts";
import { simulationValues } from "../../generator/simulations.ts";
import { COMMON, read } from "@shared/components";
import type { Settings, Values } from "../../shared/simulation.ts";
import { flows, given, power, rise, simulation } from "./model.ts";

const lib = read([import.meta.dir + "/..", COMMON]), pump = card(lib, "safety-injection-pump", ""), own = facts(lib, lib.comps.get("running-for-nothing")!);
const ours = simulationValues(simulation, pump, own, lib.words), v = given(ours), fact = (name: string) => pump.facts.find((f) => f.name === name)!.value;
const begin = (start = "shut", values: Values = ours) => simulation.begin(values, start), now = (r: ReturnType<typeof begin>) => r.read() as Record<string, number>;
const after = (start: string, set: Settings, seconds: number) => { const r = begin(start); r.set(set); r.go(seconds); return r; }, told = (r: ReturnType<typeof begin>) => r.notes().map((x) => x.text).join("\n");
/** Seconds until something is so, in steps of a second. */
const until = (r: ReturnType<typeof begin>, so: (x: Record<string, number>) => boolean) => { for (let i = 0; i < 3600; i++) { if (so(now(r))) return r.time; r.go(1); } return Infinity; };

describe("against what is published", () => {
  // The table was not used for the curve. It is a calculation with a pump made weaker on purpose, so ours has to lie above it everywhere; the tests say how far.
  const table = (fact("table-pressures") as number[]).map((p, i) => ({ p, flow: (fact("table-flows") as number[])[i]!, ours: flows(v, p * 1e6 + v.air, 1, 1).into }));
  test("with the reactor under 7 MPa the flow is 5 to 9 % above the table", () => { for (const x of table.filter((x) => x.p < 7)) expect(x.ours / x.flow, `${x.p} MPa`).toBeWithin(1.04, 1.1); });
  test("near its highest pressure it is 15 to 26 % more, then twice as much: the weaker pump stops 5 % lower", () => { for (const x of table.filter((x) => x.p > 7 && x.p < 9.5)) expect(x.ours / x.flow, `${x.p} MPa`).toBeWithin(1.1, 1.3); });
  test("where the table's pump gives nothing any more, ours has 0.75 MPa to go", () => expect((v.front + v.highest - v.air) / 1e6 - table.at(-1)!.p).toBeWithin(.7, .8));
  test("shut in, its water boils within a few minutes, and longer than the one minute told of another pump", () => expect(until(begin(), (x) => x.water! >= v.boils)).toBeWithin(120, 420));
  test("fifteen minutes on the return line do not make it hot: the plants' own test", () => { const r = after("open", { reactor: "high" }, 900); expect(now(r).water).toBeLessThan(v.tank + 30); expect(now(r).back).toBeWithin(1.8, 1.95); });
});

test("the curve and the power go through what the facts state", () => {
  expect(rise(v, v.rated) / v.ratedRise).toBeWithin(.995, 1.005); expect(power(v, v.rated) / 1000).toBeWithin(270, fact("motor-power") as number); expect(power(v, 0)).toBe(v.idle);
  expect(flows(v, v.air, 1, 1).into + flows(v, v.air, 1, 1).back).toBeWithin(v.largest * .99, v.largest * 1.01);
});
test("heat adds up: what the motor gave is in the pump, went off with the water, or was pressed into it", () => {
  const r = begin("open"), holds = v.water * v.waterHeat + v.steel * v.steelHeat; let gave = 0, left = 0;
  for (let i = 0; i < 20000; i++) { const was = now(r).water!; r.go(.02); const x = now(r), q = x.into! + x.back!; gave += x.power! * 1000 * .02; left += q * ((x.outlet! * 1e6 - v.front) / v.density + v.waterHeat * (was - v.tank)) * .02; }
  expect((left + holds * (now(r).water! - v.tank)) / gave).toBeWithin(.999, 1.001);
});

describe("what a visitor sees", () => {
  test("every reading, and every mark on it, stays on its scale through both starts: so each is in the unit the page writes", () => {
    const off = new Set<string>(); for (const start of ["shut", "open"]) { const r = begin(start); for (let i = 0; i < 2400; i++) { const at = now(r); for (const x of simulation.readings) if (!(at[x.id]! >= x.from && at[x.id]! <= x.to)) off.add(`${start}: ${x.id} ${at[x.id]}`); r.go(.25); } }
    expect([...off]).toEqual([]); for (const x of simulation.readings) for (const m of x.marks ?? []) expect((ours as unknown as Record<string, number>)[m.need]!).toBeWithin(x.from, x.to);
  });
  test("the picture moves as far as the model has it", () => {
    const { set: _, ...sizes } = Bun.TOML.parse(readFileSync(`${import.meta.dir}/../../assets/safety-injection-pump/params/set.toml`, "utf8")) as Record<string, Record<string, { value: number | number[] }>>, size = (a: string, b: string, i?: number) => { const x = sizes[a]![b]!.value; return Array.isArray(x) ? x[i!]! : x; };
    expect([v.out, v.home, v.intake, v.door, v.plug, v.scale, v.lamp].map((x) => Math.round(x * 1e6) / 1000)).toEqual([size("beads", "out", 2), size("beads", "back", 2), size("beads", "intake", 2), size("check", "lift"), size("return_valve", "stroke"), size("board", "scale", 2), size("board", "lamp_out")]);
  });
  test("the first start, after half a minute of watching: the lamp is on, the pressure high, nothing flows, and the water boils", () => {
    expect(simulation.starts[0]!.id).toBe("shut"); const r = begin(); r.go(26 * simulation.speeds![0]!); const x = now(r);
    expect(x).toMatchObject({ lamp: v.lamp * 1000, into: 0, back: 0, door: 0, beadsOut: 0, beadsIn: 0 }); expect(x.outlet).toBeGreaterThan(5); expect(x.water).toBeGreaterThan(v.boils - 5); expect(told(r)).toContain("no water gets in");
  });
  test("left alone it is ruined: pressure and power fall first, then the lamp goes out, and it cannot be started again", () => {
    const r = begin(), boiling = until(r, (x) => x.water! >= v.boils); r.go(v.steam + 5); expect(now(r)).toMatchObject({ lamp: v.lamp * 1000 }); expect(now(r).outlet).toBeLessThan(1); expect(now(r).power).toBeLessThan(60);
    r.go(v.rub + 5); expect(r.time - boiling).toBeLessThan(80); expect(now(r)).toMatchObject({ lamp: 0, speed: 0 }); expect(r.cannot("pump", "runs")).toBeTruthy(); r.set({ pump: "runs" }); r.go(20); expect(now(r).speed).toBe(0);
  });
  test("the return line opened in time saves it", () => { const r = after("shut", {}, 200), hot = now(r).water!; expect(hot).toBeGreaterThan(v.tank + 60); r.set({ back: "open" }); r.go(600); expect(now(r).water).toBeLessThan(v.tank + 30); expect(now(r).lamp).toBeGreaterThan(0); });
  test("and so does a reactor whose pressure falls below the pump's", () => { const r = after("shut", { reactor: "falls" }, 200); expect(now(r).into).toBeGreaterThan(10); expect(now(r).water).toBeLessThan(v.tank + 30); });
  test("the second start: nothing gets in until the reactor has fallen below what the pump reaches, then the door opens", () => {
    const r = begin("open"); r.go(30); expect(now(r)).toMatchObject({ into: 0, door: 0 }); expect(now(r).back).toBeGreaterThan(1.8);
    until(r, (x) => x.into! > 0); expect(now(r).reactor).toBeWithin(10.6, v.reachAt); r.go(200); expect(now(r).into).toBeWithin(12, 25); expect(told(r)).toContain("The door of the check valve opens");
  });
  test("switched off it stands still, delivers nothing, and the lamp is out", () => { const r = after("open", {}, 200); r.set({ pump: "stopped" }); r.go(60); expect(now(r)).toMatchObject({ speed: 0, into: 0, back: 0, lamp: 0 }); });
});

test("many short calls end where one long one does", () => { const r = begin("open"); for (let i = 0; i < 6000; i++) r.go(1 / 60); const a = now(r), b = now(after("open", {}, 100)); for (const k of ["outlet", "water", "into", "beadsOut"]) expect(Math.abs(a[k]! - b[k]!)).toBeLessThan(.05); });
test("every start, every setting and every reading holds", () => {
  for (const { id } of simulation.starts) for (const s of simulation.settings) for (const o of s.options) {
    const r = after(id, { [s.id]: o.id }, 0); for (let i = 0; i < 20; i++) { r.go(23.7); const is = now(r); for (const x of simulation.readings) expect(is[x.id], `${id} ${o.id} ${x.id}`).toBeWithin(x.from, x.to + 1e-9); }
  }
});

describe("values that cannot be", () => {
  const why = (change: Record<string, unknown>) => { try { simulation.begin({ ...ours, ...change } as Values, "shut"); return "ran"; } catch (e) { return (e as Error).message; } };
  test.each([
    ["a pressure that nobody states", { highest: undefined }, "is not stated"], ["a pressure in MPa", { highest: 10.5 }, "impossible"], ["more pressure at the largest flow than without", { low: 1.2e7 }, "has to add less"], ["a largest flow under the rated one", { largest: 20 }, "more than the rated"],
    ["a reactor the pump beats at once", { reactor: 9e6 }, "deliver at once"], ["a reactor that rises", { lowest: 1.3e7 }, "could not fall"], ["a tank that boils", { tank: 329, boils: 355, back: NaN }, "impossible"], ["more power in steam than in water", { dry: 2e5 }, "more than in water"],
  ] as [string, Record<string, unknown>, string][])("%s", (_, change, says) => { expect(why(change)).toContain(says); });
});
