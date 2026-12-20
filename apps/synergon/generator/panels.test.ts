import { expect, test } from "bun:test";
import { bounds, type Mesh } from "./kit.ts";
import type { Vec2, Vec3 } from "./math.ts";
import { dense, drawnIn, frame, panel, ribbon, softBox, softRect, type Surface } from "./panels.ts";

/** Cubic metres inside, and how many edges are not used as often one way as the other. */
function measured(m: Mesh): { volume: number; open: number } {
  const p = (i: number) => m.positions.slice(3 * i, 3 * i + 3) as Vec3, key = (i: number) => p(i).map((v) => Math.round(v * 1e5)).join(), edges = new Map<string, number>(); let volume = 0;
  for (let t = 0; t < m.indices.length; t += 3) { const [i, j, k] = m.indices.slice(t, t + 3) as [number, number, number], [a, b, c] = [p(i), p(j), p(k)]; volume += (a[0] * (b[1] * c[2] - b[2] * c[1]) + a[1] * (b[2] * c[0] - b[0] * c[2]) + a[2] * (b[0] * c[1] - b[1] * c[0])) / 6; for (const [x, y] of [[i, j], [j, k], [k, i]] as const) { const [u, v] = [key(x), key(y)]; edges.set([u, v].sort().join("|"), (edges.get([u, v].sort().join("|")) ?? 0) + (u < v ? 1 : -1)); } }
  return { volume, open: [...edges.values()].filter((n) => n).length };
}
const flat: Surface = (a, b, d) => [a, b, d], barrel: Surface = (a, b, d) => [a, (2 + d) * Math.sin(b / 2), (2 + d) * Math.cos(b / 2)];

test("a panel is closed, as thick as it is told, and follows the surface it lies on", () => {
  const square: Vec2[] = [[0, 0], [1, 0], [1, 1], [0, 1]], plain = measured(panel(square, flat, 0, .1)); expect(plain.open).toBe(0); expect(plain.volume).toBeCloseTo(.1, 9);
  for (const at of [flat, barrel]) for (const bevel of [0, .004]) { const m = measured(panel(dense(softRect(-1, -.5, 1, .5, .1), .1), at, -.02, .01, { rings: 5, bevel })); expect(m.open).toBe(0); expect(m.volume).toBeCloseTo(.03 * (2 - (4 - Math.PI) * .01), 2); }
  const out = panel(dense(softRect(-1, -.5, 1, .5, .1), .05), barrel, 0, .01, { rings: 8 }); for (let i = 0; i < out.positions.length; i += 3) { const r = Math.hypot(out.positions[i + 1]!, out.positions[i + 2]!); expect(Math.min(Math.abs(r - 2), Math.abs(r - 2.01))).toBeLessThan(1e-9); }
  expect(measured(panel(square, flat, .1, 0)).volume).toBeCloseTo(.1, 9);      // seen from the other side
});
test("a ribbon, a frame and a soft box are closed and have the size they are told", () => {
  const line: Vec2[] = [[0, 0], [1, 0], [1, 1]], open = measured(ribbon(line, .02, flat, 0, .01)), shut = measured(ribbon([[0, 0], [1, 0], [1, 1], [0, 1]], .02, flat, 0, .01, { closed: true }));
  expect([open.open, shut.open]).toEqual([0, 0]); expect(open.volume).toBeCloseTo(.0004, 6); expect(shut.volume).toBeCloseTo(.0008, 9);
  const outer = softRect(0, 0, 2, 2, .2), hole = measured(frame(outer, drawnIn(outer, .1), flat, 0, .05)); expect(hole.open).toBe(0); expect(hole.volume).toBeGreaterThan(.035); expect(hole.volume).toBeLessThan(.039);
  const box = softBox(1, .6, .3, .05), b = bounds(box), m = measured(box); expect(b).toEqual({ min: [-.5, -.3, 0], max: [.5, .3, .3] }); expect(m.open).toBe(0); expect(m.volume).toBeGreaterThan(.17); expect(m.volume).toBeLessThan(.18);
});
