import { expect, test } from "bun:test"; import { lay, read, Register, stretches, write, type Stretch } from "./tunnels.ts";
/** A straight stretch from (x0, y0) to (x1, y1) metres, a point every 100 m; `a`, `b`: drivable roads at its ends (over 1 at a mouth). */
const run = (id: number, x0: number, y0: number, x1: number, y1: number, a: number, b: number): Stretch => { const n = Math.max(1, Math.round(Math.hypot(x1 - x0, y1 - y0) / 100)), line = new Int32Array((n + 1) * 2); for (let k = 0; k <= n; k++) { line[k * 2] = Math.round((x0 + (x1 - x0) * k / n) * 100); line[k * 2 + 1] = Math.round((y0 + (y1 - y0) * k / n) * 100); } return { id, from: 0, ends: [a, b], line }; };
const flat = (h: Record<string, number>) => async (e: number, n: number) => (h[`${e},${n}`] ?? 0) * 100, none = new Register([]);
test("a tunnel runs evenly from the ground at one mouth to the ground at the other, whatever it is made of", async () => {
  const one = await lay([run(1, 0, 0, 1000, 0, 2, 2)], flat({ "0,0": 100, "1000,0": 120 }), none); expect(one[0]!.heights[0]).toBe(10000); expect(one[0]!.heights.at(-1)).toBe(12000); expect(one[0]!.heights[5]).toBe(11000); expect(one[0]!.mouths).toBe(3);
  const two = await lay([run(1, 0, 0, 400, 0, 2, 1), run(2, 1000, 0, 400, 0, 2, 1)], flat({ "0,0": 100, "1000,0": 120 }), none); const h = new Map(two.map((l) => [l.id, l.heights]));
  expect(h.get(1)!.at(-1)).toBe(10800); expect(h.get(2)!.at(-1)).toBe(10800); expect(h.get(2)![0]).toBe(12000); expect(two.map((l) => l.mouths)).toEqual([1, 1]);
});
test("where a tunnel forks, the longest way through is laid first and the branch begins at the height of the fork", async () => {
  const laid = await lay([run(1, 0, 0, 500, 0, 2, 1), run(2, 500, 0, 1000, 0, 1, 2), run(3, 500, 0, 500, 200, 1, 2)], flat({ "0,0": 100, "1000,0": 200, "500,200": 300 }), none), h = new Map(laid.map((l) => [l.id, l.heights]));
  expect(h.get(1)!.at(-1)).toBe(15000); expect(h.get(2)![0]).toBe(15000); expect(h.get(3)![0]).toBe(15000); expect(h.get(3)!.at(-1)).toBe(30000); expect(h.get(3)![1]).toBe(22500);
});
test("the road register's measured tube is taken where it runs the same way, and a tube that crosses is not", async () => {
  const along = Int32Array.from([0, 100, -5000, 100000, 100, -3000]), across = Int32Array.from([50000, -100000, 9000, 50000, 100000, 9000]);
  const laid = await lay([run(1, 0, 0, 1000, 0, 2, 2)], flat({ "0,0": 100, "1000,0": 120 }), new Register([along, across])), h = laid[0]!.heights;
  expect(h[0]).toBe(-5000); expect(h.at(-1)).toBe(-3000); expect(h[5]).toBe(-4000);
});
test("a tunnel with no mouth gets no height and stays closed", async () => { expect(await lay([run(1, 0, 0, 1000, 0, 1, 1)], flat({}), none)).toEqual([]); });
test("stretches and heights go through their files unchanged", async () => {
  const s = [run(4_123_456_789, 0, 0, 300, 0, 2, 1)], back = stretches(Int32Array.from([4123, 456789, 0, 2, 1, s[0]!.line.length / 2, ...s[0]!.line])); expect(back).toEqual(s);
  const laid = await lay(s, flat({ "0,0": 50 }), none); expect(read(write(laid)).get("4123456789:0")).toEqual({ heights: laid[0]!.heights, mouths: 1 });
});
