// The traffic bar: a test place for half an hour at several numbers of cars, one seed each run. Prints one line of JSON per run.
// bun tools/bar.ts <place> <seed> <cars...>      e.g. bun tools/bar.ts halden 17 45 90 120   (ROADS=wet|snow|ice, SECS=600)
import { roadsOf, traffic, km, type Conditions, type RoadLine, type Sign } from "../src/index.ts";
const [place = "halden", seed = "17", ...counts] = process.argv.slice(2), secs = Number(process.env.SECS ?? 1800);
const data = (await Bun.file(new URL(`../fixtures/${place}-roads.json`, import.meta.url)).json()) as { roads: RoadLine[]; signs?: Sign[] };
const t0 = performance.now(), R = roadsOf(data.roads, data.signs ?? []), built = performance.now() - t0;
for (const n of counts.length ? counts.map(Number) : [45]) {
  const conditions = (process.env.ROADS ?? "dry") as Conditions, t1 = performance.now(), T = traffic({ roads: R, seed, cars: n, conditions }), ready = performance.now() - t1;
  const still = new Float64Array(T.cars.length), longest = new Float64Array(T.cars.length), t2 = performance.now();
  for (let i = 0; i < secs * 10; i++) { T.step(); T.cars.forEach((c, k) => { still[k] = c.v < 0.05 ? still[k]! + 0.1 : 0; longest[k] = Math.max(longest[k]!, still[k]!); }); }
  const ms = performance.now() - t2, over = [...longest].filter((s) => s >= 60).length;
  console.log(JSON.stringify({ place, seed, roads: conditions, asked: n, placed: T.cars.length, seconds: secs, longestStill: +Math.max(0, ...longest).toFixed(1), carsStill60: over, standingAtEnd60: [...still].filter((s) => s >= 60).length,
    kmDriven: +T.stats.km.toFixed(1), touches: T.stats.touches, touchesPer1000km: +(T.stats.touches / Math.max(1e-9, T.stats.km) * 1000).toFixed(2), zones: T.stats.zones, gave: T.stats.gave, longestWait: +T.stats.longestWait.toFixed(1), hard: T.stats.hard,
    roadKm: +km(R).toFixed(1), pieces: T.lanes.pieces.length, buildMs: Math.round(built + ready), msPerStep: +(ms / secs / 10).toFixed(3) }));
}
