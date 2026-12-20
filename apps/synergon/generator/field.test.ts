// Cast bodies from distances (field.ts): the skin must be closed, weigh what the shape weighs, and keep flat faces flat and edges sharp.
import { expect, test } from "bun:test";
import { block, cut, ellipsoid, join, ringed, rod, solidOf, spun, turnedBy, type Field } from "./field.ts";
import { kit as k } from "./kit.ts";

/** Open or doubled edges, the volume and the number of triangles of what `f` draws. */
function drawn(f: Field, half: [number, number, number], cell: number, fine = cell / 20) {
  const m = solidOf(k, f, { min: half.map((v) => -v) as [number, number, number], max: half, cell, fine }), ids = new Map<string, number>(), edges = new Map<string, number>(); let volume = 0;
  const id = (i: number) => { const s = [0, 1, 2].map((w) => Math.round(m.positions[i * 3 + w]! * 1e7)).join(); if (!ids.has(s)) ids.set(s, ids.size); return ids.get(s)!; }, P = (i: number) => [0, 1, 2].map((w) => m.positions[i * 3 + w]!) as [number, number, number];
  for (let t = 0; t < m.indices.length; t += 3) {
    const [a, b, c] = [m.indices[t]!, m.indices[t + 1]!, m.indices[t + 2]!], [p, q, r] = [P(a), P(b), P(c)];
    volume += (p[0] * (q[1] * r[2] - q[2] * r[1]) - p[1] * (q[0] * r[2] - q[2] * r[0]) + p[2] * (q[0] * r[1] - q[1] * r[0])) / 6;
    for (const [x, y] of [[a, b], [b, c], [c, a]] as const) { const e = `${id(x)} ${id(y)}`; edges.set(e, (edges.get(e) ?? 0) + 1); }
  }
  const open = [...edges].filter(([e, n]) => n !== 1 || edges.get(e.split(" ").reverse().join(" ")) !== 1).length;
  return { open, volume, triangles: m.indices.length / 3, at: (w: number) => Array.from({ length: m.positions.length / 3 }, (_, i) => P(i)[w]!) };
}

test("an egg is closed and weighs what an egg weighs", () => {
  const d = drawn(ellipsoid([0, 0, 0], [.3, .2, .1]), [.32, .22, .12], .01, .0002);
  expect(d.open).toBe(0); expect(d.volume).toBeCloseTo(4 / 3 * Math.PI * .3 * .2 * .1, 3); expect(ellipsoid([0, 0, 0], [.3, .2, .1])(.4, 0, 0)).toBeCloseTo(.1, 6);
});
test("a block keeps its twelve triangles and its size", () => {
  const d = drawn(block([-.05, -.06, -.05], [.05, .06, .05]), [.07, .08, .07], .006);
  expect(d.open).toBe(0); expect(d.triangles).toBe(12); expect(d.volume).toBeCloseTo(.0012, 5); expect(Math.max(...d.at(0))).toBeCloseTo(.05, 4);
});
test("bolt holes stand at the angle that is asked", () => {
  const plate = rod([0, 0, -.02], [0, 0, .02], .2), hole = rod([.15, 0, -1], [.15, 0, 1], .02), d = drawn(cut(plate, 0, ringed(hole, 4, Math.PI / 4)), [.22, .22, .04], .006);
  expect(d.open).toBe(0); expect(Math.abs(d.volume - Math.PI * .04 * (.2 ** 2 - 4 * .02 ** 2))).toBeLessThan(2e-5);
  const at = ringed(hole, 4, Math.PI / 4), s = .15 * Math.SQRT1_2; expect(at(s, s, 0)).toBeCloseTo(-.02, 6); expect(at(.15, 0, 0)).toBeGreaterThan(.05);
});
test("a tee with fillets inside and out is one closed skin", () => {
  const along = (r: number, l: number) => rod([-l, 0, 0], [l, 0, 0], r), up = (r: number, l: number) => rod([0, 0, 0], [0, 0, l], r);
  const d = drawn(cut(join(.03, along(.1, .25), up(.08, .25)), 0, join(.01, along(.08, 1), up(.06, 1))), [.27, .12, .27], .008);
  expect(d.open).toBe(0); expect(d.volume).toBeGreaterThan(0); expect(d.triangles).toBeLessThan(6000);
});
test("a groove and a turned block stay closed", () => {
  const ring = spun([[.05, -.02], [.1, -.02], [.1, .02], [.08, .02], [.08, .01], [.07, .01], [.07, .02], [.05, .02]]);
  expect(drawn(ring, [.12, .12, .04], .003).open).toBe(0); const turned = drawn(turnedBy(block([-.05, -.03, -.02], [.05, .03, .02]), 2, .4), [.08, .08, .04], .005);
  expect(turned.open).toBe(0); expect(turned.volume).toBeCloseTo(.1 * .06 * .04, 5); expect(turned.triangles).toBeLessThan(100);      // thousands before the flat faces are thinned out
});
test("a surface that leaves the box it is looked for in is refused", () => { expect(() => drawn(block([-.1, -.1, -.1], [.1, .1, .1]), [.05, .05, .2], .01)).toThrow(/reaches out of the box/); });
