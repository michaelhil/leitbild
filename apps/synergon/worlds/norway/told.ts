// The cars about a vehicle that a page round this one tells of (./framed.ts), about once a second: background traffic that Leitbild moves for all who watch a
// scene, drawn as copies of the same bodies as this page's own (./traffic.ts). They come from this very map's roads, so each goes where it is told, gently from
// place to place, and only the height is looked up. One may be ridden along with, from behind: it has no seat to sit in.
import { national } from "../../packages/ground/frame.ts"; import type { Control } from "../../shared/simulation.ts"; import { Chase, type Seen } from "./chase.ts"; import { asideOn, Roads, type Seen as Near } from "./moving.ts"; import { CONTROLS } from "./ride.ts"; import { Copies, looksOf, type Drawn } from "./traffic.ts"; import { HUB } from "./cars.ts"; import type { Flat } from "./track.ts"; import type { Hands, Look, Spot, Way } from "./visit.ts"; import type { World } from "./world.ts";

/** Where a car was told to be: metres on the national grid, which way it points (rad, 0 east, to the left) and m/s, at a time by the teller's clock, ms. */
export interface ToldCar { id: string; at: Flat; yaw: number; ms: number }
/** The most of them that are listened to. */ const MOST = 500; /** m: half the way from axle to axle. */ const AXLE = 1.35; /** m: how far from a road's middle a car is on it. */ const NEAR = 12;
/** ms: two words farther apart than this had a stop between them. */ const APART = 5000; /** m a car may lie farther on than its speed takes it before it was put there. */ const SLACK = 15; /** m/s2: slowing down harder than this shows the brake lamps. */ const BRAKES = .6;
const TURN = 2 * Math.PI, turned = (a: number) => a - Math.round(a / TURN) * TURN, real = (v: unknown, lo: number, hi: number): v is number => typeof v === "number" && v >= lo && v <= hi;

/** The cars of a `set` message (`cars: { when, marks: [[id, longitude, latitude, degrees clockwise from north, m/s], …] }`), without those that are not in this form; nothing where it tells of none at all. */
export function carsIn(data: unknown): { when: number; cars: ToldCar[] } | undefined {
  const c = (data as { cars?: { when?: unknown; marks?: unknown } } | null)?.cars; if (!c || !real(c.when, 0, 1e14) || !Array.isArray(c.marks)) return undefined;
  return { when: c.when, cars: c.marks.slice(0, MOST).flatMap((m): ToldCar[] => {
    if (!Array.isArray(m)) return []; const [id, lon, lat, deg, ms] = m as unknown[]; if (typeof id !== "string" || !real(lon, -180, 180) || !real(lat, -90, 90) || !real(deg, 0, 360) || !real(ms, 0, 200)) return [];
    // north on the grid is not quite the true north the degrees count from: the way is taken from a point 10 m ahead
    const a = deg * Math.PI / 180, at = national(lon, lat), on = national(lon + Math.sin(a) * 10 / (111_320 * Math.cos(lat * Math.PI / 180)), lat + Math.cos(a) * 10 / 111_200); return [{ id, at, yaw: Math.atan2(on[1] - at[1], on[0] - at[0]), ms }];
  }) };
}
/** Which car the message puts one behind, if any. */
export function behindIn(data: unknown): string | undefined { const eye = (data as { eye?: { from?: unknown; car?: unknown } } | null)?.eye; return eye?.from === "behind" && typeof eye.car === "string" ? eye.car : undefined; }

interface Fix extends ToldCar { when: number }
interface One { fixes: Fix[]; /** Whether the last word still named it. */ named: boolean; turned: number; feet?: number; on?: Parameters<Roads["near"]>[3] }
/** Between two places, `u` of the way in time: a curve that leaves the first and comes to the second the way each points, as fast as each goes. */
export function between(a: Fix, b: Fix, u: number): { at: Flat; yaw: number; ms: number } {
  const T = (b.when - a.when) / 1000, u2 = u * u, u3 = u2 * u, h0 = 2 * u3 - 3 * u2 + 1, h1 = u3 - 2 * u2 + u, h2 = 3 * u2 - 2 * u3, h3 = u3 - u2, k = (i: 0 | 1, f: Fix) => (i ? Math.sin(f.yaw) : Math.cos(f.yaw)) * f.ms * T, on = (i: 0 | 1) => a.at[i] * h0 + k(i, a) * h1 + b.at[i] * h2 + k(i, b) * h3;
  return { at: [on(0), on(1)], yaw: a.yaw + turned(b.yaw - a.yaw) * u, ms: a.ms + (b.ms - a.ms) * u };
}

export class Told {
  /** The one that is ridden along with: always there, and kept where it was when it is no longer told of. */ seat?: string;
  private readonly all = new Map<string, One>(); private readonly copies = new Copies(); private roads?: Roads; private readonly drawn = new Map<string, Drawn & Near>();
  /** Where they are now; one that is not named any more goes once its last place is drawn. */
  hear({ when, cars }: { when: number; cars: readonly ToldCar[] }) {
    for (const o of this.all.values()) o.named = false;
    for (const c of cars) {
      let o = this.all.get(c.id); if (!o) this.all.set(c.id, o = { fixes: [], named: true, turned: 0 }); o.named = true; const last = o.fixes.at(-1); if (last && when <= last.when) continue;
      const far = last && Math.hypot(c.at[0] - last.at[0], c.at[1] - last.at[1]), T = last && Math.min(APART, when - last.when) / 1000; if (far !== undefined && far > Math.max(c.ms, last!.ms) * T! * 1.5 + SLACK) { o.fixes = []; delete o.on; }
      o.fixes.push({ ...c, when }); while (o.fixes.length > 8) o.fixes.shift();
    }
  }
  /** Where one is at a time; nothing before it was first told of and after it was last, but for the one that is ridden, which stands there. */
  at(id: string, t: number): { at: Flat; yaw: number; ms: number; brakes: boolean } | undefined {
    const o = this.all.get(id), f = o?.fixes; if (!f?.length) return undefined; const first = f[0]!, last = f.at(-1)!, rests = (p: Fix) => ({ at: p.at, yaw: p.yaw, ms: 0, brakes: true });
    if (t <= first.when) return id === this.seat || t === first.when ? rests(first) : undefined; if (t >= last.when) return o!.named || id === this.seat ? rests(last) : undefined;
    const k = f.findIndex((p) => p.when >= t), a = f[k - 1]!, b = f[k]!, p = between(a, b, (t - a.when) / (b.when - a.when)); return { ...p, brakes: (a.ms - b.ms) / ((b.when - a.when) / 1000) > BRAKES || p.ms < .3 };
  }
  /** Where it is drawn, for the camera behind it. */
  seen(id: string) { return this.drawn.get(id); }
  /** All of them as they were last drawn. */
  get about(): Iterable<Near> { return this.drawn.values(); }
  /** One picture, `dt` s after the last: all of them at `t`, by the teller's clock. */
  step(world: World, dt: number, t: number) {
    const c = world.country, roads = this.roads ??= new Roads(c.ways), out: (Drawn & Near & { moves: boolean })[] = []; this.drawn.clear();
    for (const [id, o] of this.all) {
      const p = this.at(id, t); if (!p) { if (!o.named && t > (o.fixes.at(-1)?.when ?? 0)) this.all.delete(id); continue; }
      const [e, n] = p.at, cos = Math.cos(p.yaw), sin = Math.sin(p.yaw), q = roads.near(p.at, NEAR, [cos, sin], o.on), feet = (o.feet ?? c.height(...c.into(e, n)) ?? 0) + .5; if (q) o.on = q.way; else delete o.on;
      const low = (ahead: number) => { const at = { e: e + cos * ahead, n: n + sin * ahead }; return (q && c.onRoad(q.way.id, q.way.from, q.along + ahead * q.sense, undefined, at)) ?? c.stand(...c.into(at.e, at.n), feet); }, back = low(-AXLE), front = low(AXLE);
      o.turned = (o.turned + p.ms * dt / HUB) % TURN; if (back === undefined || front === undefined) continue; const y = o.feet = (back + front) / 2, [x, z] = c.into(e, n), d = { ...looksOf(id), turned: o.turned, brakes: p.brakes, x, y, z, yaw: p.yaw, up: (front - back) / (2 * AXLE), moves: dt > 0 && p.ms > 0, right: q ? q.off - asideOn(q.way) : 0 }; this.drawn.set(id, d);
      // the one that is ridden is drawn first, so that it is there however many there are
      if (id === this.seat) out.unshift(d); else out.push(d);
    }
    this.copies.draw(world, out);
  }
  spot(id: string, t: number): Spot | undefined { const p = this.at(id, t) ?? this.all.get(id)?.fixes.at(-1); return p && { east: p.at[0], north: p.at[1], turn: Math.PI / 2 - p.yaw }; }
}

/** The picture from behind one of them: the stick "Look" moves the camera, as behind a vehicle (./ride.ts). */
export class Behind implements Way {
  readonly title = "Ride along with a car"; readonly controls: readonly Control[] = CONTROLS; readonly road = false; private readonly chase = new Chase(); private last?: Drawn; private readonly spot: Spot = { east: 0, north: 0, turn: 0 };
  constructor(private readonly cars: Told, private readonly time: () => number) {}
  /** A car as the camera sees it: its middle is the point that is told. */
  private readonly car: Seen = { length: 4.4, mid: 0, eye: [0, 0, 1.2], at: ([X, Y, Z]) => { const { x, y, z, yaw, up } = this.last!, c = Math.cos(yaw), s = Math.sin(yaw); return [x + c * X - s * Y, y + up * X + Z, z - s * X - c * Y]; } };
  get at() { const { seat } = this.cars; return (seat !== undefined && this.cars.spot(seat, this.time())) || this.spot; }
  zoom(to?: number) { return this.chase.zoom(this.car, to); }
  begin(world: World, at: Spot) { Object.assign(this.spot, at); world.nearest = .2; }
  step(world: World, dt: number, h: Hands): Look {
    const { seat } = this.cars, { east, north } = this.at, [x, z] = world.country.into(east, north); this.last = (seat !== undefined && this.cars.seen(seat)) || { ...looksOf(""), turned: 0, brakes: false, x, z, y: world.country.height(x, z) ?? 0, yaw: Math.PI / 2 - this.at.turn, up: 0 };
    return this.chase.step(world, dt, this.car, this.last.yaw, h);
  }
}
