// A vehicle that somebody else moves, as it is seen here: its places (./track.ts) turned into where it stands, on this map's roads or in the air, and its model
// put there, wheels, steering and rotors with it. Nobody is steered here and nothing goes back. ./others.ts keeps one for every vehicle told of; ./ride.ts sits in one.
// The way told is the middle line of another copy of the roads, of another day than this map's; so on the ground the vehicle goes in the right-hand lane
// of this map's nearest road that runs the same way, and where there is none, on the line told. In the air it goes along the line told, over the ground.
import type { Seen as Look } from "./chase.ts"; import { seated } from "./drive.ts"; import { settings } from "./settings.ts"; import type { Spot } from "./visit.ts"; import { national } from "../../packages/ground/frame.ts"; import { Track, type Flat, type Place } from "./track.ts"; import { vehicle, type Vehicle } from "./vehicle.ts"; import { WIDE, type Way } from "./ways.ts"; import type { World } from "./world.ts";

/** m: how far from the line told a road of this map may lie to be the one it means; and how far ahead and behind the path is evened out, so that a corner of the map's line becomes a bend. */
const NEAR = 14, SPREAD = 8; /** m: a vehicle that stands beside the road and is on no way is drawn at the roadside if one is this near (a station is a point on the map, often inside a house). */ const PARKED = 120;
const CELL = 100, KEEP = 4;
/** In the air: m over the ground, m/s up and down. It rises before it sets off, as its first metres are known by then, and sinks where it stops. */
export const HIGH = 60, RISE = 15, SINK = 6; /** rad/s: how fast its rotors are drawn turning; the real ones are a blur. */ export const SPIN = 40;
/** What a flying unit is shown as when its kind names nothing: the library's aircraft that rises and lands upright. */ const DRONE = "vtol-surveillance-aircraft";
/** What a road of this map says for a point near it: the road, how far along it (m) and the way the vehicle goes in the traffic's own lane. */
interface On { way: Way; along: number; at: Flat; /** Along the road as travelled, a unit vector; 1 as the road was drawn, -1 against it. */ dir: Flat; sense: number; off: number }

/** The roads that have come, found by place: each stretch between two points under the squares of CELL metres it crosses. */
export class Roads {
  private readonly cells = new Map<string, [string, number, number][]>(); private readonly had = new Set<string>();
  constructor(private readonly ways: ReadonlyMap<string, Way>) {}
  private take() { if (this.had.size === this.ways.size) return; for (const [key, w] of this.ways) { if (this.had.has(key)) continue; this.had.add(key); if (!WIDE[w.kind] || w.closed) continue; const l = w.line; let run = 0; for (let k = 2; k < l.length; k += 2) { const [a, b, c, d] = [l[k - 2]! / 100, l[k - 1]! / 100, l[k]! / 100, l[k + 1]! / 100]; for (let i = Math.floor(Math.min(a, c) / CELL); i <= Math.floor(Math.max(a, c) / CELL); i++) for (let j = Math.floor(Math.min(b, d) / CELL); j <= Math.floor(Math.max(b, d) / CELL); j++) { const q = i + "/" + j, list = this.cells.get(q); if (list) list.push([key, k, run]); else this.cells.set(q, [[key, k, run]]); } run += Math.hypot(c - a, d - b); } } }
  /** The road nearest to a point within `most` metres; with `dir`, of those that run that way (a one-way road never against it). `on`: the road it was on, kept to
   *  unless another lies KEEP metres nearer, so that a side road beside it draws nobody over. */
  near([e, n]: Flat, most: number, dir?: Flat, on?: Way): On | undefined {
    this.take(); let best: On | undefined, least = Infinity; const seen = new Set<string>();
    for (let i = Math.floor((e - most) / CELL); i <= Math.floor((e + most) / CELL); i++) for (let j = Math.floor((n - most) / CELL); j <= Math.floor((n + most) / CELL); j++) for (const [key, k, run] of this.cells.get(i + "/" + j) ?? []) {
      if (seen.has(key + k)) continue; seen.add(key + k); const way = this.ways.get(key)!, l = way.line, a = l[k - 2]! / 100, b = l[k - 1]! / 100, dx = l[k]! / 100 - a, dy = l[k + 1]! / 100 - b, len = Math.hypot(dx, dy); if (!len) continue;
      const u = Math.max(0, Math.min(1, ((e - a) * dx + (n - b) * dy) / (len * len))), at: Flat = [a + dx * u, b + dy * u], off = Math.hypot(at[0] - e, at[1] - n), cos = dir ? (dx * dir[0] + dy * dir[1]) / len : 1; if (off > most || Math.abs(cos) < .7 || (way.oneway ?? 0) * cos < 0) continue;
      const cost = off + 12 * (1 - Math.abs(cos)) - (way === on ? KEEP : 0); if (cost < least) { least = cost; const s = Math.sign(cos); best = { way, along: run + u * len, at, dir: [dx / len * s, dy / len * s], sense: s, off }; }
    }
    return best;
  }
}
/** How far right of its road's middle line a vehicle goes: the middle of its half, or of the outermost lane of a one-way road. */
export const asideOn = (w: Pick<Way, "kind" | "oneway" | "lanes">) => { const wide = WIDE[w.kind] ?? 4; return !w.oneway ? wide / 4 : w.lanes > 1 ? wide / 2 - wide / w.lanes / 2 : 0; };

const turned = (a: number) => a - Math.round(a / (2 * Math.PI)) * 2 * Math.PI;

/** Another vehicle as it stands in the picture; how far right of its road's lane it is, m. */ export interface Seen { x: number; z: number; yaw: number; right?: number }
/** m: how far left a vehicle goes to pass one that has pulled over, and how fast it moves there, m/s; how far ahead it sees one, and until how far behind it. */ const PASS = 1, OVER = .8, SEES = 25, PAST = 8, BESIDE = 7;
/** Whether one that points along `yaw` in its lane at `x`, `z` has one near its way, going as it goes, that has pulled over (also round a bend, where that one is not on its right yet). */
export const passes = ({ x, z, yaw }: Seen, cars: Iterable<Seen>) => { const cos = Math.cos(yaw), sin = Math.sin(yaw); for (const c of cars) { if (!((c.right ?? 0) > .9)) continue; const u = c.x - x, v = c.z - z, along = u * cos - v * sin; if (along > -PAST && along < SEES && Math.abs(u * sin + v * cos) < BESIDE && Math.cos(c.yaw - yaw) > .3) return true; } return false; };

export class Moving {
  /** m: how far left of its lane it is, passing cars that have pulled over. */ private left = 0;
  /** Its model, once that has come. */ car?: Vehicle; /** Which way it points, rad: 0 east, to the left. */ yaw?: number; at: Spot = { east: 0, north: 0, turn: 0 };
  private track = new Track(); /** Where it is going, if anywhere. */ to?: Flat; /** On the water (./floating.ts). */ readonly floats: boolean = false; /** Left where somebody has driven it by hand, until it is on a way again. */ private kept = false; flies = false; protected model?: string; private asked?: Promise<Vehicle | undefined>; private feet?: number; private up?: number; private level = 0; private wheel = 0; private was?: { d: number; t: number; yaw: number };
  /** At every whole metre along its way: the point in its lane, or on the line told, and the road; after how many turnings. */ private readonly found = new Map<number, { at: Flat; road?: On }>(); private foundFor = 0;
  /** The world's roads: those of a new world are given with `into`. */ private roads!: Roads;
  /** A place it was at. */
  hear(p: Place) { const to = p.to ?? p.route?.at(-1); this.to = to && national(...to as [number, number]); if (this.kept) { if (!p.route) return; this.kept = false; } this.flies = p.flies === true; this.model = p.model ?? (this.flies ? DRONE : undefined); const flat = (q: readonly [number, number]): Flat => national(q[0], q[1]); this.track.add({ at: flat(p.at), when: p.when, ...(p.route ? { route: p.route.map(flat), next: p.next! } : {}), ...(p.speed === undefined ? {} : { speed: p.speed }) }); }
  /** Where it is at a time, on the national grid. */
  spot(t: number): Flat { return !this.track.newest ? [this.at.east, this.at.north] : this.track.at(this.track.gently(t)).at; }
  /** Whether it has come to where it was last told to be. */
  arrived(t: number) { return !this.track.newest || this.track.newest.d - this.track.gently(t) < .1; }
  /** The middle of it, where it stands now, and which way it looks; its height over the ground in the air. */
  get middle(): Spot { const { east, north, turn } = this.at, m = this.flies ? 0 : this.car?.mid ?? 0; return { east: east + Math.sin(turn) * m, north: north + Math.cos(turn) * m, turn }; }
  get high() { return this.up ?? 0; }
  /** It stays as it is now, where somebody has left it: its middle, and its height over the ground in the air. What was told of it before no longer counts. */
  keep(at: Spot, high = 0) { const m = this.flies ? 0 : this.car?.mid ?? 0; this.kept = true; this.track = new Track(); this.foundFor = 0; this.found.clear(); this.anew(); this.yaw = Math.PI / 2 - at.turn; this.at = { east: at.east - Math.sin(at.turn) * m, north: at.north - Math.cos(at.turn) * m, turn: at.turn }; this.up = high; }
  /** What the camera follows (./chase.ts), once its model has come. */
  get seen(): Look | undefined { return this.car; }
  /** Whether it is drawn at `x`, `z` in the scene, `far` m from the eye: within the reach of the squares, where one stands. */
  near(world: World, x: number, z: number, far: number): boolean { return far < settings.reach && world.country.height(x, z) !== undefined; }
  /** Asks for its model; the same one however often. */
  load() { return this.asked ??= this.fetch().then((v) => (this.car = v)); }
  protected fetch(): Promise<Vehicle | undefined> { return vehicle(this.model); }
  /** Begins in a world, as if it had not been seen before. */
  into(roads: Roads) { this.roads = roads; this.anew(); this.yaw = this.up = undefined; this.wheel = 0; this.found.clear(); }
  /** What was known of its last picture no longer holds: it was not drawn for a while, or was put elsewhere. */
  anew() { this.was = this.feet = undefined; this.left = 0; }
  /** The path at a whole metre of the way. Looked up again while its square has not come. */
  private metre(world: World, m: number): { at: Flat; road?: On } {
    const had = this.found.get(m); if (had) return had; const { at, way } = this.track.at(m), road = way && this.roads.near(at, NEAR, way, this.found.get(m - 1)?.road?.way); if (!road) { if (world.country.height(...world.country.into(...at)) !== undefined) this.found.set(m, { at }); return { at }; }
    const { dir, at: q } = road, c = (at[0] - q[0]) * dir[0] + (at[1] - q[1]) * dir[1], a = asideOn(road.way), p = { at: [q[0] + dir[0] * c + dir[1] * a, q[1] + dir[1] * c - dir[0] * a] as Flat, road }; this.found.set(m, p); return p;
  }
  /** The path so far along, evened out: the metres within SPREAD, the nearer the more. */
  private path(world: World, d: number): { at: Flat; road?: On } {
    let e = 0, n = 0, all = 0; for (let m = Math.ceil(d - SPREAD); m <= d + SPREAD; m++) { const { at } = this.metre(world, m), w = SPREAD - Math.abs(m - d); e += at[0] * w; n += at[1] * w; all += w; } const at: Flat = [e / all, n / all], road = this.metre(world, Math.round(d)).road;
    // the road's height is asked for at the very place, not at the whole metre beside it
    return { at, ...(road ? { road: { ...road, along: road.along + ((at[0] - road.at[0]) * road.dir[0] + (at[1] - road.at[1]) * road.dir[1]) * road.sense } } : {}) };
  }
  /** One picture, `dt` s after the last: where it is at `t`, by the teller's clock. Says whether it has moved. */
  step(world: World, dt: number, t: number, cars: Iterable<Seen> = []): boolean {
    if (!this.track.newest) { const spins = this.flies && this.high > 0; this.car!.move(dt, 0, 0, new Set(), spins ? SPIN : 0); return spins; }
    const car = this.car!, track = this.track, d = track.gently(t), before = this.was?.d, high = this.up;
    if (track.turned !== this.foundFor) { this.foundFor = track.turned; this.found.clear(); this.anew(); }
    const yaw = this.yaw = this.flies ? this.fly(world, dt, d) : this.drive(world, d, dt, cars);
    let ms = 0; if (this.was && t > this.was.t) { const far = d - this.was.d; ms = far / (t - this.was.t) * 1000; if (ms > .5) this.wheel += (Math.atan(car.wheelbase * turned(yaw - this.was.yaw) / far) - this.wheel) * Math.min(1, dt * 6); }
    if (!this.was || t > this.was.t) this.was = { d, t, yaw }; const spins = this.flies && this.up !== 0; car.move(dt, this.flies ? 0 : ms, this.flies ? 0 : this.wheel, new Set(), spins ? SPIN : 0); return before !== d || high !== this.up || spins;
  }
  /** Puts it on the road, or on the ground beside it; says which way it points. */
  private drive(world: World, d: number, dt: number, cars: Iterable<Seen>): number {
    const car = this.car!, c = world.country, p = this.track.at(d); let rear: { at: Flat; road?: On }, front: { at: Flat; road?: On };
    if (p.way) { rear = this.path(world, d - car.mid); front = this.path(world, d - car.mid + car.wheelbase); }
    else { const q = this.roads.near(p.at, PARKED), a = q && asideOn(q.way), at: Flat = q ? [q.at[0] + q.dir[1] * a!, q.at[1] - q.dir[0] * a!] : p.at, dir: Flat = q?.dir ?? [1, 0]; rear = { at: [at[0] - dir[0] * car.mid, at[1] - dir[1] * car.mid], ...(q ? { road: { ...q, along: Math.max(0, q.along - car.mid) } } : {}) }; front = { at: [rear.at[0] + dir[0] * car.wheelbase, rear.at[1] + dir[1] * car.wheelbase], ...(q ? { road: q } : {}) }; }
    const yaw = Math.atan2(front.at[1] - rear.at[1], front.at[0] - rear.at[0]), cos = Math.cos(yaw), sin = Math.sin(yaw); let to = 0; if (p.way) { const [x, z] = c.into(...rear.at); to = passes({ x, z, yaw }, cars) ? PASS : 0; }
    this.left += Math.max(-OVER * dt, Math.min(OVER * dt, to - this.left)); if (this.left) for (const q of [rear, front]) q.at = [q.at[0] - sin * this.left, q.at[1] + cos * this.left]; const feet = this.feet ?? c.height(...c.into(...rear.at)) ?? 0;
    const wheel = (p: { at: Flat; road?: On }, left: number) => { const e = p.at[0] - sin * left, n = p.at[1] + cos * left, r = p.road; return (r ? c.onRoad(r.way.id, r.way.from, r.along, undefined, { e, n }) : undefined) ?? c.stand(...c.into(e, n), feet + .5); };
    const rl = wheel(rear, car.half), rr = wheel(rear, -car.half), fl = wheel(front, car.half), fr = wheel(front, -car.half), on = rl !== undefined && rr !== undefined && fl !== undefined && fr !== undefined ? seated({ rl, rr, fl, fr }, car.wheelbase, car.half) : undefined; if (on) this.feet = on.low;
    const [x, z] = c.into(...rear.at); car.put([x, on?.low ?? feet, z], yaw, on?.pitch ?? 0, on?.roll ?? 0); this.at = { east: rear.at[0], north: rear.at[1], turn: Math.PI / 2 - yaw }; return yaw;
  }
  /** Puts it in the air. Its height over the sea follows the ground slowly, so that no bank or cutting shakes the picture, and never comes near it from above. */
  private fly(world: World, dt: number, d: number): number {
    const car = this.car!, c = world.country, { at, way } = this.track.at(d), [x, z] = c.into(...at), low = c.height(x, z), ground = low === undefined ? undefined : Math.max(low, c.surface(x, z) ?? low), high = this.track.newest!.d - d > 1 ? HIGH : 0;
    if (this.up === undefined) { this.up = high; this.level = ground ?? 0; if (ground === undefined) this.up = undefined; } else { this.up += Math.max(-SINK * dt, Math.min(RISE * dt, high - this.up)); this.level += ((ground ?? this.level) - this.level) * Math.min(1, dt * .7); }
    const up = this.up ?? high, y = Math.max(this.level + up, (ground ?? this.level) + Math.min(up, 10)), to = way ? Math.atan2(way[1], way[0]) : this.yaw ?? 0, yaw = this.yaw === undefined ? to : this.yaw + turned(to - this.yaw) * Math.min(1, dt * 2), rear: Flat = [at[0] - Math.cos(yaw) * car.mid, at[1] - Math.sin(yaw) * car.mid];
    car.put([c.into(...rear)[0], y, c.into(...rear)[1]], yaw, 0, 0); this.at = { east: at[0], north: at[1], turn: Math.PI / 2 - yaw }; return yaw;
  }
}
