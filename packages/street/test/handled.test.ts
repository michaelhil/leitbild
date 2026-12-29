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
