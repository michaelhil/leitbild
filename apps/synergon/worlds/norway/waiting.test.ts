import { expect, test } from "bun:test"; import { inside, type Laid } from "./course.ts"; import { waitingOn } from "./waiting.ts";
/** A floor along the x axis, boarded from its south side, or from both. */
const floor = (long: number, wide: number, both = false, id = "a"): Laid => { const xs = Array.from({ length: long / 5 + 1 }, (_, k) => k * 5), ring: Laid["ring"] = [...xs.map((x): Laid["ring"][number] => [x, 0, 10 + x / 100]), ...xs.toReversed().map((x): Laid["ring"][number] => [x, wide, 10 + x / 100])]; return { id, ring, edge: ring.map((p) => both || p[1] === 0), box: [0, 0, long, wide] }; };
test("people wait on a floor behind the white line, clear of its borders and of each other, as high as its top, and always the same ones", () => {
  for (const both of [false, true]) for (let k = 0; k < 40; k++) { const f = floor(150, 5, both, "floor " + k), all = waitingOn(f); expect(all.length).toBeGreaterThanOrEqual(3); expect(all.length).toBeLessThanOrEqual(16); expect(waitingOn(f)).toEqual(all);
    for (const [i, w] of all.entries()) { expect(inside(w.e, w.n, f.ring)).toBe(true); expect(w.n).toBeGreaterThan(1.3); if (both) expect(w.n).toBeLessThan(3.7); expect(w.h).toBeCloseTo(10 + w.e / 100, 1); for (const o of all.slice(i + 1)) expect(Math.hypot(o.e - w.e, o.n - w.n)).toBeGreaterThan(.8); } }
  expect(waitingOn(floor(150, 5, false, "b"))).not.toEqual(waitingOn(floor(150, 5, false, "c")));
});
test("who waits alone looks towards the track, within a right angle; nobody waits on a floor too short, too narrow or with no edge to board from", () => {
  let many = 0; for (let k = 0; k < 40; k++) { const all = waitingOn(floor(150, 5, false, "floor " + k)), alone = all.filter((w) => all.every((o) => o === w || Math.hypot(o.e - w.e, o.n - w.n) > .9)); many += alone.length; for (const w of alone) expect(Math.sin(w.yaw)).toBeLessThan(0); }
  expect(many).toBeGreaterThan(60); expect(waitingOn(floor(15, 5))).toEqual([]); expect(waitingOn(floor(150, 1.5))).toEqual([]); expect(waitingOn({ ...floor(150, 5), edge: floor(150, 5).edge.map(() => false) })).toEqual([]);
});
