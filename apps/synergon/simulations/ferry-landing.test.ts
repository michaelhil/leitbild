// The ferry landing's data: one road network the street engine accepts whole, a way on to the ferry through every waiting lane and a way off, room for the
// ferry's load, bends a lorry can take, a barrier pair that fits the component, and nothing standing in a lane or on the footway.
import { expect, test } from "bun:test";
import { lanesOf, roadsOf, routerOf } from "@leitbild/street";
import facts from "../../../packages/components/src/common/ferry-quay-barrier/component.toml";
import { ALONG, APART, BARRIER, BAY, BEND, CROSSING, FENCES, FOOTWAYS, JOIN, LANES, LEVEL, MASTS, ROADS, ROOM, SHELTER, SIZED, STOP_LINE, STREET, TICKETS, UNITS, type XY } from "./ferry-landing.ts";

const R = roadsOf(STREET.lines, STREET.signs), L = lanesOf(R), W = routerOf(R, L);
/** The engine reads a line as x east, z south and then works in east and north: a point of the landing as it stands. */
const st = ([x, y]: XY): [number, number] => [x, y];
const fact = (name: string) => parseFloat(String((facts as { properties: Record<string, { value: unknown }> }).properties[name]!.value));
const road = (id: string) => ROADS.find((r) => r.id === id)!;
/** How far a point is from a line of points. */
const away = (p: XY, line: readonly XY[]) => Math.min(...line.slice(1).map((b, i) => { const a = line[i]!, dx = b[0] - a[0], dy = b[1] - a[1], t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1))); return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy); }));
/** The radius of the circle through three points; a straight line has none. */
const radius = (a: XY, b: XY, c: XY) => { const area = Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])) / 2; return area < 1e-9 ? Infinity : Math.hypot(b[0] - a[0], b[1] - a[1]) * Math.hypot(c[0] - b[0], c[1] - b[1]) * Math.hypot(a[0] - c[0], a[1] - c[1]) / (4 * area); };
const spot = (p: XY, within = 6) => { const s = W.near(st(p), within)[0]; if (!s) throw new Error(`no road near ${p}`); return { piece: s.piece, m: s.m }; };

test("the street engine takes every road: one network, nothing dropped", () => {
  expect(R.dropped).toBe(0);
  expect(new Set(ROADS.map((r) => r.id)).size).toBe(ROADS.length);
  for (const r of ROADS) expect(W.near(st(r.points[Math.floor(r.points.length / 2)]!), 3).length).toBeGreaterThan(0);
  // two roads share a point only where one of them ends: the engine joins roads wherever two points fall on one spot of a tenth of a metre
  const at = new Map<string, { id: string; end: boolean }[]>();
  for (const r of ROADS) r.points.forEach((p, i) => { const key = `${p[0].toFixed(1)},${p[1].toFixed(1)}`; at.set(key, [...(at.get(key) ?? []), { id: r.id, end: i === 0 || i === r.points.length - 1 }]); });
  for (const [, uses] of at) if (uses.length > 1) { expect(new Set(uses.map((x) => x.id)).size).toBe(uses.length); expect(uses.filter((x) => !x.end).length).toBeLessThanOrEqual(1); }
  expect([...at.values()].filter((uses) => uses.length > 1).length).toBe(6);
  for (const r of ROADS) for (let i = 1; i < r.points.length; i++) expect(Math.hypot(r.points[i]![0] - r.points[i - 1]![0], r.points[i]![1] - r.points[i - 1]![1])).toBeLessThanOrEqual(APART + 1e-6);
});
test("on to the ferry through every waiting lane, from the main road and from the side road", () => {
  const join: XY = [JOIN.x + 1, (JOIN.road[0] + JOIN.road[1]) / 2 + 2];
  for (const from of [spot([ALONG.end - 10, 2.6]), spot([ALONG.side, 100])]) for (const l of LANES) {
    const middle: XY = [(l.from + l.to) / 2, l.y], there = W.route({ from, to: st(middle) }), on = W.route({ from: spot(middle, 1.4), to: st(join) });
    expect(there).toBeDefined(); expect(on).toBeDefined();
    expect(there!.length).toBeGreaterThan(ALONG.side - middle[0]); expect(there!.length).toBeLessThan(ALONG.end + 150);
    expect(on!.length).toBeGreaterThan(middle[0] - join[0] - 6); expect(on!.length).toBeLessThan(middle[0] - join[0] + 15);
  }
});
test("off the ferry by both lanes to the main road and to the side road, without a turn", () => {
  for (const id of ["off-1", "off-2"]) for (const to of [[ALONG.end - 10, 2.6], [ALONG.side, 100]] as XY[]) {
    const lane = road(id).points, out = W.route({ from: spot(lane[Math.floor(lane.length / 2)]!, 1.5), to: st(to) });
    expect(out).toBeDefined(); expect(out!.turn).toBe(false);
  }
  const whole = W.route({ from: spot([JOIN.x + 2, -2]), to: st([ALONG.end - 10, 2.6]) });
  expect(whole).toBeDefined(); expect(whole!.length).toBeGreaterThan(ALONG.end - JOIN.x - 20); expect(whole!.length).toBeLessThan(ALONG.end - JOIN.x + 20);
});
test("room to wait: half as much again as the ferry carries, and the lorries' share", () => {
  expect(ROOM.wanted).toBeCloseTo(SIZED.units * SIZED.share * SIZED.each, 6);
  expect(ROOM.has).toBeGreaterThanOrEqual(ROOM.wanted);
  expect(LANES.filter((l) => l.for === "lorries").reduce((sum, l) => sum + l.to - l.from, 0)).toBeGreaterThanOrEqual(250);
  expect(LANES.map((l) => l.number).sort((a, b) => a - b)).toEqual(LANES.map((_, i) => i + 1));
  const outer = LANES.find((l) => l.number === 1)!; expect(Math.max(...LANES.map((l) => l.y))).toBe(outer.y);
  for (const [i, l] of LANES.entries()) if (i) expect(l.y - LANES[i - 1]!.y).toBeCloseTo((l.wide + LANES[i - 1]!.wide) / 2, 6);
  expect(LANES[0]!.y - LANES[0]!.wide / 2).toBeGreaterThan(JOIN.road[0] + 7);
  const off = ["off-1", "off-2"].map((id) => road(id).points.reduce((sum, p, i, all) => i ? sum + Math.hypot(p[0] - all[i - 1]![0], p[1] - all[i - 1]![1]) : 0, 0));
  for (const m of off) expect(m).toBeGreaterThan(230);
});
test("no bend on a lorry's way is tighter than a lorry turns", () => {
  const ways = ["approach", "passage-1", ...LANES.filter((l) => l.for === "lorries").map((l) => l.id), "quay-road", "off-1", "off-2", "off", "main-road"];
  for (const id of ways) { const p = road(id).points; for (let i = 1; i < p.length - 1; i++) expect(radius(p[i - 1]!, p[i]!, p[i + 1]!)).toBeGreaterThan(12.5); }
  expect(BEND).toBeGreaterThan(12.5);
});
test("the barrier pair closes the bridge and fits the component", () => {
  expect(fact("arm-reach")).toBe(BARRIER.reach); expect(fact("tip-gap")).toBe(BARRIER.gap);
  expect(fact("bridge-width")).toBeCloseTo(JOIN.walk[1] - JOIN.road[0], 6);
  const [a, b] = UNITS; expect(a!.y).toBeCloseTo(-b!.y, 6); expect(a!.x).toBe(BARRIER.x); expect(a!.yaw).toBe(-90); expect(b!.yaw).toBe(90); expect([a!.head, b!.head]).toEqual([0, 180]);
  const tips = UNITS.map((u) => u.y - Math.sign(u.y) * BARRIER.reach); expect(tips[0]! - tips[1]!).toBeCloseTo(BARRIER.gap, 6);
  // the boxes stand outside the roadway and the walkway: a box reaches 0.18 m from its shaft towards the arm
  expect(a!.y - 0.18).toBeGreaterThan(JOIN.walk[1]); expect(b!.y + 0.18).toBeLessThan(JOIN.road[0]);
  // the fences from the bridge end before a box, clear of its door and its cover, which begin 0.065 m behind the shaft, and of its fork: the shaft on which it swings ends 0.40 m from the unit's middle
  for (const f of FENCES) for (const u of UNITS) for (const [x, y] of f.points) if (Math.abs(y - u.y) < 1.2) expect(Math.abs(x - u.x)).toBeGreaterThan(0.45);
  for (const u of UNITS) expect(Math.abs(FENCES.find((f) => f.id === `${u.id}-fence-bridge`)!.points.at(-1)![1])).toBeLessThan(Math.abs(u.y) + 0.065);
  expect(BARRIER.x).toBeGreaterThan(JOIN.x); expect(STOP_LINE.x).toBeGreaterThan(BARRIER.x + 3);
  expect(STOP_LINE.y[0]).toBeGreaterThanOrEqual((JOIN.road[0] + JOIN.road[1]) / 2); expect(STOP_LINE.y[1]).toBe(JOIN.road[1]);
  expect(Math.min(...LANES.map((l) => l.from)) - BARRIER.x).toBeGreaterThan(30); expect(LEVEL).toBe(2.2);
});
test("the footway begins at the bridge's walkway, passes the barrier line inside an arm's reach, and nowhere lies in a road", () => {
  const [link, footway] = FOOTWAYS, walk = (JOIN.walk[0] + JOIN.walk[1]) / 2;
  expect(link!.points[0]).toEqual([JOIN.x, walk]); expect(link!.wide).toBeCloseTo(JOIN.walk[1] - JOIN.walk[0], 6);
  expect(link!.points.at(-1)![0]).toBeGreaterThan(BARRIER.x + 1); expect(Math.abs(walk)).toBeLessThan(Math.abs(UNITS[0]!.y));
  expect(footway!.points[0]![0]).toBe(link!.points.at(-1)![0]); expect(footway!.points[0]![1] - footway!.wide / 2).toBeCloseTo(JOIN.walk[0], 6);
  expect(footway!.wide).toBeGreaterThanOrEqual(2);
  for (const f of FOOTWAYS) for (let i = 1; i < f.points.length; i++) for (let t = 0; t <= 1; t += 0.05) {
    const a = f.points[i - 1]!, b = f.points[i]!, p: XY = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
    for (const r of ROADS) expect(away(p, r.points) + 1e-6).toBeGreaterThanOrEqual(r.wide / 2 + f.wide / 2);
    expect(p[1] + f.wide / 2 <= BAY.y[0] + 1e-6 || p[1] - f.wide / 2 >= BAY.y[1] || p[0] < BAY.x[0] || p[0] > BAY.x[1]).toBe(true);
  }
  // the one crossing: marked, short, between the arms and the stop line, from the footway's edge to the path that runs along the bay
  const path = FOOTWAYS[2]!, middle = (CROSSING.x[0] + CROSSING.x[1]) / 2;
  expect(CROSSING.y[1] - CROSSING.y[0]).toBeLessThanOrEqual(12); expect(CROSSING.y).toEqual(JOIN.road);
  expect(CROSSING.x[0]).toBeGreaterThan(BARRIER.x + 1); expect(CROSSING.x[1]).toBeLessThanOrEqual(STOP_LINE.x - 1);
  expect(path.points[0]![0]).toBeCloseTo(middle, 6); expect(path.points[0]![1] + path.wide / 2).toBeCloseTo(CROSSING.y[0], 6);
  expect(path.points.at(-1)).toEqual([BAY.x[1], BAY.y[0] - path.wide / 2]);
});
test("nothing stands in a lane, on the footway or in the bay", () => {
  for (const m of MASTS) {
    for (const r of ROADS) expect(away([m.x, m.y], r.points)).toBeGreaterThanOrEqual(r.wide / 2 + 0.5);
    for (const f of FOOTWAYS) expect(away([m.x, m.y], f.points)).toBeGreaterThanOrEqual(f.wide / 2 + 0.3);
    expect(m.high).toBeGreaterThanOrEqual(7); expect(m.high).toBeLessThanOrEqual(20);
  }
  const corners: XY[] = [[SHELTER.x[0], SHELTER.y[0]], [SHELTER.x[1], SHELTER.y[0]]];
  for (const p of corners) for (const f of FOOTWAYS) expect(away(p, f.points)).toBeGreaterThanOrEqual(f.wide / 2);
  expect(SHELTER.x[0] - JOIN.x).toBeLessThan(50);
  for (const f of FENCES) for (const p of f.points) { for (const r of ROADS) expect(away(p, r.points) + 1e-6).toBeGreaterThanOrEqual(r.wide / 2); expect(away(p, FOOTWAYS[0]!.points) + 1e-6).toBeGreaterThanOrEqual(FOOTWAYS[0]!.wide / 2); }
});
test("the ticket point: each passage has its own line through its middle, and the islands are wide enough to stand on", () => {
  for (const p of TICKETS.passages) { const line = road(p.id).points; for (const x of [TICKETS.x[0] + 4, TICKETS.x[1] - 4, (TICKETS.x[0] + TICKETS.x[1]) / 2]) expect(away([x, p.y], line)).toBeLessThan(0.05); expect(p.wide).toBe(road(p.id).wide); }
  for (const [i, island] of TICKETS.islands.entries()) { expect(island.y[1] - island.y[0]).toBeGreaterThanOrEqual(2.5); expect(island.y[0]).toBeCloseTo(TICKETS.passages[i]!.y + TICKETS.passages[i]!.wide / 2, 6); expect(island.y[1]).toBeCloseTo(TICKETS.passages[i + 1]!.y - TICKETS.passages[i + 1]!.wide / 2, 6); }
  expect(TICKETS.passages[0]!.wide).toBeGreaterThanOrEqual(4.5); expect(TICKETS.roof.clear).toBeGreaterThanOrEqual(4.5);
  expect(TICKETS.roof.y[0]).toBeGreaterThan(road("off").points[1]![1] + road("off").wide / 2);
  expect(TICKETS.x[0] - JOIN.x).toBeGreaterThan(255); expect(TICKETS.x[1] - JOIN.x).toBeLessThan(380);
});
