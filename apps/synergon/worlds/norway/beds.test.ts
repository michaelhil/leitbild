import { expect, test } from "bun:test"; import { halfOf, lay, runOut, STRIP, RAILS } from "./beds.ts"; import type { RoadFact } from "./facts.ts"; import { S } from "./region.ts";
const road = (line: number[], more: object = {}) => ({ id: 1, kind: "residential", from: 0, long: 0, surface: "", service: "", width: 0, line: Int32Array.from(line.map((v) => v * 100)), ...more }) as unknown as RoadFact;
/** Ground by a rule of metres east and north of the square's south-west corner. */
const land = (f: (e: number, n: number) => number) => Float32Array.from({ length: S * S }, (_, c) => f(c % S - 99.5, 1099.5 - Math.floor(c / S))), cell = (e: number, n: number) => (1099 - Math.floor(n)) * S + Math.floor(e) + 100, none = new Uint8Array(S * S);
test("a road along a hillside lies level across and climbs as surveyed; its own ground goes a metre and a half beyond its edge", () => {
  const { own, high } = lay([road([400, 500, 600, 500])], land((e, n) => .1 * e + .6 * n)), half = halfOf({ kind: "residential" });
  for (const n of [497, 499, 501, 503]) expect(high[cell(500, n)]!).toBeCloseTo(.1 * 500.5 + .6 * 500, 2); expect(high[cell(520, 500)]! - high[cell(510, 500)]!).toBeCloseTo(1, 2);
  expect(own[cell(500, 500 + half + STRIP - 1)]).toBe(1); expect(own[cell(500, 500 + half + STRIP + 1)]).toBe(0);
});
test("the order of the roads and the way they run change nothing, to the bit", () => {
  const a = road([400, 500, 500, 503.37]), b = road([500, 503.37, 560, 560.21]), c = road([500, 503.37, 520, 440], { kind: "service", service: "driveway" }), hills = land((e, n) => 5 * Math.sin(e / 9) + 4 * Math.cos(n / 7)), one = lay([a, b, c], hills);
  const back = (r: RoadFact) => ({ ...r, line: Int32Array.from({ length: r.line.length }, (_, k) => r.line[r.line.length - 2 - 2 * (k >> 1) + k % 2]!) }) as RoadFact; expect(lay([c, b, a], hills)).toEqual(one); const turned = lay([road([500, 503.37, 400, 500]), back(b), c], hills); expect(turned.own).toEqual(one.own); let most = 0; for (let k = 0; k < S * S; k++) most = Math.max(most, Math.abs(turned.high[k]! - one.high[k]!)); expect(most).toBeLessThan(.02);
});
test("a road's own ground ends straight across at a tunnel's mouth and goes on two metres under a bridge", () => {
  for (const [what, past] of [["tunnel", 0], ["bridge", 2]] as const) { const { own } = lay([road([400, 500, 500, 500]), road([500, 500, 560, 500], { [what]: 1 })], land(() => 5)); for (const n of [498, 500, 502]) { expect(own[cell(500 + past - 1, n)]).toBe(1); expect(own[cell(500 + past + .5, n)]).toBe(0); } }
});
test("what a road moved runs out at one in four; a bank never rises above its road, nor is a cut dug below it", () => {
  const own = new Uint8Array(S * S), flat = land(() => 10); for (let e = 400; e < 600; e++) own[cell(e, 500)] = 1;
  const raised = flat.slice(); for (let e = 400; e < 600; e++) raised[cell(e, 500)] = 12; runOut(own, flat, raised, none); expect(raised[cell(500, 504)]!).toBeCloseTo(11, 3); expect(raised[cell(500, 507)]!).toBeCloseTo(10.25, 3); expect(raised[cell(500, 509)]!).toBeCloseTo(10, 3);
  // a hillside that climbs a metre in a metre: what is raised by the road stops at the road's height, and above that the land stays
  const steep = land((_, n) => n - 490), fill = steep.slice(); for (let e = 400; e < 600; e++) fill[cell(e, 500)] = 14; runOut(own, steep, fill, none); expect(fill[cell(500, 502)]!).toBeCloseTo(14, 3); expect(fill[cell(500, 506)]!).toBeCloseTo(steep[cell(500, 506)]!, 3);
  const cut = steep.slice(); for (let e = 400; e < 600; e++) cut[cell(e, 500)] = 7; runOut(own, steep, cut, none); expect(cut[cell(500, 498)]!).toBeCloseTo(7, 3); expect(cut[cell(500, 494)]!).toBeCloseTo(steep[cell(500, 494)]!, 3);
  // the hill over a tunnel and the water are left alone, and nothing comes out again on the far side of a river
  const hill = new Uint8Array(S * S); hill[cell(500, 502)] = 1; const over = flat.slice(); for (let e = 400; e < 600; e++) over[cell(e, 500)] = 12; runOut(own, flat, over, hill); expect(over[cell(500, 502)]!).toBe(10);
  const river = new Uint8Array(S * S); for (let e = 390; e < 610; e++) for (let n = 502; n < 504; n++) river[cell(e, n)] = 1; const bank = flat.slice(); for (let e = 400; e < 600; e++) bank[cell(e, 500)] = 12; runOut(own, flat, bank, river); expect([501, 502, 503, 504].map((n) => +bank[cell(500, n)]!.toFixed(2))).toEqual([11.75, 10, 10, 10]);
});
test("rails lie even over bumps in the ground that a road would follow, and one track says nothing of another that lies much higher", () => {
  const rail = (n: number) => road([300, n, 700, n], { kind: "rail" }), wave = land((e, n) => .3 * Math.sin(e / 2.5) + (n > 505 ? 3 : 0)), { own, high } = lay([rail(500), rail(510)], wave, RAILS), row = (n: number) => Array.from({ length: 300 }, (_, k) => cell(350 + k, n));
  for (const [n, h] of [[500, 0], [510, 3]] as const) for (const c of row(n)) { expect(own[c]).toBe(1); expect(Math.abs(high[c]! - h)).toBeLessThan(.1); } expect(lay([rail(500)], wave).own.some((v) => v)).toBe(false);
});
