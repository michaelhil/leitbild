// The picture of a vehicle from behind it, and from its seat: whoever moves it (./ride.ts, ./drive.ts, ./pilot.ts), the camera is the same one, and
// stays where it was when the vehicle changes hands. From behind it goes round the vehicle: to the sides, up to almost straight over it, nearer and farther.
import { settings, SETTINGS } from "./settings.ts"; import type { Hands, Look } from "./visit.ts"; import type { Vehicle } from "./vehicle.ts"; import type { World } from "./world.ts";

const REACH = 30; /** m: the view from behind is `settings.behind` away from a vehicle this long, and nearer to a smaller one. */ const LONG = 6;
/** m from the vehicle's middle: as near as its half length and this, and as far as the setting goes, less for a smaller one, which would be lost from sight. */ const CLEAR = 3, FAR = SETTINGS.behind.max;
/** m the eye keeps over the ground; rad it stands over the vehicle at first. */ const LOW = 1, OVER = .19;
/** s a look stays after the last hand on it, and how fast it goes back ahead, 1/s; from behind only while whoever looks drives faster than this, m/s: standing, one looks on as long as one likes. */ const STAYS = 1, BACK = 4, MOVES = 2.8;
/** rad the look goes aside and up at the end of its stick, and how fast it goes there and back, 1/s. */ const ASIDE = 1.1, LIFT = .6, EASE = 6;
/** rad: from the seat it looks a little down. */ const AHEAD = -.06;
type C3 = [number, number, number];
/** What the camera asks of whatever it follows: its length and where its middle lies ahead of its origin (m), the driver's eye, and where a point of its own frame is in the world. */
export type Seen = Pick<Vehicle, "length" | "mid" | "eye" | "at"> & { /** m above the sea: the water it floats on, under which no eye goes. */ low?: number };
/** How far a picture from `eye` to `aim` leans to the right, rad, when `top` is a point straight over the eye in the cab. */
export const leanOf = (eye: C3, aim: C3, top: C3) => { const f = [0, 1, 2].map((k) => aim[k]! - eye[k]!), u = [0, 1, 2].map((k) => top[k]! - eye[k]!), l = Math.hypot(f[0]!, f[2]!) || 1, r = [-f[2]! / l, 0, f[0]! / l], n = Math.hypot(...f) || 1, c = [r[1]! * f[2]! - r[2]! * f[1]!, r[2]! * f[0]! - r[0]! * f[2]!, r[0]! * f[1]! - r[1]! * f[0]!].map((v) => v / n), dot = (a: number[], b: number[]) => a[0]! * b[0]! + a[1]! * b[1]! + a[2]! * b[2]!; return Math.atan2(dot(u, r), dot(u, c)); };
const within = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
/** m: from this length on the view from behind grows with the vehicle, a ship's. */ const SHIP = 30;
/** How much of the view from behind a vehicle that is shorter gets, and how many times that a ship. */ const small = (car: Seen) => within(car.length / LONG, .25, Math.max(1, car.length / SHIP));

export class Chase {
  /** Rad: from the seat, to the right and up; from behind, round it and down to it. */ private look: [number, number] = [0, 0]; private aside = 0; private lift = 0; private idle = 0;
  /** `beside`: rad to the right and up it stands from straight behind at first: behind something long there is only its end to see. */
  constructor(private behind = true, private readonly beside: readonly [number, number] = [0, 0], /** m it stands off, until somebody changes it; else as the setting says. */ private metres?: number, /** rad it looks up from the seat at first. */ private readonly up = AHEAD) { this.look = this.first(); }
  private first(): [number, number] { return this.behind ? [...this.beside] : [0, this.up]; }
  /** Straight ahead again, as somebody begins to drive. */ ahead() { this.look = this.first(); }
  view() { this.behind = !this.behind; this.ahead(); }
  /** Whether the eye is in it, and not behind it. */ get inside() { return !this.behind; }
  eye(seat = "Driver's seat") { return this.behind ? { label: "Behind", next: seat, icon: "view-around" as const } : { label: seat, next: "Behind", icon: "view-cab" as const }; }
  private reach(car: Seen): [number, number] { return [car.length / 2 + CLEAR, FAR * small(car)]; }
  private away(car: Seen) { return within(this.metres ?? (car.length > SHIP ? car.length * 1.1 : settings.behind * small(car)), ...this.reach(car)); }
  /** How far off it stands, 0 the nearest to 1 the farthest, each step the same part farther; nothing from the seat, where there is no nearer. */
  zoom(car: Seen, to?: number): number | undefined { if (!this.behind) return undefined; const [least, most] = this.reach(car), all = Math.log(most / least); if (to !== undefined) this.metres = least * Math.exp(within(to, 0, 1) * all); return Math.log(this.away(car) / least) / all; }
  /** The picture of a vehicle that points to `yaw` (0 east, to the left); its own levers `aside` and `lift` turn the look away from it for as long as they are held; `ms`: how fast whoever looks drives it. */
  step(world: World, dt: number, car: Seen, yaw: number, h: Hands, ms = 0): Look {
    const k = Math.min(1, dt * EASE), { aside = 0, lift = 0 } = h.at; this.aside += (aside * ASIDE - this.aside) * k; this.lift += (lift * LIFT - this.lift) * k;
    this.idle = h.held || h.look[0] || h.look[1] ? 0 : this.idle + dt; if (this.idle > STAYS && (!this.behind || ms > MOVES)) { const [a, v] = this.look, [to, up] = this.first(), b = Math.min(1, dt * BACK); this.look = [to + Math.atan2(Math.sin(a - to), Math.cos(a - to)) * (1 - b), /* how high it stands behind is its own choice */ this.behind ? v : v + (up - v) * b]; }
    const [a, v] = this.look = [this.look[0] + h.look[0], this.behind ? within(this.look[1] + h.look[1], OVER - 1.4, OVER + .1) : within(this.look[1] + h.look[1], -1.2, .9)];
    if (!this.behind) { const [X, Y, Z] = car.eye, eye = car.at(car.eye), s = a + this.aside, u = within(v + this.lift, -1.4, 1.2), aim = car.at([X + Math.cos(s) * Math.cos(u) * REACH, Y - Math.sin(s) * Math.cos(u) * REACH, Z + Math.sin(u) * REACH]); return { eye, aim, fov: settings.driveFov, roll: leanOf(eye, aim, car.at([X, Y, Z + 1])) }; }
    const w = yaw - a, over = OVER - v, back = this.away(car), m = car.at([car.mid, 0, 1.4 * small(car)]), eye: C3 = [m[0] - Math.cos(w) * Math.cos(over) * back, m[1] + Math.sin(over) * back, m[2] + Math.sin(w) * Math.cos(over) * back], bed = world.country.height(eye[0], eye[2]), ground = car.low === undefined ? bed : Math.max(bed ?? car.low, car.low);
    if (ground !== undefined) eye[1] = Math.max(eye[1], ground + LOW);
    const t = w - this.aside, u = within(Math.atan2(m[1] - eye[1], Math.cos(over) * back) + this.lift, -1.5, 1.2); return { eye, aim: [eye[0] + Math.cos(t) * Math.cos(u) * REACH, eye[1] + Math.sin(u) * REACH, eye[2] - Math.sin(t) * Math.cos(u) * REACH], fov: settings.driveFov };
  }
}
