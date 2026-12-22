import { expect, test } from "bun:test"; import { alike, fillOf, greyOf, landBlocks, skyOf, WIDE } from "./fill.ts";

const H = 80, N = WIDE * H, top = N / 2, sky = Uint8Array.from({ length: N }, (_, k) => Number(k < top));
/** Land of stripes in the lower half, `upTo` of its columns drawn, the rest flat; the sky as told. */
const picture = (upTo: number, above: number) => Uint8Array.from({ length: N }, (_, k) => k < top ? above : k % WIDE < upTo ? 60 + (k * 37 + Math.floor(k / WIDE) * 91) % 120 : 0);

test("only the land counts: an early sky is worth nothing, a late one costs nothing", () => {
  const last = picture(WIDE, 200), blocks = landBlocks(sky, WIDE); expect(blocks.length).toBe(20 * 5); expect(alike(picture(WIDE, 0), last, blocks, WIDE)).toBeCloseTo(1, 6);
  const f = fillOf([{ t: 1000, grey: picture(0, 200) }, { t: 3000, grey: picture(80, 200) }, { t: 4000, grey: last }], last, sky, WIDE);
  expect([f.first, f.half, f.ninety, f.land]).toEqual([1, 3, 4, .5]); expect(f.index).toBeGreaterThan(3.4); expect(f.index).toBeLessThan(3.6);   // 1 s of nothing, 2 s of sky alone, 1 s with half the land
});
test("a picture that never comes near the last one says so", () => { expect(fillOf([{ t: 500, grey: picture(0, 0) }], picture(WIDE, 0), sky, WIDE)).toMatchObject({ first: .5, half: null, ninety: null }); });
test("the sky is where the magenta shows, grey is weighed", () => { expect([...skyOf([255, 0, 255, 255, 90, 120, 60, 255])]).toEqual([1, 0]); expect([...greyOf([255, 255, 255, 255, 0, 0, 0, 255])]).toEqual([255, 0]); });
