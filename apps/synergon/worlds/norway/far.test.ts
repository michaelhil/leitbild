import { expect, test } from "bun:test"; import { farLand, INNER, rings, ROUND, tone, treeLine } from "./far.ts";
/** A country of one slope, 1 m up for 10 m east, that ends in the sea in the west; a still lake in the north. */
const up = (e: number, n: number) => n > 6_702_000 ? 300 : Math.max(-1, (e - 250_000) / 10), heights = { over: () => Promise.resolve(up) };
test("the far land has the country's heights, faces up, and is stored from the farthest ring to the nearest", async () => {
  const l = await farLand(heights, [251_000, 6_700_000], 6000), R = rings(6000), P = l.pos; expect(P.length).toBe(R.length * ROUND * 3); expect(R[0]).toBe(INNER); expect(R.at(-1)).toBe(6000);
  const at = (ring: number, k: number) => [0, 1, 2].map((q) => P[(ring * ROUND + k) * 3 + q]!) as [number, number, number], last = R.length - 1;
  expect(at(last, ROUND / 4)[1]).toBeCloseTo(700, 0); expect(at(last, ROUND * 3 / 4)[1]).toBeCloseTo(.42, 2); expect(at(last, 0)[2]).toBeCloseTo(-6000, 0);   // east up the slope, west the sea, north first
  expect(at(0, 0)[1]).toBeGreaterThan(97); expect(at(0, 0)[1]).toBeLessThan(100);   // near the middle a little under the ground
  let before = Infinity; for (let k = 0; k < l.idx.length; k += 3) { const [a, b, c] = [0, 1, 2].map((q) => l.idx[k + q]! * 3) as [number, number, number]; if (!((P[b + 2]! - P[a + 2]!) * (P[c]! - P[a]!) > (P[b]! - P[a]!) * (P[c + 2]! - P[a + 2]!))) throw new Error("a triangle looks down"); const ring = Math.floor(l.idx[k]! / ROUND); if (ring > before) throw new Error("a farther ring after a nearer one"); before = ring; }
});
test("what lies on a place follows its height: woods, open mountain, snow; the woods end higher inland in the south than in the north", () => {
  const green = tone(200, .3, 900, .5), high = tone(1500, .1, 700, .5), snow = tone(2300, .1, 1000, .8); expect(green[1]).toBeGreaterThan(green[0]); expect(high[0]).toBeGreaterThan(green[0]); expect(snow[2]).toBeGreaterThan(.5);
  expect(treeLine(240_000, 6_800_000)).toBeGreaterThan(treeLine(-20_000, 6_700_000)); expect(treeLine(650_000, 7_700_000)).toBeLessThan(600);
});
