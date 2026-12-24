// A window (town.ts `fill`): near the eye there are thousands, so what each takes is held here. Its glass draws sash and bars; its woodwork casts no shadow.
import { expect, test } from "bun:test"; import { At, chance, fill, newWorld, SASH, type C3, type Hole } from "./town.ts";
const TRIM: C3 = [.8, .7, .6], drawn = (h: Partial<Hole>, full = true) => { const w = newWorld(); fill(w, new At(0, 0, 0), { x0: 1, x1: 2.2, z0: 1, z1: 2.4, bars: 0, ...h }, TRIM, chance(1), full); return w; };
/** The bars the glass is told of: upright, lying, thin, the upright one aside, the lying one high. */
const bars = (h: Partial<Hole>) => { const [o, ...colour] = drawn(h).glass.how; expect(colour.slice(0, 3)).toEqual(TRIM); return [o! & 3, (o! >> 2) & 3, !!(o! & 16), !!(o! & 32), !!(o! & 64)]; };

test("a window takes few triangles, and none of its woodwork is in the shadow", () => {
  const w = drawn({ panes: "six" }); expect(w.solid.triangles).toBe(0); expect(w.glass.triangles).toBe(2); expect(w.trim.triangles).toBeLessThanOrEqual(36);
});
test("its glass lies where the sash's front is, inside the recess, and knows its size", () => {
  const { glass } = drawn({}); for (let k = 0; k < 4; k++) { expect(glass.pos[k * 3 + 2]).toBeCloseTo(SASH.back - .085, 6); expect(glass.col[k * 3]).toBeCloseTo(1.2, 6); expect(glass.col[k * 3 + 1]).toBeCloseTo(1.4, 6); }
});
test("the bars follow the kind of window and its size", () => {
  expect(bars({ panes: "two" })).toEqual([1, 0, false, false, false]); expect(bars({ panes: "two", x1: 3 })).toEqual([1, 0, false, true, false]); expect(bars({ panes: "two", x1: 1.6 })).toEqual([0, 0, false, false, false]);
  expect(bars({ panes: "cross" })).toEqual([1, 1, false, false, true]); expect(bars({ panes: "six" })).toEqual([1, 2, true, false, false]); expect(bars({ panes: "six", z1: 2 })).toEqual([1, 1, true, false, false]);
  expect(bars({ bars: 2 })).toEqual([2, 0, false, false, false]);
});
test("a door and a garage door stay in the shadow: they close the wall", () => { expect(drawn({ door: true }).solid.triangles).toBeGreaterThan(2); expect(drawn({ garage: true }).solid.triangles).toBe(2); });
