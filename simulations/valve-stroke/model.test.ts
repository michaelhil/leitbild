// The run of a motor-operated valve, held against what a laboratory measured of its motor and gears and the run was not given, against the
// facts of the valve, against its own account of work, and against values that cannot be.
import { describe, expect, test } from "bun:test";
import { card, facts } from "../../generator/component-cards.ts";
import { simulationValues } from "../../generator/simulations.ts";
import { COMMON, read } from "../../shared/components/src/index.ts";
import type { Settings, Values } from "../../shared/simulation.ts";
import { arm, carries, given, hardest, holds, motor, push, simulation, type State } from "./model.ts";

const lib = read([import.meta.dir + "/..", COMMON]), valve = card(lib, "motor-operated-gate-valve", ""), own = facts(lib, lib.comps.get("valve-stroke")!);
const ours = simulationValues(simulation, valve, own, lib.words), v = given(ours), FULL = { grease: v.grease, difference: v.full }, NONE = { ...FULL, difference: 0 }, SHUT: State = { x: 0, grip: 0 };
/** A fact of the valve, or of its actuator. */
const fact = (name: string, part?: string) => (part ? valve.parts.find((p) => p.id === part)!.facts : valve.facts).find((f) => f.name === name)!.value, of = (name: string, part?: string) => fact(name, part) as number;
const within = (is: number, was: number, share: number) => expect(Math.abs(is / was - 1), `${is} against ${was}`).toBeLessThan(share);
const begin = (start = "shut", values = ours) => simulation.begin(values, start);
const after = (start: string, set: Settings, seconds: number) => { const r = begin(start); r.set(set); r.go(seconds); return r; }, now = (r: ReturnType<typeof begin>) => r.read() as Record<string, number>;
const told = (r: ReturnType<typeof begin>) => r.notes().map((x) => x.text).join("\n");

describe("against the laboratory's measurements that the run was not given", () => {
  const speeds = fact("motor-curve-speed", "actuator") as number[], at50 = (rpm: number) => rpm * v.field / speeds.at(-1)!;
  test("the motor's torque at 90, 80 and 70 % voltage, at every speed, within 5 %: it knows only the curves at 100 and 60 %", () => {
    for (const volts of [90, 80, 70]) for (const [i, was] of (fact(`motor-curve-${volts}`, "actuator") as number[]).entries()) if (was) within(motor(v, at50(speeds[i]!), volts / 100).torque, was, .05);
  });
  test("the current at 80 % voltage, as a share of that at full voltage in the same test, within 2 %", () => { const i = (volts: number) => motor(v, at50(1000), volts).current; within(i(.8) / i(1), of("motor-current-80", "actuator") / 33.3, .02); });
  test("the highest torque at the stem nut before the motor stood still, through other gears (42.50): at most 10 % less, never more", () => {
    const was = fact("output-torque-measured", "actuator") as number[], volts = fact("output-torque-voltage", "actuator") as number[];
    for (const [i, t] of was.entries()) { const is = holds({ ...v, ratio: 42.5 }, 0, volts[i]! / 100); expect(is / t, `${volts[i]} %`).toBeWithin(.9, 1); }
  });
});

describe("the facts of the valve", () => {
  const rim = (n: number) => n * arm(v, v.grease) / (v.wheelRatio * v.wheelEfficiency) / (v.wheel / 2);
  test("push, torque and force at the rim", () => {
    const shut = push(v, SHUT, FULL, 1), open = push(v, SHUT, FULL, -1), free = push(v, { x: v.stroke, grip: 0 }, NONE, -1);
    within(shut / 1000, of("thrust-needed"), .02); within(shut * arm(v, v.grease), of("torque-needed"), .02); within(rim(open), of("hand-force-break"), .02); within(rim(shut), of("hand-force-shut"), .02); within(rim(free), of("hand-force-running"), .02);
  });
  test("a wedge that the motor has shut asks for about 680 N at the rim, whatever the pressure is", () => { const s = { x: -.0005, grip: v.trip / arm(v, v.grease) }; within(rim(hardest(v, s, NONE, -1)), 680, .02); expect(rim(hardest(v, s, FULL, -1))).toBeWithin(600, 700); });
  test("the time by motor, and the turns and the time by hand", () => {
    const r = after("shut", { order: "open" }, 80), took = Number(/Open after (\d+) s/.exec(told(r))![1]); expect(Math.abs(took - of("stroke-time"))).toBeLessThan(valve.facts.find((f) => f.name === "stroke-time")!.range!);
    const h = after("shut-by-hand", { difference: "none", hand: "open" }, 1200), [, minutes, turns] = /Open by hand after (\d+) min and (\d+) turns/.exec(told(h))!; within(Number(turns), of("hand-turns"), .01); within(Number(minutes), of("hand-time"), .03);
  });
});

test("work adds up: what goes in at the stem nut lifts the stem or is lost in its thread, and the gears lose some at every speed", () => {
  for (const grease of v.greases) for (const load of [0, .5, 1]) {
    // friction along the thread for one turn, from the force on its flanks and the way it slides: worked out without the formula of the arm
    const N = push(v, { x: .01, grip: 0 }, { grease, difference: load * v.full }, 1), d = v.stem - v.pitch / 2, lean = Math.atan(v.lead / (Math.PI * d)), flank = Math.cos(v.flank * Math.PI / 180);
    const onFlank = N / (flank * Math.cos(lean) - grease * Math.sin(lean)), lost = grease * onFlank * Math.PI * d / Math.cos(lean); within(2 * Math.PI * N * arm(v, grease), N * v.lead + lost, 1e-9);
  }
  for (let rpm = 0; rpm < v.field; rpm += 50) for (const volts of [.6, 1]) expect(holds(v, rpm, volts)).toBeLessThan(motor(v, rpm, volts).torque * v.ratio * .51);
});

describe("what the voltage decides, against the full pressure difference", () => {
  test.each([["100", true], ["90", true], ["80", true], ["70", true], ["60", false]])("opening at %p %: it moves: %p", (supply, moves) => {
    const r = after("shut", { supply: supply as string, order: "open" }, 80); if (moves) { expect(now(r).travel).toBeCloseTo(v.stroke * 1000, 6); expect(told(r)).toContain("The limit switch has stopped"); } else { expect(now(r).travel).toBeLessThan(1); expect(now(r).speed).toBe(0); expect(now(r).current).toBeWithin(25, 32); expect(told(r)).toContain("stands still"); }
  });
  test.each([["100", true], ["90", true], ["80", true], ["70", false], ["60", false]])("shutting at %p %: it shuts: %p", (supply, shuts) => {
    const r = after("open", { supply: supply as string, order: "shut" }, 90); if (shuts) { expect(now(r).travel).toBe(0); expect(told(r)).toMatch(/Shut after 5\d s/); } else { expect(now(r).travel).toBeGreaterThan(2); expect(now(r).speed).toBe(0); expect(told(r)).toContain("Press Stop"); }
  });
  test("a stalled motor goes on when the voltage comes back, and the note is marked as over", () => { const r = after("open", { supply: "70", order: "shut" }, 90); r.set({ supply: "100" }); r.go(10); expect(now(r).travel).toBe(0); expect(r.notes().find((x) => x.text.includes("stands still"))!.over).toBeGreaterThan(80); });
  test("dry, the torque switch stops the motor too early; freshly greased, the stem is pushed harder than it may be", () => {
    const dry = after("open", { grease: "dry", order: "shut" }, 90); expect(now(dry).travel).toBeGreaterThan(5); expect(dry.notes().at(-1)!.grave).toBe(2); expect(told(dry)).toContain("not shut");
    expect(told(after("open", { grease: "fresh", order: "shut" }, 90))).toContain("at most");
  });
});

describe("by hand", () => {
  test("one person opens what a person has shut once the pressures are equal, and not before", () => { const r = after("shut-by-hand", { supply: "none", hand: "open" }, 30); expect(now(r).travel).toBe(0); expect(told(r)).toContain("Make the pressures equal first"); r.set({ difference: "none" }); r.go(60); expect(now(r).travel).toBeGreaterThan(10); });
  test("what the motor has shut takes two", () => { const r = after("shut", { supply: "none", difference: "none", hand: "open" }, 30); expect(now(r).travel).toBe(0); expect(told(r)).toContain("two strong people may move it, at best"); r.set({ hand: "two" }); r.go(60); expect(now(r).travel).toBeGreaterThan(10); });
  test("the motor takes the wheel away from whoever turns it, and nobody can turn while it has an order", () => { const r = after("shut-by-hand", { difference: "none", hand: "open" }, 30); r.set({ order: "open" }); expect(r.settings.hand).toBe("off"); expect(r.notes().some((x) => x.grave === 2 && /goes dead in the hands/.test(x.text))).toBe(true); expect(r.cannot("hand", "open")).toBe("press Stop"); });
  test("the lever goes down and comes back by itself", () => { const r = after("shut-by-hand", { difference: "none", hand: "open" }, .5); expect(now(r).lever).toBeCloseTo(v.lever, 3); r.go(1); expect(now(r).lever).toBeCloseTo(0, 6); });
});

test("without power no order is taken, and one that was given is forgotten", () => {
  const r = after("shut", { order: "open" }, 20); r.set({ supply: "none" }); const { travel } = now(r); expect(r.settings.order).toBe("stop"); expect(r.cannot("order", "open")).toBe("no power"); r.go(60); r.set({ supply: "100" }); r.go(60); expect(now(r).travel).toBe(travel!); expect(now(r).current).toBe(0);
});
test("many short calls end where one long one does", () => { const r = begin(); r.set({ order: "open" }); for (let i = 0; i < 2000; i++) r.go(1 / 60); const one = after("shut", { order: "open" }, 2000 / 60); expect(Math.abs(now(r).travel! - now(one).travel!)).toBeLessThan(.2); });
test("every start, every setting and every reading holds, and nothing leaves what its joint can do", () => {
  for (const { id } of simulation.starts) for (const s of simulation.settings) for (const o of s.options) {
    const r = begin(id); if (!r.cannot(s.id, o.id)) r.set({ [s.id]: o.id });
    for (let i = 0; i < 12; i++) { r.go(7.3); const is = now(r); for (const x of simulation.readings) expect(Number.isFinite(is[x.id])).toBe(true); expect(is.travel).toBeWithin(0, v.stroke * 1000 + 1e-9); expect(is.nut).toBeWithin(0, v.stroke / v.lead + 1e-9); expect(is.worm).toBeWithin(-1, 1e-9); expect(is.wheel).toBeWithin(0, 1 + 1e-9); expect(is.lever).toBeWithin(-1e-9, v.lever + 1e-9); }
  }
});
test("a motor that runs is slowed down before it stands; one that stands needs more than it would to keep running", () => {
  const starts = holds(v, 0, .7), most = Math.max(...Array.from({ length: 60 }, (_, i) => holds(v, i * 25, .7))), between = (starts + most) / 2; expect(most).toBeGreaterThan(starts);
  expect(carries(v, between, .7, false)).toBe(0); expect(carries(v, between, .7, true)).toBeGreaterThan(300); expect(carries(v, most * 1.01, .7, true)).toBe(0); expect(carries(v, 100, 0, true)).toBe(0);
});

describe("values that cannot be", () => {
  const why = (change: Record<string, unknown>) => { try { simulation.begin({ ...ours, ...change } as Values, "shut"); return "ran"; } catch (e) { return (e as Error).message; } };
  test.each([
    ["a stroke that nobody states", { stroke: undefined }, "stroke (m) is not stated"], ["friction in per cent", { grease: 15 }, "impossible"], ["a curve that turns back", { speeds: [0, 400, 200] }, "does not rise"], ["a curve that is too short", { weak: [1, 2, 0] }, "3 points"],
    ["a motor stronger at low voltage", { weak: (ours.weak as number[]).map((t) => t * 4) }, "cannot be stronger"], ["torque at the speed of the field", { torques: (ours.torques as number[]).map((t) => t + 1) }, "has to end at 0"], ["gears better at stall", { pullout: .6 }, "is above"], ["a lead below the pitch", { lead: .003 }, "is less than"],
    ["a switch above what the gears may carry", { trip: 1600 }, "more than they may"], ["a slippery wedge", { rub: .15, lean: 10 }, "would not stay shut"], ["a steep thread", { greases: [.05, .2] }, "would not hold by itself"], ["one friction for a range", { greases: [.1] }, "a range is needed"], ["no number", { wheel: NaN }, "impossible"], ["stiffness in kN/mm", { stiffness: 250 }, "impossible"],
  ] as [string, Record<string, unknown>, string][])("%s", (_, change, says) => { expect(why(change)).toContain(says); });
});
