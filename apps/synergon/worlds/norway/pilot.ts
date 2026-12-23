// Flying by hand a vehicle that goes through the air, from where it is: the left stick turns it and takes it up and down, the right one ahead and aside, as
// on a drone's own remote control. Let go, it stays where it is in the air. It meets nothing but the ground; the camera is the ride's (./chase.ts).
import type { Control, Reading } from "../../shared/simulation.ts"; import type { Chase } from "./chase.ts"; import { SPIN, type Moving } from "./moving.ts"; import type { Hands, Look, Spot, Way } from "./visit.ts"; import type { World } from "./world.ts";

/** m/s ahead, aside, and up and down; rad/s round; m over the ground at most; 1/s how soon it does what the hands ask. */
const AHEAD = 30, SIDEWAYS = 12, UP = 8, ROUND = 1, TOP = 120, SOON = 1.6; /** rad it leans at its full speed. */ const LEAN = .2;
const CONTROLS: readonly Control[] = [{ signal: "climb", label: "Up and down", ends: ["Down", "Up"], from: -1, by: [["KeyS", "axis1"], ["KeyW", "-axis1"]], simple: true, stick: "Turn and climb" }, { signal: "round", label: "Turn", ends: ["Left", "Right"], from: -1, by: [["KeyA", "-axis0"], ["KeyD", "axis0"]], simple: true, stick: "Turn and climb" },
  { signal: "ahead", label: "Ahead and back", ends: ["Back", "Ahead"], from: -1, by: [["ArrowDown", "axis3"], ["ArrowUp", "-axis3"]], stick: "Fly" }, { signal: "side", label: "Aside", ends: ["Left", "Right"], from: -1, by: [["ArrowLeft", "-axis2"], ["ArrowRight", "axis2"]], stick: "Fly" }];
const READINGS: readonly Reading[] = [{ id: "speed", label: "Speed", unit: "km/h", from: 0, to: 200, digits: 0, simple: true }, { id: "high", label: "Height", unit: "m", from: 0, to: 200, digits: 0, simple: true }];

export class Pilot implements Way {
  readonly title = "Fly it"; readonly controls = CONTROLS; readonly readings = READINGS; readonly road = false; at: Spot = { east: 0, north: 0, turn: 0 };
  /** Nothing moves for now. */ waits = false; /** m over the ground. */ high = 0; private level = 0; private yaw = 0; /** Ahead, aside, up, round. */ private pace: [number, number, number, number] = [0, 0, 0, 0];
  constructor(private readonly who: () => Moving, private readonly chase: Chase) {}
  get ms() { return this.waits ? 0 : Math.hypot(this.pace[0], this.pace[1]); }
  eye() { return this.chase.eye(); }
  view() { this.chase.view(); }
  zoom(to?: number) { const { car } = this.who(); return car && this.chase.zoom(car, to); }
  private ground(world: World, east: number, north: number) { const c = world.country, [x, z] = c.into(east, north), low = c.height(x, z); return low === undefined ? undefined : Math.max(low, c.surface(x, z) ?? low); }
  begin(world: World, at: Spot) { this.at = { ...at }; this.yaw = Math.PI / 2 - at.turn; this.high = this.who().high; this.pace = [0, 0, 0, 0]; this.level = this.ground(world, at.east, at.north) ?? 0; }
  step(world: World, dt: number, h: Hands): Look {
    const real = dt, a = this.at, car = this.who().car!, { climb = 0, round = 0, ahead = 0, side = 0 } = h.at; let note = ""; if (this.waits) { dt = 0; note = "The scene is paused"; }
    const k = Math.min(1, dt * SOON), up = this.high > 0 || climb > 0, want = [up ? ahead * AHEAD : 0, up ? side * SIDEWAYS : 0, climb * UP, up ? -round * ROUND : 0]; this.pace = this.pace.map((p, i) => p + (want[i]! - p) * (i > 1 ? Math.min(1, k * 2.5) : k)) as typeof this.pace;
    this.yaw += this.pace[3] * dt; const cos = Math.cos(this.yaw), sin = Math.sin(this.yaw), de = (cos * this.pace[0] + sin * this.pace[1]) * dt, dn = (sin * this.pace[0] - cos * this.pace[1]) * dt;
    // it stops in the air where the land ahead has not come yet
    if (this.ground(world, a.east + de * 30, a.north + dn * 30) === undefined) { this.pace[0] = this.pace[1] = 0; note = "the land ahead has not come yet"; } else { a.east += de; a.north += dn; }
    a.turn = Math.PI / 2 - this.yaw; const ground = this.ground(world, a.east, a.north) ?? this.level; this.level += (ground - this.level) * Math.min(1, dt * .7); this.high = Math.max(0, Math.min(TOP, this.high + this.pace[2] * dt)); if (!this.high) this.pace = [0, 0, Math.max(0, this.pace[2]), 0];
    const y = Math.max(this.level + this.high, ground + Math.min(this.high, 10)), [x, z] = world.country.into(a.east - cos * car.mid, a.north - sin * car.mid); car.put([x, y, z], this.yaw, -this.pace[0] / AHEAD * LEAN, this.pace[1] / SIDEWAYS * LEAN); car.move(dt, 0, 0, new Set(), this.high ? SPIN : 0);
    return { ...this.chase.step(world, real, car, this.yaw, { ...h, at: {} }), note, says: { speed: `${Math.round(this.ms * 3.6)} km/h`, high: `${Math.round(this.high)} m` } };
  }
}
