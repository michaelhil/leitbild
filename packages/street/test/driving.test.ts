// Driving one vehicle by words and by hand, alone: a set speed, the next road left or right, turning round, steering and letting go.
import { expect, test } from "bun:test";
import { draw, onPiece, roadsOf, seedOf, traffic, type Car, type RoadLine, type Sign, type Traffic, type XY } from "../src/index.ts";

/** A road through these points, given east and north (the world's list has north as minus z). */
const road = (kind: string, ...pts: XY[]): RoadLine => ({ kind, line: pts.map(([e, n]) => [e, -n]) });
/** A quarter of a ring, its points to the mm so that the ring closes. */
const arc = (r: number, a0: number, a1: number): XY[] => Array.from({ length: 7 }, (_, i) => { const a = a0 + (a1 - a0) * i / 6, mm = (v: number) => Math.round(v * 1000) / 1000 + 0; return [mm(r * Math.cos(a)), mm(r * Math.sin(a))]; });
const run = (T: Traffic, secs: number, each?: (i: number) => void) => { for (let i = 0; i < secs * 10; i++) { T.step(); each?.(i); } };
/** The vehicle a person drives, on the lane going north at `at`, told to keep what the road allows. */
/** m: so far on, one that began at the road's edge (1.6 m aside) is on its lane (0.3 m sideways for each metre). */ const OUT = 6;
const drive = (T: Traffic, at: XY = [1.7, -150], h = Math.PI / 2) => { const c = T.unit("me", at, { len: 4.5 }, h); if (typeof c === "string") throw new Error(c); expect(T.speed("me", "road")).toBeUndefined(); return c; };
/** Which way it went from the junction at (0, 0). */
const went = (c: Car) => Math.abs(c.x) > Math.abs(c.y) ? (c.x > 0 ? "east" : "west") : (c.y > 0 ? "north" : "south");
const arms = (kind = "residential", which = "nesw") => [...which].map((d) => road(kind, [0, 0], ({ n: [0, 200], e: [200, 0], s: [0, -200], w: [-200, 0] } as Record<string, XY>)[d]!));
/** Driven from 150 m south of the junction for 40 s, with this said first. */
const take = (lines: RoadLine[], say?: (T: Traffic) => unknown) => { const T = traffic({ roads: roadsOf(lines), seed: "d", cars: 0 }), c = drive(T); say?.(T); run(T, 40); return { T, c, way: went(c) }; };

test("at a crossroads: nothing chosen goes straight on, left goes left, right goes right", () => {
  expect(take(arms()).way).toBe("north");
  expect(take(arms(), (T) => T.turn("me", "left")).way).toBe("west");
  expect(take(arms(), (T) => T.turn("me", "right")).way).toBe("east");
});

test("at a T: nothing chosen takes the right; left takes the left", () => {
  expect(take(arms("residential", "esw")).way).toBe("east");
  expect(take(arms("residential", "esw"), (T) => T.turn("me", "left")).way).toBe("west");
});

test("where the main road goes nearly straight on and a smaller one forks left: nothing chosen keeps to the main road, left takes the fork, right stays on and waits for the next road on the right", () => {
  const lines = [road("primary", [0, -200], [0, 0]), road("primary", [0, 0], [14, 200]), road("residential", [0, 0], [-90, 190]), road("primary", [14, 200], [200, 200]), road("primary", [14, 200], [14, 400])];
  const own = take(lines), left = take(lines, (T) => T.turn("me", "left")), right = take(lines, (T) => T.turn("me", "right"));
  expect(own.c.x).toBeGreaterThan(5); expect(own.c.y).toBeGreaterThan(150);
  expect(left.c.x).toBeLessThan(-30);
  expect(right.c.x).toBeGreaterThan(40); expect(right.c.y).toBeGreaterThan(190); expect(right.c.choice).toBeUndefined();
});

test("a roundabout: nothing chosen goes straight across, right takes the first way out, left the third", () => {
  const ring = [road("residential", ...arc(20, -Math.PI / 2, 0)), road("residential", ...arc(20, 0, Math.PI / 2)), road("residential", ...arc(20, Math.PI / 2, Math.PI)), road("residential", ...arc(20, Math.PI, 1.5 * Math.PI))].map((r) => ({ ...r, round: true as const, oneway: 1 }));
  const lines = [...ring, road("residential", [0, -200], [0, -20]), road("residential", [20, 0], [200, 0]), road("residential", [0, 20], [0, 200]), road("residential", [-20, 0], [-200, 0])];
  expect(take(lines).way).toBe("north"); expect(take(lines, (T) => T.turn("me", "right")).way).toBe("east"); expect(take(lines, (T) => T.turn("me", "left")).way).toBe("west");
});

test("two side roads 8 m apart are one junction: left and right take them, nothing chosen goes straight on", () => {
  const lines = [road("residential", [0, -200], [0, 0]), road("residential", [0, 0], [0, 8]), road("residential", [0, 8], [0, 200]), road("residential", [0, 0], [-200, 0]), road("residential", [0, 8], [200, 8])];
  expect(take(lines).way).toBe("north"); expect(take(lines, (T) => T.turn("me", "left")).way).toBe("west"); expect(take(lines, (T) => T.turn("me", "right")).way).toBe("east");
});

test("chosen too late for this junction, it takes the next road on that side; chosen far away, the first; taken back, nothing is chosen", () => {
  const lines = [road("primary", [0, -400], [0, 0]), road("primary", [0, 0], [0, 150]), road("primary", [0, 150], [0, 400]), ...[0, 150].flatMap((n) => [road("residential", [0, n], [-200, n]), road("residential", [0, n], [200, n])])];
  const T = traffic({ roads: roadsOf(lines), seed: "d", cars: 0 }), c = drive(T, [1.7, -390]); let pressed = false, took = false, here = false;
  run(T, 60, () => { if (!pressed && c.y > -14 && c.y < -10) { pressed = true; T.turn("me", "left"); } if (c.x < -30 && c.y > 140) took = true; if (c.x < -30 && Math.abs(c.y) < 10) here = true; });
  expect(pressed).toBe(true); expect(took).toBe(true); expect(here).toBe(false);
  const far = take(lines, (T) => T.turn("me", "left")); expect(far.c.x).toBeLessThan(-30); expect(far.c.y).toBeLessThan(10);
  const back = take(lines, (T) => { T.turn("me", "left"); T.step(); T.turn("me"); }); expect(Math.abs(back.c.x)).toBeLessThan(3);
});

test("pressed while it stands at the junction's line, the choice is for this junction", () => {
  const T = traffic({ roads: roadsOf(arms()), seed: "d", cars: 0 }), c = T.unit("me", [1.7, -9], { len: 4.5 }, Math.PI / 2) as Car; T.speed("me"); run(T, 2);
  expect(c.v).toBe(0); expect(T.lanes.pieces[c.path[0]!]!.kind).toBe("lane"); T.turn("me", "left"); T.speed("me", "road"); run(T, 30); expect(went(c)).toBe("west");
});

test("a choice before a dead end: the road ends with no side road, it turns round there, and the choice goes out", () => {
  const T = traffic({ roads: roadsOf([road("residential", [0, -200], [0, 0]), road("residential", [0, 0], [0, 100]), road("residential", [0, 0], [200, 0])]), seed: "d", cars: 0 }), c = drive(T); T.turn("me", "left");
  run(T, 60); expect(c.choice).toBeUndefined(); run(T, 40); expect(went(c)).not.toBe("west");
});

test("its set speed: what the road allows, a number, and none: then it stands on its lane, never at the edge", () => {
  const T = traffic({ roads: roadsOf([road("primary", [0, -600], [0, 600])]), seed: "d", cars: 0 }), c = drive(T, [1.9, -590]); run(T, 30); expect(c.v).toBeGreaterThan(13); expect(c.v).toBeLessThan(14.2);
  T.speed("me", 40); run(T, 15); expect(Math.abs(c.v - 40 / 3.6)).toBeLessThan(0.3);
  T.speed("me"); run(T, 20); expect(c.v).toBeLessThan(0.01); run(T, 10); expect(Math.abs(c.lat)).toBeLessThan(0.1);
  expect(T.ahead("me")!.allows).toBeCloseTo(50 / 3.6, 1); expect(T.speed("me", -5)).toBeDefined();
});

test("the way drawn ahead is the way it then drives, through junctions, with a side chosen", () => {
  for (const side of [undefined, "left", "right"] as const) {
    const T = traffic({ roads: roadsOf(arms()), seed: "d", cars: 0 }), c = drive(T, [1.7, -60]); if (side) T.turn("me", side); T.step();
    // measured from where it has pulled out of the road's edge (OUT m on) until it reaches the end of what was drawn
    const shown = T.ahead("me", 120)!.points, x0 = c.x, y0 = c.y; let worst = 0, through = false;
    run(T, 25, () => { if (through || Math.hypot(c.x - x0, c.y - y0) < OUT) return; if (Math.hypot(c.x - shown.at(-1)![0], c.y - shown.at(-1)![1]) < 3) { through = true; return; } worst = Math.max(worst, Math.min(...shown.map(([x, y]) => Math.hypot(x - c.x, y - c.y)))); });
    expect(through).toBe(true);
    expect(worst).toBeLessThan(1.2);
  }
});

test("steered off its lane at 50 km/h and let go, it steers itself back and drives on; far from any road it stands where it is", () => {
  const T = traffic({ roads: roadsOf([road("primary", [0, -800], [0, 800])]), seed: "d", cars: 0 }), c = drive(T, [1.9, -790]); run(T, 40);
  T.levers("me", { steer: 0.4, go: 0 }); run(T, 1.5); expect(c.free).toBeDefined(); const off = c.x; T.levers("me"); let slow = 99;
  run(T, 15, () => { slow = Math.min(slow, c.v); }); expect(off).toBeLessThan(0.5); expect(c.free).toBeUndefined(); expect(slow).toBeGreaterThan(10); expect(Math.abs(c.lat)).toBeLessThan(0.3);
  T.levers("me", { steer: 1, go: 0.5 }); run(T, 6); T.levers("me", { steer: 0, go: 0.3 }); run(T, 3); T.levers("me"); run(T, 20);
  if (Math.abs(c.x) > 10) { expect(c.free).toBeDefined(); expect(c.v).toBe(0); }
});

test("steered at 50 km/h and let go with no speed set, it slows to a stand, its wheels straight, and goes nowhere the person did not steer it", () => {
  const T = traffic({ roads: roadsOf([road("primary", [0, -800], [0, 800])]), seed: "d", cars: 0 }), c = drive(T, [1.9, -790]); run(T, 40); T.speed("me");
  T.levers("me", { steer: -0.4, go: 1 }); run(T, 0.8); T.levers("me"); run(T, 1); const h = c.h, v = c.v; run(T, 1); expect(c.free).toBeDefined(); expect(c.v).toBeLessThan(v - 1); expect(Math.abs(c.h - h)).toBeLessThan(0.02);
  run(T, 15); expect(c.v).toBe(0);
});

test("steering is gentler the faster it goes", () => {
  const T = traffic({ roads: roadsOf([road("trunk", [0, -2000], [0, 2000])]), seed: "d", cars: 0 }), c = drive(T, [1.9, -1990]); run(T, 40);
  const v = c.v; T.levers("me", { steer: 1, go: 0.2 }); let h = c.h, most = 0; run(T, 3, () => { most = Math.max(most, Math.abs(c.h - h) / 0.1 * c.v); h = c.h; }); expect(v).toBeGreaterThan(15); expect(most).toBeLessThan(5);
});

test("on its lane, holding go drives on its own way by all its rules; holding brake stops it, and held on, backs it off the lane", () => {
  const T = traffic({ roads: roadsOf(arms()), seed: "d", cars: 0 }), c = drive(T, [1.7, -100]); T.speed("me"); run(T, 3);
  T.levers("me", { steer: 0, go: 1 }); run(T, 8); expect(c.free).toBeUndefined(); expect(c.v).toBeGreaterThan(4);
  T.levers("me", { steer: 0, go: -1 }); run(T, 4); expect(c.v).toBe(0); T.levers("me", { steer: 0, go: -1 }); run(T, 2); expect(c.free).toBeDefined(); expect(c.free!.v).toBeLessThan(0);
});

test("told to turn round while driving, it stops first, turns, and drives on the other way", () => {
  const T = traffic({ roads: roadsOf([road("residential", [0, -600], [0, 600])]), seed: "d", cars: 0 }), c = drive(T, [1.7, -500]); run(T, 20);
  expect(T.turnRound("me")).toBeUndefined(); const y = c.y; let turnedAt = 0; run(T, 10, () => { if (c.turning && !turnedAt) turnedAt = c.y; });
  expect(turnedAt).toBeGreaterThan(y); run(T, 30); expect(Math.sin(c.h)).toBeLessThan(-0.9); expect(c.v).toBeGreaterThan(5);
  expect(traffic({ roads: roadsOf([{ ...road("residential", [0, -600], [0, 600]), oneway: 1 }]), seed: "d", cars: 0 }).turnRound("x")).toContain("no vehicle");
});

test("held by hand on a bridge, it is on the bridge: a car passing under it neither touches it nor brakes for it", () => {
  const lines = [{ ...road("primary", [-300, 0], [300, 0]), bridge: true }, road("primary", [0, -300], [0, 300])];
  const T = traffic({ roads: roadsOf(lines), seed: "d", cars: 0 }), me = T.unit("me", [-100, -1.9], { len: 4.5 }, 0) as Car, other = T.unit("other", [1.9, -100], { len: 4.5 }, Math.PI / 2) as Car;
  T.speed("me", 36); T.speed("other", 36); run(T, 3); T.levers("me", { steer: 0.01, go: 0.3 }); let slow = 99;
  run(T, 15, (i) => { if (i > 40) slow = Math.min(slow, other.v); }); expect(me.free).toBeDefined(); expect(T.stats.touches).toBe(0); expect(slow).toBeGreaterThan(8);
});

test("a person's vehicle with no set speed stands in its lane and is not overtaken as if parked; kept and begun again it goes on the same", () => {
  const R = roadsOf(arms()), T = traffic({ roads: R, seed: "d", cars: 0 }), c = drive(T, [1.7, -150]); T.turn("me", "left"); run(T, 5);
  const again = traffic({ roads: R, seed: "d", cars: 0, kept: T.kept() }); run(T, 30); run(again, 30); expect(again.kept()).toBe(T.kept()); expect(went(c)).toBe("west");
  T.speed("me"); run(T, 20); expect(c.v).toBeLessThan(0.01); expect(Math.abs(c.lat)).toBeLessThan(0.1);
});

test("the road straight on closed while it comes: it takes the right", () => {
  const R = roadsOf(arms()), north = R.edges.find((e) => e.line.at(-1)![1] > 150)!.piece;
  const T = traffic({ roads: R, seed: "d", cars: 0 }), a = drive(T); run(T, 5); T.close(north); run(T, 35); expect(went(a)).toBe("east");
});

const place = async (name: string) => { const d = await Bun.file(new URL(`../fixtures/${name}-roads.json`, import.meta.url)).json() as { roads: RoadLine[]; signs: Sign[] }; return roadsOf(d.roads, d.signs); };
/** A point in the middle of a lane of a road that is no service road, drawn by a keyed chance. */
const somewhere = (T: Traffic, k: number) => { const lanes = T.lanes.pieces.filter((p) => p.kind === "lane" && !T.roads.edges[p.edge]!.minor && p.len > 60), p = lanes[Math.floor(draw(seedOf("somewhere"), k) * lanes.length)]!; return onPiece(p, p.len / 2); };

test("the way drawn ahead is the way it then drives, at 150 places at Halden and 150 at Aurland, with nothing, left or right chosen", async () => {
  for (const name of ["halden", "aurland"]) {
    const T = traffic({ roads: await place(name), seed: "d", cars: 0 }); let worst = 0, where = "";
    for (let k = 0; k < 150; k++) {
      const q = somewhere(T, k), c = T.unit("me", [q.x, q.y], { len: 4.5 }, q.h) as Car, side = (["left", "right", undefined] as const)[k % 3];
      T.speed("me", "road"); if (side) T.turn("me", side); T.step(); const shown = T.ahead("me", 120)!.points, end = shown.at(-1)!, x0 = c.x, y0 = c.y;
      for (let i = 0; i < 300; i++) { T.step(); if (Math.hypot(c.x - end[0], c.y - end[1]) < 3) break; if (Math.hypot(c.x - x0, c.y - y0) < OUT) continue; const d = Math.min(...shown.map(([x, y]) => Math.hypot(x - c.x, y - c.y))); if (d > worst) { worst = d; where = `${name} ${k} (${q.x.toFixed(0)}, ${q.y.toFixed(0)}) ${side ?? "nothing"}`; } }
      T.remove("me");
    }
    if (worst >= 1.2) console.log(`the furthest from the way drawn: ${worst.toFixed(2)} m, at ${where}`); expect(worst).toBeLessThan(1.2);
  }
});

test("ten minutes of random words among 45 cars at Halden: the person's car touches nobody, and nobody stands a minute", async () => {
  const T = traffic({ roads: await place("halden"), seed: "w", cars: 45 }), q = somewhere(T, 999), me = T.unit("me", [q.x, q.y], { len: 4.5 }, q.h) as Car, k0 = seedOf("words");
  const level = (c: Car) => c.free ? c.level : T.lanes.pieces[c.path[0]!]!.level;
  T.speed("me", "road"); const still = new Map<Car, number>(); let told = false, hands = 0, worst = 0, worstMe = 0, near = 99; const said = new Set<number>();
  for (let i = 0; i < 6000; i++) {
    if (hands > 0 && --hands === 0) T.levers("me");
    if (i % 40 === 0) {
      if (told) { T.go("me"); T.speed("me", "road"); told = false; } // a word to stand lasts until the next word
      const w = Math.floor(draw(k0, i) * 9), x = draw(k0, i, 1); said.add(w);
      if (w === 0) T.speed("me", "road"); else if (w === 1) T.speed("me", 20 + 5 * Math.floor(x * 9)); else if (w === 2) { T.speed("me"); told = true; }
      else if (w === 3) T.turn("me", "left"); else if (w === 4) T.turn("me", "right"); else if (w === 5) T.turn("me"); else if (w === 6) T.turnRound("me");
      else if (w === 7) { T.levers("me", { steer: x < 0.5 ? 0.3 : -0.3, go: 0.4 }); hands = 10; } else { T.hold("me"); told = true; }
    }
    T.step();
    for (const c of T.cars) { const s = c.v < 0.05 ? (still.get(c) ?? 0) + 0.1 : 0; still.set(c, s); if (c === me) { if (!told && !me.free) worstMe = Math.max(worstMe, s); } else { worst = Math.max(worst, s); if (level(c) === level(me)) near = Math.min(near, Math.hypot(c.x - me.x, c.y - me.y)); } }
  }
  expect(said.size).toBe(9); expect(near).toBeGreaterThan(2); expect(worst).toBeLessThan(60); expect(worstMe).toBeLessThan(60);
}, 60_000);
