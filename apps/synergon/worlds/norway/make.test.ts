import { expect, test } from "bun:test"; import { joined, meet, type Mouth } from "./make.ts"; import type { P, Road } from "./data.ts"; import { halfOf, STRIP } from "./beds.ts"; import { HALF, S, stroke } from "./region.ts";
const deck = (line: P[], kind = "primary", width = 7) => ({ line, kind, width });
test("pieces of one bridge drawn end to end are laid as one deck, whichever way each runs; a fork and a pier are left", () => {
  const one = joined([deck([[0, 0], [10, 0]]), deck([[25, 0], [10, 0]], "primary", 9)]);
  expect(one).toHaveLength(1); expect(one[0]!.line).toEqual([[0, 0], [10, 0], [25, 0]]); expect(one[0]!.width).toBe(9);
  const three = joined([deck([[0, 0], [10, 0]]), deck([[10, 0], [20, 0]]), deck([[10, 0], [10, 10]])]); expect(three).toHaveLength(3);
  expect(joined([deck([[0, 0], [10, 0]]), deck([[10, 0], [20, 0]], "footway")])).toHaveLength(2);
  expect(joined([deck([[0, 0], [10, 0]], "pier"), deck([[10, 0], [20, 0]], "pier")])).toHaveLength(2);
  const chain = joined([deck([[20, 0], [30, 0]]), deck([[0, 0], [10, 0]]), deck([[20, 0], [10, 0]])]); expect(chain).toHaveLength(1); expect(chain[0]!.line).toHaveLength(4);
});
// a mouth at 0, 0 whose road leads out west; a road passing 6.5 m beside it and a side road joining it 15 m out; all ground at 10 m
test("at a mouth or a bridge's end only the leading road's own ground moves: not a road passing beside it, but all of its surface where another joins it", () => {
  const lead: Road = { line: [[0, 0], [-40, 0]], kind: "residential" }, past: Road = { line: [[10, 6.5], [-40, 6.5]], kind: "residential" }, side: Road = { line: [[-15, 0], [-15, 30]], kind: "residential" };
  const bed = new Float32Array(S * S).fill(10), own = new Uint8Array(S * S), cell = (x: number, z: number) => Math.floor(z + HALF) * S + Math.floor(x + HALF);
  for (const r of [lead, past, side]) stroke(r.line, halfOf(r) + STRIP, (c) => { own[c] = 1; });
  const mouth: Mouth = { E: [0, 0], u: [-1, 0], h: 0, slope: 0, width: 5.5 }; meet([], [mouth], bed, own, [lead, past, side], new Map([[mouth.E, 30]]));
  for (let x = -29.5; x < -1; x++) for (let z = -2.5; z <= 2.5; z++) expect(bed[cell(x, z)]).toBeLessThan(10);   // the leading road's whole surface, at the side road too
  for (let x = -29.5; x < 0; x++) for (const z of [3.5, 6.5, 9.5]) expect(bed[cell(x, z)]).toBe(10);   // the road beside it, nearer its own surface: before, its edge at 3.5 m was lowered
  expect(bed[cell(-14.5, 6.5)]).toBe(10); expect(bed[cell(-28.5, -3.5)]).toBeLessThan(10);   // the side road where it crosses the other; the leading road's strip with nobody near
});
