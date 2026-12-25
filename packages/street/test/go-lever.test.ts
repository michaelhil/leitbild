// The go lever held (W) on a unit nobody sent: it drives by its own ways while the lever is held, and is given back when it is let go.
// The place to stand the engine gave it (where it was put, or where it stands with nowhere to go) never holds back whoever drives it;
// a place it was sent to, a meeting place, the vehicle ahead and the end of the roads it may use still do.
import { expect, test } from "bun:test";
import { addRoads, network, roadsOf, settled, SIGNALS, traffic, type Car, type RoadLine, type Roads, type Stretch, type Traffic, type XY } from "../src/index.ts";

const road = (kind: string, ...pts: XY[]): RoadLine => ({ kind, line: pts.map(([e, n]) => [e, -n]) });
const run = (T: Traffic, secs: number, each?: () => void) => { for (let i = 0; i < secs * 10; i++) { T.step(); each?.(); } };
/** The lever held as a page holds it: told again every step. */
const hold = (T: Traffic, id: string, secs: number, go = 1, each?: () => void) => run(T, secs, () => { T.levers(id, { steer: 0, go }); each?.(); });
/** A long main road going north; a unit put on its lane at `y`, not sent. */
const put = (y = -700) => { const T = traffic({ roads: roadsOf([road("primary", [0, -800], [0, 800])]), seed: "g", cars: 0 }), c = T.unit("me", [1.9, y], { len: 6 }, Math.PI / 2); if (typeof c === "string") throw new Error(c); return { T, c }; };
const lit = (T: Traffic, c: Car) => SIGNALS.filter((_, k) => T.signals(c) & (1 << k));
/** Driven for so long by the lever held, or by the speed of the road told once (the up arrow): what `each` measured. */
const both = <M>(make: () => { T: Traffic; me: Car }, secs: number, each: (me: Car, T: Traffic) => M, fold: (a: M, b: M) => M) => (["lever", "arrow"] as const).map((how) => {
  const { T, me } = make(); let got: M | undefined; if (how === "arrow") T.speed(me.id, "road");
  run(T, secs, () => { if (how === "lever") T.levers(me.id, { steer: 0, go: 1 }); const m = each(me, T); got = got === undefined ? m : fold(got, m); }); return got!;
});

test("put on the road and not sent: holding go sets it off as a set speed does; let go, it is given back and parks at the road's edge", () => {
  const w = put(), y = w.c.y; w.T.levers("me", { steer: 0, go: 1 }); w.T.step(); expect(lit(w.T, w.c)).toContain("head"); hold(w.T, "me", 8);
  const arrow = put(); arrow.T.speed("me", "road"); run(arrow.T, 8.1);
  expect(w.c.y - y).toBeGreaterThan(30); expect(Math.abs((w.c.y - y) - (arrow.c.y - y))).toBeLessThan(1); expect(w.c.free).toBeUndefined();
  expect(w.T.levers("me")).toBeUndefined(); run(w.T, 20);
  expect(w.c.v).toBe(0); expect(w.c.lat).toBeGreaterThan(1.5); expect(w.c.driven).toBe(false); expect(lit(w.T, w.c)).toEqual([]); expect(w.T.facts.some((f) => f.what === "arrived")).toBe(false);
});

test("let go after steering, and turned round with nowhere to go: a set speed and the go lever each drive it again", () => {
  const ways: [string, (T: Traffic) => void][] = [
    ["let go after steering", (T) => { hold(T, "me", 0.3); run(T, 0.3, () => T.levers("me", { steer: -0.5, go: 1 })); hold(T, "me", 6); T.levers("me"); run(T, 30); }],
    ["turned round", (T) => { T.turnRound("me"); run(T, 15); }],
  ];
  // let go after steering it stands beside its lane, and told a speed it goes back to it at walking pace first
  for (const [what, before] of ways) for (const how of ["set speed", "go lever"] as const) {
    const { T, c } = put(); before(T); const x = c.x, y = c.y; expect(c.v, what).toBe(0);
    if (how === "set speed") { T.speed("me", "road"); run(T, 8); } else hold(T, "me", 8);
    expect(Math.hypot(c.x - x, c.y - y), `${what}, then the ${how}`).toBeGreaterThan(20);
  }
});

test("held while it drives at a set speed: going on wants what the road allows; let go, it keeps the speed it was told", () => {
  const { T, c } = put(); T.speed("me", 30); run(T, 15); expect(Math.abs(c.v - 30 / 3.6)).toBeLessThan(0.3);
  hold(T, "me", 10); expect(c.v).toBeGreaterThan(40 / 3.6); T.levers("me"); run(T, 15);
  expect(Math.abs(c.v - 30 / 3.6)).toBeLessThan(0.3); expect(c.driven).toBe(true); expect(c.set).toBeCloseTo(30 / 3.6, 6);
});

test("after Space: holding go drives it, from where it was put as from driving; let go, it is as Space left it: parked at the edge, or in its lane", () => {
  for (const first of ["put", "driving"] as const) {
    const { T, c } = put(); if (first === "driving") { T.speed("me", "road"); run(T, 10); } T.speed("me"); T.hold("me"); run(T, 10); expect(c.v).toBe(0);
    const y = c.y; hold(T, "me", 8); expect(c.y - y, first).toBeGreaterThan(30); T.levers("me"); run(T, 20); expect(c.v).toBeLessThan(0.01);
    if (first === "put") { expect(c.lat).toBeGreaterThan(1.5); expect(c.driven).toBe(false); expect(lit(T, c)).toEqual([]); }
    else { expect(Math.abs(c.lat)).toBeLessThan(0.3); expect(c.driven).toBe(true); expect(lit(T, c)).toContain("brake"); }
  }
});

test("held towards a closed road and to the end of a dead end: it comes as near as the up arrow takes it, and never onto the one or past the other", () => {
  const R = roadsOf([road("residential", [-300, 0], [-100, 0]), road("residential", [-100, 0], [100, 0]), road("residential", [100, 0], [300, 0])]);
  const [lever, arrow] = both(() => { const T = traffic({ roads: R, seed: "g", cars: 0 }), me = T.unit("me", [-50, -1.7], { len: 6 }, 0) as Car; T.close(T.roadAt([200, 0])!); return { T, me }; }, 60,
    (me, T) => T.router.road(me.path[0]!) === T.roadAt([200, 0])! ? Infinity : me.x, Math.max) as [number, number];
  expect(lever).toBeLessThan(100); expect(arrow).toBeGreaterThan(85); expect(Math.abs(lever - arrow)).toBeLessThan(1);
  const [l2, a2] = both(() => { const T = traffic({ roads: roadsOf([road("residential", [0, -300], [0, 0])]), seed: "g", cars: 0 }), me = T.unit("me", [1.7, -100], { len: 6 }, Math.PI / 2) as Car; return { T, me }; }, 60,
    (me) => me.y, Math.max) as [number, number];
  expect(l2).toBeLessThan(0); expect(a2).toBeGreaterThan(-10); expect(Math.abs(l2 - a2)).toBeLessThan(1);
});

test("held behind a vehicle that stands in its lane, and at a give-way with a car on the main road: it stops for both", () => {
  const gaps = both(() => { const { T, c } = put(), o = T.unit("o", [1.9, -650], { len: 5 }, Math.PI / 2) as Car; T.speed("o", "road"); run(T, 1); T.speed("o"); run(T, 10); return { T, me: c }; }, 30,
    (me, T) => { const o = T.car("o")!; return { gap: o.y - me.y - me.half - o.half, v: me.v, touches: T.stats.touches }; }, (_, b) => b);
  expect(gaps[0]!.v).toBe(0); expect(gaps[0]!.gap).toBeGreaterThan(1); expect(gaps[0]!.gap).toBeLessThan(4); expect(Math.abs(gaps[0]!.gap - gaps[1]!.gap)).toBeLessThan(0.5); expect(gaps[0]!.touches).toBe(0);
  // put 25 m before the main road as a car on it comes at 50 km/h, 120 m away: it waits at the line, the other does not slow, and then
  // it takes the main road; held or told the speed of the road, the same to the millimetre
  const lines = [road("primary", [-400, 0], [0, 0]), road("primary", [0, 0], [200, 0]), road("residential", [0, -200], [0, 0]), road("residential", [0, 0], [0, 200])];
  const ways = (["lever", "arrow"] as const).map((how) => {
    const X = traffic({ roads: roadsOf(lines), seed: "g", cars: 0 }), main = X.unit("main", [-390, -1.9], { len: 5 }, 0) as Car; X.speed("main", "road"); while (main.x < -120) X.step();
    const me = X.unit("me", [1.7, -25], { len: 6 }, Math.PI / 2) as Car, at: string[] = []; let waited = 0, slowest = Infinity; if (how === "arrow") X.speed("me", "road"); else X.levers("me", { steer: 0, go: 1 });
    run(X, 30, () => { if (how === "lever") X.levers("me", { steer: 0, go: 1 }); if (me.y < -4 && me.v < 0.1 && main.x < 0) waited += 0.1; if (main.x < 0) slowest = Math.min(slowest, main.v); at.push(`${me.x.toFixed(3)} ${me.y.toFixed(3)}`); });
    return { waited, slowest, me, touches: X.stats.touches, at };
  });
  const [lever, arrow] = ways as [typeof ways[0], typeof ways[0]];
  expect(lever.waited).toBeGreaterThan(1); expect(lever.slowest).toBeGreaterThan(13); expect(lever.touches).toBe(0); expect(lever.me.x).toBeGreaterThan(50); expect(lever.at).toEqual(arrow.at);
});

test("a unit that was sent keeps its place to go: held and let go on the way, or sent while held, it arrives there", () => {
  const { T, c } = put(); T.send("me", [1.9, -300]); run(T, 5); hold(T, "me", 5); T.levers("me"); run(T, 60);
  expect(c.arrived).toBeDefined(); expect(Math.abs(c.y + 300)).toBeLessThan(10); expect(c.driven).toBe(false);
  // sent while the lever is held, then let go
  const b = put(); hold(b.T, "me", 5); expect(b.T.send("me", [1.9, 300])).toBeUndefined(); hold(b.T, "me", 3); b.T.levers("me"); run(b.T, 120);
  expect(Math.abs(b.c.y - 300)).toBeLessThan(10); expect(b.T.facts.filter((f) => f.what === "arrived").length).toBe(1);
});

test("arrived where it was sent, the place holds it no longer: the lever and a set speed drive it on, and let go after steering it is not driven back", () => {
  for (const how of ["lever", "set speed", "steered"] as const) {
    const { T, c } = put(); T.send("me", [1.9, -600]); run(T, 40); expect(c.arrived, how).toBeDefined(); const y = c.y;
    if (how === "lever") { hold(T, "me", 8); expect(c.y - y, how).toBeGreaterThan(30); }
    else if (how === "set speed") { T.speed("me", "road"); run(T, 8); expect(c.y - y, how).toBeGreaterThan(30); }
    else { hold(T, "me", 3); run(T, 0.5, () => T.levers("me", { steer: 0.2, go: 1 })); hold(T, "me", 3); T.levers("me"); run(T, 60); expect(c.y - y, how).toBeGreaterThan(20); expect(T.facts.filter((f) => f.what === "route").length, how).toBe(1); }
  }
});

test("turned round while the lever is held, or just after letting go: it turns and stands, and goes nowhere by itself", () => {
  for (const when of [-1, 0.5, 1.5]) {
    const { T, c } = put(); hold(T, "me", 6); if (when < 0) { T.turnRound("me"); hold(T, "me", -when); T.levers("me"); } else { T.levers("me"); run(T, when); T.turnRound("me"); }
    const y = c.y; let far = 0; run(T, 60, () => { far = Math.max(far, Math.abs(c.y - y)); });
    expect(Math.sin(c.h), `T at ${when} s`).toBeLessThan(-0.9); expect(far, `T at ${when} s`).toBeLessThan(40); expect(c.v).toBe(0); expect(T.facts.map((f) => f.what)).toEqual(["turned"]);
  }
});

test("let go in the last metres before the end of the roads known, while it still rolls: it stands at that end", () => {
  const lines: RoadLine[] = [{ line: [[-300, 0], [-100, 0]], kind: "residential" }, { line: [[-100, 0], [100, 0]], kind: "residential" }, { line: [[100, 0], [300, 0]], kind: "residential" }];
  const known = (): Roads => { const { parcel } = settled(lines), R = network(), roads = parcel.roads.filter((r: Stretch) => r.line.every(([x]) => x! <= 100.5)); addRoads(R, { roads, nodes: [...new Set(roads.flatMap((r: Stretch) => [r.a, r.b]))].filter((k) => Number(String(k).split(",")[0]) < 50) }); return R; };
  for (const before of [5, 3, 2]) {
    const T = traffic({ roads: known(), seed: "g", cars: 0 }), c = T.unit("me", [-250, -1.7], { len: 6 }, 0) as Car;
    for (let i = 0; i < 1500 && c.x < -100 - before - 3; i++) { T.levers("me", { steer: 0, go: 1 }); T.step(); }
    expect(c.v, `${before} m before`).toBeGreaterThan(1); expect(() => T.levers("me")).not.toThrow(); run(T, 30); expect(c.v).toBe(0); expect(c.x).toBeLessThan(-100);
  }
});
