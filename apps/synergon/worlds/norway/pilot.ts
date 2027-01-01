// Flying by hand a vehicle that goes through the air, from where it is: the keys of flying oneself (./visit.ts Fly), ahead, round and up,
// and the arrows look. Let go, it stays where it is in the air. It meets nothing but the ground; the camera is the ride's (./chase.ts).
import { SHIPPED } from "@leitbild/view"; import { keyedLevers } from "../../packages/bar/levers.ts"; import type { Reading } from "../../shared/simulation.ts"; import type { Chase } from "./chase.ts"; import { SPIN, type Moving } from "./moving.ts"; import { EYE, LOOKS, RISES } from "./ride.ts"; import type { Hands, Look, Spot, Way } from "./visit.ts"; import type { World } from "./world.ts";

/** m/s ahead, and up and down; rad/s round; m over the ground at most; 1/s how soon it does what the hands ask. */
const AHEAD = 30, UP = 8, ROUND = 1, TOP = 120, SOON = 1.6; /** rad it leans at its full speed. */ const LEAN = .2;
const CONTROLS = keyedLevers([{ signal: "ahead", label: "Ahead and back", ends: ["Back", "Ahead"], from: -1, lever: "go", by: [[], []], simple: true, stick: "Fly" }, { signal: "round", label: "Turn", ends: ["Left", "Right"], from: -1, lever: "-turn", by: [[], []], simple: true, stick: "Fly" }, ...RISES, ...LOOKS], [EYE, ...SHIPPED]);
const READINGS: readonly Reading[] = [{ id: "speed", label: "Speed", unit: "km/h", from: 0, to: 200, digits: 0, simple: true }, { id: "high", label: "Height", unit: "m", from: 0, to: 200, digits: 0, simple: true }];

export class Pilot implements Way {
  readonly title = "Fly it"; readonly controls = CONTROLS; readonly readings = READINGS; readonly road = false; at: Spot = { east: 0, north: 0, turn: 0 };
  /** Nothing moves for now. */ waits = false; /** It is brought to a stand in the air, whatever the hands do: they are taken off it (./framed.ts). */ brakes = false; /** m over the ground. */ high = 0; private level = 0; private yaw = 0; /** Ahead, up, round. */ private pace: [number, number, number] = [0, 0, 0];
  constructor(private readonly who: () => Moving, private readonly chase: Chase) {}
  get ms() { return this.waits ? 0 : Math.abs(this.pace[0]); }
  eye() { return this.chase.eye(); }
  view() { this.chase.view(); }
  zoom(to?: number) { const { car } = this.who(); return car && this.chase.zoom(car, to); }
  private ground(world: World, east: number, north: number) { const c = world.country, [x, z] = c.into(east, north), low = c.height(x, z); return low === undefined ? undefined : Math.max(low, c.surface(x, z) ?? low); }
  begin(world: World, at: Spot) { this.at = { ...at }; this.yaw = Math.PI / 2 - at.turn; this.high = this.who().high; this.pace = [0, 0, 0]; this.level = this.ground(world, at.east, at.north) ?? 0; this.chase.ahead(); }
  step(world: World, dt: number, h: Hands): Look {
    const real = dt, a = this.at, car = this.who().car!, { up: lift = 0, round = 0, ahead = 0 } = this.brakes ? {} as Record<string, number> : h.at, climb = Math.max(-1, Math.min(1, lift)); let note = ""; if (this.waits) { dt = 0; note = "The scene is paused"; }
    const k = Math.min(1, dt * SOON), up = this.high > 0 || climb > 0, want = [up ? ahead * AHEAD : 0, climb * UP, up ? -round * ROUND : 0]; if (!up && (ahead || round)) note = "It stands on the ground. Hold I to take it up"; this.pace = this.pace.map((p, i) => p + (want[i]! - p) * (i ? Math.min(1, k * 2.5) : k)) as typeof this.pace;
    this.yaw += this.pace[2] * dt; const cos = Math.cos(this.yaw), sin = Math.sin(this.yaw), de = cos * this.pace[0] * dt, dn = sin * this.pace[0] * dt;
    // it stops in the air where the land ahead has not come yet
    if (this.ground(world, a.east + de * 30, a.north + dn * 30) === undefined) { this.pace[0] = 0; note = "the land ahead has not come yet"; } else { a.east += de; a.north += dn; }
    a.turn = Math.PI / 2 - this.yaw; const ground = this.ground(world, a.east, a.north) ?? this.level; this.level += (ground - this.level) * Math.min(1, dt * .7); this.high = Math.max(0, Math.min(TOP, this.high + this.pace[1] * dt)); if (!this.high) this.pace = [0, Math.max(0, this.pace[1]), 0];
    const y = Math.max(this.level + this.high, ground + Math.min(this.high, 10)), [x, z] = world.country.into(a.east - cos * car.mid, a.north - sin * car.mid); car.put([x, y, z], this.yaw, -this.pace[0] / AHEAD * LEAN, 0); car.move(dt, 0, 0, new Set(), this.high ? SPIN : 0);
    return { ...this.chase.step(world, real, car, this.yaw, { ...h, at: {} }, this.ms), note, says: { speed: `${Math.round(this.ms * 3.6)} km/h`, high: `${Math.round(this.high)} m` } };
  }
}
