// The run of the vessel's air cooling, held against results of the plant it belongs to (LFR-01, our own simulated plant), against its own account of the heat, and against values that
// cannot be.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { card, facts } from "../../generator/component-cards.ts";
import { simulationValues } from "../../generator/simulations.ts";
import { COMMON, read } from "@shared/components";
import type { Values } from "../../shared/simulation.ts";
import { cooling, decay, given, leaf, outer, simulation, way } from "./model.ts";

const lib = read([import.meta.dir + "/..", COMMON]), air = card(lib, "vessel-air-cooling", ""), own = facts(lib, lib.comps.get("days-on-air")!);
const ours = simulationValues(simulation, air, own, lib.words), v = given(ours), HOUR = 3600, ZERO = 273.15;
const begin = (start = "alone", values: Values = ours) => simulation.begin(values, start);
/** Temperatures in °C here, as people read them. */
const now = (r: ReturnType<typeof begin>) => { const x = r.read() as Record<string, number>; return { ...x, mean: x.mean! - ZERO, coldest: x.coldest! - ZERO, leaves: x.leaves! - ZERO } as Record<string, number>; };
const told = (r: ReturnType<typeof begin>) => r.notes().map((x) => x.text).join("\n");
/** Hours until something is so. */
const until = (r: ReturnType<typeof begin>, so: (x: Record<string, number>) => boolean) => { for (let i = 0; i < 60 * 200; i++) { if (so(now(r))) return r.time / HOUR; r.go(60); } return Infinity; };
const within = (x: number | undefined, at: number, by: number, what = "") => expect(x, what).toBeWithin(at - by, at + by + 1e-9);
/** Dampers left open from the first second, for nobody comes. */
const open = (outside = "mild") => { const r = begin(); r.set({ dampers: "open", outside }); return r; };

describe("against the plant itself", () => {
  // What LFR-01's own lead side gave, all power lost at full power and with it the lead pumps, no water in the generators: hours, lead on average, bottom, heat to the air and of
  // the core in kW.
  const A = [[1, 496.7, 478.5, 805, 1965], [6, 532.2, 519.4, 906, 1144], [12, 540.5, 528.7, 931, 936], [24, 527.3, 516.6, 894, 760], [36, 503.4, 493.3, 826, 670], [48, 478.8, 469.3, 759, 611], [60, 456.3, 447.2, 700, 568], [72, 436.5, 427.8, 649, 533], [96, 404.2, 396.1, 569, 481], [120, 379.5, 371.8, 510, 442]];
  const B = [[66, 452.4, 443.8, 602, 550], [72, 447.9, 439.4, 592, 533], [84, 437.9, 429.6, 570, 505], [96, 427.4, 419.4, 547, 481], [120, 406.9, 399.3, 503, 442]];
  const C = [[1, 495], [6, 523.4], [12, 524.6], [24, 501.6], [36, 471.8], [48, 443.8], [60, 419.2], [72, 398.3], [96, 364.9], [120, 339.9]];
  const hold = (r: ReturnType<typeof begin>, table: number[][], mean: number, low: number) => { for (const [h, m, b, takes, makes] of table as [number, number, number, number, number][]) { r.go(h * HOUR - r.time); const x = now(r); within(x.mean, m, mean, `mean at ${h}`); if (h >= 6) within(x.coldest, b, low, `coldest at ${h}`); within(x.takes! / takes, 1, .03, `air at ${h}`); within(x.makes! / makes, 1, .01, `core at ${h}`); } };
  test("dampers open", () => hold(open(), A, 5, 6));
  test("it is hottest after twelve hours, and the bottom is at the alarm after four and a half days", () => {
    const r = open(); let best = [0, 0]; while (r.time < 200 * HOUR && now(r).coldest! >= 380) { const m = now(r).mean!; if (m > best[0]!) best = [m, r.time / HOUR]; r.go(600); }
    within(best[0], 540.5, 5); within(best[1], 12.2, 1.5); within(r.time / HOUR, 111.2, 5);
  });
  test("half open from the 60th hour, as the first start does by itself", () => hold(begin(), B, 5, 6));
  test("at -20 °C outside", () => { const r = open("winter"); for (const [h, m] of C as [number, number][]) { r.go(h * HOUR - r.time); within(now(r).mean, m, 5, `mean at ${h}`); } });
  test("from the third day: 21.7 h until the bottom has 380 °C with open dampers, 12.6 h until the hot side has 480 with shut ones", () => {
    within(until(begin("third"), (x) => x.coldest! < 380) / 21.66, 1, .12);
    const hours = until(begin("shut"), (x) => x.hot! - ZERO > 480); within(hours / 12.62, 1, .12);
    const r = begin("third"); r.set({ dampers: "half" }); r.go(60 * HOUR); within(now(r).mean, 388.3, 5); expect(now(r).coldest!).toBeGreaterThan(374);
  });
});

describe("the law of the air", () => {
  // the plant's own function, the inner vessel's outside at the given temperature
  test("0.65 MW at 420 °C, 1.04 at 550, 87 % half open, 16 % shut", () => {
    const at = (wall: number, damper: number, outside = 288.15) => { const c = cooling({ ...v, drop: 0 }, wall + ZERO, way(v, damper), outside); return c; };
    within(at(420, 1).mw, .65, .002); within(at(420, 1).rise, 130, .5); within(at(420, 1).flow, 4.97, .03); within(at(550, 1).mw, 1.04, .003); within(at(420, .5).mw / .65, .867, .003); within(at(420, .2).mw / .65, .671, .003); within(at(420, 0).mw / .65, .165, .003);
  });
  // what the plant's own function gives: airCooling(420, 1, 15) and airCooling(550, 1, 15)
  test("with the lead itself at 420 and 550 °C it is 0.612 and 0.968 MW", () => { for (const [lead, mw] of [[420, .6123], [550, .968]] as const) within(cooling(v, lead + ZERO, 1, 288.15).mw, mw, .001); });
  test("the outer vessel is far colder than the lead, and with shut dampers more than 100 K hotter than with open ones", () => {
    const at = (lead: number, damper: number) => { const open = way(v, damper); return outer(v, lead + ZERO, cooling(v, lead + ZERO, open, 288.15).mw) - ZERO; };
    within(at(420, 1), 239, 3); within(at(550, 1), 376, 3); within(at(420, 0), 397, 3); within(outer(v, 420 + ZERO, 0), 420 + ZERO, .01);
    const r = begin("shut"), before = now(r).hangs!; r.set({ dampers: "open" }); r.go(HOUR); expect(before - now(r).hangs!).toBeGreaterThan(15);
  });
  test("one duct blocked leaves 99 % of the heat, three 94", () => { const c = (fact: string) => cooling({ ...v, drop: 0 }, 420 + ZERO, air.facts.find((f) => f.name === fact)!.value as number, 288.15).mw / .65; within(c("blocked-way"), .99, .004); within(c("three-blocked-way"), .94, .01); });
  test("a leaf is 66 degrees shut when half the way is open, and wide open and quite shut at the ends", () => { within(leaf(v, .5), 66, 2); within(leaf(v, 1), 0, 1e-6); expect(leaf(v, 0)).toBeWithin(83, 90); });
  test("the core makes 1.96 MW after an hour and 0.53 on the third day", () => { within(decay(v, HOUR), 1.96, .03); within(decay(v, 72 * HOUR), .533, .005); });
});

test("the lead keeps what the core makes and the air does not take", () => {
  const r = open(), keeps = v.hotKeeps + v.upperKeeps + v.coldKeeps + v.lowKeeps; r.go(6 * HOUR); let made = 0, taken = 0; const at = now(r).mean!;
  for (let i = 0; i < 24 * 60; i++) { const a = now(r); r.go(60); const b = now(r); made += (a.makes! + b.makes!) / 2 * 60; taken += (a.takes! + b.takes!) / 2 * 60; }
  within(((now(r).mean! - at) * keeps * 1000 - (made - taken)) / (24 * HOUR), 0, 5);
});

describe("what a visitor sees", () => {
  test("every reading stays on its scale through every start and every setting", () => {
    const off = new Set<string>();
    for (const { id } of simulation.starts) for (const s of simulation.settings) for (const o of s.options) { const r = begin(id); for (let i = 0; i < 180; i++) { if (i === 20) r.set({ [s.id]: o.id }); r.go(HOUR); const at = r.read() as Record<string, number>; for (const x of simulation.readings) if (!(at[x.id]! >= x.from - 1e-9 && at[x.id]! <= (x.end ?? x.to) + 1e-9)) off.add(`${id} ${o.id}: ${x.id} ${at[x.id]}`); } }
    expect([...off]).toEqual([]);
  });
  test("the picture moves as far as the model has it", () => {
    const size = (file: string, a: string, b: string) => (Bun.TOML.parse(readFileSync(`${import.meta.dir}/../../assets/vessel-air-cooling/params/${file}.toml`, "utf8")) as Record<string, Record<string, { value: number | number[] }>>)[a]![b]!.value, reading = (id: string) => simulation.readings.find((r) => r.id === id)!;
    expect(v.step).toBe(size("air", "arrows", "step") as number); expect(reading("arrowDown").to).toBe(v.step); expect([reading("hangs").from, reading("hangs").to]).toEqual(size("vessel", "guard", "grows") as number[]); expect(reading("leaf").to).toBe(size("damper", "leaf", "turn") as number);
  });
  test("the first start, in its first half minute: hotter for half a day, cooler, and at half dampers a third less air with nearly the same heat", () => {
    expect(simulation.starts[0]!.id).toBe("alone"); const r = begin(), second = simulation.speeds![0]!; r.go(HOUR); const first = now(r).mean!; r.go(12 * HOUR); expect(now(r).mean!).toBeGreaterThan(first + 25);
    r.go(60 * HOUR - r.time); const a = now(r); r.go(HOUR); const b = now(r); expect(b.flow! / a.flow!).toBeLessThan(.67); expect(b.takes! / a.takes!).toBeGreaterThan(.84); expect(b.leaves!).toBeGreaterThan(a.leaves! + 40);
    expect(r.time / second).toBeLessThan(20); r.go(30 * second - r.time);
    for (const words of ["The lead gets hotter", "takes more than the core makes", "half shut by hand"]) expect(told(r)).toContain(words);
  });
  test("whoever moves the dampers themselves is not overruled later", () => { const r = begin(); r.go(HOUR); r.set({ dampers: "open" }); r.go(80 * HOUR); expect(r.settings.dampers).toBe("open"); });
  test("shut from the third day the lead heats up until the switch opens the dampers, and above 480 °C nobody can shut them", () => {
    const r = begin("shut"); expect(r.settings.dampers).toBe("shut"); while (r.settings.dampers === "shut" && r.time < 60 * HOUR) r.go(60); expect(told(r)).toContain("springs open them"); expect(r.cannot("dampers", "half")).toBeTruthy(); r.set({ dampers: "shut" }); expect(r.settings.dampers).toBe("open");
    r.go(48 * HOUR); expect(r.cannot("dampers", "shut")).toBeUndefined();
  });
  test("where the lead begins to freeze the calculation ends, and says so", () => { const r = begin("winter"); r.go(400 * HOUR); expect(told(r)).toContain("begins to freeze"); const a = now(r).mean; r.go(HOUR); expect(now(r).mean).toBe(a); expect(r.cannot("dampers", "shut")).toBeTruthy(); });
});

test("with open dampers the alarm comes after four and a half days and the freezing after about eight, as the page says", () => { const r = open(); within(until(r, (x) => x.coldest! < 380) / 24, 4.5, .25); within(until(r, (x) => x.coldest! <= 327.01) / 24, 8, .5); });
test("many short calls end where one long one does", () => { const a = begin(), b = begin(); for (let i = 0; i < 1800; i++) a.go(14400 / 60); b.go(1800 * 240); for (const k of ["mean", "coldest", "flow", "arrowDown"]) within(now(a)[k], now(b)[k]!, 1e-6); });

describe("values that cannot be", () => {
  const why = (change: Record<string, unknown>) => { try { begin("alone", { ...ours, ...change } as Values); return "ran"; } catch (e) { return (e as Error).message; } };
  test.each([
    ["a heat that nobody states", { heat: undefined }, "is not stated"], ["a wall in degrees Celsius", { wall: 420 }, "impossible"], ["a hotter wall that gives less", { hotHeat: .5 }, "more heat"], ["a group without its rate", { rates: v.rates.slice(1) }, "23 groups"], ["an alarm below freezing", { alarm: 590 }, "follow one another"],
  ] as [string, Record<string, unknown>, string][])("%s", (_, change, says) => { expect(why(change)).toContain(says); });
});
