// The lamps a vehicle lights, from what the engine knows: braking, backing, the turn it takes or the side it pulls to, blue lights, and
// head lamps whenever it is in use.
import { expect, test } from "bun:test";
import { roadsOf, SIGNALS, street, traffic, type Car, type RoadLine, type Traffic, type XY } from "../src/index.ts";

const road = (kind: string, ...pts: XY[]): RoadLine => ({ kind, line: pts.map(([e, n]) => [e, -n]) });
const arms = () => [[0, 600], [600, 0], [0, -600], [-600, 0]].map((p) => road("residential", [0, 0], p as XY));
const line = () => roadsOf([road("residential", [-300, 0], [-100, 0]), road("residential", [-100, 0], [100, 0]), road("residential", [100, 0], [300, 0])]);
const run = (T: Traffic, secs: number, each?: () => void) => { for (let i = 0; i < secs * 10; i++) { T.step(); each?.(); } };
const lit = (T: Traffic, c: Car) => SIGNALS.filter((_, k) => T.signals(c) & (1 << k));
const unit = (T: Traffic, id: string, at: XY, h?: number) => { const c = T.unit(id, at, { len: 6.1 }, h); if (typeof c === "string") throw new Error(c); return c; };
/** Driven north from 150 m south of a crossroads, with this said first: where it indicated once it had pulled out of the road's edge (10 m on), and how far south of the junction its nose was then. */
const through = (say?: (T: Traffic) => unknown) => {
  const T = traffic({ roads: roadsOf(arms()), seed: "d", cars: 0 }), c = unit(T, "me", [1.7, -150], Math.PI / 2); T.speed("me", "road"); say?.(T);
  const from: Record<string, number> = {}, after: string[] = [];
  run(T, 40, () => { for (const s of lit(T, c)) if (s === "left" || s === "right") { if (c.y < -140) continue; else if (c.y < -5) from[s] ??= -(c.y + c.half); else if (Math.abs(c.x) > 30) after.push(s); } });
  return { from, after, c };
};

test("put somewhere and not sent, a vehicle is parked: no lamps; sent, head lamps; slowing hard and standing, brake lamps; arrived, none again", () => {
  const T = traffic({ roads: line(), seed: "x", cars: 0 }), u = unit(T, "u", [-280, -1.7]); T.step(); expect(lit(T, u)).toEqual([]);
  T.send("u", [200, 0]); const seen = new Set<string>(); let cruising: string[] = [];
  run(T, 90, () => { if (u.arrived === undefined) seen.add(lit(T, u).join(" ")); if (Math.abs(u.x) < 20) cruising = lit(T, u); });
  expect(cruising).toEqual(["head"]); expect(seen).toContain("brake head"); expect(seen).not.toContain("");
  expect(u.arrived).toBeDefined(); expect(lit(T, u)).toEqual([]);
});

test("blue lights are a lamp of their own; the car that makes way for them indicates right as it pulls over", () => {
  const T = traffic({ roads: line(), seed: "x", cars: 0 }), u = unit(T, "u", [-250, -1.7]), c = unit(T, "c", [-200, -1.7]);
  // the car is on its way, out of the road's edge, when the blue lights come up behind it
  T.send("c", [250, 0]); run(T, 5); expect(c.lat).toBeLessThan(0.01); T.send("u", [250, 0], { blue: true }); let right = false, left = false;
  run(T, 8, () => { if (c.making) { right ||= lit(T, c).includes("right"); left ||= lit(T, c).includes("left"); } });
  expect(lit(T, u)).toContain("blue"); expect(lit(T, c)).not.toContain("blue"); expect(right).toBe(true); expect(left).toBe(false);
});

test("at a crossroads the turn taken is indicated from about 4 s or 30 m before it until it is made; straight on, nothing", () => {
  for (const side of ["left", "right"] as const) {
    const { from, after, c } = through((T) => T.turn("me", side));
    expect(Object.keys(from)).toEqual([side]); expect(from[side]).toBeGreaterThan(25); expect(from[side]).toBeLessThan(60);
    expect(after).toEqual([]); expect(Math.abs(c.x)).toBeGreaterThan(30);
  }
  const straight = through(); expect(straight.from).toEqual({}); expect(straight.after).toEqual([]); expect(straight.c.y).toBeGreaterThan(30);
});

test("turning round on the spot indicates left; backing by hand lights the reversing lamps, not the brake lamps", () => {
  const T = traffic({ roads: roadsOf([road("residential", [0, -600], [0, 600])]), seed: "d", cars: 0 }), c = unit(T, "me", [1.7, -500], Math.PI / 2); T.speed("me", "road"); run(T, 20);
  expect(lit(T, c)).toEqual(["head"]); expect(T.turnRound("me")).toBeUndefined(); let turning: string[] = [];
  run(T, 10, () => { if (c.turning > 0) turning = lit(T, c); }); expect(turning).toContain("left");
  const B = traffic({ roads: roadsOf(arms()), seed: "d", cars: 0 }), b = unit(B, "me", [1.7, -100], Math.PI / 2); B.speed("me");
  B.levers("me", { steer: 0, go: -1 }); run(B, 1); B.levers("me", { steer: 0, go: -1 }); run(B, 2);
  expect(b.free!.v).toBeLessThan(0); expect(lit(B, b)).toEqual(["reverse", "head"]);
});

test("the engine gives every row its lamps as one reading, a bit for each lamp group in the order it declares them", () => {
  const readings = street.plays["road-vehicle"].readings, k = readings.findIndex((r) => r.id === "signals");
  expect(readings[k]!.lamps).toEqual(SIGNALS);
  const S = street.begin({ roads: line(), seed: "x", cars: 4, things: [{ id: "u", at: { east: -250, north: -1.7, yaw: 0 }, length: 6.1 }] });
  const parked = S.step([], []).rows.find((r) => r[0] === "u")!; expect(parked[2][k]).toBe(0);
  S.step([{ thing: "u", word: "send", with: { to: [250, 0], blue: true } }], []); let rows = S.step([], []).rows; for (let i = 0; i < 100; i++) rows = S.step([], []).rows;
  const u = rows.find((r) => r[0] === "u")!, head = 1 << SIGNALS.indexOf("head"), blue = 1 << SIGNALS.indexOf("blue");
  expect(u[2][k]! & head).toBe(head); expect(u[2][k]! & blue).toBe(blue);
  expect(rows.filter((r) => r[0] !== "u").every((r) => (r[2][k]! & head) === head && (r[2][k]! & blue) === 0)).toBe(true);
});

test("a tap on the brake lights the brake lamps for half a second, not only for the moment it lasts", () => {
  const T = traffic({ roads: line(), seed: "x", cars: 0 }), u = unit(T, "u", [-280, -1.7]); T.speed("u", "road"); run(T, 20); expect(lit(T, u)).toEqual(["head"]);
  T.levers("u", { steer: 0, go: -1 }); T.step(); T.levers("u"); let steps = 0; while (lit(T, u).includes("brake")) { steps++; T.step(); }
  expect(steps).toBe(5); expect(u.v).toBeGreaterThan(5);
});
