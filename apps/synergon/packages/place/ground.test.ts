// A place's hard floor in the country: its own heights inside, the country's beyond, and no step between them.
import { expect, test } from "bun:test"; import { anchorAt, toGrid } from "../ground/anchor.ts"; import { laid, within } from "./ground.ts";
test("how far inside a ring a point lies", () => { const ring = [[0, 0], [10, 0], [10, 10], [5, 4], [0, 10]] as const; expect(within(ring, 5, 1)).toBe(1); expect(within(ring, 5, 8)).toBeLessThan(0); expect(within(ring, 12, 5)).toBe(-2); });
test("the floor lies where its place is, and goes over into the country without a step", () => {
  const earth = { lon: 11.47, lat: 59, up: 100 }, n = 21, hard = { corner: [-10, -10], long: n, heights: Array.from({ length: n * n }, (_, i) => i % n * 10) } as const, a = anchorAt(earth.lon, earth.lat), at = laid(() => 90, [{ earth, hard, outline: [] }]), h = (x: number, y: number) => at(...toGrid(a, x, y));
  expect(h(0, 0)).toBeCloseTo(101, 3); expect(h(5.5, 3)).toBeCloseTo(101.55, 3); expect(h(-10.1, 0)).toBe(90); expect(h(5000, 0)).toBe(90);   // it rises 10 cm a metre to the east
  let most = 0, was = h(12, 0); for (let x = 11.9; x > 0; x -= .1) { const now = h(x, 0); most = Math.max(most, Math.abs(now - was)); was = now; } expect(most).toBeLessThan(.5);
});
