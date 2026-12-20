import { expect, test } from "bun:test"; import type { P, Road } from "./data.ts"; import { Batch, rgb } from "./town.ts"; import { crown, draw, floorAt, MOUTH, opened, tubes, zone } from "./tunnel.ts";
// a residential tunnel 45 m long running east, its floor falling from 10 m to 1 m, its first point a mouth
const road = (o: Partial<Road> = {}): Road => ({ line: [[0, 0], [30, 0], [45, 0]], kind: "residential", tunnel: 1, heights: [10, 4, 1], mouth: [true, false], ...o });
const pieces = (line: P[], _: number, f: (a: P, e: P, s: number, s1: number) => void) => { let s = 0; for (let k = 1; k < line.length; k++) { const a = line[k - 1]!, e = line[k]!, l = Math.hypot(e[0] - a[0], e[1] - a[1]); f(a, e, s, s + l); s += l; } };
const batches = () => ({ b: new Batch(), decals: new Batch() }), xs = (b: Batch) => b.pos.filter((_, k) => k % 3 === 0);
test("a tube is made only of a drivable tunnel with a floor under every point", () => {
  const [t] = tubes([road()]); expect(t!.half).toBe(5.5 / 2 + 1); expect(t!.run).toEqual([0, 30, 45]); expect(floorAt(t!, 15)).toBe(7); expect(floorAt(t!, 99)).toBe(1);
  expect(tubes([road({ heights: [10, NaN, 1] }), road({ heights: undefined }), road({ kind: "footway" }), road({ tunnel: undefined })])).toEqual([]);
});
test("ground inside a tube is opened within 30 m of a mouth, deeper in it is marked, and elsewhere it is left", () => {
  const T = tubes([road()]); expect(zone(T, 15, 0, 9)).toBe(1); expect(zone(T, 15, 3, 9)).toBe(1); expect(zone(T, 40, 0, 4)).toBe(2);
  expect(zone(T, 15, 0, 7 + crown(3.75) + .5)).toBe(0); expect(zone(T, 15, 0, 6.9)).toBe(0); expect(zone(T, 15, 4.5, 9)).toBe(0); expect(zone(T, -2, 0, 11)).toBe(0); expect(zone(T, 47, 0, 2)).toBe(0);
  expect(zone(tubes([road({ mouth: [false, false] })]), 15, 0, 9)).toBe(2); expect(MOUTH).toBe(30);
});
test("a tube is drawn piece by piece with a lamp every 20 m, and a collar at its mouth", () => {
  const [t] = tubes([road()]), to = batches(), inner = batches(); draw(t!, to, inner, 2, pieces, () => true, () => 100);
  const L = rgb("#fff1c8"); let lit = 0; for (let k = 0; k < to.b.col.length; k += 3) if (to.b.col[k] === L[0] && to.b.col[k + 1] === L[1] && to.b.col[k + 2] === L[2]) lit++;
  expect(lit).toBe(2 * 20);   // lamps at 10 and 30 m, five faces of four corners each
  expect(Math.min(...xs(to.b))).toBeCloseTo(-1, 6);   // the collar stands a metre out of the hill
  expect(inner.b.idx.length).toBe(0); expect(to.decals.idx.length).toBeGreaterThan(0);
  const without = batches(); draw(t!, without, batches(), 2, pieces, () => false, () => 100); expect(Math.min(...xs(without.b))).toBeCloseTo(0, 6);
});
test("deeper than 30 m, a piece that would stand out of the ground is drawn only for an eye inside", () => {
  const [t] = tubes([road()]), to = batches(), inner = batches(); draw(t!, to, inner, 2, pieces, () => true, () => 0);
  expect(Math.min(...xs(inner.b))).toBeGreaterThanOrEqual(30 - .6 - 1e-6); expect(Math.max(...xs(inner.b))).toBeCloseTo(45, 6); expect(Math.max(...xs(to.b))).toBeLessThanOrEqual(30 + 1e-6);   // the lamp at 30 m reaches 0.6 m back expect(inner.decals.idx.length).toBeGreaterThan(0);
});
// a hillside rising 2.2 m a metre from the mouth in: it passes the vault's top 2.4 m in
test("a ground cell at a mouth is opened where its middle or any of its corners lies inside the tube: on a hillside none is left hanging into it", () => {
  const T = tubes([road()]), hill = (x: number) => 10 + 2.2 * x;
  expect(zone(T, 2.5, .5, hill(2.5))).toBe(0); expect(opened(T, 3, 1, 1, hill)).toBe(true);   // its middle lies over the vault, a corner under it
  expect(opened(T, 4, 1, 1, hill)).toBe(false); expect(opened(T, 2, 1, 1, hill)).toBe(true); expect(opened(T, -1, 1, 1, hill)).toBe(false); expect(opened(T, 3, 9, 1, hill)).toBe(false);   // over it, inside it, in front of the mouth, beside the tube
  expect(opened(T, 50, 1, 6.25, () => 9)).toBe(false);   // deeper in than 30 m: not opened
});
