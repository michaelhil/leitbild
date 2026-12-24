import { expect, test } from "bun:test"; import { farLand, INNER, rings, ROUND, tone, treeLine, once } from "./far.ts";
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
test("the far land's tiles leave connections free, and after one that fails no more are asked for", async () => {
  let now = 0, most = 0, all = 0, bad = false; const s = Bun.serve({ port: 0, hostname: "127.0.0.1", async fetch(q) { all++; most = Math.max(most, ++now); await Bun.sleep(5); now--; return bad ? new Response("no", { status: 503 }) : q.url.endsWith("/7.webp") ? new Response(null, { status: 404 }) : new Response("tile"); } });
  try { const ten = (t: ReturnType<typeof once>) => Promise.allSettled(Array.from({ length: 10 }, (_, y) => t(9, 1, y))), got = await ten(once(s.url.origin)); expect(got.every((g) => g.status === "fulfilled")).toBe(true); expect((got[7] as { value?: unknown }).value).toBeUndefined(); expect(all).toBe(10); expect(most).toBe(3);
    all = 0; bad = true; expect((await ten(once(s.url.origin))).every((g) => g.status === "rejected")).toBe(true); expect(all).toBeLessThanOrEqual(3); } finally { s.stop(true); }
});
test("a lake that lies on two steps of the tiles' heights is water all over; a field that falls gently is land", async () => {
  // west a lake at 46.75 m, which the tiles have as 46.5 or 47 m, a patch of 200 m each; east a field that falls 1 m in 50
  const flat = (e: number, n: number) => e < 250_000 ? 46.5 + (Math.floor(e / 200) + Math.floor(n / 200) & 1) / 2 : 47 + Math.round((e - 250_000) / 50 * 2) / 2;
  const l = await farLand({ over: () => Promise.resolve(flat) }, [250_000, 6_700_000], 2800); let lake = 0, field = 0, w = 0, f = 0;
  for (let p = 0; p < l.pos.length / 3; p++) { const x = l.pos[p * 3]!, wet = l.col[p * 4 + 3]! > 0; if (x < -100) { lake++; if (wet) w++; } else if (x > 200) { field++; if (wet) f++; } } expect(w / lake).toBeGreaterThan(.99); expect(f / field).toBeLessThan(.01);
});
