import { expect, test } from "bun:test"; import { S } from "./region.ts"; import { sea } from "./water.ts";
const land = (h: (x: number, z: number) => number) => { const a = new Float32Array(S * S); for (let z = 0; z < S; z++) for (let x = 0; x < S; x++) a[z * S + x] = h(x, z); return a; }, count = (a: Uint8Array) => a.reduce((s, v) => s + v, 0);
test("the sea is what lies about nought, also at low tide", () => { expect(count(sea(land((x) => x < 100 ? .1 : 3)))).toBe(100 * S); expect(count(sea(land((x) => x < 100 ? -1.4 : 3)))).toBe(100 * S); });
test("a pit deeper than the sea is ever seen is dry: its deepest ground, its floor and its slope; the sea beside it stays", () => {
  // a cutting 20 m wide and 80 m long between slopes, only its middle deeper than the sea; the sea begins 60 m further on
  const cut = (x: number, z: number) => { const out = Math.max(Math.abs(x - 600) - 10, Math.abs(z - 600) - 40, 0); return Math.min(5, (Math.abs(z - 600) < 5 ? -1.7 : -.9) + out * 1.5); }, all = sea(land((x, z) => x > 700 ? .05 : cut(x, z)));
  for (let z = 540; z < 660; z++) for (let x = 570; x < 630; x++) expect(all[z * S + x]).toBe(0); expect(count(all)).toBe((S - 701) * S);
});
test("a pit's floor is dry no further than two squares can both see, so a deep place in the sea does not dry it up", () => { const all = sea(land((x, z) => x === 600 && z === 600 ? -3 : -.5)); expect(all[600 * S + 600]).toBe(0); expect(all[600 * S + 750]).toBe(1); expect(count(all)).toBeGreaterThan(S * S * .98); });
