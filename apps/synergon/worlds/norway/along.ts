// With a car or a person of the picture: whoever walks or flies (./visit.ts) points at one, and the camera follows it from behind (./chase.ts), wherever it goes.
// It goes on as it was: the engine that moves it (./streets.ts `Among`) is the one of the walk or the flight, which is lent for as long as the ride lasts and
// taken up again afterwards, so that the street one comes back to is the one that was left.
import type { Control } from "../../shared/simulation.ts"; import { Chase, type Seen } from "./chase.ts"; import { CONTROLS } from "./ride.ts"; import type { Among } from "./streets.ts"; import { free, type Hands, type Look, type Spot, type Way } from "./visit.ts"; import type { World } from "./world.ts";

type P3 = readonly [number, number, number];
/** Where something of the picture is: its middle on the ground, on the national grid, m; the height there; which way it points and how much it rises a metre ahead. */
export interface Place { east: number; north: number; y: number; yaw: number; up: number }
export interface Picked { kind: "car" | "person"; id: string }
/** What the camera asks of each: its length, how far over the ground its middle lies, and how wide a pointer finds it, m. */
const SIZES = { car: { length: 4.4, high: 0, middle: .75, round: 1.7 }, person: { length: .6, high: .9, middle: .9, round: .8 } };
/** m: farther off nothing is found (whoever flies looks at a street some 250 m off); m: an eye this high over the ground looks over the houses. */ const FAR = 400, OVER = 15;
/** How far beside the middle of the line from the eye a thing is found, for each metre it is off: a small thing far off is not missed by a hair. */ const SLACK = .012;

/** What stands on the line from the eye, the nearest first found: nothing that a wall hides. */
export function pick(eye: P3, dir: P3, things: Iterable<{ it: Picked; at: P3 }>, hidden: (at: P3) => boolean): Picked | undefined {
  const all: { it: Picked; at: P3; off: number }[] = []; for (const { it, at } of things) { const s = SIZES[it.kind], d = [at[0] - eye[0], at[1] + s.middle - eye[1], at[2] - eye[2]], off = d[0]! * dir[0] + d[1]! * dir[1] + d[2]! * dir[2]; if (off < .5 || off > FAR) continue; if (Math.hypot(d[0]! - dir[0] * off, d[1]! - dir[1] * off, d[2]! - dir[2] * off) < s.round + off * SLACK) all.push({ it, at, off }); }
  return all.sort((a, b) => a.off - b.off).find((q) => !hidden(q.at))?.it;
}

export class Along implements Way {
  readonly title = "Along"; readonly controls: readonly Control[] = CONTROLS; readonly road = false; at: Spot = { east: 0, north: 0, turn: 0 }; /** The walk or the flight it began in, where "Back" goes. */ from?: Way;
  private host?: Among; private it?: Picked; private last?: Place; private lost = false; private world?: World; private chase = new Chase();
  /** Whom to go with next, and from which way. */
  take(it: Picked, from: Way) { this.it = it; this.lost = false; this.last = undefined; this.chase = new Chase(); if (from !== this) this.from = from; if (this.host && this.world) this.where(this.world); }
  /** What the visitor points at, `x` and `y` on the picture from -1 to 1, right and up. */
  under(world: World, by: Way, x: number, y: number): Picked | undefined {
    const among = by === this ? this.host : by.among; if (!among) return undefined; const { camera, country: c } = world, eye = camera.position, a = camera.matrixWorld.elements, t = Math.tan(camera.fov * Math.PI / 360), v = [x * t * camera.aspect, y * t, -1], d = [0, 1, 2].map((k) => a[k]! * v[0]! + a[4 + k]! * v[1]! + a[8 + k]! * v[2]!), l = Math.hypot(...d);
    const flat = (p: Place): P3 => { const [px, pz] = c.into(p.east, p.north); return [px, p.y, pz]; }, own = by === this ? this.it?.id : undefined, high = eye.y - (c.height(eye.x, eye.z) ?? eye.y) > OVER;
    const things = function* () { for (const [id, p] of among.cars.places) if (id !== own) yield { it: { kind: "car" as const, id }, at: flat(p) }; for (const [id, p] of among.people) if (id !== own) yield { it: { kind: "person" as const, id }, at: flat(p) }; };
    const hidden = (at: P3) => { if (high) return false; const n = Math.ceil(Math.hypot(at[0] - eye.x, at[2] - eye.z) / .3); for (let k = 3; k < n - 5; k++) if ((c.near(eye.x + (at[0] - eye.x) * k / n, eye.z + (at[2] - eye.z) * k / n)?.wall ?? 9) < .2) return true; return false; };
    return pick([eye.x, eye.y, eye.z], [d[0]! / l, d[1]! / l, d[2]! / l], things(), hidden);
  }
  private place(): Place | undefined { const { it, host } = this; return it && (it.kind === "car" ? host?.cars.places.get(it.id) : host?.people.get(it.id)); }
  /** Takes its place from the engine; one that is gone stays where it was last seen. */
  private where(_world: World) { const p = this.place(); if (p) this.last = { ...p }; else this.lost = true; if (this.last) this.at = { east: this.last.east, north: this.last.north, turn: Math.PI / 2 - this.last.yaw }; }
  private readonly seen: Seen = (() => { const self = this; return { get length() { return SIZES[self.it!.kind].length; }, mid: 0, eye: [0, 0, 1.2] as [number, number, number], at: ([X, Y, Z]: readonly number[]) => { const { east, north, y, yaw, up } = self.last!, [x, z] = self.world!.country.into(east, north), c = Math.cos(yaw), s = Math.sin(yaw); return [x + c * X! - s * Y!, y + up * X! + Z! + SIZES[self.it!.kind].high, z - s * X! - c * Y!] as [number, number, number]; } } as Seen; })();
  zoom(to?: number) { return this.last && this.chase.zoom(this.seen, to); }
  /** Where one stands on leaving it: beside it, where there is room, looking the way it goes. */
  get out(): Spot { const { at, world } = this; for (const r of [2.4, -2.4]) { const s = { east: at.east + Math.cos(at.turn) * r, north: at.north - Math.sin(at.turn) * r, turn: at.turn }; if (world && free(world, ...world.country.into(s.east, s.north))) return s; } return at; }
  begin(world: World) { const host = this.from?.among; if (!host) throw new Error("There is nobody to go along with here."); this.world = world; this.host = host; this.where(world); if (!this.last) { this.host = undefined; throw new Error(this.it?.kind === "person" ? "That person is no longer here." : "That car is no longer here."); } host.lent = true; }
  leave() { const { host } = this; this.host = undefined; if (host?.lent) { host.lent = false; host.leave(); } }
  step(world: World, dt: number, h: Hands): Look {
    if (this.host) { this.host.rides = this.it?.kind === "car" ? this.it.id : undefined; this.host.step(world, dt, this.at); } this.where(world); const car = this.it?.kind === "car";
    return { ...this.chase.step(world, dt, this.seen, this.last!.yaw, h), ...(this.lost ? { note: `${car ? "The car" : "The person"} has gone. Press Back, or click another.` } : {}) };
  }
}
