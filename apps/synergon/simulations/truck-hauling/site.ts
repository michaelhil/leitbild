// The ground a tipper works on and the stone, wherever it is: on the ground, in the body, or falling. The truck only says where its body is and how far it is tipped;
// it reads how many units lie in it and where their middle is, and never moves a stone itself. Lengths in m, angles in rad, stone in units of the ground.
import { Ground, inside, type GroundState } from "../../shared/ground.ts";
import type { Place, World } from "../../shared/simulation.ts";
import { CELL, SIDE, type Box, type Point, type Stand } from "../wheel-loading/yard.ts";

/** Slides in a second; the height of one unit, m; units too few to bother about. */
const SLIDES = 60, UNIT = 1e-5, LITTLE = 20, RAD = Math.PI / 180;
/** The body inside, in the truck's own frame, and its hinge; the stone: its slope, how much steeper it holds, how fast it runs over steel below that slope and above it, and the angle at which it lets go of the steel (degrees). */
export interface Made { long: number; wide: number; side: number; front: number; floor: number; gate: number; hinge: readonly [ahead: number, up: number]; opens: number; repose: number; more: number; slow: number; fast: number; letsGo: number }
/** Where the truck stands and how far its body is tipped. */
export interface Bed extends Place { tip: number }
export interface Layout {
  /** Where the ground that holds loose stone begins; from there it goes `side` squares each way, or SIDE. */ corner: readonly [number, number]; side?: number;
  floor(x: number, y: number): number; loose(x: number, y: number): number; things: World["things"];
  starts: Readonly<Record<string, Stand & { load: number; damp?: true }>>;
}
/** Stone in the air: the slide at which it lands, where, how much, and whether it comes from above, so that it may land in the body. */
interface Parcel { due: number; x: number; y: number; units: number; above: boolean }
/** `tipped`: over the tail; `spilt`: over the sides, over a shut tailgate, or beside the body; `beyond`: of all that, what fell where no ground is drawn. */
export interface SiteState { slides: number; ground: GroundState; load: GroundState; air: Parcel[]; tipped: number; spilt: number; beyond: number }
/** What lies in the body: units, and their middle in the body's own frame as if it were down: ahead, to the left, up. */
export interface Load { units: number; x: number; y: number; z: number }

export class Site {
  readonly at: Place; readonly ground: Ground; readonly load: Ground; readonly state: SiteState; readonly solid: readonly Box[];
  /** Units that ran over the tail in the last slide, and whether the heap behind holds stone back. */ runs = 0; held = false;
  private seen = -1; private was: Load = { units: 0, x: 0, y: 0, z: 0 };
  constructor(readonly made: Made, readonly layout: Layout, state?: SiteState) {
    const [x, y] = layout.corner, side = layout.side ?? SIDE; this.at = { x, y, z: 0, yaw: 0, pitch: 0, roll: 0 };
    this.ground = new Ground(side, side, CELL, made.repose, made.more, state?.ground, (a, b) => layout.floor(x + a, y + b)); if (!state) this.ground.lay((a, b) => layout.loose(x + a, y + b));
    this.load = new Ground(Math.round(made.long / CELL), Math.round(made.wide / CELL), CELL, made.repose, made.more, state?.load);
    this.state = state ?? { slides: 0, ground: this.ground.state, load: this.load.state, air: [], tipped: 0, spilt: 0, beyond: 0 };
    this.solid = layout.things.flatMap(({ at: o, boxes }) => boxes.map(({ at: [a, b, c], size: [l, w, h] }) => ({ x: o.x + a * Math.cos(o.yaw) - b * Math.sin(o.yaw), y: o.y + a * Math.sin(o.yaw) + b * Math.cos(o.yaw), yaw: o.yaw, a: l / 2, b: w / 2, lo: o.z + c - h / 2, hi: o.z + c + h / 2 })));
  }
  /** Fills the body before anything moves: so many units along a line so far to the left of the middle and so far from the tail, at rest. */
  fill(units: number, aside = 0, middle = this.made.long / 2) { const y = this.load.wide * CELL / 2 + aside, r = Math.min(middle, this.made.long - middle) * .6; this.load.pour([middle - r, y], [middle + r, y], 1.2, Math.round(units)); for (let i = 0; i < 600 && !this.load.still; i++) this.load.slide(); }
  loose(x: number, y: number) { return this.ground.high(x - this.at.x, y - this.at.y); }
  high(x: number, y: number) { return this.layout.floor(x, y) + this.loose(x, y); }
  total() { return this.ground.total() + this.load.total() + this.state.beyond + this.state.air.reduce((a, p) => a + p.units, 0); }

  /** A point of the body (ahead, to the left, up, in the truck's frame with the body down) where the body has it now. */
  point(bed: Bed, x: number, y: number, z: number): Point {
    const [hx, hz] = this.made.hinge, c = Math.cos(bed.tip), s = Math.sin(bed.tip), X = hx + (x - hx) * c - (z - hz) * s, Z = hz + (x - hx) * s + (z - hz) * c, a = X + Z * bed.pitch, b = y - Z * bed.roll, q = Math.cos(bed.yaw), w = Math.sin(bed.yaw); return [bed.x + a * q - b * w, bed.y + a * w + b * q, bed.z + Z - X * bed.pitch + y * bed.roll];
  }
  /** The square of the load under a point of the yard, or -1. */
  private on(bed: Bed, x: number, y: number) {
    const m = this.made, [a, b] = inside(bed, x, y), up = m.floor - m.hinge[1]; return this.load.at(m.hinge[0] + (a - m.hinge[0] + up * Math.sin(bed.tip)) / Math.cos(bed.tip) - m.front + m.long, b + this.load.wide * CELL / 2);
  }
  /** Pours along a line between two points from above, as a loader does; it lands after the time it takes to fall, in the body or beside it. */
  pour(bed: Bed, a: Point, b: Point, units: number, n = 16) {
    for (let k = 0; k < n; k++) { const f = (k + .5) / n, x = a[0] + (b[0] - a[0]) * f, y = a[1] + (b[1] - a[1]) * f, z = a[2] + (b[2] - a[2]) * f, i = this.on(bed, x, y); this.fall(x, y, z - (i < 0 ? this.high(x, y) : bed.z + this.made.floor + this.load.heights[i]! * UNIT), Math.floor(units / n) + (k < units % n ? 1 : 0), true); }
  }
  private fall(x: number, y: number, far: number, units: number, above = false) { if (units > 0) this.state.air.push({ due: this.state.slides + Math.ceil(Math.sqrt(2 * Math.max(0, far) / 9.81) * SLIDES), x, y, units, above }); }
  private land(bed: Bed, { x, y, units, above }: Parcel) {
    const i = above ? this.on(bed, x, y) : -1; if (i >= 0) return this.load.add(i, units); if (above) this.state.spilt += units;
    const g = this.ground.at(x - this.at.x, y - this.at.y); if (g < 0) this.state.beyond += units; else this.ground.add(g, units);
  }
  /** Out of the body over its edge at a point of it: `over`: over the tail, or not as meant. */
  private leaves(bed: Bed, x: number, y: number, z: number, units: number, over: boolean) { const [X, Y, Z] = this.point(bed, x, y, z); this.state[over ? "tipped" : "spilt"] += units; this.fall(X, Y, Z - this.high(X, Y), units); }

  /** On by a sixtieth of a second. */
  step(bed: Bed) {
    const s = this.state, m = this.made, { long, wide, heights } = this.load, half = wide * CELL / 2, tail = m.front - m.long; s.slides++;
    let k = 0; for (const p of s.air) if (p.due <= s.slides) this.land(bed, p); else s.air[k++] = p; s.air.length = k;
    if (!this.ground.still) this.ground.slide(); this.runs = 0; this.held = false; const open = bed.tip > m.opens * .7;
    if (!open) {   // shut: it lies as any stone does, and what stands above the edges runs over them
      if (this.load.still) return; this.load.slide();
      for (let y = 0; y < wide; y++) for (let x = 0; x < long; x += y === 0 || y === wide - 1 ? 1 : long - 1) { const edge = x === 0 ? m.gate : m.side, v = x === long - 1 && y && y < wide - 1 ? 0 : this.load.take(y * long + x, edge); if (v) this.leaves(bed, x ? tail + (x + .5) * CELL : tail - .3, x === 0 ? (y + .5) * CELL - half : y ? half + .3 : -half - .3, m.floor + edge, v, false); }
      return;
    }
    // Open: what stands above a line that rises from the lip as steep as stone lies runs towards the tail. The lip is the end of the open tailgate, in line with the floor. A heap behind
    // that stands higher than the lip is a dam: the line begins on it.
    const deg = (bed.tip - bed.pitch) / RAD; if (deg < m.letsGo) return; const slope = Math.tan((m.repose - deg) * RAD), share = Math.min(1, (deg > m.repose ? m.fast : m.slow) / SLIDES / CELL), end = tail - m.gate;
    for (let y = 0; y < wide; y++) {
      const [X, Y, Z] = this.point(bed, end, (y + .5) * CELL - half, m.floor), dam = Math.max(0, this.high(X, Y) - Z) / Math.max(.3, Math.cos(deg * RAD));
      for (let x = 0; x < long; x++) {
        const i = y * long + x; if (!heights[i]) continue; const far = x + .5, free = Math.max(0, far * CELL * slope), cap = Math.max(0, far * CELL * slope + dam), more = heights[i]! - Math.round(cap / UNIT); if (dam && heights[i]! * UNIT > free + .02) this.held = true; if (more <= LITTLE && !(cap === 0 && more > 0)) continue;
        const v = this.load.take(i, cap, Math.ceil(more * share)); if (x) this.load.add(i - 1, v); else { this.runs += v; this.leaves(bed, end, (y + .5) * CELL - half, m.floor, v, true); }
      }
    }
  }
  /** The truck lies on its side (1: the right): part of the load runs out there. */
  pourOut(bed: Bed, side: number) { const { long, wide, heights } = this.load, c = Math.cos(bed.yaw), s = Math.sin(bed.yaw); for (let i = 0; i < heights.length; i++) { const v = this.load.take(i, 0, Math.ceil(heights[i]! * .03)); if (!v) continue; const a = this.made.front - this.made.long + (i % long + .5) * CELL, b = -side * (2.2 + (Math.floor(i / long) / wide) * 1.4), x = bed.x + a * c - b * s, y = bed.y + a * s + b * c; this.state.spilt += v; this.fall(x, y, 1, v); } }

  /** What lies in the body; worked out again only when something has moved. */
  weight(): Load {
    if (this.seen === this.load.changed) return this.was; this.seen = this.load.changed; const { long, wide, heights } = this.load; let u = 0, x = 0, y = 0, z = 0;
    for (let i = 0; i < heights.length; i++) { const h = heights[i]!; if (!h) continue; u += h; x += h * (i % long); y += h * Math.floor(i / long); z += h * h; }
    return this.was = u ? { units: u, x: this.made.front - this.made.long + (x / u + .5) * CELL, y: (y / u + .5 - wide / 2) * CELL, z: this.made.floor + z / u * UNIT / 2 } : { units: 0, x: 0, y: 0, z: this.made.floor };
  }
  fields(): World["fields"] { const m = this.made; return [{ id: "ground", field: this.ground, at: this.at }, { id: "body-load", field: this.load, at: { x: m.front - m.long - m.hinge[0], y: -this.load.wide * CELL / 2, z: m.floor - m.hinge[1], yaw: 0, pitch: 0, roll: 0 }, on: "C_tipper_body" }]; }
}
