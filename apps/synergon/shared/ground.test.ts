// Loose ground by itself: nothing is lost, the same digging gives the same ground, a slope rests as steep as it may, and a steep face falls in time.
import { expect, test } from "bun:test";
import { Ground, Heap, inside } from "./ground.ts";

const CELL = .1, REPOSE = 36, MORE = 4, DEG = 180 / Math.PI;
const field = (long = 160, wide = 80) => new Ground(long, wide, CELL, REPOSE, MORE);
const rest = (g: Ground, most = 60 * 60) => { let n = 0; for (; n < most && !g.still; n++) g.slide(); return n / 60; };
/** The steepest step between a square and the next along x or y, degrees. */
const steepest = (g: Ground) => { let most = 0; const { long: w, wide: d, heights: h } = g; for (let y = 0; y < d; y++) for (let x = 0; x < w; x++) for (const [a, b] of [[1, 0], [0, 1]] as const) if (x + a < w && y + b < d) most = Math.max(most, Math.abs(h[(y + b) * w + x + a]! - h[y * w + x]!)); return Math.atan(most * g.step / CELL) * DEG; };
/** A face of 3 m across the field, dug into at its foot. */
const dug = () => { const g = field(); g.lay((x) => x > 8 ? 3 : 0); let taken = 0; for (let k = 0; k < 60; k++) { g.strip([7.8, 4], [8.6, 4], 3.4, (i) => { taken += g.take(i, .2, 4000); }); g.slide(); } return { g, taken }; };

test("what is taken out, poured on and slides is never lost, not by one unit", () => {
  const g = field(); g.lay((x) => x > 8 ? 3 : 0); const all = g.total(); let held = 0;
  g.strip([7.8, 4], [9, 4], 3.4, (i) => { held += g.take(i, .1); }); expect(held).toBeGreaterThan(1e6); expect(g.total() + held).toBe(all);
  for (let k = 0; k < 30; k++) g.slide(); expect(g.total() + held).toBe(all);
  expect(g.pour([2, 2], [2.4, 6], .5, held)).toBe(0); expect(g.total()).toBe(all); rest(g); expect(g.total()).toBe(all);
  expect(g.pour([-5, 2], [-4, 2], .5, 1234)).toBe(1234);   // beside the field it gives all of it back
});
test("the same digging gives the same ground", () => { const a = dug(), b = dug(); expect(a.taken).toBe(b.taken); expect(a.g.heights).toEqual(b.g.heights); });
test("a steep face of 3 m falls in about the time a laboratory saw, and rests at the gravel's slope", () => {
  const g = field(); g.lay((x) => x > 8 ? 3 : 0); g.add(g.at(8.05, 4), 1); g.heights.forEach((_, i) => { if (i % g.long === 80) g.add(i, 1); });
  // most of it has happened when the foot has come two thirds of its way
  const foot = () => { let x = 0; while (g.high(x + .05, 4) < .1) x += .1; return 8 - x; }, track: number[] = []; for (let k = 0; k < 60 * 20 && !g.still; k++) { g.slide(); track.push(foot()); } const t = track.findIndex((x) => x > track.at(-1)! * .9) / 60;
  expect(t).toBeWithin(.8, 3); expect(steepest(g)).toBeWithin(REPOSE - 3, REPOSE + MORE + .5);
});
test("gravel that rests holds a little more until it lets go, and one touch brings it down to its slope", () => {
  const lay = (deg: number, x = 3.35) => { const g = field(); g.lay((x) => Math.max(0, (x - 4) * Math.tan(deg / DEG))); g.add(g.at(x, 4.05), 30); const was = g.heights.slice(); rest(g, 600); return g.heights.reduce((n, h, i) => n + (Math.abs(h - was[i]!) > 100 ? 1 : 0), 0); };
  expect(lay(REPOSE + MORE - 2)).toBeLessThan(5); expect(lay(REPOSE + MORE + 3)).toBeGreaterThan(200); expect(lay(REPOSE + MORE - 2, 8.05)).toBeGreaterThan(200); expect(lay(REPOSE - 2, 8.05)).toBeLessThan(5);
});
test("on a hard floor that falls gravel slides by floor and layer together: at 10 % a heap rests where it lies, at 45 degrees all of it runs down, and the floor stays", () => {
  for (const [fall, from, to] of [[0, 7.9, 8.1], [.1, 7.9, 8.2], [1, 14, 16]] as const) {
    const g = new Ground(160, 80, CELL, REPOSE, MORE, undefined, (x) => 5 - fall * x); expect(g.total()).toBe(0); g.lay((x, y) => 2 - Math.hypot(x - 8, y - 4) * 1.2); g.heights.forEach((h, i) => { if (h > g.floor[i]!) g.add(i, 1); }); const all = g.total(); rest(g);
    let middle = 0; g.heights.forEach((h, i) => { expect(h).toBeGreaterThanOrEqual(g.floor[i]!); middle += (h - g.floor[i]!) / all * (i % g.long + .5) * CELL; }); expect(middle).toBeWithin(from, to); expect(g.total()).toBe(all); expect(g.take(0, -99)).toBe(0);
  }
});
test("however much moves, a step takes no longer than its share: the rest waits", () => {
  const g = new Ground(512, 512, CELL, REPOSE, MORE); g.lay((x, y) => (Math.floor(x) + Math.floor(y)) % 2 ? 2 : 0); g.heights.forEach((_, i) => { if (i % 8 === 0) g.add(i, 1); }); const all = g.total(); g.slide();
  // 100 tiles of 16 by 16 a pass, two passes
  let moved = 0; g.heights.forEach((h, i) => { const x = (i % 512 + .5) * CELL, y = (Math.floor(i / 512) + .5) * CELL; if (Math.abs(h - ((Math.floor(x) + Math.floor(y)) % 2 ? 2e5 : 0)) > 100) moved++; }); expect(moved).toBeGreaterThan(0); expect(moved).toBeLessThanOrEqual(2 * 100 * 17 * 17); expect(g.still).toBe(false); expect(g.total()).toBe(all);
});
test("a field taken out and put back goes on the same", () => {
  const { g } = dug(), again = new Ground(g.long, g.wide, CELL, REPOSE, MORE, structuredClone(g.state)); for (let k = 0; k < 90; k++) { g.slide(); again.slide(); } expect(again.heights).toEqual(g.heights); expect(again.state).toEqual(g.state);
});
test("a box holds more the further it is rolled back, nothing when it points down, and shows as much as is in it", () => {
  const h = new Heap([[1.6, -.4], [.5, -.4], [.2, 0], [.4, .6], [.9, 1.4]], 3.4, REPOSE), at = [-60, -36, -20, 0, 20, 40, 60].map((d) => h.holds(d / DEG)); for (const [i, v] of at.entries()) if (i) expect(v).toBeGreaterThanOrEqual(at[i - 1]!); expect(at[0]).toBe(0); expect(at[5]).toBeGreaterThan(4);
  const { field: f } = h.lie(45 / DEG, 4); let sum = 0; for (const z of f.heights) sum += z * f.step * f.cell ** 2; expect(sum).toBeWithin(3, 5); const n = f.changed; h.lie(45 / DEG, 4); expect(f.changed).toBe(n); h.lie(45 / DEG, 3); expect(f.changed).toBe(n + 1);
});
test("a point of the yard in the metres of what stands there", () => { const [a, b] = inside({ x: 2, y: 1, z: 0, yaw: Math.PI / 2, pitch: 0, roll: 0 }, 2, 4); expect(a).toBeCloseTo(3, 9); expect(b).toBeCloseTo(0, 9); });
