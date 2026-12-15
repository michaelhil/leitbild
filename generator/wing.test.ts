// The same wing 4 m and 0.2 m across: closed solids with their faces outward, as deep, thick and twisted at each section as asked; flap and fixed part do not meet.
import { expect, test } from "bun:test";
import { kit, type Mesh } from "./kit.ts";
import type { Vec3 } from "./math.ts";
import { inHinge, nose, piece, point, section, type Wing } from "./wing.ts";

const DEG = Math.PI / 180;
const points = (m: Mesh): Vec3[] => Array.from({ length: m.positions.length / 3 }, (_, i) => m.positions.slice(3 * i, 3 * i + 3) as Vec3);
/** Edges used more often one way than the other, the points taken as one when nearer than a micrometre. */
function open(m: Mesh) {
  const ids = new Map<string, number>(), p = points(m), id = m.indices.map((v) => { const key = p[v]!.map((x) => Math.round(x * 1e6)).join(); if (!ids.has(key)) ids.set(key, ids.size); return ids.get(key)!; }), used = new Map<string, number>();
  id.forEach((a, i) => { const b = id[i % 3 === 2 ? i - 2 : i + 1]!, [key, way] = a < b ? [`${a},${b}`, 1] : [`${b},${a}`, -1]; if (a !== b) used.set(key, (used.get(key) ?? 0) + way); });
  return [...used.values()].filter((n) => n !== 0).length;
}
/** Positive when the faces look outward. */
function volume(m: Mesh) {
  const p = points(m); let v = 0;
  for (let i = 0; i < m.indices.length; i += 3) { const [a, b, c] = [0, 1, 2].map((j) => p[m.indices[i + j]!]!) as [Vec3, Vec3, Vec3]; v += (a[0] * (b[1] * c[2] - b[2] * c[1]) + a[1] * (b[2] * c[0] - b[0] * c[2]) + a[2] * (b[0] * c[1] - b[1] * c[0])) / 6; }
  return v;
}
const made = (s: number): Wing => ({ camber: 0, points: 10, sections: [{ y: 0, x: 0, z: 0, chord: 0.4 * s, thick: 0.048 * s }, { y: 1.5 * s, x: -0.1 * s, z: 0.06 * s, chord: 0.25 * s, thick: 0.03 * s, twist: 4 * DEG }, { y: 2 * s, x: -0.3 * s, z: 0.12 * s, chord: 0.12 * s, thick: 0.012 * s, twist: -3 * DEG }] });

for (const s of [1, 0.05]) test(`a wing half ${2 * s} m long`, () => {
  const w = made(s), whole = piece(kit, w, { span: [0, 2 * s] }), other = kit.mirrorY(whole);
  for (const m of [whole, other]) { expect(open(m)).toBe(0); expect(volume(m)).toBeGreaterThan(0); }
  expect(volume(other)).toBeCloseTo(volume(whole), 9);
  const y = points(whole).map((p) => p[1]); expect(Math.max(...y)).toBeCloseTo(2 * s, 6); expect(Math.min(...y)).toBeCloseTo(0, 6);
  // at the middle section: a chord from edge to edge, its nose up by the twist, the rear edge a tenth of the thickness
  const front = point(w, 1.5 * s, 0, 0), rear = point(w, 1.5 * s, 1, 0), up = point(w, 1.5 * s, 1, 1), low = point(w, 1.5 * s, 1, -1);
  expect(Math.hypot(front[0] - rear[0], front[2] - rear[2]) / s).toBeCloseTo(0.25, 6);
  expect(Math.atan2(front[2] - rear[2], front[0] - rear[0]) / DEG).toBeCloseTo(4, 6);
  expect(Math.hypot(up[0] - low[0], up[2] - low[2]) / s).toBeCloseTo(0.003, 4);
  const a = point(w, 0, 0.3, 1), b = point(w, 0, 0.3, -1); expect((a[2] - b[2]) / s).toBeCloseTo(0.048, 3);
  expect(section(w, 0.75 * s).chord / s).toBeCloseTo(0.325, 6); expect(section(w, 2 * s).chord / s).toBeCloseTo(0.12, 6);
});

test("pieces side by side take up as much as the whole; a flap keeps clear of what it hangs on, turned too", () => {
  const w = made(1), volumeOf = (span: [number, number], chord?: [number, number]) => volume(piece(kit, w, { span, chord }));
  expect(volumeOf([0, 0.8]) + volumeOf([0.8, 2])).toBeCloseTo(volumeOf([0, 2]), 4);
  const fixed = piece(kit, w, { span: [0.8, 1.4], chord: [0, 0.75] }), flap = piece(kit, w, { span: [0.8, 1.4], chord: [0.76, 1] });
  for (const m of [fixed, flap]) { expect(open(m)).toBe(0); expect(volume(m)).toBeGreaterThan(0); }
  const [a, b] = [0.8, 1.4].map((y) => point(w, y, 0.76 + nose(w, y, 0.76), 0)) as [Vec3, Vec3], rise = Math.atan2(b[2] - a[2], Math.hypot(b[0] - a[0], b[1] - a[1])), hinge = { pos: a, yaw: Math.atan2(a[0] - b[0], b[1] - a[1]), rise }, own = inHinge(kit, flap, hinge);
  // in the frame of its joint the far end of the axis lies on y
  const end = inHinge(kit, { positions: b, normals: [0, 0, 1], indices: [] }, hinge).positions; expect(end[0]).toBeCloseTo(0, 6); expect(end[2]).toBeCloseTo(0, 6);
  for (const turn of [-25, 0, 25]) {
    const ahead = Math.max(...points(kit.rotate(own, [0, 1, 0], turn * DEG)).map((p) => p[0])), gap = 0.01 * section(w, 1.4).chord, round = nose(w, 0.8, 0.76) * section(w, 0.8).chord;
    expect(ahead).toBeLessThan(round + gap * 0.9);
  }
});
