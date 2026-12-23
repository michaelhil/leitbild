// The stone in one tipping body: how it lies, slides and runs over the tail or the sides. It knows no ground, no truck and no other body: whoever steps it says where the body is and how far it is
// tipped (`Bed`), and takes what leaves it (`Round`). None is made and none is lost. Lengths in m, angles in rad, stone in units of the ground.
import { Ground, inside, type GroundState } from "../../shared/ground.ts";
import type { Place, World } from "../../shared/simulation.ts";
import { CELL, type Point } from "../wheel-loading/yard.ts";

/** Slides in a second; the height of one unit, m; units too few to bother about. */
const SLIDES = 60, UNIT = 1e-5, LITTLE = 20, RAD = Math.PI / 180;
/** The body inside, in the truck's own frame, and its hinge; the stone: its slope, how much steeper it holds, how fast it runs over steel below that slope and above it, and the angle at which it lets go of the steel (degrees). */
export interface Made { long: number; wide: number; side: number; front: number; floor: number; gate: number; hinge: readonly [ahead: number, up: number]; opens: number; repose: number; more: number; slow: number; fast: number; letsGo: number }
/** Where the truck stands and how far its body is tipped. */
export interface Bed extends Place { tip: number }
/** What is round a body: how high the ground and the stone on it lie at a point; and it takes stone that is let go of at a height. */
export interface Round { high(x: number, y: number): number; fall(x: number, y: number, z: number, units: number): void }
/** `tipped`: over the tail; `spilt`: over the sides, over a shut tailgate, or poured beside. */
export interface BodyState { load: GroundState; tipped: number; spilt: number }
/** What lies in the body: units, and their middle in the body's own frame as if it were down: ahead, to the left, up. */
export interface Load { units: number; x: number; y: number; z: number }

export class Body {
  readonly load: Ground; readonly state: BodyState; /** Units that ran over the tail in the last slide, and whether the heap behind holds stone back. */ runs = 0; held = false; private seen = -1; private was: Load = { units: 0, x: 0, y: 0, z: 0 };
  constructor(readonly made: Made, state?: BodyState) { this.load = new Ground(Math.round(made.long / CELL), Math.round(made.wide / CELL), CELL, made.repose, made.more, state?.load); this.state = state ?? { load: this.load.state, tipped: 0, spilt: 0 }; }
  /** Fills the body before anything moves: so many units along a line so far to the left of the middle and so far from the tail, at rest. */
  fill(units: number, aside = 0, middle = this.made.long / 2) { const y = this.load.wide * CELL / 2 + aside, r = Math.min(middle, this.made.long - middle) * .6; this.load.pour([middle - r, y], [middle + r, y], 1.2, Math.round(units)); for (let i = 0; i < 600 && !this.load.still; i++) this.load.slide(); }

  /** A point of the body (ahead, to the left, up, in the truck's frame with the body down) where the body has it now. */
  point(bed: Bed, x: number, y: number, z: number): Point {
    const [hx, hz] = this.made.hinge, c = Math.cos(bed.tip), s = Math.sin(bed.tip), X = hx + (x - hx) * c - (z - hz) * s, Z = hz + (x - hx) * s + (z - hz) * c, a = X + Z * bed.pitch, b = y - Z * bed.roll, q = Math.cos(bed.yaw), w = Math.sin(bed.yaw); return [bed.x + a * q - b * w, bed.y + a * w + b * q, bed.z + Z - X * bed.pitch + y * bed.roll];
  }
  /** The square of the load under a point of the ground's frame, or -1. */
  private on(bed: Bed, x: number, y: number) {
    const m = this.made, [a, b] = inside(bed, x, y), up = m.floor - m.hinge[1]; return this.load.at(m.hinge[0] + (a - m.hinge[0] + up * Math.sin(bed.tip)) / Math.cos(bed.tip) - m.front + m.long, b + this.load.wide * CELL / 2);
  }
  /** How high the load, or the empty floor, lies under a point from above; nothing beside the body. Units that come down there: whether it took them. */
  under(bed: Bed, x: number, y: number) { const i = this.on(bed, x, y); return i < 0 ? undefined : bed.z + this.made.floor + this.load.heights[i]! * UNIT; }
  add(bed: Bed, x: number, y: number, units: number) { const i = this.on(bed, x, y); if (i >= 0) this.load.add(i, units); return i >= 0; }
  /** Out of the body over its edge at a point of it: `over`: over the tail, or not as meant. */
  private leaves(bed: Bed, round: Round, x: number, y: number, z: number, units: number, over: boolean) { this.state[over ? "tipped" : "spilt"] += units; round.fall(...this.point(bed, x, y, z), units); }

  /** On by a sixtieth of a second; gives back the units that ran over its sides as it lay there, too full. */
  step(bed: Bed, round: Round) {
    const m = this.made, { long, wide, heights } = this.load, half = wide * CELL / 2, tail = m.front - m.long;
    this.runs = 0; this.held = false; const open = bed.tip > m.opens * .7;
    if (!open) {   // shut: it lies as any stone does, and what stands above the edges runs over them
      if (this.load.still) return 0; this.load.slide(); let over = 0;
      for (let y = 0; y < wide; y++) for (let x = 0; x < long; x += y === 0 || y === wide - 1 ? 1 : long - 1) { const edge = x === 0 ? m.gate : m.side, v = x === long - 1 && y && y < wide - 1 ? 0 : this.load.take(y * long + x, edge); if (!v) continue; over += v; this.leaves(bed, round, x ? tail + (x + .5) * CELL : tail - .3, x === 0 ? (y + .5) * CELL - half : y ? half + .3 : -half - .3, m.floor + edge, v, false); }
      return over;
    }
    // Open: what stands above a line that rises from the lip as steep as stone lies runs towards the tail. The lip is the end of the open tailgate, in line with the floor. A heap behind
    // that stands higher than the lip is a dam: the line begins on it.
    const deg = (bed.tip - bed.pitch) / RAD; if (deg < m.letsGo) return 0; const slope = Math.tan((m.repose - deg) * RAD), share = Math.min(1, (deg > m.repose ? m.fast : m.slow) / SLIDES / CELL), end = tail - m.gate;
    for (let y = 0; y < wide; y++) {
      const [X, Y, Z] = this.point(bed, end, (y + .5) * CELL - half, m.floor), dam = Math.max(0, round.high(X, Y) - Z) / Math.max(.3, Math.cos(deg * RAD));
      for (let x = 0; x < long; x++) {
        const i = y * long + x; if (!heights[i]) continue; const far = x + .5, free = Math.max(0, far * CELL * slope), cap = Math.max(0, far * CELL * slope + dam), more = heights[i]! - Math.round(cap / UNIT); if (dam && heights[i]! * UNIT > free + .02) this.held = true; if (more <= LITTLE && !(cap === 0 && more > 0)) continue;
        const v = this.load.take(i, cap, Math.ceil(more * share)); if (x) this.load.add(i - 1, v); else { this.runs += v; this.leaves(bed, round, end, (y + .5) * CELL - half, m.floor, v, true); }
      }
    }
    return 0;
  }
  /** The truck lies on its side (1: the right): part of the load runs out there. */
  pourOut(bed: Bed, round: Round, side: number) { const { long, wide, heights } = this.load, c = Math.cos(bed.yaw), s = Math.sin(bed.yaw); for (let i = 0; i < heights.length; i++) { const v = this.load.take(i, 0, Math.ceil(heights[i]! * .03)); if (!v) continue; const a = this.made.front - this.made.long + (i % long + .5) * CELL, b = -side * (2.2 + (Math.floor(i / long) / wide) * 1.4), x = bed.x + a * c - b * s, y = bed.y + a * s + b * c; this.state.spilt += v; round.fall(x, y, round.high(x, y) + 1, v); } }

  /** What lies in the body; worked out again only when something has moved. */
  weight(): Load {
    if (this.seen === this.load.changed) return this.was; this.seen = this.load.changed; const { long, wide, heights } = this.load; let u = 0, x = 0, y = 0, z = 0;
    for (let i = 0; i < heights.length; i++) { const h = heights[i]!; if (!h) continue; u += h; x += h * (i % long); y += h * Math.floor(i / long); z += h * h; }
    return this.was = u ? { units: u, x: this.made.front - this.made.long + (x / u + .5) * CELL, y: (y / u + .5 - wide / 2) * CELL, z: this.made.floor + z / u * UNIT / 2 } : { units: 0, x: 0, y: 0, z: this.made.floor };
  }
  field(): World["fields"][number] { const m = this.made; return { id: "body-load", field: this.load, at: { x: m.front - m.long - m.hinge[0], y: -this.load.wide * CELL / 2, z: m.floor - m.hinge[1], yaw: 0, pitch: 0, roll: 0 }, on: "C_tipper_body" }; }
}
