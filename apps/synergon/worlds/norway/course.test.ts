import { expect, test } from "bun:test"; import { lonLat, mercator } from "../../packages/ground/frame.ts"; import { BED, Course, courseIn, HEAD, RAIL, ROOM, UNDER } from "./course.ts"; import { deckAt, deepOf } from "./street.ts"; import { HALO, nothing, SIDE, type Facts, type RoadFact } from "./facts.ts"; import { S } from "./region.ts";

const I = 250, J = 6550, place = (e: number, n: number, h: number) => [...lonLat(...mercator(e, n)), h];
/** A track in a wide bend over the line between two squares, a place every 5 m, rising by 1 in 100. */
const long = 800, count = 161, R = 900, at = Array.from({ length: count }, (_, k) => { const s = k * 5, a = s / R; return place(I * SIDE + 600 + R * Math.sin(a), J * SIDE + 500 + R * (1 - Math.cos(a)), 40 + s / 100); }).flat();
const word = { type: "line", tracks: { one: { long, at } }, spans: [["one", 300, 320, "bridge"]], masts: [{ id: "a", track: "one", m: 200, faces: 1, boards: [["green", "red", "green"]] }], gates: [{ id: "g", track: "one", m: 100, shutsS: 25 }] }, course = new Course(courseIn(word)!);
const cm = (e: number, n: number, i: number, j: number) => [Math.round((e - i * SIDE) * 100), Math.round((n - j * SIDE) * 100)] as const;
const road = (i: number, line: number[], more: Partial<RoadFact> = {}): RoadFact => ({ id: i, kind: "residential", from: 0, long: 10_000, surface: "", service: "", width: 0, lanes: 0, speed: 0, oneway: 0, layer: 0, bridge: false, tunnel: false, closed: false, lit: false, round: false, line, ...more }) as unknown as RoadFact;

test("a message that is not a line is none, and one that names a track there is not is refused whole", () => {
  expect(courseIn(word)).toBeDefined(); for (const bad of [null, {}, { ...word, type: "set" }, { ...word, tracks: {} }, { ...word, tracks: { one: { long, at: at.slice(1) } } }, { ...word, tracks: { one: { long, at: [...at.slice(0, 5), NaN] } } }, { ...word, spans: [["two", 0, 1, "bridge"]] }, { ...word, masts: [{ ...word.masts[0], track: "two" }] }, { ...word, masts: [{ ...word.masts[0], boards: [["blue"]] }] }]) expect(courseIn(bad)).toBeUndefined();
});
test("whoever runs along it goes evenly, and its way turns without a corner", () => {
  let was = course.spot("one", 0); for (let m = .5; m <= long; m += .5) { const s = course.spot("one", m); expect(Math.hypot(s.e - was.e, s.n - was.n)).toBeCloseTo(.5, 2); expect(s.h - was.h).toBeCloseTo(.005, 3); expect(Math.acos(Math.min(1, s.de * was.de + s.dn * was.dn))).toBeLessThan(.002); was = s; }
});
test("two squares lay the same ground under it, in the places they share", () => {
  const lay = (i: number) => { const own = new Uint8Array(S * S), high = new Float32Array(S * S).fill(30); course.lay(nothing(i, J), own, high); return { own, high }; }, a = lay(I), b = lay(I + 1); let shared = 0;
  for (let y = 0; y < S; y++) for (let x = SIDE; x < S; x++) { const c = y * S + x, d = y * S + x - SIDE; expect([a.own[c], a.high[c]]).toEqual([b.own[d], b.high[d]]); if (a.own[c]) shared++; } expect(shared).toBeGreaterThan(500);
  // under the track the ground is level across and lies just under the sleepers; under the bridge it is left alone
  const s = course.spot("one", 150), c = (e: number, n: number) => Math.floor((J + 1) * SIDE + HALO - n) * S + Math.floor(e - I * SIDE + HALO); for (const o of [-2, 0, 2]) expect(a.high[c(s.e + s.dn * o, s.n - s.de * o)]!).toBeCloseTo(s.h - UNDER, 1); const w = course.spot("one", 310); expect(a.own[c(w.e, w.n)]).toBe(0);
  const away = a.own[c(s.e + s.dn * (BED + 1.5), s.n - s.de * (BED + 1.5))]; expect(away).toBe(0);
});
test("a road that crosses comes up to the track over some metres, and one that runs beside stays where it was", () => {
  const s = course.spot("one", 100), [x0, y0] = cm(s.e + s.dn * 60, s.n - s.de * 60, I, J), [x1, y1] = cm(s.e - s.dn * 60, s.n + s.de * 60, I, J), [p0, q0] = cm(s.e - s.de * 90 + s.dn * 9, s.n - s.dn * 90 - s.de * 9, I, J), [p1, q1] = cm(s.e - s.de * 30 + s.dn * 9, s.n - s.dn * 30 - s.de * 9, I, J);
  const f: Facts = { ...nothing(I, J), roads: [road(1, [x0, y0, x1, y1]), road(2, [p0, q0, p1, q1])] }, own = new Uint8Array(S * S).fill(1), high = new Float32Array(S * S).fill(40); course.lay(f, own, high); const cell = (o: number, on = 0) => high[Math.floor((J + 1) * SIDE + HALO - (s.n - s.de * o + s.dn * on)) * S + Math.floor(s.e + s.dn * o + s.de * on - I * SIDE + HALO)]!;
  expect(cell(4)).toBeGreaterThan(40.7); expect(cell(9)).toBeGreaterThan(40.05); expect(cell(9)).toBeLessThan(cell(4)); expect(cell(17)).toBe(40); expect(cell(9, -60)).toBe(40); for (let o = 3; o < 16; o++) expect(Math.abs(cell(o) - cell(o + 1))).toBeLessThan(.25);
});
test("the map's own rail is left out where the told one lies, and goes on where that ends", () => {
  const pts = [0, 100, 200].map((m) => course.spot("one", m)), on = pts.flatMap((s) => [...cm(s.e + .4, s.n, I, J)]), away = cm(pts[0]!.e - 200, pts[0]!.n + 5, I, J), f: Facts = { ...nothing(I, J), roads: [road(1, [...away, ...on], { kind: "rail" }), road(2, [0, 0, 5000, 0], { kind: "rail" }), road(3, on)] }, out = course.without(f);
  const left = out.roads.filter((r) => r.id === 1); expect(left).toHaveLength(1); expect([left[0]!.line[0], left[0]!.line[1]]).toEqual([...away]); const last = left[0]!.line.length - 2; expect(left[0]!.line[last]! / 100).toBeWithin(pts[0]!.e - I * SIDE - 25, pts[0]!.e - I * SIDE + 1); expect(out.roads.filter((r) => r.id !== 1)).toEqual(f.roads.slice(1));
});
/** A place beside the track: metres along it, and to its right. */
const beside = (m: number, o: number) => { const s = course.spot("one", m); return [s.e + s.dn * o, s.n - s.de * o] as const; };
test("a floor beside the track has its edge along the track, its top at one height over it, and level ground close under it", () => {
  const along = Array.from({ length: 16 }, (_, k) => 100 + k * 10), corners = [...along.map((m) => beside(m, m % 20 ? 2.4 : 2.1)), ...along.toReversed().map((m) => beside(m, 8))], told = (at: number[]) => courseIn({ ...word, floors: [{ id: "f", up: .76, aside: 1.7, at }] }); expect(told([1, 2, 3])).toBeUndefined();
  const c = new Course(told(corners.flatMap(([e, n]) => [...lonLat(...mercator(e, n))]))!), f = c.floors[0]!; expect(c.floors).toHaveLength(1); let edges = 0;
  f.ring.forEach(([e, n, h], k) => { const q = course.near(e, n, 40)!; expect(h).toBeCloseTo(q.h + RAIL + .76, 2); if (f.edge[k]) { edges++; expect(q.off).toBeCloseTo(1.7, 1); } else expect(q.off).toBeGreaterThan(3.6); }); expect(edges).toBeGreaterThan(25);
  const own = new Uint8Array(S * S), high = new Float32Array(S * S).fill(30); c.lay(nothing(I, J), own, high); const [e, n] = beside(170, 5.2), at = Math.floor((J + 1) * SIDE + HALO - n) * S + Math.floor(e - I * SIDE + HALO); expect(own[at]).toBe(1); expect(high[at]!).toBeWithin(course.spot("one", 170).h + .6, course.spot("one", 170).h + .93);
  expect(c.bare(...beside(170, 8.8))).toBe(true); expect(c.bare(...beside(170, 11))).toBe(false); expect(c.bare(...beside(400, 8.8))).toBe(false);
});
test("a house drawn over the track is cut off beside it, one with little left is gone, and one that stands clear is as it was", () => {
  const house = (m: number, from: number, to: number, long = 14) => ([[m, from], [m + long, from], [m + long, to], [m, to]] as const).map(([a, o]) => [...beside(a, o)] as [number, number]), far = house(150, 4, 12); expect(course.clear(far)).toBe(far); expect(course.clear(house(150, -1, 3.2))).toBeUndefined();
  for (const [from, to, side] of [[-1.4, 11, 1], [-16, 5, -1], [1, 9, 1]] as const) { const left = course.clear(house(150, from, to))!; expect(left.length).toBeGreaterThan(3); for (const [e, n] of left) { const q = course.near(e, n, 40)!, s = course.spot("one", q.m); expect(q.off).toBeGreaterThan(ROOM - .1); expect(Math.sign((e - s.e) * s.dn - (n - s.n) * s.de)).toBe(side); } }
  const ring = house(150, -1.4, 11).flatMap(([e, n]) => [...cm(e, n, I, J)]), f = { ...nothing(I, J), houses: [{ kind: "yes", register: 0, age: 0, levels: 0, height: 0, roof: "", worship: false, ring }] } as Facts, out = course.without(f).houses; expect(out).toHaveLength(1); expect(out[0]!.ring).not.toEqual(ring);
});
test("a bridge over the track leaves room for a train: a long one rises between its ends, a short one stands higher, and one with room or beside the track is let be", () => {
  const line = (half: number, m = 150) => [beside(m, -half), beside(m, half)], h = course.spot("one", 150).h, room = (d: { y0: number; y1: number }, half: number) => { const more = course.over({ ...d, kind: "footway" }, line(half)); return { more, free: deckAt({ ...d, kind: "footway", ...more }, half, half * 2) - deepOf(half * 2) - h - RAIL }; };
  expect(room({ y0: h + 9, y1: h + 8 }, 20).more).toBeUndefined(); expect(course.over({ y0: h, y1: h, kind: "footway" }, [beside(140, 5), beside(160, 5)])).toBeUndefined(); expect(course.over({ y0: h, y1: h, kind: "footway" }, line(20, 310))).toBeUndefined();
  const short = room({ y0: h, y1: h + .5 }, 8), long = room({ y0: h + 3, y1: h + 3 }, 80); for (const r of [short, long]) expect(r.free).toBeWithin(HEAD - .05, HEAD + .1); expect(short.more!.y0).toBeGreaterThan(h + 4.5); expect(long.more).toMatchObject({ y0: h + 3, y1: h + 3 }); expect(long.more!.rise!.by).toBeGreaterThan(1.5);
});
test("gaps in the rails may be told, on a track there is, and are found by their track", () => {
  const told = courseIn({ ...word, gaps: [["one", 50], ["one", 60]] })!; expect(new Course(told).gaps("one")).toEqual([50, 60]); expect(new Course(told).gaps("none")).toEqual([]); expect(courseIn(word)?.gaps).toBeUndefined();
  for (const bad of [["two", 50], ["one", "50"], ["one"], "one"]) expect(courseIn({ ...word, gaps: [bad] })).toBeUndefined();
});
test("three-cornered boards may be told: their corner up or down, two figures and a small one at most, on a track there is", () => {
  const sign = { track: "one", m: 50, faces: 1, points: "down", says: "13", small: "5" }; expect(courseIn({ ...word, signs: [sign, { track: "one", m: 90, faces: -1, points: "down" }] })?.signs).toHaveLength(2); expect(courseIn(word)?.signs).toBeUndefined();
  for (const bad of [{ ...sign, track: "two" }, { ...sign, m: "50" }, { ...sign, faces: 0 }, { ...sign, points: "left" }, { ...sign, says: "135" }, { ...sign, says: "<b>" }, { ...sign, small: 5 }]) expect(courseIn({ ...word, signs: [bad] })).toBeUndefined();
});
// a line told a stretch at a time: the track "two" goes on straight from the end of "one"
const end = course.spot("one", long), on = Array.from({ length: 81 }, (_, k) => place(end.e + end.de * k * 5, end.n + end.dn * k * 5, 48 + k / 20)).flat();
const floorAt = (m: number) => [[0, 2.2], [40, 2.2], [40, 7], [0, 7]].flatMap(([a, o]) => { const s = { e: end.e + end.de * (m + a!), n: end.n + end.dn * (m + a!) }; return [...lonLat(...mercator(s.e + end.dn * o!, s.n - end.de * o!))]; });
const more = () => courseIn({ type: "line", tracks: { two: { long: 400, at: on } }, spans: [["two", 100, 150, "tunnel"]], masts: [{ id: "b", track: "two", m: 300, faces: 1, boards: [["green", "red", "green"]] }], gates: [{ id: "h", track: "two", m: 200, shutsS: 25 }], signs: [{ track: "two", m: 50, faces: 1, points: "down", says: "13" }], gaps: [["two", 0]], floors: [{ id: "f2", up: .76, aside: 1.7, at: floorAt(250) }] })!;
test("one more stretch of a line is taken: its tracks, and what stands on them, are there, and what was there stays as it was", () => {
  const c = new Course(courseIn(word)!), before = c.spot("one", 400), came = c.take(more());
  expect(came.tracks).toEqual(["two"]); expect(came.masts.map((m) => m.id)).toEqual(["b"]); expect(came.gates.map((g) => g.id)).toEqual(["h"]); expect(came.signs).toHaveLength(1); expect(came.floors.map((f) => f.id)).toEqual(["f2"]);
  expect(c.spot("one", 400)).toEqual(before); const s = c.spot("two", 200); expect(Math.hypot(s.e - end.e, s.n - end.n)).toBeCloseTo(200, 1); expect(c.near(s.e + 3, s.n, 10)?.track.id).toBe("two");
  expect(c.carried("two", 120)?.[3]).toBe("tunnel"); expect(c.carried("one", 310)?.[3]).toBe("bridge"); expect(c.gaps("two")).toEqual([0]); expect(c.floors.map((f) => f.id)).toEqual(["f2"]);
  expect(Object.keys(c.word.tracks)).toEqual(["one", "two"]); expect(c.word.masts.map((m) => m.id)).toEqual(["a", "b"]); expect(c.word.gates.map((g) => g.id)).toEqual(["g", "h"]);
  // told again, nothing comes twice
  const again = c.take(more()); expect(again).toEqual({ tracks: [], masts: [], gates: [], signs: [], floors: [] }); expect(c.word.masts).toHaveLength(2); expect(c.word.spans).toHaveLength(2); expect(c.floors).toHaveLength(1);
});
test("tracks that lie far behind are dropped with all that stands on them, and the rest of the line is as it was", () => {
  const c = new Course(courseIn(word)!); c.take(more()); const kept = c.spot("two", 200), old = c.spot("one", 400), went = c.drop(["one", "none"]);
  expect(went.tracks).toEqual(["one"]); expect(went.masts.map((m) => m.id)).toEqual(["a"]); expect(went.gates.map((g) => g.id)).toEqual(["g"]); expect(went.floors).toEqual([]);
  expect(c.tracks.has("one")).toBe(false); expect(c.near(old.e, old.n, 10)).toBeUndefined(); expect(c.spot("two", 200)).toEqual(kept); expect(c.near(kept.e, kept.n, 10)?.track.id).toBe("two");
  expect(Object.keys(c.word.tracks)).toEqual(["two"]); expect(c.word.masts.map((m) => m.id)).toEqual(["b"]); expect(c.word.gates.map((g) => g.id)).toEqual(["h"]); expect(c.word.spans).toEqual([["two", 100, 150, "tunnel"]]); expect(c.floors.map((f) => f.id)).toEqual(["f2"]);
  // a floor goes with the last track beside it, and a track that went may come again
  const last = c.drop(["two"]); expect(last.floors.map((f) => f.id)).toEqual(["f2"]); expect(c.floors).toEqual([]); expect(c.word.floors).toEqual([]); expect(c.tracks.size).toBe(0);
  expect(c.take(more()).tracks).toEqual(["two"]); expect(c.spot("two", 200)).toEqual(kept); expect(c.floors).toHaveLength(1);
});
