import { expect, test } from "bun:test"; import { bedAt, hangs, sleepers, TRACK } from "./rails.ts";
/** How far the two rails of a near piece from `x` on stand over the ground, at the least; the line runs along x. */
const least = (ground: (x: number, z: number) => number, from: number, bed: (x: number) => number) => { let low = Infinity; const a = bed(from), b = bed(from + TRACK.piece); for (let s = 0; s <= TRACK.piece; s += .25) for (const z of [-TRACK.rail, TRACK.rail]) low = Math.min(low, a + (b - a) * s / TRACK.piece + TRACK.top - ground(from + s, z)); return low; };
const slopes: [string, (x: number, z: number) => number][] = [["level", () => 10], ["falls 40 % across", (_, z) => 10 + .4 * z], ["falls 40 % across, climbs 3 %", (x, z) => 10 + .4 * z + .03 * x], ["the foot of a bank", (_, z) => 10 + Math.max(0, z) * .6]];
for (const [name, ground] of slopes) test(`both rails show: ${name}`, () => { for (let x = 0; x < 30; x += TRACK.piece) expect(least(ground, x, (v) => bedAt([v, 0], ground))).toBeGreaterThan(.1); });
test("laid on the ground of its middle, a rail sank on the same slope", () => { const ground = slopes[1]![1]; expect(least(ground, 0, (v) => ground(v, 0))).toBeLessThan(0); });
test("on level ground a track lies where it lay", () => { expect(bedAt([3, 4], () => 10)).toBe(10); });
test("a wall beside the line does not lift it", () => { expect(bedAt([0, 0], (_, z) => z > 1 ? 19 : 10)).toBe(10 + TRACK.lift); });
test("ballast only on the side where the track stands clear of the ground", () => {
  const sides = (ground: (x: number, z: number) => number) => { const y = bedAt([0, 0], ground), end = bedAt([3, 0], ground); return ([1, -1] as const).filter((s) => hangs([0, 0], [3, 0], y, end, s, ground)); };
  expect(sides(() => 10)).toEqual([]); expect(sides((_, z) => 10 + .03 * z)).toEqual([]);   // a level crossing keeps its road
  expect(sides((_, z) => 10 + .4 * z)).toEqual([-1]); expect(sides((_, z) => 10 - .4 * z)).toEqual([1]);
});
test("sleepers lie evenly along a line, however it is cut", () => { const whole = sleepers(0, 30), cut = [[0, 3.1], [3.1, 9], [9, 30]].flatMap(([s, t]) => sleepers(s!, t!).map((m) => m + s!)); expect(whole).toHaveLength(50); expect(cut).toHaveLength(50); cut.forEach((m, k) => expect(m).toBeCloseTo(whole[k]!, 6)); });
