// A vessel that somebody else moves, as it is seen here (./others.ts keeps it, ./ride.ts sits in it): on the water where it was told to be and pointing as it was told,
// on no road and no line. Between two words it goes evenly from the one to the other; it goes backwards as well as ahead, and then its other end leads.
import type { Seen } from "./chase.ts"; import { Moving } from "./moving.ts"; import { SEEN } from "./register.ts"; import { APART, type Flat, type Place } from "./track.ts"; import { vehicle } from "./vehicle.ts"; import type { World } from "./world.ts"; import { anchorAt, wayToGrid } from "../../packages/ground/anchor.ts"; import { national } from "../../packages/ground/frame.ts";

/** m: more than this between two words and it was put there: a scene set to another time, or run as fast as it can. */ const JUMP = 1000;
/** m: as far as one that stood may have come by the next word, and three times what its speed gives. */ const SETS_OFF = 10;
/** ms of what it was told that are kept: longer than it is drawn behind the teller (./others.ts LATE). */ const KEPT = 5000;
/** 1/s: how fast the eye behind it goes round to its other end. */ const ROUND = .8;
/** m */ const AGAIN = 10;
interface Fix { t: number; e: number; n: number; /** Rad to the left of the grid's east, counted on and never wrapped. */ yaw: number; /** Its stern leads. */ astern: boolean }
const turned = (a: number) => a - Math.round(a / (2 * Math.PI)) * 2 * Math.PI;
/** A heading, degrees from true north to the right, on the national grid, whose north is another one: rad to the left of its east. */
export function yawOf([lon, lat]: readonly [number, number], heading: number) { const h = heading * Math.PI / 180, [e, n] = wayToGrid(anchorAt(lon, lat), 0, 0, Math.sin(h), Math.cos(h)); return Math.atan2(n, e); }

export class Floating extends Moving {
  /** Without a model of its own nothing is drawn: another vehicle has no place on the water. */
  protected override async fetch() { return this.model === undefined ? undefined : vehicle(this.model, false); }
  override readonly floats = true; private fixes: Fix[] = []; /** Its stern leads. */ private astern = false; /** Which way its bow points, rad. */ private bow = 0; /** Of the water under it, m above the sea. */ private water = 0; /** Where that was looked for, and whether a square stood there. */ private sought?: [number, number, boolean];
  override hear(p: Place) {
    this.model = p.model; this.to = p.to && national(...p.to as [number, number]); const [e, n] = national(...p.at as [number, number]), last = this.fixes.at(-1); if (last && p.when <= last.t) return;
    const is = p.heading === undefined ? last?.yaw ?? 0 : yawOf(p.at, p.heading), fix = { t: p.when, e, n, yaw: last ? last.yaw + turned(is - last.yaw) : is, astern: p.astern === true }; /* silent for longer than a word takes: it stood, or nobody could hear, and then it does not dash to where it has come */ if (!last || Math.hypot(e - last.e, n - last.n) > (p.when - last.t > APART ? SETS_OFF + 3 * (p.speed ?? 0) * APART / 1000 : JUMP)) { this.fixes = [fix]; return; }
    // it is told of only while it moves: after a longer silence it had stood, and set off that long before this word
    const t0 = p.when - APART; if (t0 > last.t) this.fixes.push({ ...last, t: t0 }); this.fixes.push(fix); while (this.fixes.length > 2 && this.fixes[1]!.t < p.when - KEPT) this.fixes.shift();
  }
  private along(t: number): Fix { const f = this.fixes; if (t <= f[0]!.t) return f[0]!; for (let k = 1; k < f.length; k++) { const a = f[k - 1]!, b = f[k]!; if (t > b.t) continue; const u = (t - a.t) / (b.t - a.t), on = (x: number, y: number) => x + (y - x) * u; return { t, e: on(a.e, b.e), n: on(a.n, b.n), yaw: on(a.yaw, b.yaw), astern: b.astern }; } return f.at(-1)!; }
  /** Where it is at a time, its starts, stops and turns taken gently: the mean over a second before and after. */
  private gently(t: number): Fix { let e = 0, n = 0, yaw = 0; for (let k = -8; k <= 8; k++) { const f = this.along(t + k * 125); e += f.e; n += f.n; yaw += f.yaw; } return { t, e: e / 17, n: n / 17, yaw: yaw / 17, astern: this.along(t).astern }; }
  override spot(t: number): Flat { const { e, n } = this.gently(t); return [e, n]; }
  override arrived(t: number) { const a = this.gently(t), b = this.fixes.at(-1)!; return Math.hypot(a.e - b.e, a.n - b.n) < .1; }
  override get middle() { return this.at; }
  /** As far as the ships of the harbours: its size says it, and the sea it is on need not be built there. */
  override near(_: World, __: number, ___: number, far: number) { return !this.car || far < SEEN * this.car.length; }
  /** One that is the same at both ends is seen from the end that leads: its frame turned round, with the seat that looks that way. */
  override get seen(): Seen | undefined { const { car } = this; if (!car?.back || !this.astern) return car && { length: car.length, mid: car.mid, eye: car.eye, at: (p) => car.at(p), low: this.water }; const [x, y, z] = car.back; return { length: car.length, mid: -car.mid, eye: [-x, -y, z], at: ([x, y, z]) => car.at([-x, -y, z]), low: this.water }; }
  override step(world: World, dt: number, t: number): boolean {
    const car = this.car!, c = world.country, { e, n, yaw, astern } = this.gently(t), [x, z] = c.into(e, n); this.astern = astern;
    // the water is level: it is looked for again only some way on, for a square has thousands of its triangles
    if (!this.sought || Math.hypot(e - this.sought[0], n - this.sought[1]) > AGAIN || !this.sought[2]) { const stands = c.height(x, z) !== undefined; this.sought = [e, n, stands]; this.water = (!stands ? c.horizon?.under(e, n, car.length / 2, world.camera.position) : c.surface(x, z)) ?? this.water; }
    const moved = this.at.east !== e || this.at.north !== n || this.bow !== yaw; this.bow = yaw; this.at = { east: e, north: n, turn: Math.PI / 2 - yaw };
    // seen from behind, one that goes back the way it came is not all at once seen from its other side: the eye goes round it
    const leads = car.back && this.astern ? yaw + Math.PI : yaw; this.yaw = this.yaw === undefined || !dt ? leads : this.yaw + turned(leads - this.yaw) * Math.min(1, dt * ROUND);
    const [ox, oz] = c.into(e - Math.cos(yaw) * car.mid, n - Math.sin(yaw) * car.mid); car.put([ox, this.water, oz], yaw, 0, 0); return car.look(world.camera.position) || moved;
  }
}
