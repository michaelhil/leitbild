// The traffic bar: a test place for half an hour at several numbers of cars, one seed each run. Prints one line of JSON per run.
// bun tools/bar.ts <place> <seed> <cars...>      e.g. bun tools/bar.ts halden 17 45 90 120   (ROADS=wet|snow|ice, SECS=600)
// SIGNS=real adds the give-way and stop signs of the national road database (fixtures/give-way-signs.json).
// UNITS=n adds n units on planned trips among the cars: each is sent to a place at least 800 m away, every other one with blue lights,
// and after 20 s on scene to the next. Their trips, how late they came against what they were told, and how long they stood are reported.
import { roadsOf, traffic, km, draw, seedOf, onPiece, type Conditions, type RoadLine, type Sign, type XY } from "../src/index.ts";
const [place = "halden", seed = "17", ...counts] = process.argv.slice(2), secs = Number(process.env.SECS ?? 1800), units = Number(process.env.UNITS ?? 0);
const data = (await Bun.file(new URL(`../fixtures/${place}-roads.json`, import.meta.url)).json()) as { roads: RoadLine[]; signs?: Sign[] };
const real = process.env.SIGNS === "real" ? ((await Bun.file(new URL("../fixtures/give-way-signs.json", import.meta.url)).json()) as Record<string, Sign[]>)[place] ?? [] : [];
const t0 = performance.now(), R = roadsOf(data.roads, [...(data.signs ?? []), ...real]), built = performance.now() - t0;
for (const n of counts.length ? counts.map(Number) : [45]) {
  const conditions = (process.env.ROADS ?? "dry") as Conditions, t1 = performance.now(), T = traffic({ roads: R, seed, cars: n, conditions }), ready = performance.now() - t1;
  // the units' places: lanes of the main roads, drawn by a keyed chance
  const lanes = T.lanes.pieces.filter((p) => p.kind === "lane" && !R.edges[p.edge]!.minor && p.len > 30), us = seedOf(`${seed}:units`);
  const pointOf = (k: number, i: number): XY => { const p = lanes[Math.floor(draw(us, k, i) * lanes.length)]!, q = onPiece(p, p.len / 2); return [q.x, q.y]; };
  const trips = new Map<string, { k: number; sent: number; said: number; lateness: number[]; since?: number }>();
  const next = (id: string) => {
    const u = T.car(id)!, tr = trips.get(id)!;
    for (let tries = 0; tries < 50; tries++) { const to = pointOf(tr.k++, 1); if (Math.hypot(to[0] - u.x, to[1] - u.y) < 800) continue; if (!T.send(id, to, { blue: Number(id.slice(4)) % 2 === 0 })) break; }
    const f = T.facts.findLast((x) => x.car === id); tr.sent = T.t; tr.said = f?.what === "route" ? f.seconds ?? 0 : 0; tr.since = undefined;
  };
  for (let i = 0; i < units; i++) { const id = `unit${i}`; if (typeof T.unit(id, pointOf(1000 + i, 0), { len: 6.1, top: 38 }) === "string") continue; trips.set(id, { k: i * 1000, sent: 0, said: 0, lateness: [] }); next(id); }
  let seen = 0;
  const still = new Float64Array(T.cars.length), longest = new Float64Array(T.cars.length), t2 = performance.now();
  for (let i = 0; i < secs * 10; i++) {
    T.step();
    T.cars.forEach((c, k) => { still[k] = c.v < 0.05 && c.arrived === undefined ? still[k]! + 0.1 : 0; longest[k] = Math.max(longest[k]!, still[k]!); });
    for (; seen < T.facts.length; seen++) { const f = T.facts[seen]!, tr = trips.get(f.car); if (tr && f.what === "arrived") { tr.lateness.push(T.t - tr.sent - tr.said); tr.since = T.t; } }
    for (const [id, tr] of trips) if (tr.since !== undefined && T.t - tr.since >= 20) next(id);
  }
  const ms = performance.now() - t2, over = [...longest].filter((s) => s >= 60).length, late = [...trips.values()].flatMap((t) => t.lateness);
  const unitIx = T.cars.map((c, k) => (c.unit ? k : -1)).filter((k) => k >= 0);
  console.log(JSON.stringify({ place, seed, roads: conditions, ...(real.length ? { realSigns: real.length } : {}), asked: n, placed: T.cars.length - unitIx.length, units, seconds: secs, longestStill: +Math.max(0, ...longest).toFixed(1), carsStill60: over, standingAtEnd60: [...still].filter((s) => s >= 60).length,
    kmDriven: +T.stats.km.toFixed(1), touches: T.stats.touches, touchesPer1000km: +(T.stats.touches / Math.max(1e-9, T.stats.km) * 1000).toFixed(2), zones: T.stats.zones, gave: T.stats.gave, longestWait: +T.stats.longestWait.toFixed(1), hard: T.stats.hard,
    ...(units ? { trips: late.length, lateMeanS: +(late.reduce((a, b) => a + b, 0) / Math.max(1, late.length)).toFixed(1), lateWorstS: +Math.max(0, ...late).toFixed(1), unitLongestStill: +Math.max(0, ...unitIx.map((k) => longest[k]!)).toFixed(1), blocked: T.facts.filter((f) => f.what === "blocked").length } : {}),
    roadKm: +km(R).toFixed(1), pieces: T.lanes.pieces.length, buildMs: Math.round(built + ready), msPerStep: +(ms / secs / 10).toFixed(3) }));
}
