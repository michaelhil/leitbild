// Vehicles the engine only hears of (`Body.road`): another part of the world moves them, on its own line of the road; the traffic meets
// them as vehicles on their lane.
import { expect, test } from "bun:test";
import { roadsOf, traffic, type Body, type Traffic } from "../src/index.ts";

const line = () => roadsOf([{ line: [[-300, 0], [-100, 0]], kind: "residential" }, { line: [[-100, 0], [100, 0]], kind: "residential" }, { line: [[100, 0], [300, 0]], kind: "residential" }]);
const cross = () => roadsOf([{ line: [[-150, 0], [0, 0]], kind: "secondary" }, { line: [[0, 0], [150, 0]], kind: "secondary" }, { line: [[0, 150], [0, 0]], kind: "residential" }, { line: [[0, 0], [0, -150]], kind: "residential" }]);
const unit = (T: Traffic, id: string, x: number, y: number, h?: number) => { const c = T.unit(id, [x, y], { len: 4.5 }, h); if (typeof c === "string") throw new Error(c); return c; };

test("one told in the middle of the road is met on its own lane: whoever comes the other way drives on", () => {
  const T = traffic({ roads: line(), seed: "t", cars: 0 }), a = unit(T, "a", -200, -2, 0); T.send("a", [250, -2]); let slowest = Infinity;
  for (let k = 0; k < 400; k++) { T.others([{ x: 150 - k, y: 0, h: Math.PI, half: 3, v: 10, road: {} }]); T.step(); if (k > 60 && a.x < 150) slowest = Math.min(slowest, a.v); }
  expect(slowest).toBeGreaterThan(5); expect(a.x).toBeGreaterThan(100);
});

test("blue lights told of: whoever is ahead of them makes way, and drives on when they are past", () => {
  const T = traffic({ roads: line(), seed: "t", cars: 0 }), a = unit(T, "a", -200, -2, 0); T.send("a", [250, -2]); let made = 0;
  for (let k = 0; k < 600; k++) { const x = -290 + k * 1.5; T.others(x < 290 ? [{ x, y: 0, h: 0, half: 3, v: 15, road: { blue: true } }] : []); T.step(); if (a.making && a.v < 1 && a.lat > 1) made++; }
  expect(made).toBeGreaterThan(5); expect(a.x).toBeGreaterThan(100);
});

test("one that looks at nobody: whoever crosses its way lets it go first, and whoever it would run into pulls over", () => {
  // from the side road onto the main road, where it would have to wait
  const T = traffic({ roads: cross(), seed: "t", cars: 0 }), a = unit(T, "a", -140, -2, 0); T.send("a", [140, -2]); let near = Infinity;
  for (let k = 0; k < 160; k++) { const y = 80 - k, b: Body = { x: 0, y, h: -Math.PI / 2, half: 3, v: 10, road: { way: [[0, 0], [0, -150]] } }; T.others([b]); T.step(); near = Math.min(near, Math.hypot(a.x - b.x, a.y - b.y)); }
  expect(near).toBeGreaterThan(4.5);
  // behind one that stands in its lane, held up
  const L = traffic({ roads: line(), seed: "t", cars: 0 }), c = unit(L, "c", -50, -2, 0); L.send("c", [250, -2]); L.others([]); for (let k = 0; k < 40; k++) L.step(); let met = 99;
  for (let k = 0; k < 400; k++) { const x = -180 + k * 1.4; if (x > 290) break; L.others([{ x, y: 0, h: 0, half: 3, v: 14, road: {} }]); L.step(); if (Math.abs(x - c.x) < 5) met = Math.min(met, c.lat); }
  // (still at the edge until the whole of it is past)
  expect(met).toBeGreaterThan(1.2); expect(c.making).toBe(false);
});

test("one that stands at a call stands at the road's edge, and is driven past", () => {
  const T = traffic({ roads: line(), seed: "t", cars: 0 }), a = unit(T, "a", -200, -2, 0); T.send("a", [250, -2]);
  for (let k = 0; k < 600; k++) { T.others([{ x: 0, y: 0, h: 0, half: 3, v: 0, road: {} }]); T.step(); }
  expect(a.x).toBeGreaterThan(100);
});

test("a car that stands too long is taken away and counted, but not where somebody looks", () => {
  for (const looked of [false, true]) {
    const T = traffic({ roads: line(), seed: "t", cars: 0, perKm: 6, most: 4 }), rings = [{ x: 0, y: 0, r: 400, sight: 0 }], eyes = looked ? [{ x: 0, y: 0, r: 400 }] : []; T.wake(rings, eyes);
    // the road is blocked both ways, by what nobody can drive past
    for (let k = 0; k < 1500; k++) { T.others([{ x: 0, y: -2, h: 0, half: 3, v: 0 }, { x: 0, y: 2, h: 0, half: 3, v: 0 }]); T.step(); }
    if (looked) expect(T.cleared).toBe(0); else expect(T.cleared).toBeGreaterThan(0);
  }
});

test("where somebody looks nothing locks for good either: after three minutes the car that has stood longest is taken away, one at a time, but never the one somebody goes along with", () => {
  const T = traffic({ roads: line(), seed: "t", cars: 0, perKm: 12, most: 8 }), eye = { x: 0, y: 0, r: 400 }, gone: { t: number; still: number; most: number }[] = []; let rides: string | undefined;
  for (let k = 0; k < 2600; k++) {
    // somebody goes along with the first that stands, so that it is the one that has stood longest
    rides ??= T.cars.find((c) => c.still > 5)?.id; T.wake([{ x: 0, y: 0, r: 400, sight: 0 }], [{ ...eye, ...(rides ? { rides } : {}) }]);
    T.others([{ x: 0, y: -2, h: 0, half: 3, v: 0 }, { x: 0, y: 2, h: 0, half: 3, v: 0 }]);
    const had = T.cars.map((c) => ({ id: c.id, still: c.still })), n = T.lifted; T.step(); if (T.lifted === n) continue;
    const has = new Set(T.cars.map((c) => c.id)); expect(T.lifted).toBe(n + 1); gone.push({ t: k / 10, still: had.find((c) => !has.has(c.id))!.still, most: Math.max(...had.filter((c) => c.id !== rides).map((c) => c.still)) });
  }
  expect(gone.length).toBeGreaterThan(1); expect(T.cleared).toBe(0);
  gone.forEach((g, i) => { expect(g.still).toBeGreaterThan(180); expect(g.still).toBe(g.most); if (i) expect(g.t - gone[i - 1]!.t).toBeGreaterThan(9.5); });
  const ridden = T.cars.find((c) => c.id === rides)!; expect(ridden.still).toBeGreaterThan(Math.max(...gone.map((g) => g.still)));
});

test("one that comes along the main road is waited for at the side road, whichever way it goes on", () => {
  for (const way of [[[0, 0], [150, 0]], [[0, 0], [0, -150]]] as [number, number][][]) {
    const T = traffic({ roads: cross(), seed: "t", cars: 0 }), a = unit(T, "a", -2, 60, -Math.PI / 2); T.send("a", [-2, -140]); let near = Infinity;
    for (let k = 0; k < 300; k++) { const x = -110 + k, away = x > 0 && way[1]![0] === 0, b: Body = away ? { x: 0, y: -x, h: -Math.PI / 2, half: 3, v: 10, road: { way } } : { x, y: 0, h: 0, half: 3, v: 10, road: { way } }; T.others([b]); T.step(); if (!away) near = Math.min(near, Math.hypot(a.x - b.x, a.y - b.y)); }
    expect(near).toBeGreaterThan(5);
  }
});
