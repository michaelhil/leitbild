// The law of a vehicle in somebody's hands (`handled`) is the one the traffic moves a car off its lane by: whoever takes it alone gets the same drive.
import { expect, test } from "bun:test";
import { brakingAfter, DRY, handled, roadsOf, SIGNALS, TICK, traffic, type Handled } from "../src/index.ts";

test("taken alone it gives the drive the traffic gives, to the last digit: pulling off, turning, braking, backing, let go", () => {
  const T = traffic({ roads: roadsOf([{ kind: "primary", line: [[0, 800], [0, -800]] }]), seed: "g", cars: 0 }), c = T.unit("me", [1.9, -700], { len: 9 }, Math.PI / 2); if (typeof c === "string") throw new Error(c);
  let own: Handled = { x: c.x, y: c.y, h: c.h, v: c.v, steer: 0 }, braking = c.braking; const lit = new Set<number>();
  for (const [steps, steer, go] of [[60, .4, 1], [40, -1, .5], [15, 0, 0], [30, .2, -1], [50, -.6, -1], [40, 0, 0]] as const) for (let k = 0; k < steps; k++) {
    if (steer || go) T.levers("me", { steer, go }); else T.levers("me"); T.step();
    const next = handled(own, { half: c.half, top: c.top, ...DRY, steer, go }, TICK); own = { x: next.x, y: next.y, h: next.h, v: next.v, steer: next.steer }; braking = brakingAfter(braking, next.slows, TICK);
    expect(c.free).toBeDefined(); expect([c.x, c.y, c.h, c.free!.v, c.free!.steer, c.braking]).toEqual([own.x, own.y, own.h, own.v, own.steer, braking]); lit.add(T.signals(c) & (1 << SIGNALS.indexOf("brake")));
  }
  expect(own.v).toBe(0); expect(lit.size).toBe(2);
});

test("the brake slows it whichever way it goes, is stronger than go, and holds it where it stands: it never backs up", () => {
  const how = { half: 2.25, top: 30, ...DRY, steer: 0 }, after = (v: number, steps: number, levers: { go: number; brake?: number }) => { let c: Handled = { x: 0, y: 0, h: 0, v, steer: 0 }; const all: number[] = []; for (let k = 0; k < steps; k++) { c = handled(c, { ...how, ...levers }, TICK); all.push(c.v); } return all; };
  for (const v of [15, -3]) { const all = after(v, 60, { go: 1, brake: 1 }); expect(all.at(-1)).toBe(0); expect(all.every((x) => x * Math.sign(v) >= 0)).toBe(true); }
  expect(after(15, 1, { go: 0, brake: .5 })[0]).toBeCloseTo(15 - 3 * TICK, 9); expect(after(0, 20, { go: -1, brake: 1 })).toEqual(Array(20).fill(0));
  // in its lane as off it
  const T = traffic({ roads: roadsOf([{ kind: "primary", line: [[0, 800], [0, -800]] }]), seed: "g", cars: 0 }), c = T.unit("me", [1.9, -700], { len: 4.5 }, Math.PI / 2); if (typeof c === "string") throw new Error(c);
  for (let k = 0; k < 60; k++) { T.levers("me", { steer: 0, go: 1 }); T.step(); } const went = c.v; expect(went).toBeGreaterThan(4);
  for (let k = 0; k < 60; k++) { T.levers("me", { steer: 0, go: 1, brake: 1 }); T.step(); } expect([c.v, c.free]).toEqual([0, undefined]);
  // one that is on its way stands too for as long as the brake is held, and goes on when it is let go; ordered once it lasts
  T.send("me", [1.9, 700]); for (let k = 0; k < 30; k++) T.step(); expect(c.v).toBe(0); T.levers("me"); for (let k = 0; k < 100; k++) T.step(); expect(c.v).toBeGreaterThan(4); T.levers("me", { steer: 0, go: 0, brake: 1 });
  for (let k = 0; k < 200; k++) T.step(); expect([c.v, c.free]).toEqual([0, undefined]); T.levers("me"); for (let k = 0; k < 100; k++) T.step(); expect(c.v).toBeGreaterThan(4); T.levers("me", { steer: 0, go: 0, brake: 1 }); for (let k = 0; k < 60; k++) T.step();
  for (let k = 0; k < 30; k++) { T.levers("me", { steer: .5, go: 1 }); T.step(); } expect(c.free!.v).toBeGreaterThan(1);
  for (let k = 0; k < 60; k++) { T.levers("me", { steer: 0, go: 0, brake: 1 }); T.step(); } expect(c.free!.v).toBe(0); expect(T.signals(c) & (1 << SIGNALS.indexOf("reverse"))).toBe(0);
});
