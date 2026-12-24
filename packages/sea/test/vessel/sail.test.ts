import { expect, test } from "bun:test";
import { figures } from "../../src/vessel/figures.ts";
import { holds, step, under } from "../../src/vessel/law.ts";
import { sails, underSail } from "../../src/vessel/sail.ts";

const RIG = { "wind-speed": 6, "angle-close-hauled": 45, "speed-close-hauled": 2.8, "speed-wind-abeam": 3.4, "speed-wind-astern": 2.6 };

test("a vessel states all five facts of sailing or none", () => {
  expect(sails({})).toBeUndefined(); expect(sails(RIG)).toEqual(RIG);
  expect(() => sails({ "wind-speed": 6 })).toThrow("all five facts of sailing, or none"); expect(() => sails({ ...RIG, "angle-close-hauled": 95 })).toThrow("closer to the wind");
});

test("its speed follows the wind's side: nought too close to it, its three stated speeds, and straight lines between", () => {
  const north = { from: 0, speed: 6 }, at = (towards: number) => underSail(RIG, north, towards);
  expect(at(0)).toBe(0); expect(at(44)).toBe(0); expect(at(316)).toBe(0); expect(at(45)).toBeCloseTo(2.8, 12); expect(at(315)).toBeCloseTo(2.8, 12);
  expect(at(90)).toBeCloseTo(3.4, 12); expect(at(270)).toBeCloseTo(3.4, 12); expect(at(180)).toBeCloseTo(2.6, 12); expect(at(67.5)).toBeCloseTo(3.1, 12); expect(at(135)).toBeCloseTo(3, 12);
  expect(underSail(RIG, { from: 200, speed: 6 }, 290)).toBeCloseTo(3.4, 12);
});

test("in less wind it makes less in proportion, in more no more, and in none nothing", () => {
  expect(underSail(RIG, { from: 0, speed: 3 }, 90)).toBeCloseTo(1.7, 12); expect(underSail(RIG, { from: 0, speed: 12 }, 90)).toBeCloseTo(3.4, 12); expect(underSail(RIG, { from: 0, speed: 0 }, 90)).toBe(0);
});

test("under sail the law is given the thrust that holds that speed, and comes to it", () => {
  const f = figures({ length: 11, width: 3.5, displacement: 6000, "top-speed": 3.6, power: 21_000 }), wind = { from: 0, speed: 6 };
  let m = under(f, { east: 0, north: 0 }, 90);
  for (let i = 0; i < 1200; i++) m = step(f, m, { thrust: holds(f, underSail(RIG, wind, m.heading)), helm: 0 });
  expect(m.speed).toBeCloseTo(3.4, 2); expect(m.east).toBeGreaterThan(300);
  // head to wind the sails do not draw, and it loses its way
  m = { ...m, heading: 0 }; for (let i = 0; i < 1200; i++) m = step(f, m, { thrust: holds(f, underSail(RIG, wind, m.heading)), helm: 0 });
  expect(m.speed).toBeLessThan(.5);
});
