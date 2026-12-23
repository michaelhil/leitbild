// The run of the turbine-driven feedwater pump, held against a published air test of such a wheel, against the facts of the machine, and against values that cannot be.
import { describe, expect, test } from "bun:test";
import { card, facts } from "../../generator/component-cards.ts";
import { simulationValues } from "../../generator/simulations.ts";
import { COMMON, read } from "@shared/components";
import type { Settings, Values } from "../../shared/simulation.ts";
import { fed, given, lifted, load, push, simulation } from "./model.ts";

const lib = read([import.meta.dir + "/..", COMMON]), pump = card(lib, "turbine-driven-feedwater-pump", ""), own = facts(lib, lib.comps.get("cold-steam-line")!);
const ours = simulationValues(simulation, pump, own, lib.words), v = given(ours), TURN = Math.PI / 30;
const begin = (start = "cold", change: Record<string, unknown> = {}) => simulation.begin({ ...ours, ...change } as Values, start), now = (r: ReturnType<typeof begin>) => r.read() as Record<string, number>, told = (r: ReturnType<typeof begin>) => r.notes().map((x) => x.text).join("\n");
/** The fastest it gets, and whether it trips. */
const fastest = (start: string, change: Record<string, unknown> = {}, set: Settings = {}) => { const r = begin(start, change); r.set(set); let most = 0; for (let i = 0; i < 600; i++) { r.go(.1); most = Math.max(most, now(r).speed!); } return { most, trips: told(r).includes("The trip valve falls shut") }; };

describe("against a published air test of a full-size wheel (source [11] of the pump, table 2)", () => {
  // speed, rpm, and measured power, kW: air of 345 kPa and about 20 °C through all nozzles, 0.703 kg/s, to the open air
  const measured = [[922, 13.0], [1115, 15.2], [1441, 19.1], [1818, 21.1], [2585, 19.9], [2955, 18.7], [3150, 18.1], [3369, 16.9], [3601, 16.2]] as const;
  const AIR = .703, jet = Math.sqrt(2 * 1005 * 293 * (1 - (101.3 / 345) ** (.4 / 1.4))), ratio = ([rpm, kw]: readonly [number, number]) => push(v, AIR, jet, rpm * TURN) * rpm * TURN / 1000 / kw;
  const fitted = measured.filter(([rpm]) => rpm === 1818 || rpm === 3601), others = measured.filter((x) => !fitted.includes(x));
  test("the two points it is fitted to: within 1 %", () => { expect(fitted.length).toBe(2); for (const x of fitted) expect(Math.abs(ratio(x) - 1)).toBeLessThan(.01); });
  test("the seven it is not fitted to: from 1 % below to 12 % above", () => { expect(others.length).toBe(7); for (const x of others) expect(ratio(x)).toBeWithin(.985, 1.12); });
  test("the power is largest near the speed where it was measured largest", () => { const at = Array.from({ length: 300 }, (_, i) => 900 + i * 10).reduce((a, b) => push(v, AIR, jet, b * TURN) * b > push(v, AIR, jet, a * TURN) * a ? b : a); expect(at).toBeWithin(1818, 2585); });
});

describe("against the facts of the machine", () => {
  test("at the rated point the pump takes the rated power and adds the rated pressure", () => { expect(load(v, 1, v.rated) * v.speed * TURN / v.power).toBeCloseTo(1, 9); expect(lifted(v, 1, v.rated) / v.head).toBeCloseTo(1, 9); });
  test("it brings the full flow into generators at the pressure of the steam", () => expect(fed(v, 1, v.start, 55)).toBe(55));
  test("the full flow holds down to the pressure that is published, and half a megapascal lower the steam is too little", () => {
    const low = pump.facts.find((f) => f.name === "full-power-down-to")!.value as number, at = (mpa: number) => { const r = begin("drained", { start: mpa * 1e6 }); r.set({ feed: "full" }); r.go(200); return now(r); };
    expect(at(low).speed! / v.speed).toBeGreaterThan(.98); expect(at(low).feed).toBe(55); expect(() => at(low - .5)).toThrow("too little steam");
  });
  test("the steam it needs: less than one plant states, and by how much", () => { const r = begin("drained"); r.set({ feed: "full" }); r.go(200); expect(now(r).steam! / (pump.facts.find((f) => f.name === "steam-flow")!.value as number)).toBeWithin(.75, .85); });
  test("from a warm line it is at full speed within the stated time", () => { const r = begin("drained"); r.go(pump.facts.find((f) => f.name === "start-time")!.value as number); expect(now(r).speed! / v.speed).toBeWithin(.98, 1.02); });
});

describe("what a visitor sees", () => {
  test("every reading, and every mark on it, stays on its scale: so each is in the unit the page writes", () => {
    const off = new Set<string>(); for (const start of ["cold", "drained"]) { const r = begin(start); for (let i = 0; i < 1200; i++) { const at = now(r); for (const x of simulation.readings) if (!(at[x.id]! >= x.from && at[x.id]! <= x.to)) off.add(`${start}: ${x.id} ${at[x.id]}`); if (i === 400) r.set({ feed: "full" }); if (i === 700) r.set({ steam: "low" }); r.go(.25); } }
    expect([...off]).toEqual([]); for (const x of simulation.readings) for (const m of x.marks ?? []) expect((ours as unknown as Record<string, number>)[m.need]!).toBeWithin(x.from, x.to);
  });
  test("the first start: the governor valve stays open while the water leaves, the wheel runs too fast, the trip valve falls, all within 20 s", () => {
    expect(simulation.starts[0]!.id).toBe("cold"); const r = begin(); r.go(9); expect(now(r).water).toBeGreaterThan(0); expect(now(r).speed).toBeLessThan(1000); expect(now(r).governor).toBeCloseTo(v.stroke, 6); expect(now(r).reaches).toBe(v.cold);
    r.go(5); expect(now(r).water).toBe(0); expect(now(r).reaches).toBeGreaterThan(550); r.go(6); expect(now(r).trip).toBe(0); expect(now(r).steam).toBe(0); expect(told(r)).toContain("The trip valve falls shut"); expect(told(r)).not.toContain("holds");
  });
  test("the same machine, stopped and started again: it reaches its speed and does not trip", () => {
    const r = begin(); r.go(20); expect(r.cannot("pump", "stop")).toBeUndefined(); r.set({ pump: "stop" }); expect(r.cannot("pump", "run")).toBe("still turning"); r.set({ pump: "run" }); expect(r.settings.pump).toBe("stop");
    r.go(100); expect(r.cannot("pump", "run")).toBeUndefined(); const before = r.notes().length; r.set({ pump: "run" }); r.go(60);
    const since = r.notes().slice(before).map((x) => x.text).join("\n"); expect(now(r).speed! / v.speed).toBeWithin(.99, 1.01); expect(now(r).trip).toBeCloseTo(v.tripStroke, 6); expect(since).toContain("The trip valve has not moved"); expect(since).not.toContain("falls shut");
  });
  test("a drained line: no trip, and it never comes near it", () => { const f = fastest("drained"); expect(f.trips).toBe(false); expect(f.most / v.speed).toBeLessThan(1.03); });
  test("how close the first start is, as the page says it: less water, a quicker valve or the full flow, and it does not trip", () => {
    expect(fastest("cold").trips).toBe(true); for (const change of [{ water: 80 }, { valve: 6 }, { waterFlow: 25 }, { climb: 20 }]) { const f = fastest("cold", change); expect(f.trips).toBe(false); expect(f.most / v.speed).toBeGreaterThan(1.03); }
    expect(fastest("cold", {}, { feed: "full" }).trips).toBe(false);
  });
  test("and what does not matter for it: the governor's two numbers, and a rotor as light as the one drawn", () => { for (const change of [{ gain: 1.5 }, { gain: 5 }, { memory: 2 }, { memory: 8 }, { spin: 12 }]) expect(fastest("cold", change).trips).toBe(true); });
  test("the wheel never passes the mechanical trip, and the pump never reads beyond its gauge", () => expect(fastest("cold", { spin: 12 }).most).toBeLessThan(v.hard));
  test("less steam: at 3 MPa it is slower and still brings nearly all, at 1 MPa about half", () => {
    const r = begin("drained"); r.set({ feed: "full" }); r.go(40); r.set({ steam: "middle" }); r.go(120); expect(now(r).speed).toBeLessThan(3600); expect(now(r).feed).toBeGreaterThan(50); expect(told(r)).toContain("too little steam pressure");
    r.set({ steam: "low" }); r.go(120); expect(now(r).feed).toBeWithin(25, 35); expect(now(r).governor).toBeCloseTo(v.stroke, 6);
  });
});

test("what the wheel gains and loses adds up: spin, jets, pump and friction", () => {
  const r = begin("drained"); r.go(40); const w = now(r).speed! * TURN;      // steady: the jets give what pump and friction take
  const steam = now(r).steam!, jets = push(v, steam, 1160, w); expect(Math.abs(jets / (load(v, w / (v.speed * TURN), 15) + v.friction) - 1)).toBeLessThan(.01);
});
test("many short calls end where one long one does", () => { const a = begin(), b = begin(); for (let i = 0; i < 900; i++) a.go(1 / 60); b.go(15); expect(Math.abs(now(a).speed! - now(b).speed!)).toBeLessThan(.1); });
test("every start, every setting and every reading holds, and nothing leaves what its joint can do", () => {
  for (const { id } of simulation.starts) for (const s of simulation.settings) for (const o of s.options) {
    const r = begin(id); r.go(6.1); r.set({ [s.id]: o.id });
    for (let i = 0; i < 14; i++) { r.go(7.3); const is = now(r); for (const x of simulation.readings) expect(Number.isFinite(is[x.id])).toBe(true); expect(is.governor).toBeWithin(0, v.stroke + 1e-9); expect(is.trip).toBeWithin(0, v.tripStroke + 1e-9); expect(is.beads).toBeWithin(0, v.bead); }
  }
});

describe("values that cannot be", () => {
  const why = (change: Record<string, unknown>) => { try { begin("cold", change); return "ran"; } catch (e) { return (e as Error).message; } };
  test.each([
    ["a wheel that nobody states", { wheel: undefined }, "wheel-diameter (m) is not stated"], ["a pressure in MPa", { start: 7 }, "impossible"], ["it trips below its own speed", { trip: 4000 }, "in this order"], ["more pressure with water than without", { head: 1.2e7 }, "adds more when no water flows"],
    ["a pump weaker than the generators", { head: 6e6 }, "could not push water"], ["too little steam", { through: .3 }, "too little steam"], ["a table that is too short", { ts: [300, 400] }, "2 points"], ["one number for a table", { js: 5 }, "a list of numbers is needed"], ["no number", { spin: NaN }, "impossible"],
  ] as [string, Record<string, unknown>, string][])("%s", (_, change, says) => { expect(why(change)).toContain(says); });
});
