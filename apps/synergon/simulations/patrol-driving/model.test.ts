// The patrol car's run, held against its fact sheet and driven badly on purpose.
import { describe, expect, test } from "bun:test";
import { card, facts } from "../../generator/component-cards.ts";
import { simulationValues } from "../../generator/simulations.ts";
import { COMMON, read } from "@shared/components";
import { ROAD } from "../practice-road.ts";
import { open, simulation, type State } from "./model.ts";

const lib = read([import.meta.dir + "/..", COMMON]), ours = simulationValues(simulation, card(lib, "police-patrol-car", ""), facts(lib, lib.comps.get("patrol-driving")!), lib.words);
type Rig = ReturnType<typeof open>; const now = (m: Rig) => m.run.read() as Record<string, number>, said = (m: Rig, part: string) => m.run.notes().filter((n) => n.text.includes(part)).length;
/** On the straight, brake off, in gear, at so many km/h. */
const at = (speed = 0, more: Partial<State> = {}, start = "dry") => { const m = open(ours, start); m.run.set({ "parking-brake": "off", direction: "forward" }); Object.assign(m.state, { v: speed / 3.6, brakes: 0, ...more }); return m; };
const go = (m: Rig, levers: Record<string, number>, seconds: number) => { m.run.steer!(levers); m.run.go(seconds); return now(m); };
/** Seconds until something is so. */
const until = (m: Rig, levers: Record<string, number>, so: (q: Record<string, number>) => boolean, most = 60) => { let t = 0; for (; t < most && !so(now(m)); t += 1 / 120) go(m, levers, 1 / 120); return t; };
/** Metres to a stand with the brake pressed all the way. */
const stop = (m: Rig) => { const { x, y } = m.state; until(m, { brake: 1, throttle: 0 }, (q) => q.speed === 0); return Math.hypot(m.state.x - x, m.state.y - y); };

describe("beside its fact sheet", () => {
  test("it reaches 100 km/h in about 10.5 s, and its top speed and no more", () => { const m = at(); expect(until(m, { throttle: 1 }, (q) => q.speed! >= 100)).toBeWithin(9.5, 11.5); until(m, { throttle: 1 }, () => false, 120); expect(now(m).speed).toBeWithin(175, 181); });
  test("from 100 km/h it stands after about 43 m, and what the page foretells comes true", () => { const m = at(100), told = now(m).braking!, is = stop(m); expect(is).toBeWithin(40, 47); expect(Math.abs(is - told)).toBeLessThan(2.5); });
  test("its tightest circle is the stated one, over the outer front tyre", () => {
    const m = at(5); until(m, { steer: 1, throttle: .1 }, () => false, 4); const pts: number[] = []; for (let i = 0; i < 2000; i++) { const u = now(m).speed!; go(m, { steer: 1, throttle: u < 5 ? .15 : 0 }, 1 / 60); const { x, y, yaw } = m.state; pts.push(x + 2.941 * Math.cos(yaw) + (1.652 + .235) / 2 * Math.sin(yaw)); }
    expect(Math.max(...pts) - Math.min(...pts)).toBeWithin(11.6, 12);
  });
  test("wet: it stops half as far again", () => { expect(stop(at(100, {}, "wet"))).toBeWithin(60, 72); });
});
describe("driven badly", () => {
  test("too fast for the bend it runs wide and says so; slowly it does not", () => {
    const bend = (speed: number) => { const m = at(speed); for (let i = 0; i < 240; i++) go(m, { steer: 1, throttle: now(m).speed! < speed ? .5 : 0 }, 1 / 60); return m; }, fast = bend(100); expect(said(fast, "runs wide")).toBeGreaterThan(0); expect(Math.abs(fast.state.bend) * fast.state.v ** 2).toBeLessThanOrEqual(.85 * 9.81 + .01); expect(said(bend(12), "runs wide")).toBe(0);
  });
  test("who brakes hard in a bend can still steer, but less", () => { const m = at(90); go(m, { steer: .5 }, .8); const free = m.state.bend; go(m, { steer: .5, brake: 1 }, .4); expect(m.state.bend).toBeGreaterThan(free * .3); expect(now(m).speed).toBeLessThan(80); });
  test("the stop line: without blue lights one stands, with them one must be able to stop", () => {
    const over = (speed: number, blue: string, x = 100) => { const m = at(speed, { x }); m.run.set({ blue }); until(m, { throttle: .2 }, () => m.state.x > 120, 20); return m; };
    expect(said(over(50, "off"), "without standing")).toBe(1); expect(said(over(60, "on"), "Too fast at the line")).toBe(1); expect(said(over(8, "on", 115), "Slow enough")).toBe(1); const m = at(20, { x: 105 }); stop(m); expect(m.state.x).toBeLessThan(116.2); m.state.x = 113; go(m, {}, .5); until(m, { throttle: .2 }, () => m.state.x > 120, 20); expect(said(m, "You stood")).toBe(1);
    const n = at(0, { x: 113 }); go(n, {}, .5); n.state.x = 60; n.state.v = 14; until(n, { throttle: .2 }, () => n.state.x > 120, 20); expect(said(n, "You stood")).toBe(0);   // stood once, went back, and then drove over it
  });
  test("whatever somebody does with the levers, it stays a car", () => {
    let seed = 11; const any = () => (seed = Math.imul(seed, 1103515245) + 12345 & 0x7fffffff) / 0x7fffffff, m = open(ours, "wet"); for (let i = 0; i < 1500; i++) { if (any() < .1) m.run.set({ direction: ["forward", "reverse", "neutral"][Math.floor(any() * 3)]!, "parking-brake": any() < .2 ? "on" : "off" }); go(m, any() < .3 ? { go: any() * 2 - 1, turn: any() * 2 - 1 } : { throttle: any(), brake: any() < .3 ? any() : 0, steer: any() * 2 - 1 }, .1); const q = now(m); expect(q.speed!).toBeWithin(0, 182); expect(q.used!).toBeWithin(0, 100.01); }
  });
});
describe("the simple way", () => {
  test("told only forward and left at the bend, the driver goes round it on the road", () => {
    const m = open(ours, "dry"); let off = 0; for (let i = 0; i < 60 * 75 && !(m.state.yaw > 2.5 && m.state.x < 176); i++) { const { x, y, yaw } = m.state, east = ROAD.straight / 2, ahead = 2.94 + 5, px = x + ahead * Math.cos(yaw), py = y + ahead * Math.sin(yaw), aside = px < east ? py + ROAD.radius : Math.hypot(px - east, py) - ROAD.radius; m.run.steer!({ go: 1, turn: Math.max(-1, Math.min(1, px < east ? -aside * .1 : aside * .15 + .32)) }); m.run.go(1 / 60); if (x > east) off = Math.max(off, Math.abs(Math.hypot(x - east, y) - ROAD.radius)); }
    expect(off).toBeLessThan(ROAD.wide / 2); expect(m.state.x).toBeWithin(170, 176); expect(m.state.y).toBeWithin(46, 54);
  });
  test("with blue lights the driver is faster, and stops when told nothing more", () => { const m = open(ours, "dry"); expect(go(m, { go: 1 }, 14).speed).toBeWithin(46, 53); m.run.set({ blue: "on" }); expect(go(m, { go: 1 }, 8).speed).toBeWithin(80, 93); expect(go(m, { go: 0 }, 12).speed).toBe(0); });
  test("the lamps follow", () => { const m = at(50); go(m, { brake: 1 }, .3); m.run.set({ blue: "siren" }); expect([...m.run.lamps!()].sort()).toEqual(["blue", "brake", "head"]); expect(now(m).siren).toBe(1); });
});
