// A unit set down and left alone stands where it was set down: at the road's edge, where one with nowhere to go stands, from its first
// step. From there it comes back into its lane only as it drives, never sideways on the spot.
import { expect, test } from "bun:test";
import { roadsOf, SIGNALS, traffic, type Car, type Traffic } from "../src/index.ts";

const run = (T: Traffic, secs: number, each?: () => void) => { for (let i = 0; i < secs * 10; i++) { each?.(); T.step(); } };
/** One road of 400 m going east, and a unit put on its lane at 200 m. */
const put = (kind = "residential", vehicle: { len: number; width?: number } = { len: 4.6 }) => { const T = traffic({ roads: roadsOf([{ kind, line: [[0, 0], [400, 0]] }]), seed: "s", cars: 0 }), c = T.unit("me", [200, -1.7], vehicle, 0); if (typeof c === "string") throw new Error(c); return { T, c }; };
const lit = (T: Traffic, c: Car) => SIGNALS.filter((_, k) => T.signals(c) & (1 << k));

test("set down and not touched, a unit does not move at all: whatever its size and its road, it stands at the road's edge from the first step", () => {
  for (const kind of ["residential", "primary", "service"]) for (const vehicle of [{ len: 4.6 }, { len: 4.6, width: 1.9 }, { len: 9.5, width: 2.55 }, { len: 8.2, width: 2.5 }]) {
    const { T, c } = put(kind, vehicle), x = c.x, y = c.y, h = c.h, lat = c.lat; let far = 0;
    run(T, 10, () => { far = Math.max(far, Math.hypot(c.x - x, c.y - y), Math.abs(c.h - h)); }); far = Math.max(far, Math.hypot(c.x - x, c.y - y));
    expect(far, `${kind}, ${JSON.stringify(vehicle)}`).toBe(0); expect(c.lat).toBe(lat); expect(c.v).toBe(0);
  }
  // 1.6 m aside, where the traffic passes it; one whose width is known, as far as its body stays inside the road
  expect(put().c.lat).toBeCloseTo(1.6, 9); const wide = put("residential", { len: 4.6, width: 1.9 }).c.lat; expect(wide).toBeGreaterThan(0); expect(wide).toBeLessThan(1.6);
});

test("from the road's edge it pulls out as it drives: nothing sideways on the spot, 0.3 m for each metre ahead at most, indicating left; then it is on its lane", () => {
  for (const how of ["lever", "speed", "sent"] as const) {
    const { T, c } = put(); run(T, 3); const from = c.lat; let x = c.x, y = c.y, most = 0, left = false; expect(from).toBeGreaterThan(1.5);
    if (how === "speed") T.speed("me", "road"); else if (how === "sent") T.send("me", [390, 0]);
    run(T, 8, () => {
      const ahead = (c.x - x) * Math.cos(c.h) + (c.y - y) * Math.sin(c.h), aside = Math.abs((c.x - x) * Math.sin(c.h) - (c.y - y) * Math.cos(c.h)); x = c.x; y = c.y;
      if (aside > 1e-9) { most = Math.max(most, aside / Math.max(ahead, 1e-12)); left ||= lit(T, c).includes("left"); }
      if (how === "lever") T.levers("me", { steer: 0, go: 1 });
    });
    expect(most, how).toBeGreaterThan(0.1); expect(most, how).toBeLessThanOrEqual(0.3 + 1e-9); expect(left, how).toBe(true); expect(Math.abs(c.lat), how).toBeLessThan(0.01); expect(c.free, how).toBeUndefined();
  }
});
