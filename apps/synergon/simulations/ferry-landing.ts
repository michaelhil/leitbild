// The land side of a Norwegian car-ferry landing: the barrier pair at the bridge, the quay road, the waiting lanes for lorries and cars, two lanes off the ferry, the
// ticket point, the road connector to the main road, the footway with a pick-up bay and a shelter, fences and lighting masts. Fictional, sized for a ferry of 200 car
// units by the road authority's handbook on the land areas of ferry landings. Data only: it knows no vehicle and no ferry, and nothing in it ever changes.
//
// Frame: the berth's. Metres; the origin on the bridge's centreline at its seaward nose; X towards land, Y to the left seen from the sea, Z up. The land's road
// surface begins at X = JOIN.x. Cars keep to the right: off the ferry on the -Y side, on to it on the +Y side. The walkway of the bridge is its +Y edge, so the
// footway and the shelter lie on +Y, outside the waiting lanes, and lead to the side road without crossing a road. The pick-up bay must lie beside the lanes off
// the ferry, on -Y: whoever is picked up takes the one marked crossing, between the barrier and the stop line.
//
// Two kinds of numbers. What the street engine reads is each road's `road`: a line and a kind (`RoadLine` of @leitbild/street, x east and z south, so a point
// [X, Y] here is [X, -Y] there; the engine then works in east and north, so its router is asked and answers in [X, Y] as it stands here); it gives every line one lane each way, or one lane if it is one-way, and takes the width from the kind. What is paint is
// everything else: `wide`, the lanes' edges, the bay, the stop line. A row of waiting lanes is therefore one one-way line a lane, and the quay road of 10.6 m is
// one two-way line to the engine.
//
// Simplifications, said once: the whole place is dead level (a real one falls about 2 % to its drains); the ticket point reads number plates in passing, so
// nothing is claimed about cars an hour; no turning place, no stop for buses from land and no lane for disabled drivers are drawn (the handbook leaves the first
// two to the case).
import type { RoadLine, Sign } from "@leitbild/street";

export type XY = readonly [number, number];
/** The level of the whole place in the berth's frame, m. The handbook gives this figure in the datum NN1954; the berth calls its zero mean sea level. */
export const LEVEL = 2.2;
/** Where the land meets the bridge, as the berth states it: the land's road surface begins at `x`; the roadway and the walkway of the bridge across; the shore's edge. */
export const JOIN = { x: 19.5, road: [-6, 4.6], walk: [4.6, 6], shore: 17.43 } as const;
/** What it is sized for: car units on the ferry, the share of them the handbook wants room for on land, and the length of one unit in a lane. */
export const SIZED = { units: 200, share: 1.5, each: 5.8 } as const;

// ---- the barrier pair: two units of the component, facing each other on the line the berth suggests
/** `reach`: from a unit's shaft to its arm's tip, the component's figure (the test holds the two together); `gap`: between the tips; `stop`: the stop line. */
export const BARRIER = { component: "ferry-quay-barrier", x: 23, reach: 6, gap: 0.4, stop: 28 } as const;
/** Each unit: where its shaft's axis meets the middle of its box, how it is turned about Z (degrees; its arm points along its own X), and how its signal head is
 *  set (the component's joint J_head, degrees) so that both heads face the cars that wait on land. Its road is LEVEL; the component's origin is its arm's height above that. */
export const UNITS = ([1, -1] as const).map((side) => ({ id: side > 0 ? "barrier-a" : "barrier-b", component: BARRIER.component, x: BARRIER.x, y: side * (BARRIER.reach + BARRIER.gap / 2), yaw: -side * 90, head: side > 0 ? 0 : 180 }));

// ---- along the place, from the bridge landwards (X), and across it at the lanes (Y)
export const ALONG = { quay: 45, bay: [50, 90], lanes: [85, 260], fan: 300, tickets: [320, 336], taper: 370, main: 400, side: 470, end: 600 } as const;
const WIDE = { off: 3.5, lorries: 3.25, cars: 3 } as const, DIVIDER = 0.6, COUNT = { lorries: 2, cars: 8 } as const;
const MID = (JOIN.road[0] + JOIN.road[1]) / 2, THROAT: XY = [ALONG.quay, MID], FAN: XY = [ALONG.fan, 9.6], TAPER: XY = [ALONG.taper, 12.1], MAIN: XY = [ALONG.main, 2.6];
const OFF = [JOIN.road[0] + WIDE.off / 2, JOIN.road[0] + WIDE.off * 1.5] as const, OFF_END: XY = [ALONG.fan, JOIN.road[0] + WIDE.off];

export interface Lane { id: string; number: number; for: "lorries" | "cars"; wide: number; y: number; from: number; to: number }
/** The waiting lanes. Number 1 is the outermost, on the right of a driver who waits; the lorries' two are the innermost, straight before the bridge. Lorries
 *  that find theirs full use car lanes: a lorry is 2.55 m wide. */
export const LANES: readonly Lane[] = (() => {
  const total = COUNT.lorries + COUNT.cars, out: Lane[] = []; let edge = JOIN.road[0] + 2 * WIDE.off + DIVIDER;
  for (let i = 0; i < total; i++) { const kind = i < COUNT.lorries ? "lorries" : "cars", wide = WIDE[kind]; out.push({ id: `lane-${total - i}`, number: total - i, for: kind, wide, y: edge + wide / 2, from: ALONG.lanes[0], to: ALONG.lanes[1] }); edge += wide; }
  return out;
})();
/** Lane-metres to wait in, and what the handbook's rule asks for. */
export const ROOM = { has: LANES.reduce((sum, l) => sum + l.to - l.from, 0), wanted: SIZED.units * SIZED.share * SIZED.each } as const;

// ---- the ticket point: three passages under one roof, before the lanes fan out
const passage = (id: string, kind: "lorries" | "cars", wide: number, from: number) => ({ id, for: kind, wide, y: from + wide / 2 }), ISLAND = 2.5, FIRST = 3.6;
export const TICKETS = (() => {
  const a = passage("passage-1", "lorries", 4.7, FIRST), b = passage("passage-2", "cars", 2.6, FIRST + a.wide + ISLAND), c = passage("passage-3", "cars", 2.6, b.y + b.wide / 2 + ISLAND);
  const islands = [a, b].map((p, i) => ({ id: `island-${i + 1}`, y: [p.y + p.wide / 2, p.y + p.wide / 2 + ISLAND] as const, booth: { long: 2.4, wide: 1.2, high: 2.5 } }));
  return { x: ALONG.tickets, passages: [a, b, c], islands, roof: { x: ALONG.tickets, y: [0.05, 22.05], clear: 4.7 } } as const;
})();

// ---- the roads
export interface Road { id: string; wide: number; points: readonly XY[]; road: RoadLine }
/** A turn of less than this, radians (2 degrees), is left a corner: rounding it would put two points on one spot. */
const SLIGHT = Math.PI / 90;
/** A corner of a line made round: an arc of `radius` in place of each inner point, in pieces of about `step` degrees. */
export function rounded(points: readonly XY[], radius: number, step = 6): XY[] {
  const out: XY[] = [points[0]!];
  for (let i = 1; i < points.length - 1; i++) {
    const [p, q, r] = [points[i - 1]!, points[i]!, points[i + 1]!], a = Math.atan2(q[1] - p[1], q[0] - p[0]), b = Math.atan2(r[1] - q[1], r[0] - q[0]);
    let turn = b - a; while (turn > Math.PI) turn -= 2 * Math.PI; while (turn < -Math.PI) turn += 2 * Math.PI;
    if (Math.abs(turn) < SLIGHT) { out.push(q); continue; }
    const cut = Math.min(radius * Math.tan(Math.abs(turn) / 2), Math.hypot(q[0] - p[0], q[1] - p[1]) / 2, Math.hypot(r[0] - q[0], r[1] - q[1]) / 2), rad = cut / Math.tan(Math.abs(turn) / 2), n = Math.max(1, Math.ceil(Math.abs(turn) / (step * Math.PI / 180)));
    const side = Math.sign(turn), start: XY = [q[0] - cut * Math.cos(a), q[1] - cut * Math.sin(a)], centre: XY = [start[0] - side * rad * Math.sin(a), start[1] + side * rad * Math.cos(a)];
    for (let j = 0; j <= n; j++) { const t = a + turn * j / n; out.push([centre[0] + side * rad * Math.sin(t), centre[1] - side * rad * Math.cos(t)]); }
  }
  out.push(points.at(-1)!);
  return out;
}
/** The same line with a point at least every `most` metres: the street engine finds a road by its points, so a long straight needs some. */
export function spaced(points: readonly XY[], most: number): XY[] {
  const out: XY[] = [points[0]!];
  for (let i = 1; i < points.length; i++) { const a = points[i - 1]!, b = points[i]!, n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / most); for (let j = 1; j <= n; j++) out.push(j === n ? b : [a[0] + (b[0] - a[0]) * j / n, a[1] + (b[1] - a[1]) * j / n]); }
  return out;
}
/** The radius a corner is bent to, m (the test holds the lorries' way to what a lorry turns), and the most between two points of a line, m. */
export const BEND = 15, APART = 12;
const road = (id: string, kind: string, wide: number, corners: readonly XY[], more: Partial<RoadLine> = {}): Road => { const points = spaced(rounded(corners, BEND), APART); return { id, wide, points, road: { line: points.map(([x, y]) => [x, -y]), kind, ...more } }; };
const through = (p: (typeof TICKETS.passages)[number]): Road => road(p.id, "service", p.wide, [TAPER, [ALONG.tickets[1], p.y], [ALONG.tickets[0], p.y], FAN], { oneway: 1, speed: 20 });
/** Every road of the place. On to the ferry: main road, approach, a passage, the fan, a waiting lane, the quay road. Off it: quay road, one of two lanes off,
 *  the one lane they become, main road. The road from the ferry is the main road and keeps its priority; the side road gives way. */
export const ROADS: readonly Road[] = [
  road("quay-road", "service", JOIN.road[1] - JOIN.road[0], [[JOIN.x, MID], THROAT], { speed: 20 }),
  ...LANES.map((l) => road(l.id, "service", l.wide, [FAN, [l.to, l.y], [l.from, l.y], THROAT], { oneway: 1, speed: 20 })),
  ...OFF.map((y, i) => road(`off-${i + 1}`, "service", WIDE.off, [THROAT, [ALONG.quay + 25, y], [ALONG.lanes[1], y], OFF_END], { oneway: 1, speed: 30 })),
  road("off", "tertiary", WIDE.off, [OFF_END, [ALONG.fan + 50, OFF_END[1]], MAIN], { oneway: 1, speed: 40 }),
  road("approach", "tertiary", WIDE.off, [MAIN, TAPER], { oneway: 1, speed: 30 }),
  ...TICKETS.passages.map(through),
  road("main-road", "primary", 8, [MAIN, [ALONG.side, MAIN[1]], [ALONG.end, MAIN[1]]], { speed: 60 }),
  road("side-road", "tertiary", 6.5, [[ALONG.side, MAIN[1]], [ALONG.side, 120]], { speed: 50 }),
];
/** The sign that makes the side road give way: the point on the lane where the engine reads it. The post itself stands beside the road. */
export const SIGNS: readonly { at: XY; kind: string }[] = [{ at: [ALONG.side - 2.5, 14.6], kind: "give_way" }];
/** The roads as the street engine takes them: `roadsOf(STREET.lines, STREET.signs)`. */
export const STREET: { lines: RoadLine[]; signs: Sign[] } = { lines: ROADS.map((r) => r.road), signs: SIGNS.map((s) => ({ p: [s.at[0], -s.at[1]], kind: s.kind })) };

// ---- paint and what stands there
/** The stop line before the barrier, over the half that boards. */
export const STOP_LINE = { x: BARRIER.stop, y: [MID, JOIN.road[1]] } as const;
/** Where a car from the ferry stops to pick somebody up: beside the outer lane off the ferry. */
export const BAY = { x: ALONG.bay, y: [JOIN.road[0] - 3, JOIN.road[0]] } as const;
/** The marked crossing of the quay road, for people who are picked up: before the stop line, so cars that wait to board wait behind it. No lamp holds the cars off the ferry: by the
 *  marking they stop for somebody who crosses, and the queue then stands on the bridge. */
export const CROSSING = { x: [24.5, 27], y: JOIN.road } as const;
/** Where people walk, as lines with a width (not the street engine's own form for footways, which needs its node ids). The first is the walkway of the bridge
 *  carried on past the barrier line inside the arm's reach, so that the lowered arm closes it; the second, wider, begins where the first ends, its road-side edge in line with it, and runs unbroken outside the waiting lanes to the side road; the third leads from the crossing along the bay. */
export const FOOTWAYS: readonly { id: string; wide: number; points: readonly XY[] }[] = [
  { id: "walkway-link", wide: JOIN.walk[1] - JOIN.walk[0], points: [[JOIN.x, (JOIN.walk[0] + JOIN.walk[1]) / 2], [25, (JOIN.walk[0] + JOIN.walk[1]) / 2]] },
  { id: "footway", wide: 3, points: [[25, JOIN.walk[0] + 1.5], [44, JOIN.walk[0] + 1.5], [80, 34.6], [ALONG.fan + 30, 34.6], [ALONG.main, 9.1], [ALONG.side - 8, 9.1], [ALONG.side - 5.5, 12.6], [ALONG.side - 5.5, 120]] },
  { id: "bay-path", wide: 2, points: [[25.75, BAY.y[0] + 2], [25.75, BAY.y[0] - 1], [BAY.x[1], BAY.y[0] - 1]] },
];
/** A shelter beside the footway, near the bridge. */
export const SHELTER = { x: [30, 36], y: [7.8, 10.4], high: 2.6 } as const;
/** From the middle of a unit, along the bridge, to where a fence may begin: the fork swings out to 0.36 m there and its shaft ends at 0.40 m. The gap to it can crush a hand. */
export const FORK_CLEAR = 0.5;
/** Fences that lead people on foot to the walkway: from the bridge's railing ends to just before the boxes, clear of their forks, doors and covers, and from behind the
 *  signal posts outwards. On +Y it goes on across the landward end of the berth's side quay, with a gate for the crew. */
export const FENCES: readonly { id: string; high: number; gate?: true; points: readonly XY[] }[] = [...UNITS.flatMap((u) => { const s = Math.sign(u.y); return [
  { id: `${u.id}-fence-bridge`, high: 1.2, points: [[JOIN.x, s * JOIN.walk[1]], [u.x - FORK_CLEAR, s * (JOIN.walk[1] + 0.04)]] as XY[] },
  { id: `${u.id}-fence-land`, high: 1.2, points: [[u.x, s * 7.6], [u.x, s * 14]] as XY[] },
]; }),
  { id: "quay-gate", high: 1.2, gate: true, points: [[BARRIER.x, 14], [BARRIER.x, 15.2]] }, { id: "quay-fence", high: 1.2, points: [[BARRIER.x, 15.2], [BARRIER.x, 18.5]] },
];
/** Lighting masts: tall ones in two rows along the lanes, lower ones at the quay, the ticket point and along the main and the side road. */
export const MASTS: readonly { id: string; x: number; y: number; high: number }[] = [
  ...[85, 125, 165, 205, 245, 285].flatMap((x, i) => [{ id: `mast-off-${i + 1}`, x, y: -11.8, high: 16 }, { id: `mast-walk-${i + 1}`, x, y: 36.9, high: 16 }]),
  ...([[40, -11.8], [40, 9.4], [56, 20], [350, 23.1], [420, -2.4], [460, -2.4], [500, -2.4], [540, -2.4], [580, -2.4], [476, 40], [476, 80]] as const).map(([x, y], i) => ({ id: `mast-low-${i + 1}`, x, y, high: 10 })),
];
