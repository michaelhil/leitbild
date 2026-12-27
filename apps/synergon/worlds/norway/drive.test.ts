// A square's roads as the street engine takes them (streets.ts parcelOf).
import { expect, test } from "bun:test"; import { Drive, facing, seated, startOf } from "./drive.ts"; import { endsOf, nearFirst, parcelOf, partsOf } from "./streets.ts"; import { addRoads, network, street, type Parcel } from "@leitbild/street"; import { noseAlong } from "./traffic.ts"; import { ALONE, ENDS_A, ENDS_B, YIELD_B } from "./facts.ts"; import { atPlace, type Register } from "./register.ts"; import { national } from "../../packages/ground/frame.ts"; import type { Way } from "./ways.ts";
import { leanOf } from "./chase.ts";
const way = (id: number, from: number, line: number[], more: Partial<Way> = {}): Way => ({ id, from, long: 0, kind: "residential", surface: "asphalt", width: 0, lanes: 0, speed: 0, oneway: 0, layer: 0, bridge: false, tunnel: false, lit: false, round: false, closed: false, low: true, line: Int32Array.from(line), ...more } as Way);

test("roads cars may use and traffic keeps, whole, in the order of id and from; nodes only of the square itself; signs and ends per direction", () => {
  const p = parcelOf(3, 7, [
    way(9, 0, [350000, 750000, 399990, 750000, 400000, 750000], { street: YIELD_B | ENDS_A, speed: 60 }),   // its last point on the next square's west edge
    way(4, 2500, [320000, 720000, 350000, 750000], { bridge: true, layer: 2 }),
    way(4, 0, [310000, 710000, 320000, 720000], { tunnel: true, layer: 0 }),
    way(5, 0, [330000, 730000, 340000, 740000], { closed: true }),
    way(6, 0, [330000, 730000, 340000, 740000], { street: ALONE }),
  ]);
  expect(p.roads.map((r) => r.id)).toEqual([[4, 0], [4, 2500], [9, 0]]);
  const [t, b, r] = p.roads;
  expect(t!.level).toBe(-1); expect(b!.level).toBe(2); expect(r!.level).toBe(0);
  expect(r!.line).toEqual([[3500, 7500], [3999.9, 7500], [4000, 7500]]); expect([r!.a, r!.b]).toEqual(["350000,750000", "400000,750000"]);
  expect(r!.signs).toEqual(["give_way", undefined]); expect(r!.ends).toEqual([false, true]); expect(r!.speed).toBe(60); expect(t!.speed).toBeUndefined();
  expect(new Set(p.nodes)).toEqual(new Set(["350000,750000", "320000,720000", "310000,710000"]));   // 400000,750000 lies in square 4/7
});
test("the car starts on the nearest street rather than in a car park, however far, and on the nearest service road where there is no street", () => {
  const p = parcelOf(0, 0, [way(1, 0, [0, 0, 2000, 0], { kind: "service" }), way(2, 0, [0, 3000, 10000, 3000]), way(3, 0, [0, 9000, 10000, 9000], { kind: "primary" })]);
  expect(startOf([p], 10, 1)).toMatchObject({ east: 10, north: 30 }); expect(startOf([p], 10, 85)).toMatchObject({ east: 10, north: 90 });
  const far = parcelOf(0, 0, [way(1, 0, [0, 0, 2000, 0], { kind: "service" }), way(2, 0, [0, 8000, 10000, 8000])]); expect(startOf([far], 10, 1)).toMatchObject({ east: 10, north: 80 });
  expect(startOf([parcelOf(0, 0, [way(1, 0, [0, 0, 2000, 0], { kind: "service" })])], 10, 1)).toMatchObject({ east: 10, north: 0 }); expect(startOf([parcelOf(0, 0, [])], 10, 1)).toBeUndefined();
});
test("a car that begins just before the end of a street looks the other way, one before a street that goes on or on a one-way street does not", () => {
  const end = [way(1, 0, [0, 3000, 10000, 3000])], goes = [...end, way(2, 0, [10000, 3000, 20000, 3000])], one = [way(1, 0, [0, 3000, 10000, 3000], { oneway: 1 })], faces = (ways: Way[], east: number, yaw: number) => { const p = [parcelOf(0, 0, ways)]; return Math.cos(facing(p, startOf(p, east, 30)!, yaw)); };
  expect([faces(end, 95, 0), faces(end, 95, Math.PI), faces(end, 50, 0), faces(end, 5, Math.PI), faces(goes, 95, 0), faces(one, 95, 0)].map(Math.round)).toEqual([-1, -1, 1, 1, 1, 1]);
});
test("a road that only ends, and ends at the gate of a special place, is quiet on the way there; not one that goes on past it, nor a dead end elsewhere", () => {
  const [e, n] = national(10.65, 59.42), i = Math.floor(e / 1000), j = Math.floor(n / 1000), near = [[10.65, 59.42], [10.654, 59.42], [10.654, 59.422], [10.65, 59.422]] as const, place = atPlace({ it: { name: "It", outline: near, reach: 1000, clears: [], houses: [], sets: { base: "it.json" } } } as unknown as Register)!;
  const line = (...p: number[]) => p.map((v, k) => Math.round((v + (k % 2 ? n : e)) * 100)), roads = [way(1, 0, line(-200, 50, -20, 50), { street: ENDS_B }), way(2, 0, line(-20, 60, -200, 60), { street: ENDS_A }), way(3, 0, line(-200, 70, -20, 70)), way(4, 0, line(-200, 80, -60, 80), { street: ENDS_B })];
  expect(parcelOf(i, j, roads, place).roads.map((r) => r.quiet)).toEqual([[true, false], [false, true], [false, false], [false, false]]); expect(place(e + 100, n + 100)).toBe(true); expect(place(e - 31, n + 100)).toBe(false); expect(atPlace({})).toBeUndefined();
});
test("only roads the engine drives go into a square's parcel, so a car never starts from a footway", () => {
  const p = parcelOf(0, 0, [way(1, 0, [0, 500, 10000, 500], { kind: "footway" }), way(2, 0, [0, 3000, 10000, 3000])]); expect(p.roads.map((r) => r.id[0])).toEqual([2]);
  expect(startOf([p], 10, 1)).toMatchObject({ east: 10, north: 30 });
});
test("a road that ends squares away: the engine starts on it once the square of its end is read, and not before", () => {
  const long = way(1, 0, [50000, 50000, 350000, 50000]), here = parcelOf(0, 0, [long]), there = parcelOf(3, 0, [long, way(2, 0, [350000, 50000, 360000, 50000])]), nodes = (...p: Parcel[]) => new Set(p.flatMap((q) => q.nodes));
  expect(endsOf(here, 0, 0)).toEqual([[3, 0]]); expect(startOf([here], 600, 510, nodes(here))).toBeUndefined(); expect(startOf([here], 600, 510, nodes(here, there))).toMatchObject({ east: 600, north: 500 });
  const starts = (...p: Parcel[]) => { const R = network(); for (const q of p) addRoads(R, q); street.begin({ roads: R, seed: "test", cars: 0, things: [{ id: "me", at: { east: 600, north: 500, yaw: 0 }, length: 5 }] }); };
  expect(() => starts(here)).toThrow("no open road"); expect(() => starts(here, there)).not.toThrow();
});
test("which way a standing car faces along its road is read from the road's line, however the line was drawn", () => {
  const east = [0, 0, 10000, 0, 10000, 10000], west = [10000, 10000, 10000, 0, 0, 0]; expect([noseAlong(east, 50, 0), noseAlong(east, 50, Math.PI), noseAlong(west, 150, 0), noseAlong(west, 150, Math.PI)]).toEqual([1, -1, -1, 1]);
  expect([noseAlong(east, 150, Math.PI / 2), noseAlong(west, 50, Math.PI / 2)]).toEqual([1, -1]);   // round the bend: north
});
test("a square's roads in parts give the engine the network the whole square gives it", () => {
  // two squares of a street grid, 100 m apart, with roads across their common edge and one that only passes through
  const ways: Way[] = []; let id = 1; for (let a = 1; a < 20; a++) for (let b = 1; b < 10; b++) { const x = a * 10000, y = b * 10000; if (a < 19) ways.push(way(id++, 0, [x, y, x + 10000, y])); if (b < 9) ways.push(way(id++, 0, [x, y, x, y + 10000])); }
  const squares = [0, 1].map((i) => parcelOf(i, 0, ways.filter((w) => [0, 2].some((k) => Math.floor(w.line[k]! / 100000) === i)))), whole = network(), parts = network(); for (const p of squares) addRoads(whole, p);
  for (const p of squares) { const some = partsOf(p, 5); expect(some.length).toBeGreaterThan(10); expect(some.flatMap((q) => [...q.nodes])).toEqual([...p.nodes]); expect(some.flatMap((q) => q.roads.map((r) => r.id[0]!)).sort((a, b) => a - b)).toEqual(p.roads.map((r) => r.id[0]!)); for (const q of some) addRoads(parts, q); }
  const of = (R: typeof whole) => [new Set(R.byKey.keys()), R.complete, R.known, R.edges.length, R.nodes.length]; expect(of(parts)).toEqual(of(whole)); expect(whole.complete.size).toBe(19 * 9);
  // the same from where a drive starts outwards, both squares' parts among each other: the start's own road first, whole, and a car begins on the first parts alone
  const s = startOf(squares, 980, 405, whole.complete)!, near = nearFirst(squares, s), some = network(), all = network(); for (const { part } of near) addRoads(all, part); expect(of(all)).toEqual(of(whole)); expect(near.map((p) => p.off)).toEqual(near.map((p) => p.off).sort((a, b) => a - b));
  for (const { off, part } of near) if (off <= 100) addRoads(some, part); expect(some.complete.has(s.on.a) && some.complete.has(s.on.b)).toBe(true); expect(some.complete.size).toBeLessThan(whole.complete.size / 2);
  const E = street.begin({ roads: some, seed: "test", cars: 0, things: [{ id: "me", at: { east: s.east, north: s.north, yaw: 0 }, length: 5 }] }), at = E.step([], []).rows[0]![1]; for (const { off, part } of near) if (off > 100) E.fill(part); for (let k = 0; k < 300; k++) E.step(k ? [] : [{ thing: "me", word: "speed", with: { kmh: "road" } }], []); const then = E.step([], []).rows[0]![1]; expect(Math.hypot(at.east - s.east, at.north - s.north)).toBeLessThan(10); expect(Math.hypot(then.east - at.east, then.north - at.north)).toBeGreaterThan(50);
});
test("a vehicle stands on its four wheels: level, nose up, leaning, and with one wheel out it misses each by the same", () => {
  expect(seated({ rl: 5, rr: 5, fl: 5, fr: 5 }, 4, 1)).toEqual({ low: 5, pitch: 0, roll: 0 });
  const up = seated({ rl: 5, rr: 5, fl: 5.4, fr: 5.4 }, 4, 1); expect(up.low).toBe(5); expect(up.pitch).toBeCloseTo(Math.atan(.1), 9); expect(up.roll).toBe(0);
  const right = seated({ rl: 5.2, rr: 5, fl: 5.2, fr: 5 }, 4, 1); expect(right.low).toBeCloseTo(5.1, 9); expect(right.roll).toBeCloseTo(Math.atan(.1), 9); expect(right.pitch).toBe(0);   // the left side higher: it leans to the right
  const w = { rl: 5, rr: 5, fl: 5.08, fr: 5 }, s = seated(w, 4, 1), at = (o: number, left: number) => s.low + Math.tan(s.pitch) * o + Math.tan(s.roll) * left; for (const [h, o, l] of [[w.rl, 0, 1], [w.rr, 0, -1], [w.fl, 4, 1], [w.fr, 4, -1]] as const) expect(Math.abs(at(o, l) - h)).toBeCloseTo(.02, 9);
});
test("the picture from the seat leans with the cab: fully looking ahead, not at all looking out to the side", () => {
  const a = .1, top: [number, number, number] = [0, Math.cos(a), Math.sin(a)]; expect(leanOf([0, 0, 0], [30, 0, 0], top)).toBeCloseTo(a, 9); expect(leanOf([0, 0, 0], [-30, 0, 0], top)).toBeCloseTo(-a, 9); expect(leanOf([0, 0, 0], [0, -30 * Math.sin(a), 30 * Math.cos(a)], top)).toBeCloseTo(0, 9);
});
test("nothing of the car is asked for before a go by car: then the vehicle, once, and from then on the roads of every square that comes", async () => {
  const asked: string[] = [], was = globalThis.fetch; globalThis.fetch = (async (u: RequestInfo | URL) => { asked.push(String(u)); return u === "/api/catalog" ? Response.json({ releases: [] }) : new Response(null, { status: 404 }); }) as typeof fetch;
  try {
    const d = new Drive(), country: { onSquare?: (i: number, j: number, ways: readonly Way[]) => void; state: { squares: string[] } } = { state: { squares: [] } }, world = { files: { facts: "facts" }, country } as never;
    expect(asked).toEqual([]); expect(country.onSquare).toBeUndefined();   // a Drive made with the page: no request, no hook
    d.going(); d.going(); expect(asked).toEqual(["/api/catalog"]);
    d.see(world); const hook = country.onSquare; expect(hook).toBeDefined(); d.see(world); expect(country.onSquare).toBe(hook!);
    hook!(3, 7, [way(9, 0, [350000, 750000, 450000, 750000])]); for (let k = 0; k < 200 && asked.length < 2; k++) await Bun.sleep(5); expect(asked.slice(1)).toEqual(["facts/20_0.facts"]);   // its road ends in 4/7: that square's roads are read
    await expect(d.begin(world, { east: 3500, north: 7500, turn: 0 })).rejects.toThrow("The library offers no vehicle for the road.");
  } finally { globalThis.fetch = was; }
});
test("a drive begins on a road of the squares that stand now, not on a street of a place looked at before", async () => {
  const was = globalThis.fetch; globalThis.fetch = (async () => new Response(null, { status: 404 })) as unknown as typeof fetch;
  try {
    const car = { length: 5, mid: 1.5, wheelbase: 3, half: 1 }, d = new Drive(undefined, { car: async () => car as never, near: 5000 });
    const country: { onSquare?: (i: number, j: number, ways: readonly Way[]) => void; [k: string]: unknown } = { state: { squares: ["3/7"] }, ways: new Map(), into: (e: number, n: number) => [e, -n], height: () => 0, stand: () => 0 }, world = { files: { facts: "facts" }, country, scene: { add() {} } } as never;
    d.going(); d.see(world); country.onSquare!(3, 7, [way(1, 0, [350000, 750000, 390000, 750000])]);
    // the next place, 3 km on: a yard with a service road and no street
    country.state = { squares: ["6/7"] }; country.onSquare!(6, 7, [way(2, 0, [650000, 750000, 690000, 750000], { kind: "service" })]);
    await d.begin(world, { east: 6600, north: 7510, turn: 0 }); expect(d.at.east).toBeGreaterThan(6500); expect(d.at.north).toBeCloseTo(7500, -1);
  } finally { globalThis.fetch = was; }
});
test("nobody touching it, a car stays where its first picture showed it, to the millimetre; with W alone it leaves the road's edge only as it drives, and let go it never moves sideways on the spot", async () => {
  const was = globalThis.fetch; globalThis.fetch = (async () => new Response(null, { status: 404 })) as unknown as typeof fetch;
  try {
    const car = { length: 5, mid: 1.5, wheelbase: 3, half: 1, eye: [1, 0, 1.2], at: (p: number[]) => p, put() {}, move() {} }, d = new Drive(undefined, { car: async () => car as never, near: 5000 });
    const country: { onSquare?: (i: number, j: number, ways: readonly Way[]) => void; [k: string]: unknown } = { state: { squares: ["3/7"] }, ways: new Map(), into: (e: number, n: number) => [e, -n], height: () => 0, stand: () => 0, inTube: () => false }, world = { files: { facts: "facts" }, country, scene: { add() {} }, pieces: { unseen: false }, camera: { position: { x: 0, y: 0, z: 0 } } } as never;
    d.going(); d.see(world); country.onSquare!(3, 7, [way(1, 0, [350000, 750000, 390000, 750000])]); await d.begin(world, { east: 3600, north: 7500, turn: Math.PI / 2 });
    const none = { at: {}, look: [0, 0] as [number, number] }, first = { ...d.at }; d.step(world, 0, none);
    for (let k = 0; k < 300; k++) { d.step(world, 1 / 60, none); expect(d.at).toEqual(first); }   // five seconds of pictures
    // W alone, no steering: east along the road; never more than 0.3 m sideways for a metre ahead, and no more than the edge is from the lane
    let { east, north } = d.at, most = 0; for (let k = 0; k < 360; k++) { d.step(world, 1 / 60, { ...none, at: { go: 1 } }); const on = d.at.east - east, aside = Math.abs(d.at.north - north); if (aside > 1e-9) most = Math.max(most, aside / Math.max(on, 1e-12)); east = d.at.east; north = d.at.north; }
    expect(d.at.east - first.east).toBeGreaterThan(10); expect(d.at.north - first.north).toBeGreaterThan(1); expect(d.at.north - first.north).toBeLessThan(1.7); expect(most).toBeLessThanOrEqual(0.3 + 1e-9);
    // let go: it rolls to a stand, pulling over as it rolls; then W again, Space, and let go again: whatever moves it sideways moves it ahead
    let spot = 0; for (const [at, secs] of [[{}, 6], [{ go: 1 }, 3], [{ stop: 1 }, 4], [{}, 3]] as const) for (let k = 0; k < secs * 60; k++) { d.step(world, 1 / 60, { ...none, at }); const on = d.at.east - east, aside = Math.abs(d.at.north - north); if (aside > 1e-9) { most = Math.max(most, aside / Math.max(on, 1e-12)); if (on < 1e-9) spot += aside; } east = d.at.east; north = d.at.north; }
    expect(spot).toBe(0); expect(most).toBeLessThanOrEqual(0.3 + 1e-9);
  } finally { globalThis.fetch = was; }
});
