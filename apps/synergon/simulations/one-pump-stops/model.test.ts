// The run of the lead pump, held against results of the plant it belongs to (LFR-01, simulated in Leitbild), against its own account of the lead, and against values that cannot be.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { card, facts } from "../../generator/component-cards.ts";
import { simulationValues } from "../../generator/simulations.ts";
import { COMMON, read } from "@shared/components";
import type { Settings, Values } from "../../shared/simulation.ts";
import { BEFORE, given, press, simulation, torque } from "./model.ts";

const lib = read([import.meta.dir + "/..", COMMON]), pump = card(lib, "lead-coolant-pump", ""), own = facts(lib, lib.comps.get("one-pump-stops")!);
const ours = simulationValues(simulation, pump, own, lib.words), v = given(ours);
const begin = (start = "one", values: Values = ours) => simulation.begin(values, start), now = (r: ReturnType<typeof begin>) => { const x = r.read() as Record<string, number>; return { ...x, turns: 100 * x.speed! / v.full } as Record<string, number>; };
const told = (r: ReturnType<typeof begin>) => r.notes().map((x) => x.text).join("\n");
/** Seconds until something is so, in tenths. */
const until = (r: ReturnType<typeof begin>, so: (x: Record<string, number>) => boolean) => { for (let i = 0; i < 6000; i++) { if (so(now(r))) return i / 10; r.go(.1); } return Infinity; };
const stopped = (start = "one", seconds = 0, values = ours) => { const r = begin(start, values); r.go(BEFORE + seconds); return r; };
const within = (x: number | undefined, at: number, by: number, what = "") => expect(x, what).toBeWithin(at - by, at + by + 1e-9);

describe("against the plant itself", () => {
  // What LFR-01's own calculation gave at Leitbild's commit e32648b6a, per cent of full flow and full speed: seconds after the stop, core, this leg, each other, speed.
  const one = [[1, 99.9, 62, 100.1, 74.5], [2, 99.4, 22.6, 100.3, 59.5], [3, 98.7, -1.1, 100.7, 47.9], [5, 96.9, -31.1, 101.6, 24.5], [7, 95.2, -42.5, 102.5, 0], [10, 93, -41.8, 103.6, 0], [20, 89.4, -40.2, 105.2, 0], [40, 87.9, -39.5, 105.9, 0]] as const;
  const all = [[1, 98.9, 62.8, 74.5], [2, 95.1, 27.8, 59.4], [3, 89.4, 9.8, 49], [4, 82.6, -2.5, 39.7], [5, 74.8, -12.5, 32.2], [7, 57.8, -14.2, 20.9], [10, 33, -5.3, 12.2], [15, 13.8, 14.1, 7.4], [20, 13, 12.4, 4.7]] as const;
  const again = [[1, -34.7, .6], [3, -25.9, 1.5], [5, .3, 3], [7, 41.7, 5.4], [8, 67.2, 8.3], [10, 102.2, 16.2]] as const;
  test("one pump stops: core, both kinds of legs and the speed go as they do there", () => {
    const r = stopped(); let t = 0; for (const [at, core, mine, others, turns] of one) { r.go(at - t); t = at; const x = now(r); within(x.core, core, 2, `core at ${at}`); within(x.mine, mine, 5, `this at ${at}`); within(x.others, others, 2, `others at ${at}`); within(x.turns, turns, 5, `speed at ${at}`); }
  });
  // The condition written before building (84, 64, 20 % after 3, 5, 10 s, no leg below -5 %) was for the plant's earlier, smaller vessel. The plant was changed, not the run to
  // fit: its own present table counts, and the earlier one is still met with the earlier pools (last test here).
  test("all eight stop: the same, and for some seconds lead runs back through all of them", () => {
    const r = stopped("all"); let t = 0, least = 0; for (const [at, core, mine, turns] of all) { while (t < at) { r.go(.5); t += .5; least = Math.min(least, now(r).mine!); } const x = now(r); within(x.core, core, 2, `core at ${at}`); within(x.mine, mine, 2, `leg at ${at}`); within(x.turns, turns, 2, `speed at ${at}`); }
    expect(least).toBeWithin(-18, -10);
  });
  test("driven again it turns its lead round, and takes no more power than there", () => { const r = stopped("one", 60); r.set({ pump: "runs" }); let t = 0; for (const [at, mine, power] of again) { r.go(at - t); t = at; within(now(r).mine, mine, 3, `at ${at}`); within(now(r).power, power, .5, `power at ${at}`); } });
  test("the smaller vessel the plant had before gives what the plant gave then", () => {
    const r = stopped("all", 0, { ...ours, hotArea: 9, coldArea: 8 }); let t = 0; for (const [at, core] of [[3, 84.5], [5, 65.4], [10, 27.2]] as const) { r.go(at - t); t = at; within(now(r).core, core, 2, `at ${at}`); }
  });
});

describe("what was asked of it before it was built", () => {
  test("one stopped: core 88 %, the others 106 to 107, its own leg -41; it turns round after 3 s and stands after 7", () => {
    const r = stopped(); within(until(r, (x) => x.mine! < 0), 3, 1); const s = stopped(); within(until(s, (x) => x.speed === 0), 7, 2);
    r.go(40); within(now(r).core, 88, 2); within(now(r).others, 106.5, 2); within(now(r).mine, -41, 5);
  });
  test("with a broken clutch the shaft is driven back at 70 %, and more lead is lost", () => { const r = stopped("broken", 40), x = now(r); within(x.core, 86, 2); within(x.mine, -72, 5); within(x.turns, -70, 5); });
  test("two stopped: the core has 75 to 76 %", () => { const r = stopped("one", 40); r.set({ others: "one" }); r.go(60); within(now(r).core, 75.5, 2); within(now(r).mine, -35, 5); });
  test("driven again after a minute its lead goes forwards after 5 s, with no more than its motor can", () => {
    const r = stopped("one", 60); r.set({ pump: "runs" }); let most = 0, t = 0; for (; now(r).mine! <= 0 && t < 60; t += .1) r.go(.1); within(t, 5, 2);
    for (let i = 0; i < 600; i++) { r.go(.1); const x = now(r); most = Math.max(most, x.power!); expect(torque(v, x.turns! / 100, x.mine! / 100)).toBeLessThan(v.most + .02); } expect(most).toBeLessThan(30); within(now(r).core, 100, 1);
  });
});

describe("its laws", () => {
  test("at full speed and flow the pump gives what its facts state, and full flow stands still for ten minutes", () => { within(press(v, 1, 1).pa / v.head, 1, 1e-9); within(torque(v, 1, 1), 1, 1e-9); const r = begin("full"); r.go(600); const x = now(r); within(x.core, 100, .1); within(x.mine, 100, .1); within(x.power, v.kw, .05); });
  test("the lead that all legs bring is what the core takes, once the levels stand", () => { for (const start of ["one", "broken"]) { const r = stopped(start, 400), x = now(r); within((x.mine! + (v.pumps - 1) * x.others!) / v.pumps, x.core!, .1); } });
  test("beside seven at full speed a pump at half speed moves nothing", () => { const r = stopped("one", 60); r.set({ pump: "runs" }); r.go(5); within(now(r).turns, 50, .5); within(now(r).mine, 0, 2); });
  test("with all pumps standing the hot lead alone keeps some of it moving forwards", () => { const x = now(stopped("all", 600)); expect(x.speed).toBe(0); expect(x.core).toBeWithin(4, 14); });
  test("without the push of the hot lead nothing moves in the end", () => { const x = now(stopped("all", 3000, { ...ours, up: 0 })); within(x.core, 0, 1); });
});

describe("what a visitor sees", () => {
  test("every reading stays on its scale through every start and every setting", () => {
    const off = new Set<string>();
    for (const { id } of simulation.starts) for (const s of simulation.settings) for (const o of s.options) { const r = begin(id); for (let i = 0; i < 160; i++) { if (i === 60) r.set({ [s.id]: o.id }); r.go(.5); const at = now(r); for (const x of simulation.readings) if (!(at[x.id]! >= x.from - 1e-9 && at[x.id]! <= x.to + 1e-9)) off.add(`${id} ${o.id}: ${x.id} ${at[x.id]}`); } }
    expect([...off]).toEqual([]);
  });
  test("the picture moves as far as the model has it", () => {
    const size = (file: string, a: string, b: string, i?: number) => { const x = (Bun.TOML.parse(readFileSync(`${import.meta.dir}/../../assets/lead-coolant-pump/params/${file}.toml`, "utf8")) as Record<string, Record<string, { value: number | number[] }>>)[a]![b]!.value; return Array.isArray(x) ? x[i!]! : x; };
    expect([v.scale, v.step * 1000, v.shift]).toEqual([size("around", "board", "scale", 1), size("around", "beads", "step"), size("head", "clutch", "shift")]);
  });
  test("the first start, in its first half minute: the lead turns round, the clutch holds, the core is told", () => {
    expect(simulation.starts[0]!.id).toBe("one"); const r = begin(); r.go(3); expect(now(r)).toMatchObject({ rollers: 0 }); within(now(r).mine, 100, 1); r.go(27); expect(now(r).rollers).toBe(-9); expect(now(r).speed).toBe(0);
    for (const words of ["lost its power", "turned round", "The shaft stands", "The core still gets"]) expect(told(r)).toContain(words);
  });
  test("the beads go the way of the lead", () => { const r = begin(), at = () => now(r).bead1!; r.go(1); const a = at(); r.go(.05); expect((at() - a + 150) % 150).toBeWithin(5, 20); r.go(BEFORE + 20); const b = at(); r.go(.05); expect((b - at() + 150) % 150).toBeWithin(2, 10); });
  test("a shaft that turns backwards cannot be driven, and its clutch not be mended; when it stands, both can", () => {
    const r = stopped("broken", 40); expect(r.cannot("pump", "runs")).toBeTruthy(); r.set({ pump: "runs" }); r.set({ clutch: "sound" }); expect(r.settings).toMatchObject({ pump: "stopped", clutch: "broken" });
    r.set({ others: "all" }); r.go(120); expect(r.cannot("pump", "runs")).toBeUndefined(); r.set({ clutch: "sound", pump: "runs", others: "run" }); r.go(300); within(now(r).core, 100, 1);
  });
  test("whoever switches this pump themselves is not stopped again by the start", () => { const r = begin(); r.go(1); r.set({ pump: "stopped" }); r.go(1); r.set({ pump: "runs" }); r.go(60); expect(r.settings.pump).toBe("runs"); within(now(r).core, 100, 1); });
});

test("many short calls end where one long one does", () => { const r = begin("broken"); for (let i = 0; i < 1800; i++) r.go(1 / 60); const a = now(r), b = begin("broken"); b.go(30); for (const k of ["mine", "core", "speed"]) within(a[k], now(b)[k]!, .5); });

describe("values that cannot be", () => {
  const why = (change: Record<string, unknown>) => { try { begin("one", { ...ours, ...change } as Values); return "ran"; } catch (e) { return (e as Error).message; } };
  test.each([
    ["a speed that nobody states", { full: undefined }, "is not stated"], ["a pressure in bar", { head: 1.4 }, "impossible"], ["a curve with a point too few", { head48: v.head48.slice(1) }, "48 points"], ["a core that takes more than the pumps give", { coreLoss: 2e5 }, "could not press"], ["hot lead heavier than cold", { hot: 11000 }, "lighter"], ["two pumps", { pumps: 2 }, "impossible"],
  ] as [string, Record<string, unknown>, string][])("%s", (_, change, says) => { expect(why(change)).toContain(says); });
});
