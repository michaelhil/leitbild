// The map's roads read alone (src/map.ts): the form is the bake's; that both read the same is held by Synergon's own test (facts.test.ts).
import { expect, test } from "bun:test";
import { Files, parcelOf, partsOf, placed, regionOf, ALONE, YIELD_B, type RoadFact } from "../src/map.ts";

const road = (id: number, line: number[], more: Partial<RoadFact> = {}): RoadFact => ({ id, kind: "residential", from: 0, long: 0, surface: "", service: "", width: 0, lanes: 0, speed: 0, oneway: 0, layer: 0, bridge: false, tunnel: false, lit: false, round: false, closed: false, line, ...more });

test("a square's roads as the engine takes them: whole, in metres of the grid, without those cars may not use", () => {
  const p = parcelOf(262, 6560, [road(3, [0, 0, 5000, 0], { street: YIELD_B }), road(2, [5000, 0, 200000, 0]), road(1, [0, 0, 0, 900], { closed: true }), road(4, [0, 0, 0, 900], { street: ALONE }), road(5, [0, 0, 0, 900], { kind: "footway" })].map((r) => placed(r, 262, 6560)));
  expect(p.roads.map((r) => r.id[0])).toEqual([2, 3]); expect(p.roads[1]!.line[1]).toEqual([262050, 6560000]); expect(p.roads[1]!.signs).toEqual(["give_way", undefined]);
  // the far end of the second lies in another square, whose parcel names it
  expect(p.nodes.length).toBe(2);
});

test("in parts, every road and every junction comes once", () => {
  const p = parcelOf(0, 0, Array.from({ length: 40 }, (_, k) => placed(road(k + 1, [k * 1000, 0, (k + 1) * 1000, 0]), 0, 0))), parts = partsOf(p, 12);
  expect(parts.flatMap((q) => q.roads).length).toBe(40); expect(parts.flatMap((q) => q.nodes)).toEqual(p.nodes);
});

test("a region's file: its lengths are read once, a square is one read, an empty one none", async () => {
  expect(regionOf(262, 6560)).toEqual({ name: "25_131", at: 10 * 50 + 12 });
  const asked: string[] = [], head = new Uint8Array(10000); new DataView(head.buffer).setUint32(1 * 4, 3, true);
  const F = new Files(async (file, from, to) => { asked.push(`${file} ${from} ${to}`); return from ? new Uint8Array(await new Response(new Blob([Uint8Array.of(7, 8)]).stream().pipeThrough(new CompressionStream("deflate-raw") as never)).arrayBuffer()) : head; });
  expect(await F.bytes(0, 0, "facts")).toBeUndefined(); expect([...(await F.bytes(1, 0, "facts"))!]).toEqual([7, 8]);
  expect(asked).toEqual(["20_0.facts 0 10000", "20_0.facts 10000 10003"]);
});
