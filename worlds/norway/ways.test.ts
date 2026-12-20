import { expect, test } from "bun:test"; import { heightOn, joined, kerbsOf, passages, pointAlong, wayOf, type Under } from "./ways.ts"; import { HALO, nothing, type HouseFact, type RoadFact } from "./facts.ts"; import { REGION } from "./rules.ts";
const road = (o: Partial<RoadFact>): RoadFact => ({ id: 5, kind: "primary", from: 0, long: 30000, surface: "paved", service: "", width: 0, lanes: 0, speed: 0, oneway: 0, layer: 0, bridge: false, tunnel: false, lit: false, round: false, closed: false, line: [0, 0, 10000, 0, 10000, 20000], ...o });
test("a square's road comes on the national grid in whole centimetres, and a tunnel comes closed unless its floor is known under every point", () => { const w = wayOf(road({ tunnel: true }), 3, 6500); expect([...w.line]).toEqual([300000, 650000000, 310000, 650000000, 310000, 650020000]); expect(w.closed).toBe(true); expect("service" in w).toBe(false); expect(wayOf(road({ tunnel: true, heights: [1, 2, 3] }), 0, 0).closed).toBe(false); expect(wayOf(road({ tunnel: true, heights: [1, undefined, 3] }), 0, 0).closed).toBe(true); });
test("a point along a road is found segment by segment, and stays on the road before its start and past its end", () => { const l = [0, 0, 10000, 0, 10000, 20000]; expect(pointAlong(l, 50)).toEqual({ e: 50, n: 0, k: 0, u: .5 }); expect(pointAlong(l, 200)).toEqual({ e: 100, n: 100, k: 1, u: .5 }); expect(pointAlong(l, 999)).toEqual({ e: 100, n: 200, k: 1, u: 1 }); expect(pointAlong(l, -5)).toEqual({ e: 0, n: 0, k: 0, u: 0 }); });
// a deck 8 m above the ground from 40 to 60 m east, on the line north 0
const at: Under = { ground: () => 2, deck: (e, n) => e >= 40 && e <= 60 && Math.abs(n) < 4 ? 10 : undefined, kerb: .13 };
test("on a bridge the wheels are on its deck, whatever lies beneath", () => { const w = wayOf(road({ bridge: true, layer: 1 }), 0, 0); expect(heightOn(w, 50, 2, at)).toBe(10); expect(heightOn(w, 50, undefined, at)).toBe(10); });
test("on the road beneath a bridge the wheels stay on the road, drawn a kerb below the ground beside it", () => { const w = wayOf(road({}), 0, 0); expect(heightOn(w, 50, 1.87, at)).toBeCloseTo(1.87, 9); expect(heightOn(w, 50, undefined, at)).toBeCloseTo(1.87, 9); });
test("on a drive or a path the wheels are on the ground itself", () => { for (const o of [{ kind: "service", service: "driveway" }, { kind: "footway" }] as Partial<RoadFact>[]) { const w = wayOf(road(o), 0, 0); expect(w.low).toBe(false); expect(heightOn(w, 50, 2, at)).toBe(2); } expect(wayOf(road({ kind: "service", service: "alley" }), 0, 0).low).toBe(true); });
test("a road beneath a deck never takes the deck's height, however low the deck and wherever the wheels were: only the deck's own way, or a road that leads on from its end, does", () => {
  const low: Under = { ...at, deck: (e, n) => e >= 40 && e <= 60 && Math.abs(n) < 4 ? 2.4 : undefined }, w = wayOf(road({}), 0, 0);
  for (const now of [undefined, 1.87, 2.3, 9.5]) { expect(heightOn(w, 50, now, at)).toBeCloseTo(1.87, 9); expect(heightOn(w, 50, now, low)).toBeCloseTo(1.87, 9); }
  expect(heightOn(wayOf(road({ bridge: true, layer: 1 }), 0, 0), 50, 1.87, low)).toBe(2.4);
});
test("in a tunnel the floor is where the road register measured it, between its points, and unknown where it measured nothing", () => { const w = wayOf(road({ tunnel: true, heights: [1000, -2000, undefined] }), 0, 0); expect(heightOn(w, 25, 0, at)).toBe(2.5); expect(heightOn(w, 100, 0, at)).toBe(-20); expect(heightOn(w, 150, 0, at)).toBe(-20); expect(heightOn(wayOf(road({ tunnel: true }), 0, 0), 25, 0, at)).toBeUndefined(); });
test("a tunnel's floor is the bake's heights to its very mouths, whatever the ground over it; the road outside eases onto it (./make.ts)", () => {
  const w = wayOf(road({ tunnel: true, mouths: 1, heights: [1000, -2000, -2000] }), 0, 0), at: Under = { ground: (e) => e === 0 ? 2 : 50, deck: () => undefined, kerb: .13 };
  expect(heightOn(w, 0, undefined, at)).toBe(10); expect(heightOn(w, 50, undefined, at)).toBe(-5); expect(heightOn(w, 100, undefined, at)).toBe(-20); expect(heightOn(w, 250, undefined, at)).toBe(-20);
  const out = wayOf(road({ id: 6, line: [0, 0, -10000, 0] }), 0, 0), led = { ...out, decks: [{ at: 0, h: 10, slope: .1, reach: 20 }] }, flat: Under = { ...at, ground: () => 2 };
  expect(heightOn(led, 0, undefined, flat)).toBe(10); expect(heightOn(led, 20, undefined, flat)).toBeCloseTo(1.87, 9); expect(heightOn(led, 10, undefined, flat)!).toBeGreaterThan(1.87);
  // a van's front wheels are past the road's end while its middle is still on it: they stand on the tunnel's line, not on the hill above it
  const hill: Under = { ...at, ground: () => 60 }, end = { ...out, decks: [{ at: 100, h: 10, slope: .1, reach: 6 }] }; expect(heightOn(led, -3, undefined, hill)).toBeCloseTo(9.7, 9); expect(heightOn(end, 103, undefined, hill)).toBeCloseTo(9.7, 9);
});
test("a road that two squares hold has the decks' ends of both, whichever came first", () => {
  const near = { at: 0, h: 10, slope: .1, reach: 6 }, far = { at: 100, h: 4, slope: 0, reach: 12 }, longer = { ...near, reach: 9 };
  expect(joined(undefined, [near])).toEqual([near]); expect(joined([far], [near])).toEqual([near, far]); expect(joined([near], [far])).toEqual([near, far]);
  expect(joined([near], [longer, far])).toEqual([longer, far]); expect(joined([longer, far], [near])).toEqual([longer, far]);
});
test("a road that leads on from a deck's end begins at the deck's height and climb and slides onto the road as drawn, with no step and no kink", () => {
  // the road's first point is a deck's end 3 m above the road as drawn (2 - .13); the deck climbs 5 % towards the road; slide over 20 m
  const open: Under = { ground: () => 2, deck: () => undefined, kerb: .13 }, w = { ...wayOf(road({}), 0, 0), decks: [{ at: 0, h: 4.87, slope: .05, reach: 20 }] };
  const h = (s: number) => heightOn(w, s, undefined, open)!;
  expect(h(0)).toBeCloseTo(4.87, 6); expect(h(20)).toBeCloseTo(1.87, 6); expect(h(60)).toBeCloseTo(1.87, 6);
  expect((h(.01) - h(0)) / .01).toBeCloseTo(.05, 2);   // the deck's own climb goes on at its end
  for (let s = 0; s < 22; s += .5) { const d2 = h(s + 1) - 2 * h(s + .5) + h(s); expect(Math.abs(d2)).toBeLessThan(.02); }   // nowhere a step of 2 cm
  const both = { ...w, decks: [{ at: 0, h: 4.87, slope: 0, reach: 40 }, { at: 300, h: 2.87, slope: 0, reach: 40 }] }, line = (s: number) => heightOn(both, s, undefined, open)!;
  expect(line(0)).toBeCloseTo(4.87, 6); expect(line(300)).toBeCloseTo(2.87, 6); expect(line(150)).toBeCloseTo(1.87, 6);
});
test("a drive drawn on the ground comes down the kerb to the road it leaves from, over 2 m, so both give the same height where they meet", () => {
  const flat: Under = { ground: () => 5, deck: () => undefined, kerb: .13 }, street = wayOf(road({ kind: "residential", line: [0, 0, 5000, 0] }), 0, 0);
  const [s, d] = kerbsOf([street, wayOf(road({ id: 7, kind: "service", service: "driveway", line: [5000, 0, 5000, 3000] }), 0, 0)]); expect(s!.kerbs).toBeUndefined(); expect(d!.low).toBe(false); expect(d!.kerbs).toBe(1);
  const h = (a: number) => heightOn(d!, a, undefined, flat)!; expect(heightOn(s!, 50, undefined, flat)!).toBeCloseTo(4.87, 6); expect(h(0)).toBeCloseTo(4.87, 6); expect(h(1)).toBeCloseTo(4.935, 6); expect(h(2)).toBe(5); expect(h(20)).toBe(5);
  for (let a = 0; a < 2; a += .1) expect(Math.abs(h(a + .1) - h(a))).toBeLessThan(.02);
});
test("a wheel beside the road's middle feels the ground under itself; on a deck and in a tunnel the road is level across", () => {
  const lean: Under = { ground: (_, n) => 2 + n * .1, deck: () => 10, kerb: .13 }, p = { e: 50, n: 2 }, w = wayOf(road({}), 0, 0); expect(heightOn(w, 50, undefined, lean, p)! - heightOn(w, 50, undefined, lean, { e: 50, n: 0 })!).toBeCloseTo(.2, 9);
  const b = wayOf(road({ bridge: true, layer: 1 }), 0, 0), t = wayOf(road({ tunnel: true, heights: [1000, 1000] }), 0, 0); expect(heightOn(b, 50, undefined, lean, p)).toBe(10); expect(heightOn(t, 50, undefined, lean, p)).toBe(heightOn(t, 50, undefined, lean)!);
});
// a service road 20 m east from 0 to 2000 cm on north 0; a block over its first 12 m, or over all of it
const block = (to: number): HouseFact => ({ kind: "yes", register: 0, age: 0, levels: 0, height: 0, roof: "", worship: false, ring: [-500, -800, to, -800, to, 800, -500, 800] });
const square = (road: RoadFact, houses: HouseFact[]) => { const f = nothing(3, 6500); f.roads = [road]; f.houses = houses; return passages(f).roads[0]!; };
test("a tunnel half or more under building outlines is an ordinary road, decided only for a stretch every square it reaches sees whole", () => {
  const most = HALO - REGION.ease, tube = road({ kind: "service", tunnel: true, heights: [500, 500], mouths: 3, line: [0, 0, 2000, 0] });
  const flat = square(tube, [block(1200)]); expect(flat.tunnel).toBe(false); expect("heights" in flat || "mouths" in flat).toBe(false); expect(flat.line).toEqual(tube.line);
  expect(square(tube, [block(800)])).toBe(tube); expect(square(tube, [])).toBe(tube);   // 40 % under: a tunnel still
  expect(square(road({ kind: "footway", tunnel: true, line: [0, 0, 2000, 0] }), [block(2000)]).tunnel).toBe(true);   // no tube is drawn for a path
  const long = (m: number) => road({ tunnel: true, heights: [500, 500], mouths: 3, line: [0, 0, m * 100, 0] }), over = (m: number) => [block(m * 100 + 100)];
  expect(square(long(most), over(most)).tunnel).toBe(false); expect(square(long(most + 1), over(most + 1)).tunnel).toBe(true);
});
