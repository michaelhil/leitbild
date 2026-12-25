// Buildings drawn from numbers: the solids are closed, hold the volume they should, and stand where they should.
import { expect, test } from "bun:test";
import { deck, fins, flight, panes, posts, railing, rectangle, slab, spread, stairs, walls, type Opening } from "./hall.ts";
import { bounds, kit as k, type Mesh } from "./kit.ts";
import { cross, dot, type Vec2, type Vec3 } from "./math.ts";

const at = (m: Mesh, i: number) => m.positions.slice(3 * i, 3 * i + 3) as Vec3;
const volume = (m: Mesh) => { let v = 0; for (let t = 0; t < m.indices.length; t += 3) v += dot(at(m, m.indices[t]!), cross(at(m, m.indices[t + 1]!), at(m, m.indices[t + 2]!))) / 6; return v; };
const house = rectangle([0, 20], [0, 10]), corner: Vec2[] = [[0, 0], [20, 0], [20, 10], [12, 10], [12, 30], [0, 30]];

test("walls round a rectangle and round a corner that goes in fill the ring once", () => {
  expect(volume(walls(k, house, .5, 0, 4))).toBeCloseTo((200 - 19 * 9) * 4, 6);
  const area = 200 + 12 * 20, inner = 19 * 9 + 11 * 20;
  expect(volume(walls(k, corner, .5, -1, 4))).toBeCloseTo((area - inner) * 5, 6);
});
test("an opening takes its own volume, its pane fits it, and one that reaches a corner is refused", () => {
  const door: Opening = { edge: 1, at: 5, wide: 3, low: 0, high: 2.5 }, row = spread(0, 4, [2, 18], 2, [1, 3]);
  expect(volume(walls(k, house, .5, 0, 4, { openings: [door, ...row] }))).toBeCloseTo((200 - 19 * 9) * 4 - 3 * 2.5 * .5 - 4 * 2 * 2 * .5, 6);
  const b = bounds(panes(k, house, [door], { back: .2, thick: .05 })); for (const [i, v] of [19.75, 3.5, 0].entries()) expect(b.min[i]!).toBeCloseTo(v, 9);
  expect(() => walls(k, house, .5, 0, 4, { openings: [{ ...door, at: 1 }] })).toThrow("reaches a corner");
});
test("one wall alone stands where it stood in the ring", () => {
  const b = bounds(walls(k, house, .5, 0, 4, { edges: [2] })); expect(b.min[1]!).toBeCloseTo(9.5, 9); expect(b.max[1]!).toBeCloseTo(10, 9);
});
test("a wall that ends against another building runs to its end", () => {
  expect(bounds(walls(k, house, .5, 0, 4, { edges: [0], through: [0] })).max[0]!).toBeCloseTo(20, 9); expect(bounds(walls(k, house, .5, 0, 4, { edges: [0] })).max[0]!).toBeCloseTo(19.5, 9);
});
test("fins stand outside and leave an opening free", () => {
  const all = fins(k, house, [0], 2, { wide: .2, deep: .4 }, [0, 4]), some = fins(k, house, [0], 2, { wide: .2, deep: .4 }, [0, 4], [{ edge: 0, at: 10, wide: 3, low: 0, high: 3 }]);
  expect(bounds(all).max[1]!).toBeCloseTo(0, 9); expect(bounds(all).min[1]!).toBeCloseTo(-.4, 9);
  expect(volume(all)).toBeCloseTo(11 * .2 * .4 * 4, 6); expect(volume(some)).toBeCloseTo(volume(all) - .2 * .4 * 3, 6);
});
test("floors with holes, posts, stairs and railings", () => {
  expect(volume(slab(k, house, 3, .4, [rectangle([2, 6], [2, 5])]))).toBeCloseTo((200 - 12) * .4, 6);
  expect(bounds(slab(k, house, 3, .4)).max[2]!).toBeCloseTo(3, 9);
  expect(volume(posts(k, [[1, 1], [4, 4]], [.4, .6], [0, 5]))).toBeCloseTo(2 * .24 * 5, 6);
  const s = bounds(flight(k, { rise: 3, run: 4.5, steps: 16, wide: 1.2, thick: .2 })); expect([...s.min, ...s.max].map((v) => Math.round(v * 1e6) / 1e6)).toEqual([0, -.6, 0, 4.5, .6, 3]);
  expect(volume(flight(k, { rise: 3, run: 4.5, steps: 16, wide: 1.2, thick: .2 }))).toBeGreaterThan(0);
  expect(volume(deck(k, [0, 20], [0, 10], 3, .4, [[[2, 6], [2, 5]], [[8, 12], [2, 5]], [[18, 21], [2, 5]]]))).toBeCloseTo((200 - 12 - 12 - 6) * .4, 6);
  const up = bounds(stairs(k, [1, 2], { long: 6, wide: 1.2, landing: 1.1, thick: .2, riser: .19 }, [3, 9], 2)); expect([up.min[2]!, up.max[2]!, up.min[1]!, up.max[1]!].map((v) => Math.round(v * 1e6) / 1e6)).toEqual([3, 9, 2, 4.4]);
  expect(bounds(railing(k, [[0, 0, 0], [5, 0, 0], [5, 3, 0]], { high: 1.1, step: 1.5, thick: .05 })).max[2]!).toBeGreaterThan(1.1);
});
