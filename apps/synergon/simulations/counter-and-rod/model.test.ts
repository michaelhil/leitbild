// The run of the control rod drive, held against fall times it was not given, against one real event, against the published order of a step, and against values
// that cannot be.
import { describe, expect, test } from "bun:test";
import { card, facts } from "../../generator/component-cards.ts";
import { simulationValues } from "../../generator/simulations.ts";
import { COMMON, read } from "@shared/components";
import type { Settings, Values } from "../../shared/simulation.ts";
import { felt, given, simulation } from "./model.ts";

const lib = read([import.meta.dir + "/..", COMMON]), drive = card(lib, "control-rod-drive", ""), own = facts(lib, lib.comps.get("counter-and-rod")!);
const ours = simulationValues(simulation, drive, own, lib.words), v = given(ours);
const fact = (name: string) => { const f = drive.facts.find((x) => x.name === name); if (!f) throw new Error(`the drive no longer states ${name}`); return f.value; };
const begin = (start: string, values: Values = ours) => simulation.begin(values, start); type R = ReturnType<typeof begin>;
const now = (r: R) => r.read() as Record<string, number>, told = (r: R) => r.notes().map((x) => x.text).join("\n"), after = (start: string, set: Settings, seconds: number) => { const r = begin(start); r.set(set); r.go(seconds); return r; };
/** Seconds until something is so, looked at every millisecond. */
const until = (r: R, so: (is: Record<string, number>) => boolean, most = 60) => { const t0 = r.time; while (!so(now(r))) { r.go(.001); if (r.time - t0 > most) throw new Error("it never came to be so"); } return r.time - t0; };
/** The fall from the top: seconds from the loss of the current to the narrow tubes, and from there to the bottom. */
const fall = (values: Values = ours) => { const r = begin("trip", values); r.go(v.wait); return { down: until(r, (is) => is.rod! <= v.brake), braked: until(r, (is) => is.rod === 0) }; };

describe("the fall", () => {
  test("the time it was fitted to comes out, and so does the time in the narrow tubes", () => { const { down, braked } = fall(); expect(Math.abs(down / (fact("measured-fall") as number) - 1)).toBeLessThan(.01); expect(Math.abs(braked / (fact("measured-braking") as number) - 1)).toBeLessThan(.03); });
  test("a second plant, which it was not fitted to: 5 to 9 % slower than its rods", () => { for (const t of fact("second-fall") as number[]) expect(fall().down / t).toBeWithin(1.05, 1.09); });
  test("start to bottom: 4 to 8 % less than the 2.2 s one report names", () => { const { down, braked } = fall(); expect((down + braked) / 2.2).toBeWithin(.92, .96); });
  test("without water it would be down in under a second: the water decides the time", () => expect(fall({ ...ours, fast: 20 }).down).toBeLessThan(.97));
  test("well under the longest time allowed", () => expect(fall().down).toBeLessThan(v.longest * .6));
  test("it bounces at least twice, as healthy rods do", () => { const r = begin("trip"); r.go(v.wait + 1); until(r, (is) => is.rod === 0); let up = false, bounces = 0; for (let i = 0; i < 1000; i++) { r.go(.001); const high = now(r).rod! > 0; if (high && !up) bounces++; up = high; } expect(bounces).toBeGreaterThanOrEqual(2); expect(now(r).rod).toBe(0); });
});

describe("one step", () => {
  /** What moves in the first step, one after the other: the ring of the movable latches, that of the stationary ones, and the lift. */
  const moves = (command: "in" | "out") => {
    const r = after("healthy", { command }, v.wait - .001), seen: string[] = []; let was = now(r);
    for (let i = 0; i < 1000; i++) { r.go(.001); const is = now(r); for (const [id, name] of [["ring", "movable"], ["lower", "stationary"], ["raised", "lift"]] as const) if (is[id] !== was[id]) { const e = name + (is[id]! > was[id]! ? " on" : " off"); if (!seen.includes(e)) seen.push(e); } was = is; }
    return { seen, r };
  };
  test("out: the six moves in the published order, and the rod is one step higher", () => { const { seen, r } = moves("out"); expect(seen).toEqual(["movable on", "stationary off", "lift on", "stationary on", "movable off", "lift off"]); expect(now(r).rod).toBeCloseTo(v.from + 1, 6); expect(now(r).counter).toBe(v.from + 1); });
  test("in: the same, and the rod is one step lower", () => { const { seen, r } = moves("in"); expect(seen).toEqual(["lift on", "movable on", "stationary off", "lift off", "stationary on", "movable off"]); expect(now(r).rod).toBeCloseTo(v.from - 1, 6); expect(now(r).counter).toBe(v.from - 1); });
  test("one set of latches holds the rod at every moment, at the fastest pace too", () => {
    for (const command of ["in", "out"]) for (const interval of [v.interval, 60 / 72]) { const r = begin("healthy", { ...ours, interval }); r.set({ command }); let was = now(r).rod!; for (let i = 0; i < 20000; i++) { r.go(.001); const is = now(r).rod!; expect(Math.abs(is - was) * v.step).toBeLessThan(.0005); was = is; } expect(told(r)).not.toContain("falls"); expect(Math.abs(now(r).rod! - now(r).counter!)).toBeLessThanOrEqual(1.001); }
  });
  test("48 steps a minute", () => { const r = after("healthy", {}, v.wait), c = now(r).counter!; r.go(60); expect(now(r).counter! - c).toBeWithin(47, 49); });
  test("the indicator stands still and then jumps by six, and is never wrong by more than it may be", () => {
    const r = begin("healthy"), seen = new Set<number>(); for (let i = 0; i < 600; i++) { r.go(.1); const is = now(r); seen.add(is.indicator!); expect(Math.abs(is.indicator! - is.rod!)).toBeLessThanOrEqual(fact("indicator-error") as number); }
    expect([...seen].slice(1).every((x, i) => x - [...seen][i]! === 6)).toBe(true); expect(told(r)).not.toContain("Alarm"); expect(felt(v, 0)).toBe(0); expect(felt(v, v.steps)).toBe(v.steps);
  });
});

describe("what a visitor sees", () => {
  test("the first start: within 8 s the rod lies on the bottom, the counter climbs on, the indicator tells the truth", () => {
    expect(simulation.starts[0]!.id).toBe("counter"); const r = after("counter", {}, 8); expect(now(r)).toMatchObject({ rod: 0, indicator: 0 }); expect(now(r).counter).toBeGreaterThan(v.from); const c = now(r).counter!; r.go(30); expect(now(r).counter).toBeGreaterThan(c + 20); expect(now(r).rod).toBe(0);
    expect(r.notes().some((x) => x.grave === 2 && x.over === undefined && x.text.includes("Believe the indicator"))).toBe(true); expect(told(r)).toContain("it counts orders, not the rod");
  });
  test("a real event: fourteen orders with movable latches that stay open, from the bottom: counter 14, rod 0", () => {
    const r = after("trip", { breakers: "open" }, 5); r.set({ breakers: "closed" }); expect(now(r)).toMatchObject({ counter: 0, rod: 0 }); r.set({ fault: "latches", command: "out" }); until(r, (is) => is.counter === 14); r.set({ command: "hold" }); r.go(5); expect(now(r)).toMatchObject({ counter: 14, rod: 0, indicator: 0 }); expect(told(r)).toContain("Alarm: the counter says");
  });
  test("a dead holding coil gives an alarm at once, all steps stop, and the rod falls", () => { const r = after("healthy", { command: "hold" }, 1); r.set({ fault: "coil" }); r.go(4); expect(now(r).rod).toBe(0); expect(told(r)).toContain("stops all steps"); expect(r.cannot("command", "out")).toBe("stopped by the alarm"); const c = now(r).counter; r.set({ command: "out" }); r.go(5); expect(now(r).counter).toBe(c); });
  test("the breakers stop a step half way, and the rod falls whatever the latches do; closing them does not catch it", () => { const r = after("healthy", {}, v.wait + .3); r.set({ breakers: "open" }); r.go(.6); r.set({ breakers: "closed" }); r.go(4); expect(now(r).rod).toBe(0); expect(r.settings.command).toBe("hold"); });
  test("mended, the rod climbs again, and the counter keeps its lead until somebody sets it to zero", () => { const r = after("counter", {}, 10); r.set({ fault: "none" }); const c = now(r).counter! - now(r).rod!; r.go(20); expect(now(r).rod).toBeGreaterThan(10); expect(Math.abs(now(r).counter! - now(r).rod! - c)).toBeLessThanOrEqual(1.001); r.set({ breakers: "open" }); r.go(5); r.set({ breakers: "closed" }); expect(now(r).counter).toBe(0); });
  test("the ends: no step beyond the top, none below zero", () => { const r = after("trip", {}, 0); expect(r.cannot("command", "out")).toBe("at the end"); const s = begin("healthy", { ...ours, from: 3 }); s.set({ command: "in" }); s.go(20); expect(now(s)).toMatchObject({ counter: 0, rod: 0 }); expect(s.settings.command).toBe("hold"); });
});

test("every start, every setting, every reading: on its scale, so in the unit the page writes, and within what its joint can do", () => {
  const off = new Set<string>();
  for (const { id } of simulation.starts) for (const s of simulation.settings) for (const o of s.options) { const r = begin(id); r.go(4); r.set({ [s.id]: o.id }); for (let i = 0; i < 400; i++) { r.go(.0613); const is = now(r); for (const x of simulation.readings) if (!(is[x.id]! >= x.from && is[x.id]! <= x.to)) off.add(`${id} ${o.id}: ${x.id} ${is[x.id]}`); } }
  expect([...off]).toEqual([]);
});
test("the model is drawn with the strokes the run moves it by", async () => {
  const file = async (name: string) => Bun.TOML.parse(await Bun.file(`${import.meta.dir}/../../assets/control-rod-drive/params/${name}.toml`).text()) as Record<string, Record<string, { value: number }>>, drawn = await file("drive");
  expect((await file("small")).small!.travel!.value).toBeCloseTo(v.small * 1000, 6); expect(drawn.gripper!.stroke!.value).toBeCloseTo(v.stroke * 1000, 6);
});
test("many short calls end where one long one does", () => { const r = begin("counter"); for (let i = 0; i < 1200; i++) r.go(1 / 60); const one = after("counter", {}, 20); expect(now(r).counter).toBe(now(one).counter!); expect(Math.abs(now(r).rod! - now(one).rod!)).toBeLessThan(.01); });

describe("values that cannot be", () => {
  const why = (change: Record<string, unknown>) => { try { simulation.begin({ ...ours, ...change } as Values, "healthy"); return "ran"; } catch (e) { return (e as Error).message; } };
  test.each([
    ["a step nobody states", { step: undefined }, "step (m) is not stated"], ["a step in millimetres", { step: 15.875 }, "impossible"], ["steps faster than one step takes", { interval: .5 }, "before this one has ended"], ["orders that do not follow one another", { out: [0, .2, .1, .4, .5, .6] }, "each later"],
    ["five orders", { in: [0, .1, .2, .3, .4] }, "six times"], ["latches that need more than the holding current", { pull: 5 }, "rise in this order"], ["a lift that cannot be held up", { liftHold: 5 }, "rise in this order"], ["narrow tubes that do not brake", { slow: 3 }, "would not brake"], ["a start above the top", { from: 300 }, "shorter"], ["no number", { mass: NaN }, "impossible"],
  ] as [string, Record<string, unknown>, string][])("%s", (_, change, says) => { expect(why(change)).toContain(says); });
});
