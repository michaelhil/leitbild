// The run of the pressurizer's relief valve, held against published measurements it was not given, against the facts of the valve, against its own account of
// steam, and against values that cannot be.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { card, facts } from "../../generator/component-cards.ts";
import { simulationValues } from "../../generator/simulations.ts";
import { COMMON, read } from "@shared/components";
import type { Settings, Values } from "../../shared/simulation.ts";
import { flow, given, most, moved, simulation, uncovered, type Inside } from "./model.ts";

const lib = read([import.meta.dir + "/..", COMMON]), valve = card(lib, "pressurizer-relief-valve", ""), own = facts(lib, lib.comps.get("stuck-relief")!);
const ours = simulationValues(simulation, valve, own, lib.words), v = given(ours), PSI = 6894.757;
const fact = (name: string) => valve.facts.find((f) => f.name === name)!.value;
/** Without what makes the pressure rise and without spray: only the valves and the heaters change it. */
const quiet = { ...ours, surge: 0, spray: 0 };
const begin = (start = "rise", values: Values = ours) => simulation.begin(values, start), now = (r: ReturnType<typeof begin>) => r.read() as Record<string, number>;
const after = (start: string, set: Settings, seconds: number) => { const r = begin(start); r.set(set); r.go(seconds); return r; }, told = (r: ReturnType<typeof begin>) => r.notes().map((x) => x.text).join("\n");
const round = (d: number) => Math.PI / 4 * d * d;

describe("against published measurements", () => {
  /** Seconds from the order until the disc stands at its other end, with a steady pressure in front. */
  const times = (psi: number) => {
    const p = psi * PSI; let s: Inside = { chamber: p, x: 0, up: true }, open = 0, shut = 0;
    while (s.x < v.lift && open < 5) { s = moved(v, s, p, .001); open += .001; } for (let i = 0; i < 2000; i++) s = moved(v, s, p, .001);
    s = { ...s, up: false }; while (s.x > 0 && shut < 5) { s = moved(v, s, p, .001); shut += .001; } return { open: v.coilOn + open, shut: v.coilOff + shut };
  };
  // The chamber, its holes and the times of the coil are those of the tested valve; the measured times were not used. It is no close match, and the tests say how far off it is.
  test("the tested valve opened in 0.33 and 0.40 s: ours is a quarter to two fifths quicker", () => { for (const [i, psi] of [2521, 2510].entries()) expect(times(psi).open / (fact("measured-opening") as number[])[i]!).toBeWithin(.6, .8); });
  test("it shut in 0.31 and 0.23 s: ours is slower, about as the maker's own calculation of 0.57 s", () => { for (const [i, psi] of [2521, 2510].entries()) { const { shut } = times(psi); expect(shut).toBeGreaterThan((fact("measured-shutting") as number[])[i]!); expect(shut / .57).toBeWithin(.85, 1.05); } });
  test("the steam of the tested valve, by the same law on its bore: within 2 % of one laboratory, whose tests the coefficient is from", () => expect(v.share * most(16.24e6) * round(1.3125 * .0254) / (fact("measured-flow") as number)).toBeWithin(.98, 1.02));
  test("the smaller valve, which it was not taken from: 5 to 12 % less than stated", () => expect(v.share * most(2270 * PSI) * round((1 + 5 / 32) * .0254) / (fact("smaller-flow") as number)).toBeWithin(.88, .95));
  test("the tailpipe with the flow of that smaller valve: within 15 K of the hottest reading in the accident", () => {
    const r = begin("rise", { ...quiet, bore: (1 + 5 / 32) * .0254, piston: .0404 }); r.set({ order: "open" }); r.go(60); expect(Math.abs(now(r).pipe! - (fact("tailpipe-recorded") as number))).toBeLessThan(15);
  });
});

test("fully open it lets out what the facts state", () => expect(Math.abs(flow(v, v.opens, v.lift, v.blockStroke) / v.rated - 1)).toBeLessThan(.005));
test("an open bore is all open, a shut one all shut, and half a rise leaves less than half shut", () => { expect(uncovered(.1, .1)).toBeCloseTo(round(.1), 9); expect(uncovered(.1, 0)).toBeCloseTo(0, 9); expect(uncovered(.1, .05) / round(.1)).toBeWithin(.6, .62); });
test("steam adds up: what has gone out is what the pressure fell by, and what the heaters made", () => {
  const r = begin("rise", quiet); r.set({ order: "open" }); const p0 = now(r).pressure!; let out = 0, made = 0;
  for (let i = 0; i < 6000; i++) { if (now(r).pressure! < v.heatersBelow / 1e6) made += v.heaters / v.boil * .01; r.go(.01); out += now(r).steam! * .01; }
  expect(Math.abs((p0 - now(r).pressure!) * v.capacity / (out - made) - 1)).toBeLessThan(.002);
});

describe("what a visitor sees", () => {
  test("every reading, and every mark on it, stays on its scale through both starts: so each is in the unit the page writes", () => {
    const off = new Set<string>(); for (const start of ["sticks", "rise"]) { const r = begin(start); for (let i = 0; i < 1200; i++) { const at = now(r); for (const x of simulation.readings) if (!(at[x.id]! >= x.from && at[x.id]! <= x.to)) off.add(`${start}: ${x.id} ${at[x.id]}`); r.go(.25); } }
    expect([...off]).toEqual([]); for (const x of simulation.readings) for (const m of x.marks ?? []) expect((ours as unknown as Record<string, number>)[m.need]!).toBeWithin(x.from, x.to);
  });
  test("the picture: the lamp's light is on while the coil has power, and the arrows leave the wall while steam flows, each as far as the model has it", () => {
    const r = begin("sticks"); expect(now(r)).toMatchObject({ light: 0, flows: 0 }); r.go(15); expect(now(r)).toMatchObject({ light: v.lampOut * 1000, flows: v.wall * 1000 }); r.go(30); expect(now(r)).toMatchObject({ light: 0, flows: v.wall * 1000 });
    r.set({ block: "shut" }); r.go(v.blockTime + 1); expect(now(r)).toMatchObject({ light: 0, flows: 0 });
    const size = (file: string) => Bun.TOML.parse(readFileSync(`${import.meta.dir}/../../assets/pressurizer-relief-valve/params/${file}.toml`, "utf8")) as Record<string, Record<string, { value: number | number[] }>>, { arrows } = size("line"), { lamp } = size("relief");
    expect([v.lampWay, v.lampOut, v.wall, v.arrow].map((x) => x * 1000)).toEqual([lamp!.way!.value, lamp!.out!.value, arrows!.wall!.value, (arrows!.at!.value as number[])[1]!] as number[]);
  });
  test("a normal opening: it opens at its pressure, shuts at its lower one, and the tailpipe stays above its alarm for minutes", () => {
    const r = begin(); r.go(15); expect(now(r)).toMatchObject({ lamp: v.volts }); expect(now(r).steam).toBeGreaterThan(v.heard); expect(now(r).lift).toBeCloseTo(v.lift * 1000, 6); r.go(30);
    expect(now(r)).toMatchObject({ lamp: 0, lift: 0, steam: 0 }); expect(told(r)).toContain("does not say that the valve is open"); r.go(180); expect(now(r).pipe).toBeGreaterThan(v.alarm);
  });
  test("the first start, within a minute: the lamp says shut, and flow, noise and the hot tailpipe say open", () => {
    expect(simulation.starts[0]!.id).toBe("sticks"); const r = after("sticks", {}, 60); expect(now(r)).toMatchObject({ lamp: 0 }); expect(now(r).steam).toBeGreaterThan(15); expect(now(r).pipe).toBeGreaterThan(v.alarm); expect(told(r)).toContain("The lamp says shut");
  });
  test("a pilot that sticks: the lamp is out, the disc is up, and the pressure falls below the shutdown and the emergency water", () => {
    const r = after("sticks", {}, 150); expect(now(r)).toMatchObject({ lamp: 0 }); expect(now(r).steam).toBeGreaterThan(v.heard); expect(now(r).lift).toBeCloseTo(v.lift * 1000, 6); expect(now(r).pressure).toBeLessThan(v.injection / 1e6);
    expect(r.notes().some((x) => x.grave === 2 && x.over === undefined && x.text.includes("The lamp says shut"))).toBe(true);
    r.set({ order: "shut" }); r.go(10); expect(now(r).steam).toBeGreaterThan(10);      // the switch does nothing: the coil has no power to lose
  });
  test("the block valve ends it, and the disc falls shut under its own spring; opened again, it blows again", () => {
    const r = after("sticks", {}, 60); r.set({ block: "shut" }); r.go(v.blockTime + 1); const { pressure } = now(r);
    expect(now(r)).toMatchObject({ block: 0, steam: 0, lift: 0 }); expect(told(r)).toContain("its spring drops it"); r.go(60); expect(now(r).pressure).toBeGreaterThanOrEqual(pressure!);
    r.set({ block: "open" }); r.go(15); expect(now(r).steam).toBeGreaterThan(10); expect(told(r)).toContain("without any order"); r.set({ valve: "shuts" }); r.go(2); expect(now(r).steam).toBe(0);
  });
  test("nearly half shut, the block valve hardly holds anything back: the bore of the relief valve is narrower", () => { const r = after("rise", { order: "open" }, 5), before = now(r).steam!; r.set({ block: "shut" }); r.go(v.blockTime * .4); expect(now(r).steam! / before).toBeGreaterThan(.97); });
  test("the pressure never falls below the one at which the loops boil", () => { const r = after("sticks", {}, 3600); expect(now(r).pressure).toBeCloseTo(v.hot / 1e6, 1); });
});

test("many short calls end where one long one does", () => { const r = begin(); for (let i = 0; i < 1200; i++) r.go(1 / 60); expect(Math.abs(now(r).pressure! - now(after("rise", {}, 20)).pressure!)).toBeLessThan(.001); });
test("every start, every setting and every reading holds, and nothing leaves what its joint can do", () => {
  for (const { id } of simulation.starts) for (const s of simulation.settings) for (const o of s.options) {
    const r = after(id, { [s.id]: o.id }, 0);
    for (let i = 0; i < 12; i++) {
      r.go(7.3); const is = now(r); for (const x of simulation.readings) expect(Number.isFinite(is[x.id])).toBe(true);
      expect(is.lift).toBeWithin(0, v.lift * 1000 + 1e-9); expect(is.pilot).toBeWithin(is.lift!, v.pilot * 1000 + 1e-9); expect(is.block).toBeWithin(0, v.blockStroke * 1000 + 1e-9);
    }
  }
});

describe("values that cannot be", () => {
  const why = (change: Record<string, unknown>) => { try { simulation.begin({ ...ours, ...change } as Values, "rise"); return "ran"; } catch (e) { return (e as Error).message; } };
  test.each([
    ["a bore that nobody states", { bore: undefined }, "bore (m) is not stated"], ["a pressure in MPa", { opens: 16.2 }, "impossible"], ["it shuts above where it opens", { shuts: 1.7e7 }, "in this order"], ["a piston no wider than the seat", { piston: .04 }, "never lifted"],
    ["a pilot that lifts less than the disc", { pilot: .01 }, "run into the pilot"], ["a chamber that fills as fast as it empties", { feed: .003 }, "fill as fast"], ["a surge the valve cannot take", { surge: 40 }, "more than the valve lets out"], ["a wedge that stays in the way", { blockStroke: .05 }, "in the way"],
    ["a table that is too short", { ts: [300, 400] }, "2 points"], ["one number for a table", { rhos: 5 }, "a list of numbers is needed"], ["no number", { lift: NaN }, "impossible"],
  ] as [string, Record<string, unknown>, string][])("%s", (_, change, says) => { expect(why(change)).toContain(says); });
});
