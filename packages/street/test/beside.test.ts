// What stands beside the roads, roads that only end, and whoever comes the wrong way.
import { expect, test } from "bun:test";
import { lanesOf, onPiece, roadsOf, traffic, zonesOf, type RoadLine, type Roads, type Traffic } from "../src/index.ts";

/** How far a place is from the nearest of these parked cars (1.8 m by 4.2 m, standing along the road). */
const parked = (cars: [number, number][]) => (x: number, y: number) => Math.min(99, ...cars.map(([cx, cy]) => Math.hypot(Math.max(0, Math.abs(x - cx) - 2.1), Math.max(0, Math.abs(y - cy) - 0.9))));
const row = (from: number, to: number, y: number) => Array.from({ length: Math.floor((to - from) / 5) + 1 }, (_, i): [number, number] => [from + i * 5, y]);
const edge = (R: Roads, east: boolean, x = 0) => R.edges.find((e) => (e.line.at(-1)![0] > e.line[0]![0]) === east && Math.min(e.line[0]![0], e.line.at(-1)![0]) <= x && Math.max(e.line[0]![0], e.line.at(-1)![0]) >= x)!;
const run = (T: Traffic, secs: number) => { const still = new Map<string, number>(); let worst = 0; for (let i = 0; i < secs * 10; i++) { T.step(); for (const c of T.cars) { const s = c.v < 0.05 && c.arrived === undefined ? (still.get(c.id) ?? 0) + 0.1 : 0; still.set(c.id, s); worst = Math.max(worst, s); } } return worst; };
/** A ring of four streets, 200 m by 200 m, so that nobody need turn round; with a junction in the middle of the first if something joins there. */
const block = (joined = false, kind = "residential"): RoadLine[] => [...(joined ? [{ line: [[-100, 0], [0, 0]], kind }, { line: [[0, 0], [100, 0]], kind }] : [{ line: [[-100, 0], [100, 0]], kind }]), { line: [[100, 0], [100, -200]], kind }, { line: [[100, -200], [-100, -200]], kind }, { line: [[-100, -200], [-100, 0]], kind }];

test("a lane goes round what stands beside the road, as far as it must, and eases there and back; nothing beside the road changes nothing", () => {
  const near = parked(row(-20, 20, -1.65)), R = roadsOf(block(), [], near), L = lanesOf(R), east = L.pieces[L.laneOf[edge(R, true).id]!]!; let close = 99, low = 99, step = 0, before: number | undefined;
  for (let m = 0; m <= east.len; m += 0.5) { const q = onPiece(east, m); close = Math.min(close, near(q.x, q.y)); low = Math.min(low, -q.y); if (before !== undefined) step = Math.max(step, Math.abs(q.y - before)); before = q.y; }
  expect(close).toBeGreaterThan(1.05); expect(low).toBeLessThan(0); expect(low).toBeGreaterThan(-1); expect(step).toBeLessThan(0.25);
  expect(edge(R, false).aside).toBeUndefined(); expect(roadsOf(block()).edges.some((e) => e.aside)).toBe(false); expect(JSON.parse(JSON.stringify(R.edges))).toEqual(JSON.parse(JSON.stringify(roadsOf(block(), [], near).edges)));
});

test("where that leaves one car's width, cars from both sides take turns: nobody touches, nobody waits for a minute; also in a street that ends", () => {
  const near = parked(row(-40, 20, -1.65)), R = roadsOf(block(), [], near), L = lanesOf(R), a = L.laneOf[edge(R, true).id]!, b = L.laneOf[edge(R, false).id]!;
  expect(zonesOf(R, L).zones.filter((z) => [a, b].includes(z.side[0].piece) && [a, b].includes(z.side[1].piece)).length).toBeGreaterThan(0);
  const T = traffic({ roads: R, seed: "both", cars: 12 }); let met = 0; for (let k = 0; k < 10; k++) { expect(run(T, 60)).toBeLessThan(60); met = T.stats.gave; } expect(met).toBeGreaterThan(0); expect(T.stats.touches).toBe(0);
  // a street that ends: one drives in while the other comes out
  const E = traffic({ roads: roadsOf([...block(true), { line: [[0, 0], [0, 120]], kind: "residential" }], [], (x, y) => parked(row(-90, -30, 1.65).map(([p, q]): [number, number] => [p, q]))(y, x)), seed: "x", cars: 0 }); let touched = 99;
  for (const [id, at, to] of [["in", [-60, -1.4], [1.4, -100]], ["out", [-1.4, -100], [-60, 1.4]]] as const) { expect(typeof E.unit(id, at)).toBe("object"); expect(E.send(id, to)).toBeUndefined(); }
  for (let i = 0; i < 1200; i++) { E.step(); const [p, q] = E.cars; touched = Math.min(touched, Math.hypot(p!.x - q!.x, p!.y - q!.y)); }
  expect(E.cars.map((c) => c.arrived !== undefined)).toEqual([true, true]); expect(touched).toBeGreaterThan(2); expect(E.stats.touches).toBe(0);
});

test("a road that only ends is known as such; a main road that stops where nothing else is leads on; a place of roads that only end keeps them", () => {
  const ends = (lines: RoadLine[]) => { const R = roadsOf(lines); return (x: number, y: number) => R.edges.filter((e) => Math.abs((e.line[0]![0] + e.line.at(-1)![0]) / 2 - x) < 1 && Math.abs((e.line[0]![1] + e.line.at(-1)![1]) / 2 - y) < 1).map((e) => e.ends); };
  const town = ends([...block(true), { line: [[0, 0], [0, 60]], kind: "residential" }, { line: [[0, 60], [0, 120]], kind: "residential" }, { line: [[100, 0], [200, 0]], kind: "primary" }, { line: [[-100, 0], [-160, 0]], kind: "primary" }, { line: [[-160, 0], [-100, -200]], kind: "primary", oneway: -1 }]);
  expect(town(0, -30).sort()).toEqual([false, true]); expect(town(0, -90).sort()).toEqual([false, true]); expect(town(150, 0)).toEqual([false, false]); expect(town(50, 0)).toEqual([false, false]);
  // two ends of a one-way pair joined by a short two-way link: driven into the link, the only way on is back
  expect(town(-130, 0).sort()).toEqual([false, true]);
  expect(ends([{ line: [[-300, 0], [0, 0]], kind: "residential" }, { line: [[0, 0], [300, 0]], kind: "residential" }])(150, 0)).toEqual([false, false]);
});

test("a car turns evenly through a bend: the heading between two points of a lane lies between theirs", () => {
  const R = roadsOf(block()), L = lanesOf(R), bend = L.pieces.find((p) => p.kind === "turn" && Math.abs(p.bend) > 1.2 && Math.abs(p.bend) < 2)!, d: number[] = []; let h = onPiece(bend, 0).h;
  for (let m = 0.1; m <= bend.len; m += 0.1) { const k = onPiece(bend, m).h; d.push(Math.abs(Math.atan2(Math.sin(k - h), Math.cos(k - h)))); h = k; }
  expect(Math.max(...d)).toBeLessThan(4 * d.reduce((a, b) => a + b, 0) / d.length);
});

test("somebody who comes against the traffic on a one-way street is seen, and cars stop before them", () => {
  const R = roadsOf(block().map((r) => ({ ...r, oneway: 1 }))), T = traffic({ roads: R, seed: "o", cars: 0 }); T.unit("u", [-80, 0]); T.send("u", [90, 0]); let near = 99;
  for (let i = 0; i < 400; i++) { const x = Math.max(30, 60 - i * 0.3); T.others([{ x, y: 0, h: Math.PI, half: 2.2, v: x > 30 ? 3 : 0 }]); T.step(); near = Math.min(near, Math.abs(T.cars[0]!.x - x)); }
  expect(near).toBeGreaterThan(5); expect(T.cars[0]!.v).toBe(0); T.others([]); for (let i = 0; i < 400; i++) T.step(); expect(T.cars[0]!.x).toBeGreaterThan(80);
});
