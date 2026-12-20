import { expect, test } from "bun:test"; import { keep, lay, read, Register, stretches, write, type Report, type Stretch } from "./tunnels.ts";
/** A straight stretch from (x0, y0) to (x1, y1) metres, a point every 100 m; `a`, `b`: drivable roads at its ends (over 1 at a mouth). */
const run = (id: number, x0: number, y0: number, x1: number, y1: number, a: number, b: number): Stretch => { const n = Math.max(1, Math.round(Math.hypot(x1 - x0, y1 - y0) / 100)), line = new Int32Array((n + 1) * 2); for (let k = 0; k <= n; k++) { line[k * 2] = Math.round((x0 + (x1 - x0) * k / n) * 100); line[k * 2 + 1] = Math.round((y0 + (y1 - y0) * k / n) * 100); } return { id, from: 0, ends: [a, b], line }; };
/** The ground: h at each named point and within 10 m of it (a mouth's height is read 10 m out along the way), 0 elsewhere. */
const flat = (h: Record<string, number>) => async (e: number, n: number) => { for (const [k, v] of Object.entries(h)) { const [x, y] = k.split(",").map(Number) as [number, number]; if (Math.hypot(x - e, y - n) <= 10.001) return v * 100; } return 0; }, none = new Register([]);
test("a tunnel runs evenly from the ground at one mouth to the ground at the other, whatever it is made of", async () => {
  const one = await lay([run(1, 0, 0, 1000, 0, 2, 2)], flat({ "0,0": 100, "1000,0": 120 }), none); expect(one[0]!.heights[0]).toBe(10000); expect(one[0]!.heights.at(-1)).toBe(12000); expect(one[0]!.heights[5]).toBe(11000); expect(one[0]!.mouths).toBe(3);
  const two = await lay([run(1, 0, 0, 400, 0, 2, 1), run(2, 1000, 0, 400, 0, 2, 1)], flat({ "0,0": 100, "1000,0": 120 }), none); const h = new Map(two.map((l) => [l.id, l.heights]));
  expect(h.get(1)!.at(-1)).toBe(10800); expect(h.get(2)!.at(-1)).toBe(10800); expect(h.get(2)![0]).toBe(12000); expect(two.map((l) => l.mouths)).toEqual([1, 1]);
});
test("where a tunnel forks, the longest way through is laid first and the branch begins at the height of the fork", async () => {
  const laid = await lay([run(1, 0, 0, 500, 0, 2, 1), run(2, 500, 0, 1000, 0, 1, 2), run(3, 500, 0, 500, 200, 1, 2)], flat({ "0,0": 100, "1000,0": 200, "500,200": 170 }), none), h = new Map(laid.map((l) => [l.id, l.heights]));
  expect(h.get(1)!.at(-1)).toBe(15000); expect(h.get(2)![0]).toBe(15000); expect(h.get(3)![0]).toBe(15000); expect(h.get(3)!.at(-1)).toBe(17000); expect(h.get(3)![1]).toBe(16000);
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
test("a register height that is no measurement cuts the tube's line, and what is left keeps its heights", async () => {
  const { lines } = await import("./tubes.ts");
  expect(lines("LINESTRING Z(0 0 10, 10 0 11, 20 0 -999999, 30 0 12, 40 0 13, 50 0 14)").map((l) => [...l])).toEqual([[0, 0, 1000, 1000, 0, 1100], [3000, 0, 1200, 4000, 0, 1300, 5000, 0, 1400]]);
  expect(lines("LINESTRING Z(0 0 -338649, 10 0 11, 20 0 -999999)")).toEqual([]);
  expect(lines("MULTILINESTRING Z((0 0 -390, 1 0 -391), (5 5 1400, 6 6 1401))").length).toBe(2);
});
test("of the measured heights, the largest set whose even line is nowhere steeper than 12 % is kept, wherever the wrong ones are", () => {
  const pts = (h: (number | undefined)[]) => h.map((v, k) => ({ s: k * 10000, h: v }));   // a point every 100 m, heights in cm
  const a = pts([10000, 20000, 11000, 12000, 13000]); expect(keep(a, new Set())).toEqual([0, 2, 3, 4]); expect(a[1]!.h).toBeUndefined();   // one point at another level
  const b = pts([-9000, 10000, 11000, 12000, 13000]); expect(keep(b, new Set())).toEqual([1, 2, 3, 4]);   // the first point is the wrong one
  const c = pts([0, 1200, 2400, 3600]); expect(keep(c, new Set())).toEqual([0, 1, 2, 3]);   // exactly 12 % stays
  const d = pts([0, 1201]); expect(keep(d, new Set([1]))).toEqual([1]);   // a fork's height counts above a measured one
  const e = pts([0, 1201]); expect(keep(e, new Set([0, 1]))).toEqual([0, 1]);   // two forks' heights are both kept, and the rule gives way
});
test("a tube at another level is no measurement for the road; a mouth read from the ground is one more measurement, and gives way to the register", async () => {
  // the road runs from 0 to 1000 m at -50 m to -30 m; between 400 and 600 m a tube 25 m higher lies within 10 m and runs the same way
  const tube = Int32Array.from([0, 500, -5000, 100000, 500, -3000]), ramp = Int32Array.from([40000, 100, -1700, 60000, 100, -1300]), report: Report = { tunnels: [] };
  const h = (await lay([run(1, 0, 0, 1000, 0, 2, 2)], flat({}), new Register([tube, ramp]), report))[0]!.heights;
  expect(h).toEqual([-5000, -4800, -4600, -4400, -4200, -4000, -3800, -3600, -3400, -3200, -3000]); expect(report.tunnels[0]!.dropped).toBe(3);
  // the register measures from 200 m in, 10 to 50 m; the ground at the first mouth reads 69 m: with it only the heights from 500 m in could
  // be kept, without it all eight, so it gives way and the mouth takes the height the register gives nearest to it
  const inside = Int32Array.from([20000, 100, 1000, 100000, 100, 5000]), r2: Report = { tunnels: [] };
  const g = (await lay([run(1, 0, 0, 1000, 0, 2, 2)], flat({ "0,0": 69 }), new Register([inside]), r2))[0]!.heights;
  expect(g[0]).toBe(1000); expect(g[1]).toBe(1000); expect(g[5]).toBe(2500); expect(g.at(-1)).toBe(5000); expect(r2.tunnels[0]!.dropped).toBe(0); expect(r2.tunnels[0]!.groundDropped).toBe(1);
  // two mouths from the ground further apart than 12 % with a measured height between: the mouth that fits it is kept, the other takes its height
  const r3: Report = { tunnels: [] }, e = (await lay([run(1, 0, 0, 200, 0, 2, 2)], flat({ "0,0": 10, "200,0": 50 }), new Register([Int32Array.from([5000, 100, 1100, 15000, 100, 1200])]), r3))[0]!.heights;
  expect(e).toEqual([1000, 1150, 1150]); expect(r3.tunnels[0]!.even).toBe(0);
});
test("a short tunnel whose mouths read from the ground lie further apart than 12 % is laid level at the lower one", async () => {
  const r: Report = { tunnels: [] }, h = (await lay([run(1, 0, 0, 20, 0, 2, 2)], flat({ "0,0": 3, "20,0": 42 }), none, r))[0]!.heights;
  expect(h).toEqual([300, 300]); expect(r.tunnels[0]!.ground).toBe(2); expect(r.tunnels[0]!.groundDropped).toBe(1);
});
test("of sets as large, the register's heights are kept before the ground's, and of the ground's the lower", () => {
  expect(keep([{ s: 0, h: 5000 }, { s: 10000, h: 0, g: true }], new Set())).toEqual([0]);
  expect(keep([{ s: 0, h: 4200, g: true }, { s: 2000, h: 300, g: true }], new Set())).toEqual([1]);
  expect(keep([{ s: 0, h: 300, g: true }, { s: 2000, h: 4200, g: true }], new Set())).toEqual([0]);
});
test("a mouth's height is read 10 m out along the way, past the rock face over a portal in a cliff", async () => {
  const cliff = async (e: number, n: number) => (Math.abs(e + 10) < .01 || Math.abs(e - 110) < .01) && Math.abs(n) < .01 ? 10000 : 40000, laid = await lay([run(1, 0, 0, 100, 0, 2, 2)], cliff, none);
  expect(laid[0]!.heights[0]).toBe(10000); expect(laid[0]!.heights.at(-1)).toBe(10000);
});
