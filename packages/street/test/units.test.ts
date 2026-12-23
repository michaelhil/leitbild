// Units: vehicles with somewhere to go, on the same roads and by the same rules as the background traffic. Carried over from the
// sandbox's tests (`work/ride-along/sandbox/tests`), with the faults its campaigns found (C3: closures; C4: turning round) added.
import { expect, test } from "bun:test";
import { createHash } from "node:crypto";
import { roadsOf, traffic, draw, seedOf, onPiece, type RoadLine, type Roads, type Sign, type Traffic, type XY } from "../src/index.ts";

const place = async (name: string) => { const d = await Bun.file(new URL(`../fixtures/${name}-roads.json`, import.meta.url)).json() as { roads: RoadLine[]; signs: Sign[] }; return roadsOf(d.roads, d.signs); };
const AMBULANCE = { len: 6.1, top: 38 }, POLICE = { len: 5, top: 38 };
/** One two-way road from 300 m west to 300 m east, in three parts (nodes at 100 m west and east). */
const line = () => roadsOf([{ line: [[-300, 0], [-100, 0]], kind: "residential" }, { line: [[-100, 0], [100, 0]], kind: "residential" }, { line: [[100, 0], [300, 0]], kind: "residential" }]);
/** The middle part of the line, both ways. */
const middle = (R: Roads) => R.edges.find((e) => Math.abs(e.line[0]![0]) < 101 && Math.abs(e.line.at(-1)![0]) < 101)!.piece;
const shutAny = (T: Traffic, ids: (number | undefined)[]) => ids.some((id) => id !== undefined && T.router.shut(id, T.closed));
/** Four arms of 120 m meeting at one node. */
const crossroads = (we = "residential", sn = "residential") => roadsOf([
  { line: [[-120, 0], [0, 0]], kind: we }, { line: [[0, 0], [120, 0]], kind: we }, { line: [[0, 120], [0, 0]], kind: sn }, { line: [[0, 0], [0, -120]], kind: sn },
]);
const run = (T: Traffic, secs: number, each?: () => void) => { for (let i = 0; i < secs * 10; i++) { T.step(); each?.(); } };
const unit = (T: Traffic, id: string, at: XY, v = AMBULANCE) => { const c = T.unit(id, at, v); if (typeof c === "string") throw new Error(c); return c; };
/** Points on lanes far apart, drawn by a keyed chance. */
const farPoints = (T: Traffic, key: string, n: number, apart = 800) => {
  const lanes = T.lanes.pieces.filter((p) => p.kind === "lane" && !T.roads.edges[p.edge]!.minor && p.len > 30), seed = seedOf(key), out: [XY, XY][] = [];
  for (let i = 0; out.length < n && i < n * 50; i++) {
    const a = lanes[Math.floor(draw(seed, i, 0) * lanes.length)]!, b = lanes[Math.floor(draw(seed, i, 1) * lanes.length)]!, p = onPiece(a, a.len / 2), q = onPiece(b, b.len / 2);
    if (Math.hypot(p.x - q.x, p.y - q.y) > apart) out.push([[p.x, p.y], [q.x, q.y]]);
  }
  return out;
};

test("routes: every trip of 200 at each place is a connected way, quick to find; a closed road is never used (but driven off)", async () => {
  for (const name of ["halden", "aurland"]) {
    const T = traffic({ roads: await place(name), seed: "r", cars: 0 }), P = T.lanes.pieces; let worst = 0;
    for (const [a, b] of farPoints(T, name, 200, 200)) {
      const s = T.router.near(a, 10)[0]!, t0 = performance.now(), r = T.router.route({ from: { piece: s.piece, m: s.m }, to: b }); worst = Math.max(worst, performance.now() - t0);
      expect(r).toBeDefined(); for (let k = 1; k < r!.pieces.length; k++) expect(P[r!.pieces[k - 1]!]!.next).toContain(r!.pieces[k]!);
      const mid = P[r!.pieces[Math.floor(r!.pieces.length / 2)]!]!, road = T.roads.edges[mid.kind === "lane" ? mid.edge : mid.to]!.piece;
      const r2 = T.router.route({ from: { piece: s.piece, m: s.m }, to: b, closed: new Set([road]) });
      // a car standing on the closed road may drive off it, on it
      if (r2) expect(r2.pieces.some((x) => T.router.shut(x, new Set([road]), T.router.road(s.piece)))).toBe(false);
    }
    expect(worst).toBeLessThan(50);
  }
});

test("an ambulance sent with blue lights arrives through traffic, about as soon as said; nobody touches; cars make way (Halden, 30 cars)", async () => {
  const T = traffic({ roads: await place("halden"), seed: "3", cars: 30 }), [[a, b]] = farPoints(T, "amb", 1, 1500) as [[XY, XY]];
  const u = unit(T, "amb1", a); expect(T.send("amb1", b, { blue: true })).toBeUndefined();
  const said = T.facts.find((f) => f.what === "route")!.seconds!; let made = false;
  run(T, 600, () => { if (T.cars.some((c) => c.making)) made = true; }); const arrived = T.facts.find((f) => f.what === "arrived");
  expect(arrived).toBeDefined(); expect(arrived!.t).toBeLessThan(said * 1.6 + 30);
  expect(Math.hypot(u.x - b[0], u.y - b[1])).toBeLessThan(60); expect(T.stats.touches).toBe(0); expect(made).toBe(true);
}, 60_000);

test("the same beginning and the same commands give the same drive, whatever order the vehicles are kept in (a unit among 120 cars)", async () => {
  const R = await place("halden");
  const hash = (shuffle: boolean) => {
    const T = traffic({ roads: R, seed: "31", cars: 120 }), [[a, b]] = farPoints(T, "same", 1) as [[XY, XY]]; unit(T, "amb1", a);
    if (shuffle) T.cars.reverse(); T.send("amb1", b, { blue: true }); run(T, 120);
    return createHash("sha256").update([...T.cars].sort((x, y) => x.n - y.n).map((c) => `${c.id}:${c.x.toFixed(3)},${c.y.toFixed(3)}`).join(";") + JSON.stringify(T.facts)).digest("hex");
  };
  expect(hash(true)).toBe(hash(false));
}, 60_000);

test("unknown names and impossible commands give a reason, never a crash", () => {
  const T = traffic({ roads: line(), seed: "x", cars: 0 }); unit(T, "u", [-200, -1.7]);
  expect(T.send("nobody", [100, 0])).toContain("no vehicle"); expect(T.unit("u", [200, 1.7], undefined, Math.PI)).toMatchObject({ id: "u" }); expect(T.cars).toHaveLength(1); expect(T.car("u")!.x).toBeGreaterThan(150);
  expect(traffic({ roads: line(), seed: "x", cars: 2 }).send("car0", [0, 0])).toContain("not a unit"); expect(T.turnRound("nobody")).toContain("no vehicle");
});

test("a unit told to stand stands there, and keeps that place on the road when given the same way again", () => {
  const T = traffic({ roads: line(), seed: "x", cars: 0 }), u = unit(T, "u", [-250, -1.7]); T.send("u", [250, 0]); run(T, 5);
  T.hold("u", 120); const spot = onPiece(T.lanes.pieces[u.hold!.piece]!, u.hold!.m); T.send("u", [250, 0]);
  run(T, 60); expect(Math.hypot(u.x - spot.x, u.y - spot.y)).toBeLessThan(3); expect(u.v).toBe(0);
  T.go("u"); run(T, 60); expect(u.arrived).toBeDefined();
});

test("a standing unit sent behind it turns round on the spot first, and says so", () => {
  const T = traffic({ roads: line(), seed: "x", cars: 0 }), u = unit(T, "u", [0, -1.7]); run(T, 1);
  T.send("u", [-250, 0]); expect(T.facts.map((f) => f.what)).toEqual(["turned", "route"]); run(T, 90);
  expect(u.arrived).toBeDefined(); expect(u.x).toBeLessThan(-200);
});

test("closing a road gives everybody who would drive into it a way round; nobody drives into it; the unit's time follows (Halden, 30 cars)", async () => {
  const T = traffic({ roads: await place("halden"), seed: "13", cars: 30 }), [[a, b]] = farPoints(T, "close", 1, 1500) as [[XY, XY]], u = unit(T, "amb1", a);
  T.send("amb1", b, { blue: true }); run(T, 10);
  const P = T.lanes.pieces, ahead = [...u.path, ...u.route], k = ahead.findIndex((id, i) => i > 3 && i < ahead.length - 3 && P[id]!.kind === "lane"), road = T.roads.edges[P[ahead[k]!]!.edge]!.piece;
  T.close(road);
  for (const c of T.cars) expect([...c.path.slice(2), ...c.route].some((id) => T.router.shut(id, T.closed))).toBe(false);
  expect(T.facts.filter((f) => f.what === "route").map((f) => f.because)).toEqual(["sent", "road closed"]);
  const was = new Set(T.cars.filter((c) => shutAny(T, [c.path[0], c.path[1]])).map((c) => c.id)); let into = 0;
  run(T, 600, () => { for (const c of T.cars) if (!was.has(c.id) && T.router.shut(c.path[0]!, T.closed)) into++; });
  expect(into).toBe(0); expect(u.arrived).toBeDefined(); expect(T.stats.touches).toBe(0);
}, 60_000);

test("a unit with no way round stands before the closure and says why; when the road opens it goes on", () => {
  const R = line(), T = traffic({ roads: R, seed: "x", cars: 0 }), u = unit(T, "u", [-250, -1.7]); T.send("u", [250, 0]); run(T, 3);
  const east = middle(R); T.close(east); expect(u.blocked).toContain("no way round"); run(T, 60);
  expect(u.v).toBe(0); expect(u.x).toBeLessThan(-100); expect(u.arrived).toBeUndefined();
  T.open(east); run(T, 60); expect(u.arrived).toBeDefined(); expect(u.x).toBeGreaterThan(200);
});

test("background cars with no way on turn round instead of standing for good, and never drive into the closed road", () => {
  const R = line(), T = traffic({ roads: R, seed: "x", cars: 6 });
  T.close(middle(R)); const still = new Float64Array(6); let worst = 0, into = 0; const was = new Set(T.cars.filter((c) => shutAny(T, [c.path[0], c.path[1]])).map((c) => c.id));
  run(T, 600, () => T.cars.forEach((c, k) => { still[k] = c.v < 0.05 ? still[k]! + 0.1 : 0; worst = Math.max(worst, still[k]!); if (!was.has(c.id) && T.router.shut(c.path[0]!, T.closed)) into++; }));
  expect(worst).toBeLessThan(60); expect(into).toBe(0); expect(T.stats.touches).toBe(0);
});

test("two with blue lights reaching a crossroads at the same moment: both get through, nobody touches", () => {
  const T = traffic({ roads: crossroads(), seed: "x", cars: 0 }), a = unit(T, "amb1", [-50, -1.7]), b = unit(T, "pol1", [1.7, -50], POLICE);
  T.send("amb1", [110, -1.7], { blue: true }); T.send("pol1", [1.7, 110], { blue: true }); run(T, 40);
  expect(a.arrived).toBeDefined(); expect(b.arrived).toBeDefined(); expect(T.stats.touches).toBe(0);
});

test("blue lights go first: a unit from a side road crosses a busy main road without waiting long", () => {
  const T = traffic({ roads: crossroads("primary", "residential"), seed: "x", cars: 10 }), u = unit(T, "amb1", [1.7, -100]);
  T.send("amb1", [1.7, 110], { blue: true }); let waited = 0; run(T, 60, () => { if (u.v < 0.5 && u.arrived === undefined) waited += 0.1; });
  expect(u.arrived).toBeDefined(); expect(waited).toBeLessThan(8); expect(T.stats.touches).toBe(0);
});

test("a unit on scene stands at the road's edge, and the traffic passes it", () => {
  const T = traffic({ roads: line(), seed: "x", cars: 6 }), u = unit(T, "u", [-280, -1.7]); T.send("u", [-200, 0]); const still = new Float64Array(T.cars.length); let worst = 0;
  run(T, 600, () => T.cars.forEach((c, k) => { if (c === u) return; still[k] = c.v < 0.05 ? still[k]! + 0.1 : 0; worst = Math.max(worst, still[k]!); }));
  expect(u.arrived).toBeDefined(); expect(u.lat).toBeGreaterThan(1.5); expect(worst).toBeLessThan(30); expect(T.stats.touches).toBe(0);
});

test("held by hand: off the road on levers; let go, it steers itself back onto the nearest road going its way, then on to where it was sent", () => {
  const T = traffic({ roads: line(), seed: "x", cars: 0 }), u = unit(T, "u", [-250, -1.7]); T.send("u", [250, 0]); run(T, 5);
  T.levers("u", { steer: 0.1, go: 0.5 }); run(T, 2); T.levers("u", { steer: -0.1, go: 0 }); run(T, 2);
  expect(u.free).toBeDefined(); expect(T.levers("u")).toBeUndefined(); run(T, 10); expect(u.free).toBeUndefined();
  run(T, 90); expect(u.arrived).toBeDefined(); expect(u.x).toBeGreaterThan(200);
});

test("told to stop off the road it brakes to a stand where it is, straight on or steered, and stands until it is driven or told a speed again", () => {
  for (const steer of [0, .4]) {
    const T = traffic({ roads: line(), seed: "x", cars: 0 }), u = unit(T, "u", [-250, -1.7]); T.levers("u", { steer: .3, go: 1 }); run(T, 6); expect(u.v).toBeGreaterThan(5); T.levers("u", { steer, go: 0 }); expect(T.hold("u")).toBeUndefined(); if (!steer) T.levers("u");
    run(T, 3); expect(u.v).toBe(0); const at = [u.x, u.y]; T.levers("u"); run(T, 10); expect([u.x, u.y]).toEqual(at); expect(u.free).toBeDefined(); expect(T.turnRound("u")).toBe("It has to be back in its lane first");
    T.levers("u", { steer: 0, go: 1 }); run(T, 2); expect(u.v).toBeGreaterThan(1);
  }
});

test("two units sent to one place stand one behind the other; a unit is never placed on another", () => {
  const T = traffic({ roads: line(), seed: "x", cars: 0 }), a = unit(T, "a", [-250, -1.7]), b = unit(T, "b", [-230, -1.7], POLICE), c = unit(T, "c", [-250, -1.7]);
  expect(Math.abs(c.s - a.s)).toBeGreaterThan(a.half + c.half);
  T.send("a", [250, 0]); T.send("b", [250, 0]); run(T, 150);
  expect(a.arrived).toBeDefined(); expect(b.arrived).toBeDefined(); expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(a.half + b.half + 1); expect(T.stats.touches).toBe(0);
});

test("whoever is on a road when it is closed drives off it, even from a dead end", () => {
  const R = line(), T = traffic({ roads: R, seed: "x", cars: 6 }), u = unit(T, "u", [250, -1.7]), east = T.router.road(u.path[0]!);
  T.close(east); expect(T.send("u", [-250, 0])).toBeUndefined();
  const still = new Float64Array(T.cars.length); let worst = 0;
  run(T, 300, () => T.cars.forEach((c, k) => { if (c.unit) return; still[k] = c.v < 0.05 ? still[k]! + 0.1 : 0; worst = Math.max(worst, still[k]!); }));
  expect(u.arrived).toBeDefined(); expect(worst).toBeLessThan(60); expect(T.cars.filter((c) => !c.unit && T.router.road(c.path[0]!) === east).length).toBe(0);
});

test("a place behind it on its own lane is reached by a way round", () => {
  const T = traffic({ roads: line(), seed: "x", cars: 0 }), lane = T.router.near([-200, -1.7], 3)[0]!;
  const r = T.router.route({ from: { piece: lane.piece, m: lane.m }, to: { piece: lane.piece, m: lane.m - 30 } });
  expect(r).toBeDefined(); expect(r!.pieces[0]).toBe(lane.piece); expect(r!.pieces.at(-1)).toBe(lane.piece); expect(r!.length).toBeGreaterThan(400);
});

test("blue lights that stand are an ordinary vehicle after 5 s: the car ahead that made way for them drives on", () => {
  const T = traffic({ roads: line(), seed: "x", cars: 0 }), u = unit(T, "u", [-250, -1.7]), c = unit(T, "c", [-200, -1.7], POLICE);
  T.send("c", [250, 0]); T.send("u", [250, 0], { blue: true }); T.hold("u"); let made = false; run(T, 3, () => { made ||= c.making; });
  run(T, 90); expect(made).toBe(true); expect(c.making).toBe(false); expect(c.arrived).toBeDefined(); expect(u.v).toBe(0);
});

test("blue lights that stand at a crossroads are an ordinary vehicle after 5 s: a crossing car stops waiting for them", () => {
  const T = traffic({ roads: crossroads(), seed: "x", cars: 0 }), u = unit(T, "u", [1.7, -14]), c = unit(T, "c", [-100, -1.7], POLICE);
  T.send("u", [1.7, 110], { blue: true }); T.hold("u"); T.send("c", [110, -1.7]); run(T, 60);
  expect(c.arrived).toBeDefined(); expect(u.v).toBe(0); expect(T.stats.touches).toBe(0);
});

test("blue lights that cannot pass the car that made way for them (a one-way lane beside, full of cars that stand) follow it until they can", () => {
  // two one-way roads 4 m apart, joined at both ends: as a narrow loop at Halden
  const R = roadsOf([{ line: [[-300, 0], [300, 0]], kind: "residential", oneway: 1 }, { line: [[300, 0], [300, -4]], kind: "residential", oneway: 1 },
    { line: [[300, -4], [-300, -4]], kind: "residential", oneway: 1 }, { line: [[-300, -4], [-300, 0]], kind: "residential", oneway: 1 }]);
  const T = traffic({ roads: R, seed: "x", cars: 0 }), u = unit(T, "u", [-250, 0]), c = unit(T, "c", [-200, 0], POLICE);
  for (const [k, e] of [-185, -175, -165].entries()) { const o = T.unit(`o${k}`, [e, 4], POLICE, Math.PI); if (typeof o === "string") throw new Error(o); T.send(`o${k}`, [-290, 4]); T.hold(`o${k}`); }
  T.send("c", [150, 0]); T.send("u", [250, 0], { blue: true }); let worst = 0, still = 0; run(T, 90, () => { still = u.v < 0.05 && u.arrived === undefined ? still + 0.1 : 0; worst = Math.max(worst, still); });
  expect(u.arrived).toBeDefined(); expect(worst).toBeLessThan(15); expect(T.stats.touches).toBe(0);
});

test("given back with nowhere to go, it stands at the road's edge and the traffic passes; parked by hand at the edge, it is passed too", () => {
  const T = traffic({ roads: line(), seed: "x", cars: 6 }), u = unit(T, "u", [-250, -1.7]), still = new Float64Array(T.cars.length); let worst = 0;
  const watch = () => T.cars.forEach((c, k) => { if (c === u) return; still[k] = c.v < 0.05 ? still[k]! + 0.1 : 0; worst = Math.max(worst, still[k]!); });
  const x = u.x; T.levers("u", { steer: 0, go: 1 }); run(T, 5, watch); expect(u.x - x).toBeGreaterThan(10); expect(T.levers("u")).toBeUndefined(); run(T, 60, watch);
  expect(u.v).toBe(0); expect(u.lat).toBeGreaterThan(1.5); expect(T.facts.some((f) => f.what === "arrived")).toBe(false);
  T.levers("u", { steer: -0.2, go: 0 }); expect(u.free).toBeDefined(); run(T, 300, watch); expect(u.lat).toBeGreaterThan(1.2);
  expect(worst).toBeLessThan(30); expect(T.stats.touches).toBe(0);
});

test("turned round with nowhere to go, it stands on the other side; nothing is said but that it turned", () => {
  const T = traffic({ roads: line(), seed: "x", cars: 0 }), u = unit(T, "u", [-250, -1.7]), x = u.x; run(T, 5); expect(T.turnRound("u")).toBeUndefined(); run(T, 60);
  expect(Math.cos(u.h)).toBeLessThan(-0.9); expect(Math.abs(u.x - x)).toBeLessThan(5); expect(u.y).toBeGreaterThan(0); expect(u.lat).toBeGreaterThan(1.5); expect(T.facts.map((f) => f.what)).toEqual(["turned"]);
  T.send("u", [-100, 1.7]); run(T, 60); const there = u.x; expect(T.turnRound("u")).toBeUndefined(); run(T, 60); expect(Math.abs(u.x - there)).toBeLessThan(5); expect(u.blocked).toBeUndefined();
});
