// The same propeller 1.4 m and 0.1 m across: closed solids, as steep at each station as asked, the leading edge first whichever way it turns; and a lens of 2 mm.
import { expect, test } from "bun:test";
import { kit, type Mesh } from "./kit.ts";
import { lens } from "./lens.ts";
import type { Vec3 } from "./math.ts";
import { clamp, motor, propeller, type Propeller, softened } from "./rotor.ts";

const DEG = Math.PI / 180;
const points = (m: Mesh): Vec3[] => Array.from({ length: m.positions.length / 3 }, (_, i) => m.positions.slice(3 * i, 3 * i + 3) as Vec3);
/** Edges used more often one way than the other, the points taken as one when nearer than a micrometre. */
function open(m: Mesh) {
  const ids = new Map<string, number>(), p = points(m), id = m.indices.map((v) => { const key = p[v]!.map((x) => Math.round(x * 1e6)).join(); if (!ids.has(key)) ids.set(key, ids.size); return ids.get(key)!; }), used = new Map<string, number>();
  id.forEach((a, i) => { const b = id[i % 3 === 2 ? i - 2 : i + 1]!, [key, way] = a < b ? [`${a},${b}`, 1] : [`${b},${a}`, -1]; used.set(key, (used.get(key) ?? 0) + way); });
  return [...used.values()].filter((n) => n !== 0).length;
}
/** Across `size` metres; no hang and nothing off its line, so that what comes out can be worked out by hand. */
const made = (size: number, way: 1 | -1): Propeller => ({ stations: [[-0.01, 0.03, 0.014, 0], [0.12, 0.06, 0.01, 0], [0.4, 0.08, 0.008, 0], [0.63, 0.05, 0.006, 0]].map(([r, c, t, b]) => [r! * size, c! * size, t! * size, b! * size] as const), pitch: [0, 15 * DEG, 11 * DEG, 7 * DEG], bolt: 0.07 * size, off: [0, 0], hang: 0, tip: 0.06 * size, way, points: 6 });

for (const size of [1, 0.07]) for (const way of [1, -1] as const) test(`propeller ${(1.4 * size).toFixed(2)} m across, way ${way}`, () => {
  const p = made(size, way), { blades, tips } = propeller(kit, p); expect([blades.length, tips.length]).toEqual([2, 2]);
  for (const m of [...blades, ...tips]) expect(open(m)).toBe(0);
  expect(Math.max(...points(tips[0]!).map((q) => q[0]))).toBeCloseTo(0.7 * size, 6);
  // at the third station the two edges lie a chord apart, the leading one ahead in the way it turns and higher by the pitch
  const x = p.bolt + p.stations[2]![0], edge = points(blades[0]!).filter((q) => Math.abs(q[0] - x) < 1e-7).sort((a, b) => way * (b[1] - a[1])), lead = edge[0]!, trail = edge.at(-1)!;
  expect(Math.atan2(lead[2] - trail[2], way * (lead[1] - trail[1])) / DEG).toBeCloseTo(11, 0);
  expect(Math.hypot(lead[1] - trail[1], lead[2] - trail[2]) / size).toBeCloseTo(0.08, 3);
});

test("clamp, motor and lens are closed at 1.4 m and at 0.1 m", () => {
  for (const s of [1, 0.07]) {
    const { foot, bell } = motor(kit, { radius: 0.09 * s, high: 0.035 * s, foot: [0.078 * s, 0.004 * s], gap: 0.003 * s, corner: 0.01 * s, hollow: 0.005 * s, corners: 24 }), glass = lens(kit, { radius: 0.014 * s, high: 0.01 * s, rim: 0.002 * s, deep: 0.006 * s, steps: 3, glass: 0.008 * s, dome: 0.003 * s, corners: 20 });
    const hub = clamp(kit, { blades: 3, bolt: 0.06 * s, half: 0.023 * s, plate: 0.005 * s, under: 0.0085 * s, over: 0.0085 * s, head: [0.013 * s, 0.005 * s], nut: [0.017 * s, 0.04 * s], shaft: [0.015 * s, 0.02 * s], corners: 24 });
    for (const m of [foot, bell, glass.rings, glass.glass, ...hub]) expect(open(m)).toBe(0);
  }
});

test("a softened blade goes through every station, adds sections between them and never swings past one", () => {
  const rows = [[0, 12, 5], [.1, 13, 5], [.3, 48, 4], [.8, 33, 3], [1, 14, 1]], soft = softened(rows, 4);
  expect(soft.length).toBe(4 * (rows.length - 1) + 1);
  rows.forEach((r, i) => r.forEach((v, j) => expect(soft[4 * i]![j]!).toBeCloseTo(v, 9)));
  for (let i = 0; i < soft.length - 1; i++) { const [a, b] = [rows[Math.floor(i / 4)]!, rows[Math.floor(i / 4) + 1]!]; soft[i]!.forEach((v, j) => { expect(v).toBeGreaterThanOrEqual(Math.min(a[j]!, b[j]!) - 1e-9); expect(v).toBeLessThanOrEqual(Math.max(a[j]!, b[j]!) + 1e-9); }); }
  expect(softened(rows, 1)).toEqual(rows);
});
