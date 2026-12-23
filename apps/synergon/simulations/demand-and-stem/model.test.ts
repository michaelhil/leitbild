// The run of the feedwater control valve, held against published numbers, against the facts of the valve, against its own account of water, and against values that cannot be.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { card, facts } from "../../generator/component-cards.ts";
import { simulationValues } from "../../generator/simulations.ts";
import { COMMON, read } from "@shared/components";
import type { Settings, Values } from "../../shared/simulation.ts";
import { aired, asked, given, held, simulation } from "./model.ts";

const lib = read([import.meta.dir + "/..", COMMON]), valve = card(lib, "feedwater-control-valve", ""), own = facts(lib, lib.comps.get("demand-and-stem")!);
const ours = simulationValues(simulation, valve, own, lib.words), v = given(ours);
const fact = (name: string) => valve.facts.find((f) => f.name === name)!.value as number;
const begin = (start = "steady", values: Values = ours) => simulation.begin(values, start), now = (r: ReturnType<typeof begin>) => r.read() as Record<string, number>;
const after = (start: string, set: Settings, seconds: number, values: Values = ours) => { const r = begin(start, values); r.set(set); r.go(seconds); return r; }, told = (r: ReturnType<typeof begin>) => r.notes().map((x) => x.text).join("\n");
/** How far the level swings up and down once the start is forgotten. */
const swing = (values: Values) => { const r = begin("sticks", values); r.go(1500); let lo = 100, hi = 0; for (let i = 0; i < 2000; i++) { r.go(1); lo = Math.min(lo, now(r).level!); hi = Math.max(hi, now(r).level!); } return { half: (hi - lo) / 2, lo, hi }; };

describe("against published numbers", () => {
  test("no feedwater at full power: from the level it holds to the shutdown in 25 s, where a published study has 27", () => { const s = (v.set - v.low) * 100 * v.water / v.rated; expect(s / fact("published-fall")).toBeWithin(.88, .95); });
  test("a torn diaphragm: the shutdown comes later than that, for the valve needs time to shut", () => { const r = begin("leaks"); while (now(r).level! > v.low * 100 && r.time < 120) r.go(.5); expect(r.time - v.quiet).toBeWithin(30, 50); });
  // Not a check of the model: the sticking was chosen with this swing in view. What is held here is what the page says about it.
  test("a sticking stem: the level swings about as far as measured, because the sticking was chosen so; other sizes give 1 to 5 %", () => {
    expect(swing(ours).half).toBeWithin(2.6, 2.9); expect(fact("measured-swing")).toBe(2.5);
    expect(swing({ ...ours, stick: .02, jump: .01, stuck: .755 }).half).toBeWithin(1, 1.2); expect(swing({ ...ours, stick: .15, jump: .075 }).half).toBeWithin(4.6, 5);
    const said = simulation.misses.join("\n"); for (const x of ["2.8 here", "would give 1.1, by 15 % 4.8", "needs 25 s here"]) expect(said).toContain(x);
  });
});

describe("the drive, against its facts", () => {
  /** Seconds until the opening the air can hold has gone from one place to another. */
  const time = (from: number, to: number, want: number, letOff = false) => { let p = v.shut + (v.open - v.shut) * from, t = 0; while ((to > from ? held(v, p) < to : held(v, p) > to) && t < 100) { p = aired(v, p, want, 0, letOff, .01); t += .01; } return t; };
  test("from shut to open and back in the stated time, and quicker when the protection lets the air off", () => { expect(time(0, .999, 1.5) / v.moves).toBeWithin(.97, 1.03); expect(time(1, .001, -.5) / v.moves).toBeWithin(.97, 1.03); expect(time(1, .001, 0, true) / v.closes).toBeWithin(.97, 1.03); });
  test("the spring holds against the air as the areas say", () => { expect(v.shut * fact("diaphragm-area") / 1000 / 16).toBeWithin(.99, 1.01); expect(v.open * fact("diaphragm-area") / 1000 / 34).toBeWithin(.99, 1.01); });
  test("a small tear the positioner hides; a large one it cannot", () => { const end = (hole: number) => { let p = v.shut + (v.open - v.shut) * v.service; for (let i = 0; i < 20000; i++) p = aired(v, p, v.service, hole, false, .01); return held(v, p); }; expect(end(.3)).toBeWithin(v.service - .03, v.service); expect(end(2)).toBeLessThan(.4); });
});
test("the control system: at the level it holds it asks for the opening of full power, three percent more for each percent below, and never more than all", () => {
  expect(asked(v, v.set)).toBe(v.service); expect(asked(v, v.set - v.band - .01) - v.service).toBeCloseTo(v.gain * .01, 9); expect(asked(v, .2)).toBe(1); expect(asked(v, .99)).toBe(v.least);
});
test("water adds up: what came in less what left is what the level moved by", () => {
  const r = after("steady", { demand: "50" }, 0), at = now(r).level!; let net = 0; for (let i = 0; i < 3000; i++) { r.go(.02); net += (now(r).flow! - v.rated) * .02; } expect(((now(r).level! - at) * v.water) / net).toBeWithin(.998, 1.002);
});

describe("what a visitor sees", () => {
  test("every reading, and every mark on it, stays on its scale through every start: so each is in the unit the page writes", () => {
    const off = new Set<string>(); for (const { id } of simulation.starts) for (const demand of ["auto", "100", "50"]) { const r = begin(id); r.set({ demand }); for (let i = 0; i < 800; i++) { const at = now(r); for (const x of simulation.readings) if (!(at[x.id]! >= x.from && at[x.id]! <= x.to + 1e-9)) off.add(`${id}: ${x.id} ${at[x.id]}`); r.go(.25); } }
    expect([...off]).toEqual([]); for (const x of simulation.readings) for (const m of x.marks ?? []) expect((ours as unknown as Record<string, number>)[m.need]!).toBeWithin(x.from, x.to);
  });
  test("the first start, within half a minute: the demand has gone up, the stem down, and the level is falling", () => {
    expect(simulation.starts[0]!.id).toBe("leaks"); const r = after("leaks", {}, 26); expect(now(r).demand).toBeGreaterThan(88); expect(now(r).stem).toBeLessThan(5); expect(now(r).level).toBeLessThan(45); expect(now(r).escapes).toBe(v.airOut * 1000); expect(told(r)).toContain("The demand is an order, not the valve");
    const note = r.notes().find((x) => x.text.includes("not the valve"))!, [up, down] = [...note.text.matchAll(/(\d+) %/g)].map((m) => Number(m[1])); expect(up!).toBeGreaterThan(75); expect(down!).toBeLessThan(50);
  });
  test("asking for 100 % by hand does not help", () => { const r = after("leaks", { demand: "100" }, 60); expect(told(r)).toContain("shuts the reactor down"); });
  test("a valve that works holds the level for an hour", () => { const r = after("steady", {}, 3600); expect(now(r).level).toBeCloseTo(v.set * 100, 1); expect(now(r).stem).toBeCloseTo(v.service * 100, 1); });
  test("by hand it does what is asked: too much water shuts it off, too little shuts the reactor down", () => { expect(told(after("steady", { demand: "100" }, 120))).toContain("too much water"); expect(told(after("steady", { demand: "50" }, 120))).toContain("shuts the reactor down"); });
  test("a stem that sticks stands still for a minute, then jumps, and the reactor keeps running", () => { const r = begin("sticks"), at = now(r).stem; r.go(45); expect(now(r).stem).toBe(at!); r.go(45); expect(at! - now(r).stem!).toBeWithin(3, 6); r.go(3000); expect(told(r)).not.toContain("protection"); });
  test("mended in time, it brings the level back", () => { const r = after("leaks", {}, 20); r.set({ valve: "works" }); r.go(400); expect(now(r).level).toBeWithin(53, 56); });
  test("the picture: arrows, board and air go as far as the model has them", () => {
    const size = Bun.TOML.parse(readFileSync(`${import.meta.dir}/../../assets/feedwater-control-valve/params/around.toml`, "utf8")) as Record<string, Record<string, { value: number | number[] }>>;
    expect([v.scale, v.arrow, v.wall, v.airOut].map((x) => Math.round(x * 1000))).toEqual([size.board!.scale!.value, (size.arrows!.at!.value as number[])[1], size.arrows!.wall!.value, size.air!.out!.value] as number[]); expect(size.board!.trip!.value).toBe(v.low);
  });
});

test("many short calls end where one long one does", () => { const r = begin("leaks"); for (let i = 0; i < 1200; i++) r.go(1 / 60); expect(Math.abs(now(r).level! - now(after("leaks", {}, 20)).level!)).toBeLessThan(.05); });
test("every start, every setting and every reading holds", () => {
  for (const { id } of simulation.starts) for (const s of simulation.settings) for (const o of s.options) { const r = after(id, { [s.id]: o.id }, 0); for (let i = 0; i < 20; i++) { r.go(7.3); const is = now(r); for (const x of simulation.readings) expect(Number.isFinite(is[x.id])).toBe(true); expect(is.lift).toBeWithin(0, v.travel * 1000 + 1e-9); } }
});
describe("values that cannot be", () => {
  const why = (change: Record<string, unknown>) => { try { simulation.begin({ ...ours, ...change } as Values, "steady"); return "ran"; } catch (e) { return (e as Error).message; } };
  test.each([
    ["a flow that nobody states", { rated: undefined }, "rated-flow (kg/s) is not stated"], ["a level in percent", { set: 55 }, "impossible"], ["it shuts the reactor down above the level it holds", { low: .6 }, "in this order"],
    ["air too weak to open it", { supply: 1.5e5 }, "open the valve fully"], ["a jump longer than the pull", { jump: .2 }, "jump further"], ["a least opening above the one of full power", { least: .5, service: .4 }, "could not close"], ["no number", { gain: NaN }, "impossible"],
  ] as [string, Record<string, unknown>, string][])("%s", (_, change, says) => { expect(why(change)).toContain(says); });
});
