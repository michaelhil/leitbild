// The run of the lead-heated steam generator, held against results of the plant it belongs to (LFR-01, our own simulated plant), against a law of other people's measurements,
// against its own account of the heat, and against values that cannot be.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { card, facts } from "../../generator/component-cards.ts";
import { simulationValues } from "../../generator/simulations.ts";
import { COMMON, read } from "@shared/components";
import type { Values } from "../../shared/simulation.ts";
import { BEFORE, given, leadFilm, simulation } from "./model.ts";

const lib = read([import.meta.dir + "/..", COMMON]), unit = card(lib, "spiral-tube-steam-generator", ""), own = facts(lib, lib.comps.get("lead-freezes-on-tubes")!);
const ours = simulationValues(simulation, unit, own, lib.words), v = given(ours);
const begin = (start = "cold", values: Values = ours) => simulation.begin(values, start), now = (r: ReturnType<typeof begin>) => { const x = r.read() as Record<string, number>; return { ...x, outC: x.out! - 273.15, coldC: x.coldest! - 273.15, steamC: x.steam! - 273.15 } as Record<string, number>; };
const told = (r: ReturnType<typeof begin>) => r.notes().map((x) => x.text).join("\n");
/** At rest at this load, hot feedwater: whoever sets something first is not overruled by the start. */
const well = (load: string, values: Values = ours) => { const r = begin("cold", values); r.set({ load }); r.go(400); return r; };
/** So many seconds after the feedwater has gone cold. */
const after = (start = "cold", seconds = 0, values = ours) => { const r = begin(start, values); r.go(BEFORE + seconds); return r; };
const within = (x: number | undefined, at: number, by: number, what = "") => expect(x, what).toBeWithin(at - by, at + by + 1e-9);

describe("against the plant itself", () => {
  // What LFR-01's own steam generator gave, with its pressure held at 16.75 MPa: seconds after the feedwater went cold, heat in MW, lead that
  // leaves, coldest tube and steam in degrees Celsius, frozen lead in kg, share of the outermost turn that is shut in per cent.
  type Row = readonly (readonly [number, number, number, number, number, number, number])[];
  const half170: Row = [[10, 11.02, 403.4, 309.6, 547.3, 23.1, 5.4], [20, 11.74, 388.8, 294.8, 546.4, 54.5, 11.8], [30, 12.09, 380.6, 284.7, 545.1, 96.8, 20.1], [60, 12.57, 367.9, 273.1, 541.5, 208.3, 33.5], [120, 12.85, 360, 273.1, 538.4, 265.5, 44.3], [300, 12.92, 358.1, 273.1, 537.6, 287.8, 48.2]];
  const half230: Row = [[10, 10.32, 409.6, 330.7, 547.1, 0, 0], [20, 10.81, 398.6, 324.5, 546.3, 0, 0], [30, 11.09, 391.9, 320.8, 545.3, 0, 0], [60, 11.43, 382.9, 320.9, 543, 12.3, 3], [120, 11.63, 377.9, 315, 541.1, 27.1, 6.3], [300, 11.68, 376.6, 313.3, 540.4, 32.1, 7.3]];
  const full170: Row = [[10, 22.16, 402.3, 291.1, 532.3, 57.8, 13.1], [20, 23.33, 386.9, 276.3, 518.9, 134.8, 28.7], [30, 23.83, 379, 267.8, 508.7, 204.3, 37.8], [60, 24.41, 369.9, 263.2, 495.6, 308.5, 53.1], [120, 24.53, 367.8, 263.2, 492, 339.7, 56.7], [300, 24.54, 367.7, 263.2, 491.8, 341.9, 56.9]];
  const steady = (load: string) => now(well(load));
  test("full load: heat, lead that leaves, steam", () => { const x = steady("full"); within(x.heat, 17.42, .35); within(x.outC, 420.6, 3); within(x.steamC, 530.6, 8); expect(x.solid).toBe(0); });
  test("half load: the same, and nothing frozen", () => { const x = steady("half"); within(x.heat, 8.93, .18); within(x.outC, 417.3, 3); within(x.coldC, 383.4, 5); expect(x.solid).toBe(0); });
  // The room that the numbers get was fixed before the run was written: 12 % of the settled mass, 6 points of the way, 4 K for the lead once it has settled.
  const along = (load: string, feedwater: number, rows: Row, mass: number) => { const r = well(load, { ...ours, feedCold: feedwater + 273.15 }); r.set({ feedwater: "cold" }); let t = 0; for (const [at, , out, cold, , kg, shut] of rows) { r.go(at - t); t = at; const x = now(r); if (at >= 30) { within(x.solid, kg, mass, `frozen at ${at}`); within(x.shut, shut, 6, `shut at ${at}`); } if (at === 300) { within(x.outC, out, 4, "lead that leaves"); within(x.coldC, cold, 10, "coldest tube"); } } };
  test("half load, feedwater of 170 °C: the crust grows as it does there", () => along("half", 170, half170, .12 * 287.8));
  test("half load, feedwater of 230 °C: a thin crust", () => along("half", 230, half230, .15 * 32.1));
  test("full load, feedwater of 170 °C: more of it", () => along("full", 170, full170, .12 * 341.9));
  test("freezing begins within five seconds of the time there", () => { const r = after("cold"); let t = 0; for (; now(r).solid! < 1 && t < 60; t += .5) r.go(.5); expect(t).toBeLessThan(5 + 3); });
  test("hot feedwater melts all of it in less than ten seconds there, and here in about that", () => { const r = after("cold", 400); r.set({ feedwater: "hot" }); let t = 0; for (; now(r).solid! > 0 && t < 60; t += .5) r.go(.5); within(t, 8, 5); });
  test("when the feedwater stops at full load, half of the heat is gone after five seconds", () => { const r = well("full"); const before = now(r).heat!; r.set({ valve: "shut" }); let t = 0; for (; now(r).heat! > before / 2 && t < 60; t += .5) r.go(.5); within(t, 5.5, 3); });
});

describe("its laws", () => {
  // Measurements by others follow Nu = Pe^0.5 for Peclet numbers from 100 to 10,000 (a review of 2023, https://www.mdpi.com/1996-1073/16/1/387). Ours is another law, from mercury.
  // At our own Pe of 91 there is no measurement; so this shows how far two laws lie apart, not that either is right for us.
  test("heat from the lead: at Peclet 100 to 1,000 it lies within a fifth of a law of other measurements, and below it", () => {
    const at = 16e-3 / 17.4, pe = 91; for (const [Pe, ratio] of [[100, .90], [300, .82], [1000, .87]] as const) { const nu = leadFilm(v, Pe / pe) * at; within(nu / Math.sqrt(Pe), ratio, .04, `Pe ${Pe}`); }
  });
  test("what the lead loses the water gets, once nothing changes", () => { for (const r of [well("half"), begin("cold")]) { r.go(900); const x = now(r); within(v.flow * .5 * v.leadTakes / 100 * (v.leadIn - x.out!) / 1000, x.heat!, .03); } });
  test("feedwater hotter than freezing lead never freezes any, at any load", () => { for (const load of ["full", "half"]) { const r = well(load); expect(now(r).solid).toBe(0); expect(now(r).coldC).toBeGreaterThan(335); } });
  test("with 30 % less heat from the lead the crust comes sooner and is thicker: it is uncertain, and by how much", () => {
    const worse = { ...ours, still: v.still * .7, moving: v.moving * .7 }, better = { ...ours, still: v.still * 1.3, moving: v.moving * 1.3 }, [a, b, c] = [worse, ours, better].map((x) => now(after("cold", 120, x)).solid!); expect(a!).toBeGreaterThan(b!); expect(b!).toBeGreaterThan(c!); expect(c!).toBeGreaterThan(20);
  });
  test("the kilograms the page names: about 290 in the end, 250 or 370 with heat that passes 30 % better or worse", () => {
    const end = (by: number) => now(after("cold", 600, { ...ours, still: v.still * by, moving: v.moving * by })).solid!;
    within(end(1), 290, 5); within(end(1.3), 250, 5); within(end(.7), 370, 5); expect(simulation.misses.join(" ")).toContain("about 290 kg freeze in the end; if the heat passes 30 % better or worse, it is about 250 or 370 kg");
  });
});

describe("what a visitor sees", () => {
  test("every reading stays on its scale through every start and every setting", () => {
    const off = new Set<string>();
    for (const { id } of simulation.starts) for (const s of simulation.settings) for (const o of s.options) { const r = begin(id); for (let i = 0; i < 200; i++) { if (i === 60) r.set({ [s.id]: o.id }); r.go(2); const at = now(r); for (const x of simulation.readings) if (!(at[x.id]! >= x.from - 1e-9 && at[x.id]! <= x.to + 1e-9)) off.add(`${id}, ${s.id} ${o.id}: ${x.id} ${at[x.id]}`); } }
    expect([...off]).toEqual([]);
  }, 60_000);
  test("the picture moves as far as the model has it", () => {
    const size = (file: string, a: string, b: string, i?: number) => { const x = (Bun.TOML.parse(readFileSync(`${import.meta.dir}/../../assets/spiral-tube-steam-generator/params/${file}.toml`, "utf8")) as Record<string, Record<string, { value: number | number[] }>>)[a]![b]!.value; return Array.isArray(x) ? x[i!]! : x; };
    expect([v.step * 1000, v.slope, v.thin, v.full, v.hidden]).toEqual([size("around", "beads", "step"), size("around", "crust", "slope"), size("around", "crust", "under"), size("around", "crust", "shut"), size("around", "lead", "sheet", 1) + size("unit", "look", "gap") - size("around", "lead", "sheet", 0)]);
    expect(v.hidden + v.slope).toBeCloseTo(size("around", "crust", "travel"), 6); for (const [i, end] of [.02, .05, .1].entries()) { expect(size("around", "crust", "lengths", i)).toBe(end); expect(v.shares.slice(0, i + 1).reduce((a, b) => a + b, 0)).toBeCloseTo(end, 6); }
  });
  test("the first start, in its first half minute at its own speed: lead freezes, the way narrows, the lead that leaves is told", () => {
    expect(simulation.starts[0]!.id).toBe("cold"); const r = begin(), fast = simulation.speeds![0]!; r.go(3 * fast); expect(now(r).solid).toBe(0); r.go(27 * fast); const x = now(r); expect(x.crust1).toBeGreaterThan(5); expect(x.shut).toBeGreaterThan(40); expect(x.outC).toBeGreaterThan(350);
    for (const words of ["lost all its heating", "Lead freezes on the outermost tubes", "solid from tube to tube", "below 380 °C: alarm"]) expect(told(r)).toContain(words);
  });
  test("heated feedwater melts the crust, and shutting the valve does too", () => {
    for (const wish of [{ feedwater: "hot" }, { valve: "shut" }] as Record<string, string>[]) { const r = after("cold", 200); expect(now(r).solid).toBeGreaterThan(100); r.set(wish); r.go(300); expect(now(r).solid).toBeLessThan(1); expect(told(r)).toContain("The crust has melted"); }
  });
  test("whoever sets something first is not overruled by the start", () => { const r = begin(); r.go(1); r.set({ load: "full" }); r.go(100); expect(r.settings).toEqual({ load: "full", feedwater: "hot", valve: "open" }); });
});

test("many short calls end where one long one does", () => { const r = begin("cold"); for (let i = 0; i < 3600; i++) r.go(1 / 60); const a = now(r), b = begin("cold"); b.go(60); for (const k of ["solid", "outC", "heat"]) within(a[k], now(b)[k]!, .5); });

describe("values that cannot be", () => {
  const why = (change: Record<string, unknown>) => { try { begin("cold", { ...ours, ...change } as Values); return "ran"; } catch (e) { return (e as Error).message; } };
  test.each([
    ["a flow that nobody states", { flow: undefined }, "is not stated"], ["pieces that do not make a whole tube", { shares: [.5, .4] }, "add up to 1"], ["tubes that touch", { across: .024 }, "touch each other"], ["a table with a point too few", { t: v.t.slice(1) }, "points"], ["lead that comes in solid", { freezes: 690, leadIn: 680 }, "solid"], ["one number for a list", { shares: 1 }, "a list of numbers"], ["feedwater in degrees Celsius", { feedCold: 170 }, "impossible"],
  ] as [string, Record<string, unknown>, string][])("%s", (_, change, says) => { expect(why(change)).toContain(says); });
});
