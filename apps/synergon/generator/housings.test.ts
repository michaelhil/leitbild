import { expect, test } from "bun:test";
import { assertMesh, bounds, type Mesh } from "./kit.ts";
import type { Vec3 } from "./math.ts";
import { about, band, bars, boss, faced, gland, hinges, holed, lock, louvre, plate, slab, swingHandle, switches, tray, turned, up, type Rect } from "./enclosure.ts";
import { base, column, head, housing, mark, ribs, seams, wallBracket } from "./flat-panel.ts";

/** Cubic metres inside, and how many edges are not used as often one way as the other. */
function measured(m: Mesh): { volume: number; open: number } {
  assertMesh(m, "a solid of the builders");
  const p = (i: number) => m.positions.slice(3 * i, 3 * i + 3) as Vec3, key = (i: number) => p(i).map((v) => Math.round(v * 1e5)).join(), edges = new Map<string, number>(); let volume = 0;
  for (let t = 0; t < m.indices.length; t += 3) { const [i, j, k] = m.indices.slice(t, t + 3) as [number, number, number], [a, b, c] = [p(i), p(j), p(k)]; volume += (a[0] * (b[1] * c[2] - b[2] * c[1]) + a[1] * (b[2] * c[0] - b[0] * c[2]) + a[2] * (b[0] * c[1] - b[1] * c[0])) / 6; for (const [x, y] of [[i, j], [j, k], [k, i]] as const) { const [u, v] = [key(x), key(y)]; if (u !== v) edges.set([u, v].sort().join("|"), (edges.get([u, v].sort().join("|")) ?? 0) + (u < v ? 1 : -1)); } }
  return { volume, open: [...edges.values()].filter((n) => n).length };
}
/** A solid's box to a thousandth of a millimetre: [min, max]. */
const box = (m: Mesh) => { const b = bounds(m); return [b.min, b.max].map((p) => p.map((v) => Math.round(v * 1e6) / 1e6 + 0)); };
const face: Rect = [-.3, 1, .3, 2];

test("a plate, a tray and a band are closed, face -X and have the size they are told", () => {
  const sharp = measured(plate(face, 0, .1, .15, 0, 0)); expect(sharp.open).toBe(0); expect(sharp.volume).toBeCloseTo(.6 * 1 * .05, 9);
  expect(box(plate(face, .02, .1, .15, .004))).toEqual([[-.15, -.3, 1], [-.1, .3, 2]]);
  const round = measured(plate(face, .02, .1, .15, .004)); expect(round.open).toBe(0); expect(round.volume).toBeLessThan(sharp.volume); expect(round.volume).toBeGreaterThan(sharp.volume * .97);
  const sunk = measured(tray(face, .02, .1, .15, .004, .04, .003)); expect(sunk.open).toBe(0); expect(sunk.volume).toBeLessThan(round.volume); expect(sunk.volume).toBeGreaterThan(round.volume - .6 * 1 * .003);
  const bar = measured(band(face, 0, .02, 0, .01, 0, 0)); expect(bar.open).toBe(0); expect(bar.volume).toBeCloseTo((.6 * 1 - .56 * .96) * .01, 9);
  expect(measured(band(face, .03, .02, 0, .01, .002)).open).toBe(0);
  expect(() => slab(face, 0, [[.4, 0], [.4, 1]])).toThrow("is nothing");
});
test("a face turns to look up and to look back", () => {
  const m = plate(about(0, .5, .2, 1), 0, .3, .4, 0, 0);
  expect(box(up(m))).toEqual([[0, -.1, .3], [1, .1, .4]]); expect(box(turned(m))).toEqual([[.3, -.1, 0], [.4, .1, 1]]);
  expect(measured(up(m)).volume).toBeCloseTo(.02, 9); expect(measured(turned(m)).volume).toBeCloseTo(.02, 9);
});
test("a plate with openings is closed and misses what the openings take", () => {
  const m = measured(holed(face, 0, [{ rect: [-.2, 1.2, .2, 1.4] }, { rect: [-.1, 1.6, .1, 1.7], corner: .02 }], .1, .12)); expect(m.open).toBe(0);
  expect(m.volume).toBeLessThan((.6 - .08 - .02) * .02 + 1e-5); expect(m.volume).toBeGreaterThan((.6 - .08 - .02) * .02 - 1e-9);
  expect(box(holed(face, .01, [{ rect: [-.2, 1.2, .2, 1.4] }], .1, .12, .002))).toEqual([[-.12, -.3, 1], [-.1, .3, 2]]);
  expect(measured(holed(face, 0, [{ rect: [-.1, 1.5, .1, 1.54], corner: .02 }], 0, .01)).open).toBe(0);     // a slot with whole round ends
});
test("hardware is closed and stands where it is told", () => {
  const b = measured(bars(face, 5, .5, 0, .01)); expect(b.open).toBe(0); expect(b.volume).toBeCloseTo(.6 * 1 * .01 / 2, 9);
  expect(measured(bars(face, 4, .5, 0, .01, { upright: true, bevel: .001 })).open).toBe(0);
  const knob = boss(.1, 1.5, .2, .21, .02, 12, .002), [k0, k1] = box(knob) as [number[], number[]]; expect(measured(knob).open).toBe(0); expect([k0[0], k1[0]]).toEqual([-.21, -.2]); expect((k0[2]! + k1[2]!) / 2).toBeCloseTo(1.5, 6);
  expect(measured(hinges(.3, .1, [1.2, 1.8], .006, .07, 12)).open).toBe(0);
  const l = lock(0, 1.5, .2, .011, .01, 12, [.004, .002]); expect(measured(l.boss).open + measured(l.bar).open).toBe(0); expect(bounds(l.bar).min[0]).toBeCloseTo(-.212, 9);
  const h = swingHandle(about(0, 1.5, .03, .16), .2, .008, .025, .6, 12); expect(measured(h.pad).open + measured(h.lever).open + measured(h.cylinder).open).toBe(0); expect(bounds(h.lever).min[0]).toBeCloseTo(-.225, 9);
  const v = louvre(about(0, 1.5, .4, .16), .004, .2, 7, .55, [.014, .006]); expect(measured(v.frame).open + measured(v.slats).open + measured(v.back).open).toBe(0); expect(bounds(v.slats).min[0]).toBeGreaterThan(bounds(v.frame).min[0]);
  const s = switches([-.1, 1.4, .1, 1.445], 10, .12, [.9, .008], [.45, .22, .004]); expect(measured(s.bodies).open + measured(s.toggles).open).toBe(0); expect(bounds(s.toggles).min[0]).toBeCloseTo(-.132, 9); expect(bounds(s.toggles).min[2]).toBeCloseTo(1.4225, 9);
  const g = gland([0, 0, 1], [.014, .008], [.011, .014], 12), [g0, g1] = box(g) as [number[], number[]]; expect(measured(g).open).toBe(0); expect([g0[2], g1[2]]).toEqual([.978, 1]);
  expect(measured(faced(plate(face, 0, 0, .01, 0, 0))).open).toBe(0);
});
test("a flat set, its bracket, its stand and a wall's joints are closed and keep their outer sizes", () => {
  const set = housing(1.2, .7, .054, { corner: .008, bevel: .004, border: .019, lip: .0015, front: .014, edge: .03, bulge: [.09, .03, .03] }); expect(measured(set.bezel).open + measured(set.shell).open).toBe(0);
  expect(box(set.bezel)[0]).toEqual([-.0285, -.6, -.35]); expect(box(set.shell)[1]).toEqual([.027, .6, .35]); expect(bounds(set.bezel).max[0]).toBeCloseTo(bounds(set.shell).min[0], 9);
  const plain = mark(.7, .054, { border: .019, lip: .0015 }, [.05, .005, .0006]); expect(measured(plain).open).toBe(0); expect(box(plain)).toEqual([[-.0291, -.025, -.343], [-.0285, .025, -.338]]);
  const vent = ribs(about(0, .2, .8, .045), 6, .4, .027, .0015); expect(measured(vent).open).toBe(0); expect(bounds(vent).min[0]).toBeCloseTo(.027, 9);
  const hung = wallBracket(1.7, .065, [.4, .3, .004], [.05, .022], [.045, .42, .3], .002), [h0, h1] = box(hung) as [number[], number[]]; expect(measured(hung).open).toBe(0); expect([h0[0], h1[0]]).toEqual([-.065, 0]); expect((h0[2]! + h1[2]!) / 2).toBeCloseTo(1.7, 6);
  const top = head(1.5, .04, .065, [.3, .3, .006], .06, .002), [t0, t1] = box(top) as [number[], number[]]; expect(measured(top).open).toBe(0); expect([t0[0], t1[0]]).toEqual([-.065, -.04]);
  const post = column(.075, .095, 1.6, .012, .004, [.06, .012, .002], .1); expect(measured(post.post).open + measured(post.cover).open).toBe(0);
  expect(measured(post.post).volume).toBeLessThan(.075 * .095 * 1.6 - .06 * .012 * 1.6 + 1e-6); expect(bounds(post.cover).min[2]).toBeCloseTo(.1, 9); expect(bounds(post.cover).max[0]).toBeCloseTo(.0355, 9);
  const foot = base(.7, .86, .05, .06, .012, [.022, .012, .07], 12); expect(measured(foot.plate).open + measured(foot.feet).open).toBe(0);
  expect(box(foot.plate)[0]).toEqual([-.35, -.43, .012]); expect(bounds(foot.plate).max[2]).toBeCloseTo(.05, 9); expect(bounds(foot.feet).max[2]).toBeCloseTo(.012, 9);
  const lines = seams(7.2, 2, 12, 3, .002, 0, .003); expect(measured(lines).open).toBe(0); expect(measured(lines).volume).toBeCloseTo((11 * 2 + 2 * 7.2) * .002 * .003, 9);
});
