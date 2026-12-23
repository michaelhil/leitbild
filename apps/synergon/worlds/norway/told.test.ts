import { expect, test } from "bun:test"; import { lonLat, mercator, national } from "../../packages/ground/frame.ts"; import { behindIn, between, carsIn, Told } from "./told.ts";

const mark = (id: string, m = 0, ms = 10): [string, number, number, number, number] => { const [e, n] = national(11.39, 59.12), [lon, lat] = lonLat(...mercator(e + m, n)); return [id, lon!, lat!, 90, ms]; };
const set = (when: number, ...marks: unknown[]) => ({ type: "set", eye: { from: "behind", car: "car1" }, vehicles: [], cars: { when, marks } });
test("a message's cars are read, those that are not in the form left out; which one is ridden stands beside them", () => {
  const all = carsIn(set(1000, mark("car1"), ["car2", 11, 59, 400, 1], "x", mark("trip:taxi")))!; expect(all.cars.map((c) => c.id)).toEqual(["car1", "trip:taxi"]); expect(Math.abs(all.cars[0]!.yaw)).toBeLessThan(.08); expect(carsIn({ type: "set", vehicles: [] })).toBeUndefined();
  expect(behindIn(set(1))).toBe("car1"); expect(behindIn({ eye: { from: "seat", vehicle: "a" } })).toBeUndefined();
});
test("a car goes from place to place at its speed, without a stop at each and without a step", () => {
  const t = new Told(); for (let k = 0; k < 6; k++) t.hear(carsIn(set(1000 * k, mark("car1", 10 * k)))!);
  let was = t.at("car1", 500)!.at; for (let when = 600; when < 4500; when += 100) { const now = t.at("car1", when)!.at, step = Math.hypot(now[0] - was[0], now[1] - was[1]); expect(step).toBeGreaterThan(.9); expect(step).toBeLessThan(1.1); was = now; }
});
test("round a corner it goes in a bend and turns as it goes", () => {
  const a = { id: "a", at: [0, 0] as const, yaw: 0, ms: 5, when: 0 }, b = { id: "a", at: [3.2, 3.2] as const, yaw: Math.PI / 2, ms: 5, when: 1000 }, m = between(a, b, .5); expect(m.yaw).toBeCloseTo(Math.PI / 4, 6); expect(m.at[0]).toBeGreaterThan(1.7); expect(m.at[1]).toBeLessThan(1.5);
});
test("one is there from its first word to its last, one that is ridden stays; one put elsewhere does not fly there", () => {
  const t = new Told(); t.hear(carsIn(set(1000, mark("car1"), mark("car2")))!); t.hear(carsIn(set(2000, mark("car1", 10)))!);
  expect(t.at("car2", 900)).toBeUndefined(); expect(t.at("car2", 1100)).toBeUndefined(); expect(t.at("car1", 5000)!.ms).toBe(0); t.seat = "car2"; expect(t.at("car2", 5000)).toBeDefined();
  t.hear(carsIn(set(3000, mark("car1", 900)))!); expect(t.at("car1", 2500)).toBeUndefined(); expect(t.at("car1", 3000)).toBeDefined();
});
