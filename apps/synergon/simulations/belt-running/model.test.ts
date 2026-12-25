// The run of the belt conveyor, held against a published example worked out four ways, against its own account of energy, and against values that cannot be.
import { describe, expect, test } from "bun:test";
import { card, facts } from "../../generator/component-cards.ts";
import { simulationValues } from "../../generator/simulations.ts";
import { COMMON, read } from "@shared/components";
import type { Settings, Values } from "../../shared/simulation.ts";
import { against, given, simulation } from "./model.ts";

const lib = read([import.meta.dir + "/..", COMMON]), belt = card(lib, "belt-conveyor", ""), own = facts(lib, lib.comps.get("belt-running")!);
const ours = simulationValues(simulation, belt, own, lib.words), v = given(ours), fact = (name: string) => own.find((f) => f.name === name)!.value as number;
const begin = (start = "full", values: Values = ours) => simulation.begin(values, start), now = (r: ReturnType<typeof begin>) => r.read() as Record<string, number>;
const told = (r: ReturnType<typeof begin>) => r.notes().map((x) => x.text).join("\n");
/** How far it runs on after the cord is pulled. */
const runsOn = (start: string, values: Values = ours) => { const r = begin(start, values); r.go(5); r.set({ cord: "pulled" }); r.go(60); expect(now(r).speed).toBe(0); return now(r).ran!; };

test("the published example: our sum gives a power among its four, with nothing fitted to them", () => {
  const long = fact("example-length"), { rubs, pulls } = against({ ...v, long, slope: Math.asin(fact("example-lift") / long), back: fact("example-return-rollers"), ends: fact("example-end-resistance") * 1000, skirts: 0 }, v.stone * long, true), four = own.find((f) => f.name === "example-power")!.value as number[];
  expect((rubs + pulls) * v.pace / 1000).toBeWithin(Math.min(...four), Math.max(...four));
});
test("running full it takes less than its rated power, and most of that is lifting", () => {
  const r = begin(); r.go(20); const x = now(r); expect(x.power).toBeWithin(10, 15); expect(x.speed).toBeWithin(1.58, 1.63); expect(x.stone).toBeWithin(1.9, 2.1); expect(x.off).toBeWithin(390, 410);
  const { rubs, pulls } = against(v, v.stone * 28.5, true); expect(pulls / (rubs + pulls)).toBeWithin(.6, .8);
});
test("pulled, the empty belt runs on several times as far as the full one, and both as far as their energy lasts", () => {
  const full = runsOn("full"), empty = runsOn("empty"); expect(full).toBeWithin(.5, 1.2); expect(empty / full).toBeGreaterThan(2.5); expect(empty).toBeLessThan(6);
  for (const [way, kg] of [[full, v.stone * 28.5], [empty, 0]] as const) {
    const { rubs, pulls } = against(v, kg, false), mass = v.long * (2 * v.belt + v.over + v.back) + v.spins + kg; expect(way / (mass * 1.6 ** 2 / 2 / (rubs + pulls))).toBeWithin(.95, 1.06);
  }
});
test("the cord switches off motor and feeder, holds them off until it is reset, and the reset starts nothing", () => {
  const r = begin(); r.go(2); r.set({ cord: "pulled" }); expect(r.settings).toEqual({ cord: "pulled", motor: "stopped", feed: "off" }); expect(r.cannot("motor", "runs")).toBeTruthy(); r.set({ motor: "runs" }); expect(r.settings.motor).toBe("stopped");
  r.go(20); expect(now(r).speed).toBe(0); r.set({ cord: "ready" }); r.go(5); expect(now(r).speed).toBe(0); expect(told(r)).toContain("keeps them from pulling it backwards");
  r.set({ motor: "runs" }); r.go(6); expect(now(r).speed).toBeGreaterThan(1.55); expect(told(r)).toContain("with the stone still on the belt");
});
test("without a feed it empties from the foot up, and fills again from there", () => {
  const r = begin(); r.set({ feed: "off" }); r.go(8); const half = now(r); expect(half.first).toBeWithin(1.5, 28500); expect(half.off).toBeWithin(390, 410); expect(r.cannot("feed", "on")).toBeTruthy();
  r.go(12); expect(now(r)).toMatchObject({ load: 0, stone: 0, off: 0 }); r.set({ feed: "on" }); r.go(5); const some = now(r); expect(some.first).toBe(0); expect(some.past).toBeWithin(6000, 9000); expect(some.off).toBe(0); r.go(20); expect(now(r).stone).toBeWithin(1.9, 2.1);
});
test("what is put on comes off", () => { const r = begin("empty"); r.set({ feed: "on" }); let off = 0; for (let i = 0; i < 12000; i++) { r.go(.005); off += now(r).off! / 3.6 * .005; } expect(off + now(r).stone! * 1000).toBeWithin(v.stone * 1.6 * 59, v.stone * 1.65 * 60); });
test("many short calls end where one long one does", () => { const a = begin(), b = begin(); for (let i = 0; i < 600; i++) a.go(1 / 60); b.go(10); for (const k of ["speed", "slides", "power"]) expect(Math.abs(now(a)[k]! - now(b)[k]!)).toBeLessThan(10); });
test("every start, every setting and every reading holds", () => {
  for (const { id } of simulation.starts) for (const s of simulation.settings) for (const o of s.options) {
    const r = begin(id); r.set({ [s.id]: o.id }); for (let i = 0; i < 400; i++) { r.go(.11); if (i === 200) r.set({ cord: "ready", motor: "runs" }); const is = now(r); for (const x of simulation.readings) expect(is[x.id], `${id} ${o.id} ${x.id}`).toBeWithin(x.from, x.to + 1e-9); }
  }
});
test("the picture moves as far as the model has it", async () => {
  const at = Bun.TOML.parse(await Bun.file(import.meta.dir + "/../../assets/belt-conveyor/params/belt.toml").text()) as { stone: { run: { value: number[] } } }, ends = Bun.TOML.parse(await Bun.file(import.meta.dir + "/../../assets/belt-conveyor/params/ends.toml").text()) as { ends: { drum: { value: number[] } } };
  expect([v.begins, v.leaves, v.step]).toEqual(at.stone.run.value as [number, number, number]); expect(v.drum * 500).toBe(ends.ends.drum.value[0]!); expect((v.long - v.begins - v.leaves) / v.step).toBeCloseTo(19, 9);
});
describe("values that cannot be", () => {
  const why = (change: Record<string, unknown>) => { try { simulation.begin({ ...ours, ...change } as Values, "full"); return "ran"; } catch (e) { return (e as Error).message; } };
  test.each([["a length that nobody states", { long: undefined }, "is not stated"], ["a slope in degrees", { slope: 15 }, "impossible"], ["a motor too weak to start it full", { motor: 3000 }, "too weak"]] as [string, Record<string, unknown>, string][])("%s", (_, change, says) => { expect(why(change)).toContain(says); });
});
