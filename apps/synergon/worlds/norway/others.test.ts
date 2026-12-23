import { expect, test } from "bun:test"; import { LATE, Others } from "./others.ts";

const at = (id: string, when: number) => ({ id, at: [11, 59] as const, when });
test("what is drawn lies a little behind the teller's clock, however much that differs from ours; before the first word there is no place", () => {
  const o = new Others(); expect(o.spot("a")).toBeUndefined(); o.hear([at("a", 1000)], 501_000); o.hear([at("a", 5000)], 504_040); o.hear([at("a", 6000)], 505_300); expect(o.time(506_040)).toBe(7000 - LATE); expect(o.spot("a")).toBeDefined();
});
test("one clock for all: a vehicle that stands, and so was last heard of long ago, puts nothing back", () => { const o = new Others(); o.hear([at("stands", 1000), at("goes", 9000)], 509_000); expect(o.time(510_000)).toBe(10_000 - LATE); });
test("whoever is no longer told of is gone, but for the one that is sat in", () => {
  const o = new Others(); o.hear([at("a", 1), at("b", 1), at("c", 1)]); const b = o.of("b"); o.seat = "a"; o.hear([at("b", 2)]); expect([!!o.of("a"), o.of("b") === b, !!o.of("c")]).toEqual([true, true, false]); o.hear([]); expect([!!o.of("a"), !!o.of("b")]).toEqual([true, false]);
});
