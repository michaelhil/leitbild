import { expect, test } from "bun:test";
import { ahead, bearing, compass, fromLocal, headingOf, KNOT, range, toLocal, turnTo, yawOf } from "../../src/vessel/frame.ts";

const HORTEN = { lon: 10.4853, lat: 59.4172 }, MOSS = { lon: 10.6557, lat: 59.4335 };

test("a place goes to the sheet and back to the same longitude and latitude", () => {
  const at = toLocal(HORTEN, MOSS), back = fromLocal(HORTEN, at);
  expect(back.lon).toBeCloseTo(MOSS.lon, 9); expect(back.lat).toBeCloseTo(MOSS.lat, 9);
  expect(toLocal(HORTEN, HORTEN)).toEqual({ east: 0, north: 0 });
});

test("the sheet is World's: 111,320 m to a degree north, and east shorter by the cosine of the origin's latitude", () => {
  const at = toLocal(HORTEN, { lon: HORTEN.lon + 1, lat: HORTEN.lat + 1 });
  expect(at.north).toBeCloseTo(111_320, 6); expect(at.east).toBeCloseTo(111_320 * Math.cos(HORTEN.lat * Math.PI / 180), 6);
});

test("the crossing on the sheet is within 0.3 % of its length on the earth", () => {
  // the two points are 9,841.7 m apart on the earth's own shape (Vincenty's sums on WGS 84, worked out once beside this test); the sheet says 9,820.2
  const sheet = range({ east: 0, north: 0 }, toLocal(HORTEN, MOSS)); expect(sheet).toBeCloseTo(9820.2, 1); expect(Math.abs(sheet / 9841.7 - 1)).toBeLessThan(.003);
});

test("headings run clockwise from north, and a turn is the shortest way round", () => {
  const o = { east: 0, north: 0 };
  expect(bearing(o, { east: 0, north: 5 })).toBe(0); expect(bearing(o, { east: 5, north: 0 })).toBe(90); expect(bearing(o, { east: 0, north: -5 })).toBe(180); expect(bearing(o, { east: -5, north: 0 })).toBe(270);
  expect(compass(-10)).toBe(350); expect(compass(725)).toBe(5); expect(compass(360)).toBe(0);
  expect(turnTo(350, 10)).toBe(20); expect(turnTo(10, 350)).toBe(-20); expect(turnTo(0, 180)).toBe(180); expect(turnTo(90, 271)).toBe(-179);
});

test("so many metres on a heading lead where the bearing and the range say", () => {
  const from = { east: 120, north: -40 }, to = ahead(from, 237, 1852);
  expect(bearing(from, to)).toBeCloseTo(237, 9); expect(range(from, to)).toBeCloseTo(1852, 9);
});

test("a page that counts radians from east gets north as a quarter turn to the left", () => {
  expect(yawOf(0)).toBeCloseTo(Math.PI / 2, 12); expect(yawOf(90)).toBeCloseTo(0, 12); expect(yawOf(180)).toBeCloseTo(-Math.PI / 2, 12);
  for (const h of [0, 1, 89, 90, 179.5, 270, 359]) expect(headingOf(yawOf(h))).toBeCloseTo(h, 9);
});

test("a knot is a nautical mile an hour", () => { expect(13 * KNOT * 3600).toBeCloseTo(13 * 1852, 9); });
