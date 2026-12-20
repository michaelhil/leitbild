import { expect, test } from "bun:test"; import { inside, insideOf, shapeOf } from "./boxes.ts"; import type { P } from "./data.ts"; import { hash } from "./region.ts";
test("an outline asked about many points answers as it does asked about one, on its corners and edges too", () => {
  for (let k = 0; k < 60; k++) { const n = 3 + Math.floor(hash(k, 1, 1) * 60), r = Array.from({ length: n }, (_, i): P => { const a = i / n * 2 * Math.PI, l = 8 + 30 * hash(k, i, 2); return [+(Math.cos(a) * l).toFixed(k % 3), +(Math.sin(a) * l).toFixed(k % 3)]; }), is = insideOf(r);
    for (let q = 0; q < 400; q++) { const x = (hash(k, q, 3) - .5) * 90, z = (hash(k, q, 4) - .5) * 90; expect(is(x, z)).toBe(inside(r, x, z)); } for (const [x, z] of r) { expect(is(x, z)).toBe(inside(r, x, z)); expect(is(x - 1, z)).toBe(inside(r, x - 1, z)); } }
});
test("an outline with a wing askew is told as its body and that wing", () => {
  const s = shapeOf([[0, 0], [30, 0], [44, 14], [37, 21], [23, 7], [23, 12], [0, 12]]); expect(s.boxes.length).toBeGreaterThan(0); expect(s.wings!.length).toBeGreaterThan(0); expect(s.wings!.some((w) => Math.abs(Math.abs(w.turn) - Math.PI / 4) < .05)).toBe(true);
});
