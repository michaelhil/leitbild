import { expect, test } from "bun:test"; import type { P, Road } from "./data.ts"; import { Batch, rgb } from "./town.ts"; import { crossed, crown, draw, floorAt, housed, MOUTH, tubes, zone } from "./tunnel.ts";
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
test("a track or a fence on the ground over a tube goes with that ground", () => {
  const T = tubes([road()]), on = (h: number) => () => h;
  expect(crossed(T, [15, -8], [15, 8], 1.25, on(9))).toBe(1); expect(crossed(T, [40, -8], [40, 8], 1.25, on(4))).toBe(2);   // straight across: at a mouth, and deeper in
  expect(crossed(T, [40, 5], [40, 9], 0, on(4))).toBe(0); expect(crossed(T, [36, 5], [44, 5], 1.25, on(4))).toBe(2);   // beside it: only the band's edge reaches in
  expect(crossed(T, [15, -8], [15, 8], 1.25, on(30))).toBe(0); expect(crossed([], [15, -8], [15, 8], 1.25, on(9))).toBe(0);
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
test("a house stands in a tube that goes through its walls or under its floor, and not in one deep under it or beside it", () => {
  const T = tubes([road({ heights: [4, 4, 4], mouth: [false, false] })]), at = (z: number): P[] => [[20, z], [32, z], [32, z + 9], [20, z + 9]];
  expect(housed(T, at(-4), 5, 14)).toBe(true); expect(housed(T, at(-4), 1, 14)).toBe(true); expect(housed(T, at(-4), 12, 20)).toBe(false); expect(housed(T, at(6), 5, 14)).toBe(false); expect(housed([], at(-4), 5, 14)).toBe(false);
});
test("a road's tunnel is left open where it reaches into the tunnel of a told track, and that one stays whole", () => {
  const flat = road({ line: [0, 5, 10, 15, 20, 25, 30, 35, 40, 45].map((x): P => [x, 0]), heights: Array(10).fill(0), mouth: [false, false] }), rail = (h: number) => tubes([road({ kind: "rail", line: [[22, -30], [22, 30]], heights: [h, h], mouth: [false, false] })]);
  const part = (h: number) => { const to = batches(); draw(tubes([flat])[0]!, to, batches(), 2, pieces, () => true, () => 100, rail(h)); return xs(to.b); }, between = (x: number[]) => { let n = 0; for (let k = 0; k < x.length; k += 4) { const m = (x[k]! + x[k + 1]! + x[k + 2]! + x[k + 3]!) / 4; if (m > 18 && m < 26) n++; } return n; };   // sides whose middle lies there
  expect(between(part(20))).toBeGreaterThan(0);   // far over it: whole
  const x = part(3); expect(between(x)).toBe(0); expect(Math.min(...x)).toBeCloseTo(0, 6); expect(Math.max(...x)).toBeCloseTo(45, 6);   // through its vault: open there, and only there
  const own = batches(); draw(rail(3)[0]!, own, batches(), 2, pieces, () => true, () => 100); expect(own.b.idx.length).toBeGreaterThan(0);
});
test("in a bend the pieces of a tube end on the same corners, so that no light comes in between them", () => {
  const T = tubes([road({ line: [[0, 0], [5, 0], [9.9, 1], [14.6, 2.7]], heights: [1, 1.2, 1.4, 1.5], mouth: [false, false] })])[0]!, to = batches(), ends: string[][] = [];
  draw(T, to, batches(), 2, (line, _, f) => pieces(line, _, (a, e, s, s1) => { const n = to.b.pos.length; f(a, e, s, s1); const c = new Set<string>(); for (let k = n; k < to.b.pos.length; k += 3) c.add(to.b.pos.slice(k, k + 3).map((v) => (v + 0).toFixed(3)).join()); ends.push([...c]); }), () => true, () => 100);
  for (const k of [0, 1]) expect(ends[k]!.filter((c) => ends[k + 1]!.includes(c)).length).toBeGreaterThanOrEqual(12);
});
