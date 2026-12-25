import { expect, test } from "bun:test"; import { insideOf, shapeOf } from "./boxes.ts"; import type { P } from "./data.ts"; import type { HouseFact } from "./facts.ts"; import { house } from "./house.ts"; import { highOf, postsOf } from "./open-roof.ts"; import { frameOf } from "./region.ts"; import { building, newWorld } from "./town.ts";
const ring = (w: number, d: number): P[] => [[0, 0], [w, 0], [w, d], [0, d]], fact = (kind: string, w: number, d: number, height = 0) => ({ kind, register: 0, age: 0, levels: 0, height, roof: "", worship: false, ring: Int32Array.from([10000, 10000, 10000 + w * 100, 10000, 10000 + w * 100, 10000 + d * 100, 10000, 10000 + d * 100]) }) as unknown as HouseFact;
const made = (kind: string, w: number, d: number, height = 0) => house(fact(kind, w, d, height), 258, 6627, frameOf(258, 6627), () => "town", () => 50, { town: () => 301, here: "east" })!;
/** What of a building lies between a person's knees and head over level ground, away from its posts: x and z of the corners there. */
const drawn = (kind: string, w: number, d: number, level: 0 | 1 | 2 = 2) => { const h = made(kind, w, d), W = newWorld(); building(W, h, undefined, () => 50, level); const p = W.solid.pos, ys = p.filter((_, k) => k % 3 === 1); return { h, tris: W.solid.idx.length / 3, low: Math.min(...ys), high: Math.max(...ys), glass: W.glass.idx.length, pos: p }; };
test("a roof of the map has no walls: under it are only its posts, and it lies high enough for a person on a platform", () => {
  const { h, high, low, glass, pos } = drawn("roof", 60, 6); expect(h.rule).toBe("open"); expect(high).toBeCloseTo(50 + h.eave, 2); expect(h.eave).toBeGreaterThan(.8 + 1.9 + .3); expect(low).toBeLessThan(50); expect(glass).toBe(0);
  const posts = postsOf(h.shape!, "roof"); expect(posts.length).toBeGreaterThan(8); for (let k = 0; k < pos.length; k += 3) if (pos[k + 1]! < high - .3) expect(Math.min(...posts.map((q) => Math.hypot(q[0] - pos[k]!, q[1] - pos[k + 2]!)))).toBeLessThan(.2);
  expect(drawn("shed", 60, 6).h.rule).not.toBe("open"); expect(made("roof", 20, 12, 5.5).eave).toBeCloseTo(5.75, 1); expect(highOf("carport", 30)).toBeLessThan(highOf("roof", 30));
});
test("far away only the slab is drawn; the posts stand under it, a slim roof on one row along its middle", () => {
  expect(drawn("roof", 20, 12, 0).tris).toBeLessThan(drawn("roof", 20, 12, 1).tris);
  for (const [w, d, rows] of [[30, 4, 1], [20, 12, 2], [5, 2, 1], [6, 6, 2]] as const) { const posts = postsOf(shapeOf(ring(w, d)), "roof"), is = insideOf(ring(w, d)); expect(posts.length).toBeGreaterThanOrEqual(2 * rows); expect(new Set(posts.map((p) => p[1].toFixed(2))).size).toBe(rows); for (const p of posts) expect(is(...p), `${w} ${d} ${p}`).toBe(true); }
  const car = postsOf(shapeOf(ring(5, 3.2)), "carport"); expect(car.length).toBe(4); expect(Math.max(...car.map((p) => p[1])) - Math.min(...car.map((p) => p[1]))).toBeGreaterThan(2.7);
});
test("a bent roof laid out in several parts gets no crowd of posts where they meet", () => {
  const shape = { at: [0, 0] as P, turn: 0, boxes: [{ x0: 0, x1: 40, z0: 0, z1: 8 }], wings: [{ at: [0, 0] as P, turn: .03, boxes: [{ x0: 2, x1: 38, z0: 0, z1: 8 }] }, { at: [40, 0] as P, turn: .1, boxes: [{ x0: 0, x1: 24, z0: 0, z1: 8 }] }] }, posts = postsOf(shape, "roof"), alone = postsOf({ ...shape, wings: [] }, "roof");
  expect(alone.length).toBe(12); expect(posts.slice(0, 12)).toEqual(alone); expect(posts.length).toBeGreaterThan(15); expect(posts.length).toBeLessThan(21); for (const p of posts.slice(12)) expect(Math.min(...alone.map((q) => Math.hypot(q[0] - p[0], q[1] - p[1])))).toBeGreaterThanOrEqual(5);
});
