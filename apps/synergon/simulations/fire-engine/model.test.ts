// The fire engine's run: held against what was wanted of it before it was built (table.ts), driven badly, and worked with at a scene in the right order and the wrong one.
import { describe, expect, setDefaultTimeout, test } from "bun:test";
import { given, open, simulation, STARTS } from "./model.ts";
import { bend, circle, drive, gets, keep, now, ours, ready, stops, told, water, type Rig } from "./table.ts";

setDefaultTimeout(60_000);   // a busy machine takes ten times as long
const go = (m: Rig, levers: Record<string, number>, seconds: number) => { m.run.steer!(levers); m.run.go(seconds); }, between = (x: number, lo: number, hi: number) => { expect(x).toBeGreaterThanOrEqual(lo); expect(x).toBeLessThanOrEqual(hi); };

describe("driving", () => {
  test("pulls away as 18 kW a tonne do, and sooner with the tank empty", () => { between(gets("dry", 50), 7, 10); between(gets("dry", 80), 17, 23); expect(gets("empty", 50)).toBeLessThan(gets("dry", 50) - 1); });
  test("stops from 80 km/h as brakes and road allow, and never better than the road", () => { between(stops("dry", 80), 38, 50); between(stops("wet", 80), 50, 62); between(stops("snow", 80), 105, 125); });
  test("the circle between kerbs is the stated one, and the limiter holds the top speed", () => { for (const way of [1, -1]) expect(circle(way)).toBeCloseTo(ours.circle as number, 1); const m = ready(); let top = 0; drive(m, (q) => { top = Math.max(top, q.speed!); return { throttle: 1 }; }); between(top, 105, 110.5); });
  test("in a bend it is told long before it falls; dry it falls over, later when empty; wet and on snow it slides wide and stands", () => {
    const dry = bend("dry"), empty = bend("empty"), wet = bend("wet"), snow = bend("snow"); between(dry.g, .45, .6); expect(empty.fell).toBeGreaterThan(dry.fell + 1); expect(dry.warned).toBeLessThan(.8 * dry.fell); expect(dry.wide).toBe(0);
    for (const b of [wet, snow]) { expect(b.fell).toBe(0); expect(b.wide).toBeGreaterThan(0); } expect(snow.wide).toBeLessThan(wet.wide);
  });
  test("the steering is told as a share of its end, and goes there no faster than the hands", () => { for (const way of [1, -1]) { const m = ready(); go(m, { steer: way }, .5); between(Math.abs(now(m).steer!), .1, .6); go(m, { steer: way }, 5); expect(now(m).steer!).toBeCloseTo(way, 6); } });
  test("on snow a foot flat on the pedal spins the wheels, and braking takes from the bend", () => { const m = ready("snow"); go(m, { throttle: 1 }, 2); expect(told(m, "The wheels spin")).toBe(true); const at = (brake: number) => { const m = ready("snow"); m.state.v = 9; go(m, { throttle: .1 }, .5); m.state.v = 9; m.state.steer = .2; const yaw = m.state.yaw; go(m, { steer: .3, brake }, 1); return Math.abs(m.state.yaw - yaw); }; expect(at(1)).toBeLessThan(.7 * at(0)); });
  test("a guest who holds go and turn does not fall over and does not slide, on any road", () => { for (const id of Object.keys(STARTS).filter((id) => id !== "scene")) { const m = open(ours, id, { solids: [] }); go(m, { go: 1 }, 12); go(m, { go: 1, turn: 1 }, 20); expect(m.state.over).toBe(0); expect(told(m, "It slides wide")).toBe(false); expect(now(m).speed!).toBeGreaterThan(5); go(m, {}, 15); expect(now(m).speed).toBe(0); } });
  test("fallen over, nothing works any more", () => { const m = ready(); m.state.v = 20; drive(m, (q) => m.state.over ? undefined : { steer: 1, ...keep(q, 60) }, 20); expect(m.state.over).not.toBe(0); m.run.go(5); expect(now(m).lean!).toBeGreaterThan(70); expect(m.run.cannot("pump", "on")).toBe("it has fallen over"); });
  test("the house stops it, and it can drive away again", () => { const m = open(ours, "scene"); Object.assign(m.state, { x: -15, y: 20 }); m.run.set({ "parking-brake": "off", direction: "forward" }); go(m, { throttle: 1 }, 6); expect(now(m).touches).toBe(1); const { x } = m.state; m.run.set({ direction: "reverse" }); go(m, { throttle: 1 }, 4); expect(m.state.x).toBeLessThan(x - 2); });
});

describe("at the scene", () => {
  test("the water lasts and fills as the sums say", () => { expect(water("one")).toBeCloseTo(13.04, 1); expect(water("two")).toBeCloseTo(6.52, 1); expect(water("on", "hydrant")).toBeCloseTo(2.5, 1); expect(water("one", "hydrant")).toBeCloseTo(3.09, 1); });
  test("one step after another, and every wrong one says why", () => {
    const m = ready(), no = (id: string, to: string) => m.run.cannot(id, to); m.state.v = 5; expect(no("pump", "on")).toBe("put the parking brake on"); expect(no("crew", "out")).toBe("put the parking brake on"); drive(m, (q) => q.speed! < .01 ? undefined : { brake: 1 });
    m.run.set({ "parking-brake": "on" }); expect(no("pump", "on")).toBe("put it in neutral"); m.run.set({ direction: "neutral" }); expect(no("pump", "one")).toBe("the crew are still on board"); m.run.set({ pump: "on" }); m.run.go(1); expect(now(m).gives).toBe(0); m.run.set({ crew: "out" }); m.run.set({ pump: "one" }); m.run.go(1); expect(now(m).gives).toBe(230);
    expect(no("parking-brake", "off")).toBe("stop the pump first"); expect(no("crew", "aboard")).toBe("shut the nozzles first"); go(m, { go: 1 }, 3); expect(now(m).speed).toBe(0); expect(told(m, "stop the pump first")).toBe(true); m.run.set({ pump: "off" }); expect(no("parking-brake", "off")).toBe("the crew are not on board"); m.run.set({ crew: "aboard" }); go(m, {}, 1); go(m, { go: 1 }, 4); expect(now(m).speed!).toBeGreaterThan(3);
  });
  test("the simple way ends parked, so that the work can begin; what holds it is told as it is now", () => {
    const m = open(ours, "dry"); m.run.set({ blue: "siren" }); go(m, { go: 1 }, 8); expect(m.run.cannot("pump", "on")).toBe("put the parking brake on"); go(m, {}, 15); expect(m.run.settings).toMatchObject({ "parking-brake": "on", blue: "on" }); m.run.set({ pump: "on" }); m.run.set({ crew: "out" });
    go(m, { go: 1 }, 2); expect(told(m, "stays where it is: stop the pump first")).toBe(true); m.run.set({ pump: "off" }); go(m, { go: 1 }, 2); expect(told(m, "stays where it is: the crew are not on board")).toBe(true);
  });
  test("the pump's key goes round with the crew on board too: it says why no nozzle opens, then stops the pump", () => { const m = open(ours, "scene"); m.run.set({ pump: "on" }); m.run.set({ pump: "one" }); expect(m.run.settings.pump).toBe("on"); expect(told(m, "the crew are still on board")).toBe(true); m.run.set({ pump: "one" }); expect(m.run.settings.pump).toBe("off"); });
  test("a hydrant only where one stands; its hose takes its time and holds the engine there", () => {
    const m = open(ours, "scene"); m.run.set({ crew: "out" }); m.state.x += 60; expect(m.run.cannot("supply", "hydrant")).toContain("none within"); m.state.x -= 60; m.run.set({ pump: "on" }); m.run.set({ pump: "one" }); m.run.set({ supply: "hydrant" }); m.run.go(170); expect(now(m).fills).toBe(0); m.run.go(15); expect(now(m).fills).toBe(1200); m.run.set({ pump: "off" }); expect(m.run.cannot("parking-brake", "off")).toBe("take in the hydrant's hose first"); expect(m.run.cannot("crew", "aboard")).toBe("take in the hydrant's hose first");
  });
  test("a quarter left is told, and an empty tank gives nothing", () => { const m = open(ours, "scene"); m.run.set({ pump: "on" }); m.run.set({ crew: "out" }); m.run.set({ pump: "two" }); m.run.go(4.5 * 60); expect(told(m, "Less than a quarter")).toBe(false); m.run.go(30); expect(told(m, "Less than a quarter")).toBe(true); m.run.go(120); expect(now(m)).toMatchObject({ water: 0, gives: 0, minutes: 0 }); expect(told(m, "runs dry")).toBe(true); });
  test("the siren stops where it stands, the blue lights go on; the weight goes with the water", () => { const m = ready(); m.run.set({ blue: "siren" }); const full = now(m).gross!; m.run.set({ "parking-brake": "on" }); expect(m.run.settings.blue).toBe("on"); m.state.water = 0; expect(full - now(m).gross!).toBeCloseTo(3, 6); });
});

test("short steps and long ones add up to the same, and what was kept goes on the same", () => {
  const a = open(ours, "dry"), b = open(ours, "dry"); for (const m of [a, b]) m.run.steer!({ go: 1, turn: .4 }); a.run.go(6); for (let i = 0; i < 360; i++) b.run.go(1 / 60); expect(b.state.x).toBe(a.state.x); const c = open(ours, "dry", { kept: structuredClone(a.state) }); for (const m of [a, c]) m.run.go(4); expect(c.state).toEqual(a.state);
});
test("what is missing or impossible is refused, all of it at once", () => { expect(() => given({ ...ours, mass: 1, circle: 9 })).toThrow("mass"); expect(simulation.settings.length).toBeLessThanOrEqual(6); });
