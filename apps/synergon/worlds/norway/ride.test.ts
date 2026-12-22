import { expect, test } from "bun:test"; import { asideOn, LATE, Ride, Roads } from "./ride.ts"; import type { Way } from "./ways.ts";

const road = (id: number, line: number[], more: Partial<Way> = {}) => ({ id, from: 0, kind: "secondary", lanes: 2, oneway: 0, closed: false, line: Int32Array.from(line.map((v) => v * 100)), ...more }) as unknown as Way;
test("the road a vehicle is on: the nearest that runs its way, whichever way it was drawn, never against a one-way road, none too far off", () => {
  const ways = new Map<string, Way>([["1:0", road(1, [0, 0, 300, 0])], ["2:0", road(2, [150, -200, 150, 200])]]), r = new Roads(ways);
  const a = r.near([149, 3], 14, [1, 0])!; expect([a.way.id, a.along, a.at, a.dir, a.off]).toEqual([1, 149, [149, 0], [1, 0], 3]); expect(r.near([149, 3], 14, [-1, 0])!.dir).toEqual([-1, -0]); expect(r.near([149, 3], 14, [0, 1])!.way.id).toBe(2); expect(r.near([80, 20], 14, [1, 0])).toBeUndefined();
  ways.set("5:0", road(5, [0, -5, 100, -5], { kind: "service" })); expect(r.near([50, -3], 14, [1, 0])!.way.id).toBe(5); expect(r.near([50, -3], 14, [1, 0], ways.get("1:0"))!.way.id).toBe(1); expect(r.near([50, -5], 14, [1, 0], ways.get("1:0"))!.way.id).toBe(5);   // it stays on its road until the other is clearly the one
  ways.set("3:0", road(3, [0, 100, 100, 100], { oneway: 1 })); expect(r.near([50, 101], 14, [1, 0])!.way.id).toBe(3); expect(r.near([50, 101], 14, [-1, 0])).toBeUndefined();   // one that came later is found too
  ways.set("4:0", road(4, [0, 200, 100, 200], { oneway: -1 })); expect(r.near([50, 201], 14, [1, 0])).toBeUndefined(); expect(r.near([50, 201], 14, [-1, 0])!.way.id).toBe(4);   // one-way against the way it is drawn
});
test("it keeps right: a quarter of the road from its middle, the outermost lane of a one-way road, the middle of a single one", () => { expect(asideOn(road(1, []))).toBe(1.75); expect(asideOn(road(1, [], { kind: "motorway", oneway: 1 }))).toBe(2.75); expect(asideOn(road(1, [], { oneway: 1, lanes: 1 }))).toBe(0); });

test("what is drawn lies a little behind the teller's clock, however much that differs from ours; before the first word there is no place", () => {
  const r = new Ride(), at = (when: number) => ({ id: "a", at: [11, 59] as const, when }); expect(r.spot()).toBeUndefined(); r.hear(at(1000), 501_000); r.hear(at(5000), 504_040); r.hear(at(6000), 505_300); expect(r.time(506_040)).toBe(7000 - LATE); expect(r.spot()).toBeDefined();
});
