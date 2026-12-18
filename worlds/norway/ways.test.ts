import { expect, test } from "bun:test"; import { heightOn, pointAlong, wayOf, type Under } from "./ways.ts"; import type { RoadFact } from "./facts.ts";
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
test("within 100 m of a mouth a tunnel's floor slides onto the ground there, smoothly, and deeper in it keeps the bake's heights", () => {
  const w = wayOf(road({ tunnel: true, mouths: 1, heights: [1000, -2000, -2000] }), 0, 0), ground = (e: number) => e === 0 ? 2 : 50, at: Under = { ground: (e) => ground(e), deck: () => undefined, kerb: 0 };
  expect(heightOn(w, 0, undefined, at)).toBe(2); expect(heightOn(w, 100, undefined, at)).toBe(-20); expect(heightOn(w, 250, undefined, at)).toBe(-20);
  const half = heightOn(w, 50, undefined, at)!; expect(half).toBeCloseTo((10 - 20) / 2 + (2 - 10) * .5, 6);
  const both = wayOf(road({ tunnel: true, mouths: 3, heights: [1000, -2000, -2000] }), 0, 0); expect(heightOn(both, 300, undefined, { ...at, ground: (e, n) => n === 200 ? -15 : 2 })).toBe(-15);
  expect(heightOn(w, 0, undefined, { ...at, kerb: .13 })).toBeCloseTo(1.87, 9);   // at the mouth, the road as drawn outside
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
