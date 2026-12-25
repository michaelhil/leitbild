// Roads that come by parcels (the squares of a map), and what a vehicle does where the next road has not come yet.
import { expect, test } from "bun:test";
import { project } from "../src/roads.ts";
import { addRoads, lanesOf, network, onPiece, roadsOf, routerOf, settled, traffic, zonesOf, type Car, type Parcel, type RoadLine, type Roads, type Sign, type Stretch, type XY } from "../src/index.ts";

const fixture = async (name: string) => {
  const d = await Bun.file(new URL(`../fixtures/${name}-roads.json`, import.meta.url)).json() as { roads: RoadLine[]; signs?: Sign[] };
  const real = ((await Bun.file(new URL("../fixtures/give-way-signs.json", import.meta.url)).json()) as Record<string, Sign[]>)[name] ?? [];
  return settled(d.roads, [...(d.signs ?? []), ...real]).parcel.roads as Stretch[];
};
/** Roads handed out in squares of `side` m (south-west edges in, north-east out), moved by `by`: each square with every road that touches
 *  it, whole, in the order of their ids, and the nodes that lie in it. The squares in a scattered order. */
function squares(roads: readonly Stretch[], side: number, by: XY = [0, 0]): Parcel[] {
  const out = new Map<string, { roads: Stretch[]; nodes: Set<string> }>(), sq = (p: XY) => `${Math.floor(p[0] / side)},${Math.floor(p[1] / side)}`;
  const get = (k: string) => out.get(k) ?? out.set(k, { roads: [], nodes: new Set() }).get(k)!;
  for (const r of roads) {
    const line = r.line.map(([x, y]) => [x + by[0], y + by[1]] as XY), s: Stretch = { ...r, line }, touched = new Set<string>();
    for (let k = 1; k < line.length; k++) { const a = line[k - 1]!, b = line[k]!, n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]))); for (let i = 0; i <= n; i++) touched.add(sq([a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n])); }
    for (const k of touched) get(k).roads.push(s);
    get(sq(line[0]!)).nodes.add(r.a); get(sq(line.at(-1)!)).nodes.add(r.b);
  }
  const mixed = (k: string) => { let h = 7; for (const c of k) h = (h * 31 + c.charCodeAt(0)) % 1_000_003; return h; };
  return [...out.entries()].sort((a, b) => mixed(a[0]) - mixed(b[0])).map(([, v]) => ({ roads: v.roads, nodes: [...v.nodes] }));
}
/** Every lane and curve by the names of its roads, and every meeting place by the names of its two pieces: nothing that depends on the order
 *  in which they were made. */
function shape(R: Roads, by: XY = [0, 0]) {
  const L = lanesOf(R), Z = zonesOf(R, L), P = L.pieces, ord = (e: number) => R.edges[e]!.order.join(".");
  const name = (i: number) => { const p = P[i]!; return p.kind === "lane" ? ord(p.edge) : `${ord(p.edge)}>${ord(p.to)}`; };
  const pieces = new Map(P.map((p, i) => [name(i), { p, next: p.next.map(name).sort().join(" ") }]));
  const zones = new Map(Z.zones.map((z) => [`${name(z.side[0].piece)}|${name(z.side[1].piece)}|${z.side[0].a.toFixed(1)}`, z]));
  const pairs = new Set(Z.zones.map((z) => `${name(z.side[0].piece)}|${name(z.side[1].piece)}`));
  return { pieces, zones, pairs, by };
}
type Shape = ReturnType<typeof shape>;
/** How far two shapes are apart: names that are in one only, and the largest difference of any number of a piece, and of a meeting place, m or m/s. */
function apart(a: Shape, b: Shape) {
  const only = [...a.pieces.keys()].filter((k) => !b.pieces.has(k)).concat([...b.pieces.keys()].filter((k) => !a.pieces.has(k)));
  const zonesOnly = [...a.zones.keys()].filter((k) => !b.zones.has(k)).concat([...b.zones.keys()].filter((k) => !a.zones.has(k)));
  let most = 0, zoneMost = 0; const d = (x: number, y: number) => { most = Math.max(most, Math.abs(x - y)); };
  for (const [k, { p, next }] of a.pieces) {
    const o = b.pieces.get(k); if (!o) continue; const q = o.p;
    if (p.rank !== q.rank || p.yields !== q.yields || p.level !== q.level || next !== o.next || p.pts.length !== q.pts.length) only.push(`${k} (rank, sign, level, next or points)`);
    else { d(p.bend, q.bend); d(p.len, q.len); for (let i = 0; i < p.pts.length; i++) d(p.pts[i]! - a.by[i % 2]!, q.pts[i]! - b.by[i % 2]!); for (let i = 0; i < p.v.length; i++) d(p.v[i]!, q.v[i]!); }
  }
  for (const [k, z] of a.zones) { const o = b.zones.get(k); if (!o) continue; if (z.first !== o.first) only.push(`${k} first`); for (const s of [0, 1] as const) zoneMost = Math.max(zoneMost, Math.abs(z.side[s].a - o.side[s].a), Math.abs(z.side[s].long - o.side[s].long)); }
  return { only, zonesOnly, most, zoneMost };
}

test("Halden handed out in 1 km squares and in 500 m squares, in a scattered order, has the lanes, curves, speeds, signs and meeting places of Halden read whole; so has Halden 600 km east and 6,600 km north", async () => {
  const roads = await fixture("halden"), whole = network(); addRoads(whole, { roads, nodes: [...new Set(roads.flatMap((r) => [r.a, r.b]))] });
  const W = shape(whole); expect(W.zones.size).toBeGreaterThan(1000);
  for (const [side, by] of [[1000, [0, 0]], [500, [0, 0]], [1000, [600_000, 6_600_000]]] as const) {
    const R = network(), parcels = squares(roads, side, by as unknown as XY); for (const p of parcels) addRoads(R, p);
    expect(R.fills.length).toBe(parcels.length); expect(parcels.length).toBeGreaterThan(side === 500 ? 12 : 4);
    const S = shape(R, by as unknown as XY), x = apart(W, S);
    expect(x.only).toEqual([]); expect(x.most).toBeLessThan(1e-5); expect([...S.pairs].filter((p) => !W.pairs.has(p))).toEqual([]); expect(S.pairs.size).toBe(W.pairs.size);
    // the same map gives the same places however it is cut; moved, the grid that finds them falls differently, and a place may reach a
    // point or two further: the pairs that meet are the same
    if (by[0] === 0) { expect(x.zonesOnly).toEqual([]); expect(x.zoneMost).toBeLessThan(1e-6); expect(S.zones.size).toBe(W.zones.size); }
  }
});

test("Halden read whole is one parcel: the same network as before squares came", async () => {
  const d = await Bun.file(new URL("../fixtures/halden-roads.json", import.meta.url)).json() as { roads: RoadLine[] }, R = roadsOf(d.roads);
  expect(R.fills.length).toBe(1); expect(R.fills[0]!.edges).toBe(R.edges.length); expect(R.nodes.every((n) => R.complete.has(n.key))).toBe(true);
  expect(() => addRoads(R, { roads: [{ ...settled(d.roads).parcel.roads[0]!, id: [99999] }], nodes: [] })).toThrow(/complete/);
});

/** Three roads east along y = 0, from -900 to 900, nodes at -900, -100, 100 and 900: two squares of 1 km, split at x = 0. */
const row = () => { const roads = settled([{ line: [[-900, 0], [-100, 0]], kind: "residential" }, { line: [[-100, 0], [100, 0]], kind: "residential" }, { line: [[100, 0], [900, 0]], kind: "residential" }]).parcel.roads; return { roads, parcels: squares(roads, 1000, [0, 0]).sort((a, b) => a.nodes.some((n) => n.startsWith("-")) ? -1 : b.nodes.some((n) => n.startsWith("-")) ? 1 : 0) }; };

test("a road whose other end has not come: a person's car drives to the end of what is known and waits there, saying so, never turning round; the square comes and it goes on", () => {
  const { parcels } = row(), R = network(); addRoads(R, parcels[0]!); expect(parcels[0]!.nodes.map((k) => Number(k.split(",")[0])).sort((a, b) => a - b)).toEqual([-900, -100]);
  const T = traffic({ roads: R, seed: "w", cars: 4 }), me = T.unit("me", [-800, -1.7], { len: 4.5 }, 0) as Car; T.speed("me", "road");
  let worst = -Infinity; for (let i = 0; i < 1800; i++) { T.step(); worst = Math.max(worst, ...T.cars.map((c) => c.x)); }
  expect(worst).toBeLessThan(-100); expect(me.v).toBe(0); expect(Math.max(...T.cars.map((c) => c.x))).toBeGreaterThan(-110); expect(me.x).toBeGreaterThan(-140); expect(me.blocked).toBe("waiting for the road ahead");
  expect(T.facts.filter((f) => f.car === "me").map((f) => f.what)).toEqual(["blocked"]); expect(T.cars.some((c) => !c.unit && c.blocked === "waiting for the road ahead")).toBe(true);
  T.fill(parcels[1]!); for (let i = 0; i < 600; i++) T.step();
  expect(me.x).toBeGreaterThan(300); expect(me.blocked).toBeUndefined(); expect(T.cars.filter((c) => c.x > 100).length).toBeGreaterThan(2); expect(T.stats.touches).toBe(0);
});

test("the road a vehicle is on, as the map names it, and how far along its line: the point there is the vehicle's, through Halden, lanes and curves, both ways", async () => {
  const R = roadsOf((await Bun.file(new URL("../fixtures/halden-roads.json", import.meta.url)).json() as { roads: RoadLine[] }).roads), lines = new Map<string, XY[]>();
  for (const e of R.edges) if (!e.back) lines.set(e.road, e.line);
  const at = (line: XY[], along: number): XY => { let left = along; for (let k = 1; k < line.length; k++) { const a = line[k - 1]!, b = line[k]!, l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (left <= l || k === line.length - 1) { const u = l ? Math.min(1, left / l) : 0; return [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u]; } left -= l; } return line[0]!; };
  const T = traffic({ roads: R, seed: "r", cars: 0 }), P = T.lanes.pieces, main = P.filter((p) => p.kind === "lane" && !R.edges[p.edge]!.minor && p.len > 100);
  const off: number[] = [], roads = new Set<string>();
  for (const [k, from, to] of [[0, 3, 40], [1, 17, 9], [2, 25, 60]] as const) {
    const a = onPiece(main[from * 7 % main.length]!, 50), b = onPiece(main[to * 5 % main.length]!, 50); T.unit(`u${k}`, [a.x, a.y], { len: 6 }, a.h); T.send(`u${k}`, [b.x, b.y]);
  }
  for (let i = 0; i < 3000; i++) { T.step(); if (i % 5) continue; for (const c of T.cars) { const w = T.where(c.id); if (!w || c.v < 1) continue; const p = at(lines.get(w.road)!, w.along); off.push(Math.hypot(p[0] - c.x, p[1] - c.y)); roads.add(w.road); } }
  // driving, on a lane it is beside its road's middle; through a junction the curve cuts the corner the roads' lines make
  off.sort((a, b) => a - b); expect(off.length).toBeGreaterThan(1000); expect(roads.size).toBeGreaterThan(20); expect(off[Math.floor(off.length * 0.95)]!).toBeLessThan(2.5); expect(off.at(-1)!).toBeLessThan(6);
});

test("Halden, 45 cars, a square of 500 m coming every 5 s: nobody touches, and once all have come nobody stands a minute; at the end the same network as Halden whole", async () => {
  const roads = await fixture("halden"), parcels = squares(roads, 500), R = network(), mid = (p: Parcel) => p.roads.some((r) => r.line.some(([x, y]) => Math.hypot(x, y) < 300));
  const first = parcels.filter(mid), later = parcels.filter((p) => !mid(p)); for (const p of first) addRoads(R, p);
  const T = traffic({ roads: R, seed: "s", cars: 45 }), still = new Map<Car, number>(); let worst = 0, waited = 0;
  for (let i = 0; i < 6000; i++) {
    if (i % 50 === 0 && later.length) { T.fill(later.shift()!); if (!later.length) still.clear(); }
    T.step(); for (const c of T.cars) { const s = c.v < 0.05 ? (still.get(c) ?? 0) + 0.1 : 0; still.set(c, s); if (later.length) waited = Math.max(waited, s); else worst = Math.max(worst, s); }
    if (!later.length && i % 50 === 0) for (const c of T.cars) if (c.blocked === "waiting for the road ahead") worst = 99;
  }
  expect(T.stats.touches).toBe(0); expect(worst).toBeLessThan(60);
  const whole = network(); addRoads(whole, { roads, nodes: [...new Set(roads.flatMap((r) => [r.a, r.b]))] }); const x = apart(shape(whole), shape(R));
  expect(x.only).toEqual([]); expect(x.zonesOnly).toEqual([]); expect(x.zoneMost).toBeLessThan(1e-6);
  console.log(`squares: ${first.length} at first, ${parcels.length - first.length} later; the longest wait while they came ${waited.toFixed(1)} s, after ${worst.toFixed(1)} s`);
}, 60_000);

test("kept while squares are coming and begun again on the same squares, a drive goes on to the last digit", async () => {
  const roads = await fixture("halden"), parcels = squares(roads, 500), mid = (p: Parcel) => p.roads.some((r) => r.line.some(([x, y]) => Math.hypot(x, y) < 300));
  const first = parcels.filter(mid), later = parcels.filter((p) => !mid(p)), net = () => { const R = network(); for (const p of first) addRoads(R, p); return R; };
  const A = traffic({ roads: net(), seed: "k", cars: 40 }); let B: ReturnType<typeof traffic> | undefined, R2: Roads | undefined;
  for (let i = 0; i < 1500; i++) {
    if (i % 100 === 50 && later[(i - 50) / 100]) { A.fill(later[(i - 50) / 100]!); B?.fill(later[(i - 50) / 100]!); }
    if (i === 620) { R2 = net(); for (let k = 0; k <= 5; k++) addRoads(R2, later[k]!); B = traffic({ roads: R2, seed: "k", cars: 0, kept: A.kept() }); }
    A.step(); B?.step();
  }
  expect(B!.kept()).toBe(A.kept()); expect(A.lanes.fills).toBeGreaterThan(first.length + 10);
}, 60_000);

test("a ring crossing Halden: background traffic only near it, coming in and going out of sight, no touch, nobody standing a minute; the same ten minutes whole and in 1 km squares; kept and begun again, the same", async () => {
  const roads = await fixture("halden"), whole = () => { const R = network(); addRoads(R, { roads, nodes: [...new Set(roads.flatMap((r) => [r.a, r.b]))] }); return R; };
  const cut = () => { const R = network(); for (const p of squares(roads, 1000)) addRoads(R, p); return R; };
  const ring = (i: number) => ({ x: -900 + i / 3, y: 100, r: 450 });
  const run = (R: Roads, from = 0, to = 6000, kept?: string) => {
    const T = traffic({ roads: R, seed: "wake", cars: 0, perKm: 2, ...(kept ? { kept } : {}) }), P = T.lanes.pieces, still = new Map<string, number>();
    let ids = new Set<string>(), born = 0, gone = 0, far = 0, most = 0, longest = 0, keptAt: string | undefined;
    for (let i = from; i < to; i++) {
      if (i === 3000) keptAt = T.kept();
      T.wake([ring(i)]); T.step(); const g = ring(i), now = new Set(T.cars.map((c) => c.id));
      for (const id of now) if (!ids.has(id)) born++; for (const id of ids) if (!now.has(id)) gone++; ids = now; most = Math.max(most, now.size);
      for (const c of T.cars) {
        const p = P[c.path[0]!]!; if (p.kind === "lane" && project(R.edges[p.edge]!, [g.x, g.y]).d > g.r + 60 + 20) far++;   // looked at once a second
        const s = c.v < 0.1 ? (still.get(c.id) ?? 0) + 0.1 : 0; still.set(c.id, s); longest = Math.max(longest, s);
      }
    }
    return { T, born, gone, far, most, longest, keptAt };
  };
  const rows = (T: ReturnType<typeof traffic>) => T.cars.map((c) => `${c.id} ${c.x.toFixed(4)} ${c.y.toFixed(4)} ${c.v.toFixed(4)}`).join("\n");
  const a = run(whole()), b = run(cut());
  console.log(`wake: ${a.born} born, ${a.gone} gone, at most ${a.most} at once, ${a.T.cars.length} at the end; the longest stand ${a.longest.toFixed(1)} s; ${a.T.stats.km.toFixed(0)} km`);
  const c = run(whole(), 3000, 6000, a.keptAt);
  expect({ touches: a.T.stats.touches, far: a.far, cut: rows(b.T) === rows(a.T), kept: rows(c.T) === rows(a.T), stands: a.longest < 60 }).toEqual({ touches: 0, far: 0, cut: true, kept: true, stands: true });
  expect(a.born).toBeGreaterThan(60); expect(a.gone).toBeGreaterThan(30);
}, 120_000);

test("a unit sent where the roads have not come: refused without a way; with one, it drives as far as the roads known reach along it, waits there for the road ahead, and goes on when the square comes; arrived only at the place", () => {
  const { parcels } = row(), R = network(); addRoads(R, parcels[0]!);
  const T = traffic({ roads: R, seed: "b", cars: 0 }); T.unit("u", [-800, -1.7], { len: 6 }, 0);
  expect(T.send("u", [500, 0])).toBe("the roads there have not come yet");
  expect(T.send("u", [500, 0], { way: [[-800, 0], [-300, 0], [0, 0], [500, 0]] })).toBeUndefined();
  const u = T.cars.find((c) => c.id === "u")!; for (let i = 0; i < 1500; i++) T.step();
  expect(u.v).toBe(0); expect(Math.abs(u.x + 300)).toBeLessThan(10); expect(u.blocked).toBe("waiting for the road ahead"); expect(u.arrived).toBeUndefined();
  T.fill(parcels[1]!); for (let i = 0; i < 1500; i++) T.step();
  expect(Math.abs(u.x - 500)).toBeLessThan(10); expect(u.arrived).toBeDefined();
  expect(T.facts.filter((f) => f.car === "u").map((f) => f.what)).toEqual(["route", "blocked", "route", "arrived"]);
});

test("a unit stopped by a closed road with no way round on the roads known stands and says so; the square that brings a way round lets it go on at once, and it arrives", () => {
  // west of x = 0: A - B - C along y = 0, a side road C - D, and B north to H; the way round, H - K - M - C, has its junctions K and M east of
  // x = 0 (a side road at each), so it comes with the square there
  const R0 = settled([[[-900, 0], [-500, 0]], [[-500, 0], [-200, 0]], [[-200, 0], [-200, 300]], [[-500, 0], [-500, 400]], [[-500, 400], [200, 400]], [[200, 400], [600, 400]], [[200, 400], [200, 0]], [[200, 0], [600, 0]], [[200, 0], [-200, 0]]]
    .map((line) => ({ line: line.map(([x, y]) => [x, -y]) as XY[], kind: "residential" }))).parcel.roads as Stretch[]; // (a road line runs south, the scene north)
  const parcels = squares(R0, 1000), west = parcels.find((p) => p.nodes.length && p.nodes.every((k) => Number(k.split(",")[0]) < 0))!, east = parcels.find((p) => p !== west && p.nodes.length)!;
  const R = network(); addRoads(R, west);
  const T = traffic({ roads: R, seed: "c", cars: 0 }), put = T.unit("u", [-850, -1.7], { len: 6 }, 0); expect(typeof put === "string" ? put : "placed").toBe("placed");
  expect(T.send("u", [-200, 150])).toBeUndefined();
  for (let i = 0; i < 20; i++) T.step(); expect(T.close(T.roadAt([-350, 0])!)).toBeUndefined();
  const u = T.car("u")!; for (let i = 0; i < 600; i++) T.step();
  expect(u.v).toBe(0); expect(u.blocked).toBe("road closed ahead, and no way round on the roads known so far"); expect(u.x).toBeLessThan(-500);
  T.fill(east); let went = -1; for (let i = 0; i < 6000 && u.arrived === undefined; i++) { T.step(); if (went < 0 && u.v > 1) went = i; }
  expect(went).toBeGreaterThanOrEqual(0); expect(went).toBeLessThan(20); expect({ arrived: u.arrived !== undefined, x: Math.round(u.x), y: Math.round(u.y), blocked: u.blocked }).toMatchObject({ arrived: true }); expect(Math.hypot(u.x + 200, u.y - 150)).toBeLessThan(10);
});

test("half an hour of a unit sent to and fro across Halden, its roads coming in 500 m squares as it nears them (one in ten 5 s late, one 60 s), the traffic awake round it: no touch the squares make (any touch is between two pieces whose meeting places are those of Halden whole), nobody stands a minute but for the road ahead, it arrives every time", async () => {
  const roads = await fixture("halden"), all = squares(roads, 500);
  const RW = network(); addRoads(RW, { roads, nodes: [...new Set(roads.flatMap((r) => [r.a, r.b]))] });
  const LW = lanesOf(RW), WW = routerOf(RW, LW), PW = LW.pieces, main = PW.filter((p) => p.kind === "lane" && !RW.edges[p.edge]!.minor && p.len > 100);
  const mid = (p: (typeof PW)[number]) => { const q = onPiece(p, p.len / 2); return [q.x, q.y] as XY; };
  const ends = [main.reduce((a, b) => mid(b)[0] < mid(a)[0] ? b : a), main.reduce((a, b) => mid(b)[0] > mid(a)[0] ? b : a)].map(mid);
  const way = (from: XY, to: XY) => { const r = WW.route({ from: WW.near(from, 50)[0]!, to, closed: new Set(), blue: false, turn: false })!; const out: XY[] = []; for (const id of r.pieces) { const p = PW[id]!; for (let i = 0; i < p.pts.length; i += 8) out.push([p.pts[i]!, p.pts[i + 1]!]); } return out; };
  const middle: XY = [(ends[0]![0] + ends[1]![0]) / 2, (ends[0]![1] + ends[1]![1]) / 2];
  const sq = all.filter((p) => p.nodes.length).map((p, i) => { const xy = p.nodes.map((k) => k.split(",").map(Number)); return { p, i, x: xy.reduce((a, q) => a + q[0]!, 0) / xy.length, y: xy.reduce((a, q) => a + q[1]!, 0) / xy.length, late: i % 10 === 3 ? 50 : 0, asked: -1, given: false }; });
  sq.reduce((a, b) => Math.hypot(b.x - middle[0], b.y - middle[1]) < Math.hypot(a.x - middle[0], a.y - middle[1]) ? b : a).late = 600;
  const R = network(), near = (x: number, y: number, s: (typeof sq)[number]) => Math.hypot(s.x - x, s.y - y) < 700;
  for (const s of sq) if (near(ends[0]![0], ends[0]![1], s)) { addRoads(R, s.p); s.asked = 0; s.given = true; }
  const T = traffic({ roads: R, seed: "half", cars: 0, perKm: 2 }); T.unit("u", ends[0]!, { len: 6 }); const u = T.car("u")!;
  let to = 1, trips = 0, longest = 0, waited = 0, refused = 0; const still = new Map<string, number>(), touched: [number, number][] = [];
  if (T.send("u", ends[1]!, { way: way(ends[0]!, ends[1]!) })) refused++;
  for (let i = 0; i < 18000; i++) {
    if (i % 10 === 0) for (const s of sq) if (s.asked < 0 && near(u.x, u.y, s)) s.asked = i;
    for (const s of sq) if (s.asked >= 0 && !s.given && i >= s.asked + s.late) { T.fill(s.p); s.given = true; }
    T.wake([{ x: u.x, y: u.y, r: 450 }]); const t0 = T.stats.touches; T.step();
    if (T.stats.touches > t0) for (const a of T.cars) for (const b of T.cars) if (a.id < b.id && !a.free && !b.free && Math.hypot(a.x - b.x, a.y - b.y) < 2) touched.push([a.path[0]!, b.path[0]!]);
    if (u.arrived !== undefined) { trips++; to = 1 - to; if (T.send("u", ends[to]!, { way: way([u.x, u.y], ends[to]!) })) refused++; }
    for (const c of T.cars) { const s = c.v < 0.1 ? (still.get(c.id) ?? 0) + 0.1 : 0; still.set(c.id, s); if (c.blocked === "waiting for the road ahead") waited = Math.max(waited, s); else longest = Math.max(longest, s); }
  }
  console.log(`half an hour: ${trips} trips, ${sq.filter((s) => s.given).length} of ${sq.length} squares came; the longest stand ${longest.toFixed(1)} s, for the road ahead ${waited.toFixed(1)} s; ${T.stats.km.toFixed(0)} km, ${T.cars.length} at the end`);
  // a touch the whole place would have too: the two pieces meet (or do not) as they do in Halden read whole
  const P = T.lanes.pieces, nm = (R0: Roads, p: (typeof P)[number]) => p.kind === "lane" ? R0.edges[p.edge]!.order.join(".") : `${R0.edges[p.edge]!.order.join(".")}>${R0.edges[p.to]!.order.join(".")}`;
  const ZW = zonesOf(RW, LW), meet = (Z: { zones: readonly { side: readonly { piece: number }[] }[] }, x: number, y: number) => Z.zones.filter((z) => (z.side[0]!.piece === x && z.side[1]!.piece === y) || (z.side[0]!.piece === y && z.side[1]!.piece === x)).length;
  const made = touched.filter(([x, y]) => { const wx = PW.findIndex((p) => nm(RW, p) === nm(R, P[x]!)), wy = PW.findIndex((p) => nm(RW, p) === nm(R, P[y]!)); return meet(T.zones, x, y) !== meet(ZW, wx, wy); });
  console.log(`  ${T.stats.touches} touches, on ${touched.map(([x, y]) => `${nm(R, P[x]!)}|${nm(R, P[y]!)}`).join(" ")}`);
  expect({ made, refused, stands: longest < 60, touches: touched.length >= T.stats.touches }).toEqual({ made: [], refused: 0, stands: true, touches: true }); expect(trips).toBeGreaterThanOrEqual(3);
}, 300_000);

test("two short dead ends whose only way out has not come: a car that got in goes to and fro there, and the engine goes on", () => {
  // the places where the ways between the two meet follow one another without end: what a car asks for at once has to end by itself
  const s = (id: number, a: string, b: string, kind: string, oneway: 0 | 1, ...line: XY[]): Stretch => ({ id: [id], a, b, line, kind, oneway, round: false, level: 0 }), R = network();
  addRoads(R, { nodes: ["in", "o", "p", "q"], roads: [s(1, "in", "o", "tertiary", 1, [-80, 0], [0, 0]), s(2, "o", "p", "service", 0, [0, 0], [-1.4, 3.8]), s(3, "o", "q", "service", 0, [0, 0], [-3.7, -.5]), s(4, "o", "out", "service", 0, [0, 0], [30, 12])] });
  const T = traffic({ roads: R, seed: "t", cars: 1 }), c = T.cars[0]!; let longest = 0; for (let k = 0; k < 1200; k++) { T.step(); longest = Math.max(longest, c.next?.long ?? 0); }
  expect(Math.hypot(c.x, c.y)).toBeLessThan(12); expect(longest).toBeGreaterThan(100); expect(longest).toBeLessThan(400);
});
test("the way to a gate told quiet: no background car drives there, as far back as only service roads lead on beside it, whichever roads came first; without the word they do; a car driven by a person does", () => {
  const key = (p: XY) => p.join(","), road = (id: number, a: XY, b: XY, more: Partial<Stretch> = {}): Stretch => ({ id: [id], a: key(a), b: key(b), line: [a, b], kind: "residential", oneway: 0, round: false, level: 0, ...more });
  const roads = (quiet: boolean) => [road(1, [0, 0], [300, 0]), road(2, [300, 0], [600, 0]), road(3, [600, 0], [600, 300]), road(4, [600, 300], [0, 300]), road(5, [0, 300], [0, 0]), road(6, [300, 0], [300, -150]), road(7, [300, -150], [300, -300], { ends: [true, false], ...(quiet ? { quiet: [true, false] } : {}) }), road(8, [300, -150], [400, -150], { kind: "service", ends: [true, false] })];
  const nodes = [...new Set(roads(true).flatMap((r) => [r.a, r.b]))], quietOf = (R: Roads) => R.edges.filter((e) => e.quiet).map((e) => e.road + (e.back ? "-" : "+")).sort();
  const whole = network(); addRoads(whole, { roads: roads(true), nodes }); expect(quietOf(whole)).toEqual(["6+", "7+"]);
  for (const order of [nodes, [...nodes].reverse()]) { const R = network(), given = new Set<Stretch>(), all = roads(true); for (const n of order) { const at = all.filter((r) => (r.a === n || r.b === n) && !given.has(r)); for (const r of at) given.add(r); addRoads(R, { roads: at, nodes: [n] }); } expect(quietOf(R)).toEqual(["6+", "7+"]); }
  const south = (quiet: boolean) => { const R = network(); addRoads(R, { roads: roads(quiet), nodes }); let there = 0, cars = 0; for (const seed of ["a", "b", "c"]) { const T = traffic({ roads: R, seed, cars: 0, perKm: 6, most: 20 }); T.wake([{ x: 300, y: 0, r: 700, sight: 100 }], []); for (let k = 0; k < 6000; k++) { T.step(); cars = Math.max(cars, T.cars.length); for (const c of T.cars) if (c.y < -20 && Math.sin(c.h) < -.9) there++; } } expect(cars).toBeGreaterThan(3); return there; };
  expect(south(true)).toBe(0); expect(south(false)).toBeGreaterThan(100);
  const R = network(); addRoads(R, { roads: roads(true), nodes }); const T = traffic({ roads: R, seed: "me", cars: 0 }); expect(typeof T.unit("me", [298, -60], { len: 4.6 })).not.toBe("string"); T.send("me", [300, -280]); for (let k = 0; k < 600; k++) T.step(); expect(T.cars[0]!.y).toBeLessThan(-250);
});
