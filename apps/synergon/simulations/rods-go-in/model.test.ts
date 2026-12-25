// The run of the shutdown rods, held against results of the plant they belong to (LFR-01, our own simulated plant), against a published calculation, and against values that cannot be.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { card, facts } from "../../generator/component-cards.ts";
import { simulationValues } from "../../generator/simulations.ts";
import { COMMON, read } from "@shared/components";
import type { Settings, Values } from "../../shared/simulation.ts";
import { bodies, drag, fills, given, lead, pull, simulation } from "./model.ts";

const lib = read([import.meta.dir + "/..", COMMON]), rods = card(lib, "lead-shutdown-rods", ""), own = facts(lib, lib.comps.get("rods-go-in")!);
const ours = simulationValues(simulation, rods, own, lib.words), v = given(ours);
const begin = (start: string, values: Values = ours) => simulation.begin(values, start), now = (r: ReturnType<typeof begin>) => r.read() as Record<string, number>;
const told = (r: ReturnType<typeof begin>) => r.notes().map((x) => x.text).join("\n");
const within = (x: number | undefined, at: number, by: number, what = "") => expect(x, what).toBeWithin(at - by, at + by + 1e-9);
/** Both rods hang, and nothing comes by itself: whoever sets the magnets is not overruled by the start. */
const free = (values: Values = ours) => { const r = begin("both", values); r.set({ order: "hold" }); return r; };
/** The order, after the pumps have had time to come to what is set. */
const ordered = (set: Settings = {}, change: Record<string, number> = {}) => { const r = free({ ...ours, ...change } as Values); r.set(set); r.go(10); r.set({ order: "go" }); return r; };
/** Seconds from the order until a rod is in. */
const falls = (which: "heavy" | "light", set: Settings = {}, change: Record<string, number> = {}) => { const r = ordered(set, change); for (let i = 1; i <= 2000; i++) { r.go(.02); if (now(r)[which]! >= 1400 - 1e-6) return i * .02; } return Infinity; };
const HEAT = (C: number) => ({ heat: C + 273.15 });

describe("against the plant itself", () => {
  // What LFR-01's own law gave: seconds from the order until in, and the share of the way at some moments.
  // Its whole unit gives the same shares 0.1 s later, because its protection notices the order one step after it was given.
  const table = [[550, "run", 2.48, 1.46, Infinity], [550, "low", 2.36, 1.42, 5.3], [550, "off", 2.34, 1.42, 5.2], [420, "run", 2.6, 1.48, Infinity], [420, "off", 2.44, 1.44, 7.5], [335, "run", 2.68, 1.5, Infinity], [335, "off", 2.52, 1.46, 15.74]] as const;
  test.each(table.filter(([C, pumps]) => !(C !== 550 && pumps === "off")).map((x) => [...x]))("%d degrees, pumps %s: both rods take the same time as there", (C, pumps, heavy, light) => { within(falls("heavy", { pumps: pumps as string }, HEAT(C as number)), heavy as number, .1); within(falls("light", { pumps: pumps as string }, HEAT(C as number)), light as number, .1); });
  test("without its tungsten the heavy rod sinks only when the pumps are still, as there", () => {
    for (const [C, pumps, , , bare] of table) { const at = falls("heavy", { missing: "tungsten", pumps }, HEAT(C)); if (bare === Infinity) expect(at).toBe(Infinity); else within(at, bare, bare * .1, `${C} ${pumps}`); }
  });
  test("on the way they are where the plant has them", () => { const r = ordered(); let t = 0; for (const [at, heavy, light] of [[1, 8.9, 54.3], [1.5, 32.4, 100], [2, 65.1, 100]] as const) { r.go(at - t); t = at; within(now(r).heavy! / 14, heavy, 3, `heavy at ${at}`); within(now(r).light! / 14, light, 3, `light at ${at}`); } });
});

describe("what was asked of it before it was built", () => {
  test("half a second long nothing moves", () => { const r = ordered(); r.go(.44); expect(now(r)).toMatchObject({ heavy: 0, light: 0 }); r.go(.12); expect(now(r).light).toBeGreaterThan(0); });
  test("what the page states: 2.5 and 1.45 s, 2.5 in a test at 400 °C and 20 %", () => {
    const say = (name: string) => rods.facts.find((f) => f.name === name)!.value as number;
    within(falls("heavy"), say("heavy-fall"), .1); within(falls("light"), say("light-fall"), .1); within(falls("heavy", { pumps: "low" }, HEAT(400)), say("test-fall"), .1); within(falls("heavy", {}, HEAT(335)), 2.7, .2);
  });
  test("without tungsten, pumps running: in 30 s it does not move 10 mm", () => { const r = ordered({ missing: "tungsten" }); r.go(30); expect(now(r).heavy).toBeLessThan(10); });
  test("without tungsten, pumps still: in after 5.1 s, half a second more or less", () => within(falls("heavy", { missing: "tungsten", pumps: "off" }), 5.1, .5));
  test("spring and latch gone while it is in: the light rod is out again in 0.6 to 1.6 s", () => { const r = begin("spring"); r.go(4); expect(now(r).light).toBe(1400); let t = 0; for (; now(r).light! > 0 && t < 20; t += .02) r.go(.02); expect(t).toBeWithin(.6, 1.6); });
});

describe("its laws", () => {
  test("the forces are those the page states", () => { const b = bodies(v); within(pull(v, b.heavy, 0, 0), 318, 2); within(pull(v, b.bare, 0, 0), 39, 1); within(pull(v, b.heavy, 0, 0) - pull(v, b.heavy, 0, 1), 40, .5); within(-pull(v, b.loose, 0, 0), 878, 3); within(pull(v, b.light, v.stroke, 1), 82, 3); });
  test("with drag as great as its pull a rod goes on evenly", () => { const b = bodies(v).heavy, speed = Math.sqrt(pull(v, b, 0, 0) / (lead(v) * v.section)) * (1 - fills(v)); within(drag(v, speed), pull(v, b, 0, 0), 1e-6); });
  test("a broken spring does not matter to the heavy rod, nor missing tungsten to the light one", () => { within(falls("heavy", { missing: "spring" }), falls("heavy"), 1e-9); within(falls("light", { missing: "tungsten" }), falls("light"), 1e-9); });
  test("in water, which weighs a tenth, both would fall at once", () => expect(falls("heavy", { missing: "tungsten" }, { line: 5000, slope: 5 })).toBeLessThan(1.6));
});

describe("what a visitor sees", () => {
  test("every reading stays on its scale through every start and every setting", () => {
    const off = new Set<string>();
    for (const { id } of simulation.starts) for (const s of simulation.settings) for (const o of s.options) { const r = begin(id); for (let i = 0; i < 160; i++) { if (i === 60) r.set({ [s.id]: o.id }); r.go(.25); const at = now(r); for (const x of simulation.readings) if (!(at[x.id]! >= x.from - 1e-9 && at[x.id]! <= x.to + 1e-9)) off.add(`${id} ${o.id}: ${x.id} ${at[x.id]}`); } }
    expect([...off]).toEqual([]);
  });
  test("the picture moves as far as the model has it", () => {
    const size = (file: string, a: string, b: string) => (Bun.TOML.parse(readFileSync(`${import.meta.dir}/../../assets/lead-shutdown-rods/params/${file}.toml`, "utf8")) as Record<string, Record<string, { value: number }>>)[a]![b]!.value;
    expect([v.stroke, v.step * 1000, v.way, v.latch]).toEqual([size("rods", "rod", "stroke"), size("around", "beads", "step"), size("around", "aside", "way"), size("rods", "latch", "travel")]);
  });
  test("the first start, in its first half minute: light in first, heavy a second later, then out, and without tungsten it stays", () => {
    expect(simulation.starts[0]!.id).toBe("both"); const r = begin("both");
    r.go(3); expect(now(r)).toMatchObject({ heavy: 0, light: 0, latch: 15 }); r.go(2); expect(now(r).light).toBe(1400); expect(now(r).heavy).toBeWithin(700, 1100); r.go(2); expect(now(r)).toMatchObject({ heavy: 1400, light: 1400, latch: 0 });
    r.go(5.2); expect(now(r)).toMatchObject({ heavy: 0, light: 0, aside: 0 }); r.go(12.8); expect(now(r)).toMatchObject({ heavy: 0, light: 1400, aside: 430 });
    for (const words of ["Shut down!", "The light rod is in, 1.", "The heavy rod is in, 2.", "come down and fetch", "The tungsten is taken off", "has not moved"]) expect(told(r)).toContain(words);
  });
  test("the magnet stays above while the rod falls, and brings it back up", () => { const r = ordered(); r.go(4); expect(now(r)).toMatchObject({ magnet1: 0, heavy: 1400 }); r.set({ order: "hold" }); r.go(1.6); expect(now(r).magnet1).toBeGreaterThan(1300); r.go(4); expect(now(r)).toMatchObject({ magnet1: 0, heavy: 0, light: 0 }); });
  test("ordered while the rods are drawn out, they go in from where they are", () => { const r = ordered(); r.go(4); r.set({ order: "hold" }); r.go(3); expect(now(r).heavy).toBeWithin(400, 1000); r.set({ order: "go" }); r.go(3); expect(now(r)).toMatchObject({ heavy: 1400, light: 1400 }); });
  test("tungsten is only taken off or put on while the rod hangs above", () => { const r = ordered(); r.go(4); expect(r.cannot("missing", "tungsten")).toBeTruthy(); r.set({ missing: "tungsten" }); expect(r.settings.missing).toBe("nothing"); r.set({ order: "hold" }); r.go(8); expect(r.cannot("missing", "tungsten")).toBeUndefined(); });
  test("where the tungsten is left behind it stays, however far the rod sinks", () => { const r = ordered({ missing: "tungsten", pumps: "off" }); r.go(17); const x = now(r); expect(x.heavy).toBe(1400); expect(x.behind).toBe(x.heavy); });
  test("whoever gives an order themselves is not overruled by the start", () => { const r = begin("both"); r.go(1); r.set({ order: "go" }); r.go(20); expect(r.settings).toMatchObject({ order: "go", missing: "nothing" }); });
});

test("many short calls end where one long one does", () => { const r = begin("both"); for (let i = 0; i < 1080; i++) r.go(1 / 60); const a = now(r), b = begin("both"); b.go(18); for (const k of ["heavy", "light", "aside"]) within(a[k], now(b)[k]!, 1); });

describe("values that cannot be", () => {
  const why = (change: Record<string, unknown>) => { try { begin("both", { ...ours, ...change } as Values); return "ran"; } catch (e) { return (e as Error).message; } };
  test.each([
    ["a way that nobody states", { stroke: undefined }, "is not stated"], ["frozen lead", { heat: 590 }, "impossible"], ["a rod as wide as its tube", { bore: .1129 }, "does not fit"], ["more tungsten than rod", { ballastKg: 300 }, "more than the whole rod"], ["a spring that grows stronger", { springEnd: 3000 }, "gets weaker"],
  ] as [string, Record<string, unknown>, string][])("%s", (_, change, says) => { expect(why(change)).toContain(says); });
});
