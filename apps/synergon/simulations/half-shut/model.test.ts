// The run of the main steam isolation valve, held against a published test of a steam generator that empties itself, against a published limit of the flow,
// against the facts of the valve, and against values that cannot be.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { card, facts } from "../../generator/component-cards.ts";
import { simulationValues } from "../../generator/simulations.ts";
import { COMMON, read } from "@shared/components";
import type { Settings, Values } from "../../shared/simulation.ts";
import { boiled, filled, gasAt, given, holds, MOST, past, simulation, speed, uncovered } from "./model.ts";

const lib = read([import.meta.dir + "/..", COMMON]), valve = card(lib, "main-steam-isolation-valve", ""), own = facts(lib, lib.comps.get("half-shut")!);
const ours = simulationValues(simulation, valve, own, lib.words), v = given(ours), PSI = 6894.757;
const fact = (name: string) => [...valve.facts, ...own].find((f) => f.name === name)!.value;
const begin = (start = "leaked", values: Values = ours) => simulation.begin(values, start), now = (r: ReturnType<typeof begin>) => r.read() as Record<string, number>;
const after = (start: string, set: Settings, seconds: number) => { const r = begin(start); r.set(set); r.go(seconds); return r; }, told = (r: ReturnType<typeof begin>) => r.notes().map((x) => x.text).join("\n");
const round = (d: number) => Math.PI / 4 * d * d;

describe("against published numbers", () => {
  // The first point after the start set the share of water in the steam; the others were not used. It is no close match, and the test says how far off it is.
  test("a model generator that empties itself: 1 to 20 % low over 70 s, then it dries out too slowly", () => {
    const times = fact("test-times") as number[], seen = fact("test-pressures") as number[]; let b = filled(v), i = 0;
    const off = times.map((t, k) => { for (; i * .02 < t - 1e-9; i++) b = boiled(v, b, v.hot, MOST * b.p * v.throat, .02).b; return b.p / 1e6 / seen[k]! - 1; });
    expect(Math.abs(off[1]!)).toBeLessThan(.02); for (const x of off.slice(1, 9)) expect(x).toBeWithin(-.205, 0); for (const x of off.slice(9)) expect(x).toBeWithin(.2, .4);
  });
  test("the most that a throat of this size lets out at 895 psi gauge: within 4 % of the training manual", () => expect(MOST * 909.7 * PSI * v.throat / (9.68e6 * .45359237 / 3600)).toBeWithin(.96, 1.04));
});

/** Seconds from the order until the gate is down, with the steam held at its first pressure. */
const closes = (holes: number, charge = 1, friction = v.sliding) => { let up = v.stroke, t = v.delay; while (up > 0 && t < 60) { const at = past(v, v.start, up); up -= speed(v, gasAt(v, charge, up) * round(v.piston) + v.weight - holds({ ...v, sliding: friction }, up, at.front, at.behind, true), holes, up) * .001; t += .001; } return t; };
test("the times the facts state: with both dump valves, and with one", () => { expect(Math.abs(closes(2) - (fact("closing-time") as number))).toBeLessThan(.1); expect(Math.abs(closes(1) - (fact("closing-time-one") as number))).toBeLessThan(.1); expect(closes(1)).toBeLessThan(v.limit); });
test("with the higher friction one dump valve alone still does it in time, and weak gas does not do it at all", () => { expect(closes(1, 1, v.standing)).toBeLessThan(v.limit); expect(closes(2, v.left)).toBeGreaterThan(59); expect(closes(2, .8)).toBeLessThan(v.limit); });
test("the push needed at the end is what the facts were summed up from", () => { const at = past(v, v.start, 0); expect(holds(v, 0, at.front, at.behind, true) / 1e6).toBeWithin(1.45, 1.6); expect(gasAt(v, 1, 0) / 1e6).toBeWithin(6.8, 7.2); });
test("the gap: all open above, shut below, and a gate that is half way down leaves more than the throat needs", () => { expect(uncovered(v, v.stroke)).toBeCloseTo(round(v.bore), 9); expect(uncovered(v, 0)).toBe(0); expect(v.share * uncovered(v, v.stroke / 2)).toBeGreaterThan(v.throat); for (let up = 0; up < v.stroke; up += .01) expect(uncovered(v, up + .01)).toBeGreaterThanOrEqual(uncovered(v, up)); });
test("heat adds up: what the reactor's water gave is in the generator or went out with the steam", () => {
  let b = filled(v), hot = v.hot, out = 0; const e0 = b.energy, m0 = b.mass; for (let i = 0; i < 1000; i++) { const x = boiled(v, b, hot, 500, .02); out += x.out * .02; b = x.b; hot = x.hot; }
  expect((m0 - b.mass) / out).toBeCloseTo(1, 6); const gone = e0 + (v.hot - hot) * v.capacity - b.energy; expect(gone / out).toBeWithin(1.2e6, 2.8e6);
});

describe("what a visitor sees", () => {
  test("every reading, and every mark on it, stays on its scale through both starts: so each is in the unit the page writes", () => {
    const off = new Set<string>(); for (const start of ["leaked", "sound"]) { const r = begin(start); for (let i = 0; i < 2400; i++) { const at = now(r); for (const x of simulation.readings) if (!(at[x.id]! >= x.from && at[x.id]! <= x.to)) off.add(`${start}: ${x.id} ${at[x.id]}`); r.go(.25); } }
    expect([...off]).toEqual([]); for (const x of simulation.readings) for (const m of x.marks ?? []) expect((ours as unknown as Record<string, number>)[m.need]!).toBeWithin(x.from, x.to);
  });
  test("the picture: lamps, beads and pointer move as far as the model has them", () => {
    const size = Bun.TOML.parse(readFileSync(`${import.meta.dir}/../../assets/main-steam-isolation-valve/params/around.toml`, "utf8")) as Record<string, Record<string, { value: number }>>;
    expect([v.light * 1000, v.bead * 1000, v.turn]).toEqual([size.lamps!.out!.value, size.beads!.apart!.value, size.dial!.turn!.value]);
  });
  test("the first start, within half a minute: the test is passed, both lamps are lit in it, and then the gate stands more than three quarters down while half the steam gets out", () => {
    expect(simulation.starts[0]!.id).toBe("leaked"); const r = begin(); r.go(3); expect(now(r)).toMatchObject({ open: v.light * 1000, shut: v.light * 1000 }); r.go(11); expect(told(r)).toContain("Test passed"); expect(now(r)).toMatchObject({ shut: 0, gate: v.stroke * 1000 });
    r.go(8); const is = now(r); expect(is).toMatchObject({ open: v.light * 1000, shut: v.light * 1000 }); expect(is.gate! / v.stroke / 1000).toBeWithin(.15, .25); expect(v.share * uncovered(v, is.gate! / 1000) / v.throat).toBeGreaterThan(.5); expect(told(r)).toContain("The gate is stuck");
  });
  test("nobody helps: the reactor goes on cooling, ten times as fast as allowed, and the gate creeps down", () => { const r = after("leaked", {}, 200), is = now(r); expect((v.hot - is.reactor!) / 185 * 3600 / (v.hot - v.hour)).toBeGreaterThan(10); expect(is.gate).toBeWithin(20, 60); expect(told(r)).toContain("Allowed are 56 °C in a whole hour"); });
  test("gas filled in again shuts the gate, and the cooling ends", () => { const r = after("leaked", {}, 25); r.set({ gas: "full" }); r.go(10); expect(now(r)).toMatchObject({ gate: 0, steam: 0, open: 0 }); const { reactor } = now(r); r.go(60); expect(reactor! - now(r).reactor!).toBeLessThan(4); });
  test("a sound valve is shut within 5 s, and the reactor hardly cools", () => { const r = after("sound", {}, 22); expect(now(r)).toMatchObject({ gate: 0, steam: 0 }); expect(told(r)).toMatch(/Shut, 2\.\d s after the order/); r.go(200); expect(v.hot - now(r).reactor!).toBeLessThan(3); });
  test("without steam pressing on it, weak gas shuts the gate as well: so the full way in an outage would not have told either", () => { const r = after("leaked", { order: "shut" }, 0); r.go(10); expect(now(r).gate).toBe(0); expect(r.cannot("order", "auto")).toBeTruthy(); });
});

test("many short calls end where one long one does", () => { const r = begin(); for (let i = 0; i < 2400; i++) r.go(1 / 60); expect(Math.abs(now(r).pressure! - now(after("leaked", {}, 40)).pressure!)).toBeLessThan(.01); });
test("every start, every setting and every reading holds, and nothing leaves what its joint can do", () => {
  for (const { id } of simulation.starts) for (const s of simulation.settings) for (const o of s.options) { const r = after(id, { [s.id]: o.id }, 0); for (let i = 0; i < 12; i++) { r.go(7.3); const is = now(r); for (const x of simulation.readings) expect(is[x.id]).toBeWithin(x.from, x.to + 1e-9); } }
});

describe("values that cannot be", () => {
  const why = (change: Record<string, unknown>) => { try { simulation.begin({ ...ours, ...change } as Values, "sound"); return "ran"; } catch (e) { return (e as Error).message; } };
  test.each([
    ["a stroke that nobody states", { stroke: undefined }, "stroke (m) is not stated"], ["a pressure in MPa", { gas: 17.2 }, "impossible"], ["a gate that falls through", { seat: .7 }, "fall through"], ["a gate that stays in the way", { stroke: .6 }, "in the way"],
    ["less friction at rest than when it slides", { standing: .3 }, "less than when it slides"], ["a test of nearly the whole way", { test: .5, ends: .29 }, "small part"], ["reactor water colder than the steam", { hot: 500 }, "colder than the steam"],
    ["a table that is too short", { ts: [300, 400] }, "2 points"], ["one number for a table", { rs: 5 }, "a list of numbers is needed"], ["no number", { bore: NaN }, "impossible"],
  ] as [string, Record<string, unknown>, string][])("%s", (_, change, says) => { expect(why(change)).toContain(says); });
});
