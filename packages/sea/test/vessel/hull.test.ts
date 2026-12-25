import { expect, test } from "bun:test";
import { ahead } from "../../src/vessel/frame.ts";
import { approach, gap, outline, passing, placed } from "../../src/vessel/hull.ts";

test("a hull's outline is as long and as wide as the hull, with its stem ahead", () => {
  const shape = outline(100, 20), fore = shape.map(p => p[0]), star = shape.map(p => p[1]);
  expect([Math.max(...fore), Math.min(...fore), Math.max(...star), Math.min(...star)]).toEqual([50, -50, 10, -10]);
  expect(shape[0]).toEqual([50, 0]);
});

test("an outline is placed with its stem on the heading and starboard to the right of it", () => {
  const north = placed(outline(100, 20), { east: 1000, north: 2000 }, 0), east = placed(outline(100, 20), { east: 0, north: 0 }, 90);
  expect(north[0]).toEqual({ east: 1000, north: 2050 });
  expect(north[2]!.east).toBeCloseTo(1010, 9); expect(north[2]!.north).toBeCloseTo(1950, 9);
  expect(east[0]!.east).toBeCloseTo(50, 9); expect(east[0]!.north).toBeCloseTo(0, 9);
  expect(east[2]!.north).toBeCloseTo(-10, 9);                       // heading east, starboard is south
});

test("the gap between two hulls is the water between their sides", () => {
  const a = placed(outline(100, 20), { east: 0, north: 0 }, 0);
  expect(gap(a, placed(outline(100, 20), { east: 50, north: 0 }, 0))).toBeCloseTo(30, 9);       // side by side: 50 m between middles, two half beams
  expect(gap(a, placed(outline(100, 20), { east: 0, north: 150 }, 0))).toBeCloseTo(50, 9);      // one ahead of the other: stem to stern
  expect(gap(a, placed(outline(100, 20), { east: 15, north: 0 }, 0))).toBe(0);                  // overlapping
  expect(gap(a, placed(outline(10, 4), { east: 0, north: 0 }, 45))).toBe(0);                    // one inside the other
  expect(gap(a, placed(outline(100, 20), { east: 0, north: 70 }, 90))).toBeCloseTo(10, 9);      // a hull lying across the other's stem
});

test("a quay's face is an outline of two points", () => {
  const quay = [{ east: 30, north: -200 }, { east: 30, north: 200 }];
  expect(gap(placed(outline(100, 20), { east: 0, north: 0 }, 0), quay)).toBeCloseTo(20, 9);
  expect(gap(placed(outline(100, 20), { east: 25, north: 0 }, 0), quay)).toBe(0);
  expect(gap(placed(outline(100, 20), { east: 0, north: 0 }, 90), quay)).toBe(0);               // bows on, through the face
  expect(() => gap(quay, [{ east: 0, north: 0 }])).toThrow("two points or more");
});

test("the closest approach of two vessels that keep heading and speed", () => {
  // crossing at right angles, both 5 m/s: one 1000 m south of the meeting point, the other 800 m west of it
  const a = { east: 0, north: -1000, heading: 0, speed: 5 }, b = { east: -800, north: 0, heading: 90, speed: 5 }, met = approach(a, b);
  expect(met.after).toBeCloseTo(180, 6); expect(met.apart).toBeCloseTo(200 / Math.SQRT2, 6);
  // head on, a lane of 300 m apart
  const c = approach({ east: 0, north: 0, heading: 0, speed: 6 }, { east: 300, north: 4000, heading: 180, speed: 4 });
  expect(c.after).toBeCloseTo(400, 6); expect(c.apart).toBeCloseTo(300, 6);
  // already opening, the same heading and speed, and a vessel going astern
  expect(approach({ east: 0, north: 0, heading: 180, speed: 5 }, { east: 0, north: 500, heading: 0, speed: 5 })).toEqual({ after: 0, apart: 500 });
  expect(approach({ east: 0, north: 0, heading: 45, speed: 5 }, { east: 70, north: 0, heading: 45, speed: 5 })).toEqual({ after: 0, apart: 70 });
  expect(approach({ east: 0, north: 0, heading: 0, speed: 0 }, { east: 0, north: 500, heading: 0, speed: -5 }).after).toBeCloseTo(100, 6);
});

test("the least water between two hulls that keep heading and speed, and when", () => {
  const hull = outline(100, 20), a = { east: 0, north: -1000, heading: 0, speed: 5 }, b = { east: -800, north: 0, heading: 90, speed: 5 };
  const met = approach(a, b), near = passing(a, hull, b, hull, 600);
  expect(near.apart).toBeLessThan(met.apart - 20); expect(near.apart).toBeGreaterThan(met.apart - 100); expect(Math.abs(near.after - met.after)).toBeLessThan(15);
  // the water at that moment is the least: a little earlier and a little later there is more
  const at = (t: number) => gap(placed(hull, ahead(a, 0, 5 * t), 0), placed(hull, ahead(b, 90, 5 * t), 90));
  expect(at(near.after - 3)).toBeGreaterThan(near.apart); expect(at(near.after + 3)).toBeGreaterThan(near.apart);
  // on a collision course it is nought, and a small fast boat is not stepped over
  expect(passing({ east: 0, north: 0, heading: 0, speed: 20 }, outline(6, 2), { east: 0, north: 3000, heading: 180, speed: 20 }, outline(6, 2), 600).apart).toBe(0);
  // and no further ahead than asked: two that would meet in 200 s are still 1000 m apart, less a hull, after 100
  expect(passing({ east: 0, north: 0, heading: 0, speed: 5 }, hull, { east: 0, north: 2000, heading: 180, speed: 5 }, hull, 100).apart).toBeCloseTo(900, 3);
});
