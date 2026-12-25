import { expect, test } from "bun:test"; import { joined, make, meet, type Mouth, type Survey } from "./make.ts"; import { heightOn, type P, type Road } from "./data.ts"; import { nothing, SIDE } from "./facts.ts"; import { pack, unpack } from "./pack.ts"; import { halfOf, STRIP } from "./beds.ts"; import { HALF, S, stroke } from "./region.ts";
const HALF_SIDE = SIDE / 2;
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
/** Two squares side by side on one slope that climbs `rise` m a metre to the east from the first one's west edge; nothing on the map. */
const slope = async (rise: number, low = 200) => { const W = 123 * SIDE, survey: Survey = async () => (e) => low + (e - W) * rise, of = async (i: number) => { const m = await make(nothing(i, 6947), survey); return { ...m, on: { steps: m.bed, base: m.place.base } }; }; return { a: await of(123), b: await of(124), high: (e: number) => low + (e - W) * rise }; };
test("a square that spans more than 1,310 m keeps its whole height in the same steps of 2 cm, and meets the next one", async () => {
  const { a, b, high } = await slope(1.5), worst = (m: typeof a, i: number) => { let d = 0; for (let x = -590; x <= 590; x += 7.3) d = Math.max(d, Math.abs(heightOn(m.on, x, x / 2) - high((i + .5) * SIDE + x))); return d; };
  expect(a.bed).toBeInstanceOf(Int32Array); expect(b.bed).toBeInstanceOf(Int32Array); expect(worst(a, 123)).toBeLessThan(.0101); expect(worst(b, 124)).toBeLessThan(.0101);
  for (let z = -500; z <= 500; z += 50) for (const x of [-90, 0, 90]) expect(heightOn(a.on, HALF_SIDE + x, z)).toBeCloseTo(heightOn(b.on, x - HALF_SIDE, z), 9);
  const back = unpack(pack({ bed: a.bed }).buffer) as { bed: Int32Array }; expect(back.bed).toBeInstanceOf(Int32Array); expect(Buffer.from(back.bed.buffer).equals(Buffer.from(a.bed.buffer as ArrayBuffer))).toBe(true);   // as kept scenery holds it
}, 30_000);
test("a square that spans less keeps its heights in 16 bits round its middle, and one of them meets a taller one", async () => {
  const { a } = await slope(1.05); expect(a.bed).toBeInstanceOf(Int16Array); expect(a.place.base).toBe(Math.round(200 + 500 * 1.05));   // 1,259 m
  // the ground climbs from the shared edge on into the second square only: 16 bits beside 32
  const E = 124 * SIDE, survey: Survey = async () => (e) => 300 + Math.max(0, e - E) * 1.4, [low, tall] = await Promise.all([123, 124].map((i) => make(nothing(i, 6947), survey))), on = (m: typeof low) => ({ steps: m!.bed, base: m!.place.base });
  expect(low!.bed).toBeInstanceOf(Int16Array); expect(tall!.bed).toBeInstanceOf(Int32Array); for (const x of [-90, -1, 0, .5, 90]) expect(heightOn(on(low), HALF_SIDE + x, 10)).toBeCloseTo(heightOn(on(tall), x - HALF_SIDE, 10), 9);
}, 30_000);
