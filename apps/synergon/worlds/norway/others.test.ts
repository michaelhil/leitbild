import { expect, test } from "bun:test"; import { passes } from "./moving.ts"; import { LATE, Others } from "./others.ts";

const at = (id: string, when: number) => ({ id, at: [11, 59] as const, when });
test("what is drawn lies a little behind the teller's clock, however much that differs from ours; before the first word there is no place", () => {
  const o = new Others(); expect(o.spot("a")).toBeUndefined(); o.hear([at("a", 1000)], 501_000); o.hear([at("a", 5000)], 504_040); o.hear([at("a", 6000)], 505_300); expect(o.time(506_040)).toBe(7000 - LATE); expect(o.spot("a")).toBeDefined();
});
test("one clock for all: a vehicle that stands, and so was last heard of long ago, puts nothing back", () => { const o = new Others(); o.hear([at("stands", 1000), at("goes", 9000)], 509_000); expect(o.time(510_000)).toBe(10_000 - LATE); });
test("cars told of beside units that all stand set the clock: their time is the fresh one", () => { const o = new Others(); for (let s = 0; s < 60; s++) { o.hear([at("stands", 1000)], 500_000 + s * 1000); o.word(9000 + s * 1000, 500_000 + s * 1000); } expect(o.time(559_500)).toBe(68_500 - LATE); });
test("a vehicle goes left past a car that has pulled over on its side, not for one in its lane, one that comes towards it, or one on a road beside", () => {
  // it goes north: ahead is -z, its right +x
  const one = { x: 0, z: 0, yaw: Math.PI / 2 }, car = (x: number, z: number, right: number, yaw = Math.PI / 2) => passes(one, [{ x, z, yaw, right }]);
  expect([car(1.6, -20, 1.6), car(-2, -20, 1.6), car(1.6, 5, 1.6), car(1.6, -40, 1.6), car(1.6, 12, 1.6), car(0, -20, 0), car(-3.2, -20, 1.6, -Math.PI / 2), car(9, -20, 1.6)]).toEqual([true, true, true, false, false, false, false, false]);
});
test("whoever is no longer told of is gone, but for the one that is sat in", () => {
  const o = new Others(); o.hear([at("a", 1), at("b", 1), at("c", 1)]); const b = o.of("b"); o.seat = "a"; o.hear([at("b", 2)]); expect([!!o.of("a"), o.of("b") === b, !!o.of("c")]).toEqual([true, true, false]); o.hear([]); expect([!!o.of("a"), !!o.of("b")]).toEqual([true, false]);
});
test("after a rest nobody is sat in, and whoever has moved on meanwhile is where the next word says, not on the way there", () => {
  const o = new Others(), b = (when: number, lon: number) => ({ id: "a", at: [lon, 59] as const, when }); o.hear([b(1000, 11)], 501_000); o.seat = "a"; o.byHand = true; o.rest(); expect(o.seat).toBeUndefined(); expect([o.byHand, o.heard]).toEqual([false, false]);
  o.hear([b(61_000, 11.001)], 561_000); const now = o.of("a")!.spot(o.time(561_000)), there = new Others(); there.hear([b(61_000, 11.001)], 561_000); expect(now).toEqual(there.spot("a")!);
});
