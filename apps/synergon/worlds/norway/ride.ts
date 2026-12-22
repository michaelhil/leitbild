// Riding along: the picture from the seat of a vehicle that somebody else moves, one of those the page is told of (./others.ts draws them all, ./moving.ts says
// where each is). One more way of getting about beside those of the page (./visit.ts `Way`). Nobody steers here, and nothing goes back.
import { leanOf } from "./drive.ts"; import type { Others } from "./others.ts"; import type { Hands, Look, Way } from "./visit.ts"; import { settings } from "./settings.ts"; import type { World } from "./world.ts";

const REACH = 30; /** m: the view from behind is `settings.behind` away from a vehicle this long, and nearer to a smaller one. */ const LONG = 6;
type C3 = [number, number, number];

export class Ride implements Way {
  readonly title = "Ride along"; readonly controls = []; readonly road = false; private look: [number, number] = [0, -.06]; private behind = true;
  constructor(private readonly others: Others) {}
  private get vehicle() { return this.others.of(this.others.seat!)!; }
  get at() { return this.vehicle.at; }
  /** Told whenever the picture goes from the seat to behind, or back. */ turnedTo?: (behind: boolean) => void;
  /** From the seat, or from behind (C). */
  view() { this.behind = !this.behind; this.turnedTo?.(this.behind); }
  going() { void this.vehicle.load(); }
  async begin(world: World) { if (!await this.others.join(world, this.others.seat!)) throw new Error("The library offers no vehicle to show."); world.nearest = .2; }
  step(_: World, _dt: number, h: Hands): Look {
    const { car: its, yaw = 0 } = this.vehicle, car = its!; this.look = [this.look[0] + h.look[0], Math.max(-1.2, Math.min(.9, this.look[1] + h.look[1]))];
    const [X, Y, Z] = car.eye, [a, v] = this.look; let eye = car.at(car.eye);
    if (this.behind) { const w = yaw - a, k = Math.max(.25, Math.min(1, car.length / LONG)), m = car.at([car.mid, 0, 1.4 * k]), back = settings.behind * k; eye = [m[0] - Math.cos(w) * back, m[1] + Math.max(1, 3.2 - v * 5) * k, m[2] + Math.sin(w) * back]; const tilt = Math.atan2(m[1] - eye[1], back), aim: C3 = [eye[0] + Math.cos(w) * Math.cos(tilt) * REACH, eye[1] + Math.sin(tilt) * REACH, eye[2] - Math.sin(w) * Math.cos(tilt) * REACH]; return { eye, aim, fov: settings.driveFov }; }
    const aim = car.at([X + Math.cos(a) * Math.cos(v) * REACH, Y - Math.sin(a) * Math.cos(v) * REACH, Z + Math.sin(v) * REACH]); return { eye, aim, fov: settings.driveFov, roll: leanOf(eye, aim, car.at([X, Y, Z + 1])) };
  }
}
