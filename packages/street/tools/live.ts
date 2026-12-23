// The traffic as it plays about a visitor or in a scene: background cars kept within a ring (`wake`), and vehicles that drive among them
// without looking at them, as a scene's units do. One line of JSON per seed.
// bun tools/live.ts <place> <minutes> <radius m> <cars a km> <most> <units> <seeds...>     e.g. bun tools/live.ts halden 60 2000 2 120 4 17 23 29
// SIGHT=<m> how near the middle nobody comes or goes (left out: as the page has it; a scene has 0).
// cleared: cars taken away because they stood too long. stuckCarsAtEnd: how many of those there drove less than 50 m in their last minute.
// overlaps: how often a unit's body lay in a car's (two within 2 s are one), and that for every ten minutes a unit drove. A unit is taken
// 1 m further left while it goes past cars that have pulled over, as Synergon's page draws it (apps/synergon/worlds/norway/moving.ts `passes`).
import { onPiece, roadsOf, traffic, draw, seedOf, type Body, type RoadLine, type Sign, type XY } from "../src/index.ts";
const [place = "halden", minutes = "30", radius = "450", perKm = "2", most = "60", many = "0", ...seeds] = process.argv.slice(2), r = Number(radius);
const data = (await Bun.file(new URL(`../fixtures/${place}-roads.json`, import.meta.url)).json()) as { roads: RoadLine[]; signs?: Sign[] };
const real = ((await Bun.file(new URL("../fixtures/give-way-signs.json", import.meta.url)).json()) as Record<string, Sign[]>)[place] ?? [], R = () => roadsOf(data.roads, [...(data.signs ?? []), ...real]);
const LONG = 6, WIDE = 2, CAR = 1.8;
interface Shape { x: number; y: number; h: number; half: number; side: number }
/** Whether two bodies lie in one another: no line along either's sides parts them. */
const overlap = (a: Shape, b: Shape) => [a.h, a.h + Math.PI / 2, b.h, b.h + Math.PI / 2].every((t) => { const c = Math.cos(t), s = Math.sin(t), reach = (q: Shape) => Math.abs(Math.cos(q.h - t)) * q.half + Math.abs(Math.sin(q.h - t)) * q.side; return Math.abs((b.x - a.x) * c + (b.y - a.y) * s) < reach(a) + reach(b); });
for (const seed of seeds.length ? seeds : ["17"]) {
  const sight = process.env.SIGHT === undefined ? {} : { sight: Number(process.env.SIGHT) }, T = traffic({ roads: R(), seed, cars: 0, perKm: Number(perKm), most: Number(most) }), alone = traffic({ roads: R(), seed, cars: 0 }), us = seedOf(`${seed}:units`);
  T.wake([{ x: 0, y: 0, r, ...sight }]);
  const lanes = alone.lanes.pieces.filter((p) => p.kind === "lane" && !alone.roads.edges[p.edge]!.minor && p.len > 30 && Math.hypot(onPiece(p, p.len / 2).x, onPiece(p, p.len / 2).y) < r);
  const to = (n: number): XY => { const p = lanes[Math.floor(draw(us, n) * lanes.length)]!, q = onPiece(p, p.len / 2); return [q.x, q.y]; };
  // each unit drives to a place with blue lights, stands there for two minutes, and drives back without: in a town of its own, which has nobody else in it
  const units = Array.from({ length: Number(many) }, (_, i) => ({ id: `u${i}`, n: i * 1000, left: 0, since: undefined as number | undefined, blue: false, away: false })), send = (u: typeof units[number]) => { u.blue = u.away = !u.away; for (let k = 0; k < 20; k++) if (!alone.send(u.id, to(u.n++), { blue: u.blue })) return; };
  for (const u of units) { for (let k = 0; k < 20; k++) if (typeof alone.unit(u.id, to(u.n++), { len: LONG, top: 38 }) !== "string") break; send(u); }
  const last = new Map<string, number>(), trail = new Map<string, [number, number, number][]>(); let overlaps = 0, standing = 0, driven = 0, worst = 0, sum = 0, slowest = 0; const t0 = performance.now(), end = Number(minutes) * 600;
  for (let k = 0; k < end; k++) {
    alone.step(); const bodies: (Body & { id: string })[] = [];
    for (const u of units) {
      const c = alone.car(u.id)!; if (c.arrived !== undefined) { u.since ??= k; if (k - u.since > 1200) { u.since = undefined; send(u); } }
      if (c.v > 1) driven += .1;
      // told on the middle of the road, as a scene's routes run
      bodies.push({ id: u.id, x: c.x - Math.sin(c.h) * 1.6, y: c.y + Math.cos(c.h) * 1.6, h: c.h, half: LONG / 2, v: c.v, road: { ...(u.blue && c.v > 1 ? { blue: true } : {}), way: alone.ahead(u.id)?.points.slice(1) ?? [] } });
    }
    T.others(bodies); const s0 = performance.now(); T.step(); slowest = Math.max(slowest, performance.now() - s0);
    for (const u of units) {
      const c = alone.car(u.id)!, cos = Math.cos(c.h), sin = Math.sin(c.h), by = T.cars.some((o) => { const du = o.x - c.x, dv = o.y - c.y, along = du * cos + dv * sin; return o.lat > .9 && along > -8 && along < 25 && Math.abs(du * sin - dv * cos) < 7 && Math.cos(o.h - c.h) > .3; });
      u.left += Math.max(-.08, Math.min(.08, (by ? 1 : 0) - u.left)); const x = c.x - sin * u.left, y = c.y + cos * u.left;
      for (const o of T.cars) if (Math.abs(o.x - x) < 8 && Math.abs(o.y - y) < 8 && overlap({ x, y, h: c.h, half: LONG / 2, side: WIDE / 2 }, { x: o.x, y: o.y, h: o.h, half: o.half, side: CAR / 2 })) { const key = `${u.id} ${o.id}`; if (k - (last.get(key) ?? -Infinity) > 20) { if (c.v > 1) overlaps++; else standing++; } last.set(key, k); }
    }
    if (k % 10 === 0) { sum += T.cars.length; for (const c of T.cars) worst = Math.max(worst, c.still); if (k > end - 610) for (const c of T.cars) { const l = trail.get(c.id); if (l) l.push([c.x, c.y, k]); else trail.set(c.id, [[c.x, c.y, k]]); } }
  }
  const here = new Set(T.cars.map((c) => c.id)), far = [...trail].filter(([id, l]) => here.has(id) && l.length > 55).map(([, l]) => l.reduce((m, p, i) => m + (i ? Math.hypot(p[0] - l[i - 1]![0], p[1] - l[i - 1]![1]) : 0), 0));
  console.log(JSON.stringify({ place, seed, minutes: Number(minutes), carsMean: +(sum / (end / 10)).toFixed(1), carsAtEnd: T.cars.length, watchedLastMinute: far.length, stuckCarsAtEnd: far.filter((m) => m < 50).length, metresLastMinuteMean: Math.round(far.reduce((a, b) => a + b, 0) / Math.max(1, far.length)), longestStillS: +worst.toFixed(1), cleared: T.cleared, touches: T.stats.touches, km: +T.stats.km.toFixed(1),
    ...(units.length ? { units: units.length, unitMinutesDriven: +(driven / 60).toFixed(1), overlaps, overlapsPerTenMinutes: +(overlaps / Math.max(1e-9, driven / 600)).toFixed(2), overlapsWhileStanding: standing } : {}), msPerStep: +((performance.now() - t0) / end).toFixed(3), slowestStepMs: +slowest.toFixed(1) }));
}
