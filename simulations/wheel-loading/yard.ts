// The yard a machine stands in: a heap of gravel against a wall, a lorry to be filled, and what is falling between a bucket and them. It knows no
// machine: a machine asks it how high the ground lies, takes from it and pours on it.
import { Ground, inside, type GroundState } from "../../shared/ground.ts";
import { MATERIALS, type Place, type World } from "../../shared/simulation.ts";

/** The size of a square, m, and the squares along each side; how many slides fit in a second. */
const CELL = .1, SIDE = 512, SLIDES = 60;
/** What comes down so near the lorry was meant for it, m: it counts as beside, even where the heap's foot begins. */
const NEAR = 2;
/** What the yard is made of: the gravel's slope and how much steeper it holds, degrees; its heap; the lorry's body inside, its floor and its sides. */
export interface Made { repose: number; more: number; heap: number; heapWidth: number; bodyLong: number; bodyWide: number; bodyFloor: number; bodySide: number }
/** Gravel on its way: the slide at which it lands, where, and how much, in units of the ground. */
interface Parcel { due: number; x: number; y: number; units: number }
export interface YardState { slides: number; ground: GroundState; load: GroundState; air: Parcel[] }
export type Point = readonly [number, number, number];

/** The wall stands at the far end of the ground. The lorry stands to the left of the way in, at 60 degrees to it and its cab turned away from the heap, so that
 *  a loader goes back and forth in a V, some seven metres each way. */
export const WALL = 20, LORRY: Place = { x: 9.6, y: 9.1, z: 0, yaw: Math.PI * 5 / 6, pitch: 0, roll: 0 }, GROUND: Place = { x: WALL - SIDE * CELL, y: -SIDE * CELL / 2, z: 0, yaw: 0, pitch: 0, roll: 0 };

/** A box that stands upright: its middle, how it is turned, half its length and half its width, and from how high to how high it goes; metres. */
export interface Box { x: number; y: number; yaw: number; a: number; b: number; lo: number; hi: number }
/** How far one box would have to move to be out of the other, m: the shortest way, along a side of either or up; 0 where they do not meet. */
export function overlap(p: Box, q: Box) {
  const dx = q.x - p.x, dy = q.y - p.y; let least = Math.min(p.hi - q.lo, q.hi - p.lo); if (least <= 0 || Math.hypot(dx, dy) >= Math.hypot(p.a, p.b) + Math.hypot(q.a, q.b)) return 0;
  for (const t of [p.yaw, p.yaw + Math.PI / 2, q.yaw, q.yaw + Math.PI / 2]) least = Math.min(least, [p, q].reduce((s, o) => s + o.a * Math.abs(Math.cos(o.yaw - t)) + o.b * Math.abs(Math.sin(o.yaw - t)), 0) - Math.abs(dx * Math.cos(t) + dy * Math.sin(t)));
  return Math.max(0, least);
}

export class Yard {
  /** The lorry and the wall: what steel and tyres cannot go into; what each of those boxes is made of, as its place in MATERIALS. */ readonly solid: readonly Box[]; readonly materials: readonly number[];
  readonly ground: Ground; readonly load: Ground; readonly state: YardState; readonly body: Place;
  constructor(readonly made: Made, state?: YardState) {
    this.ground = new Ground(SIDE, SIDE, CELL, made.repose, made.more, state?.ground); this.load = new Ground(Math.round(made.bodyLong / CELL), Math.round(made.bodyWide / CELL), CELL, made.repose, made.more, state?.load);
    const c = Math.cos(LORRY.yaw), s = Math.sin(LORRY.yaw), a = -made.bodyLong / 2, b = -made.bodyWide / 2; this.body = { ...LORRY, x: LORRY.x + a * c - b * s, y: LORRY.y + a * s + b * c, z: made.bodyFloor };
    const slope = Math.tan(made.repose * Math.PI / 180); if (!state) this.ground.lay((x, y) => made.heap - Math.hypot(SIDE * CELL - x, Math.max(0, Math.abs(y - SIDE * CELL / 2) - made.heapWidth / 2)) * slope);
    this.solid = this.things().flatMap(({ at: o, boxes }) => boxes.map(({ at: [x, y, z], size: [l, w, h] }) => ({ x: o.x + x * Math.cos(o.yaw) - y * Math.sin(o.yaw), y: o.y + x * Math.sin(o.yaw) + y * Math.cos(o.yaw), yaw: o.yaw, a: l / 2, b: w / 2, lo: z - h / 2, hi: z + h / 2 }))); this.materials = this.things().flatMap((t) => t.boxes.map((b) => MATERIALS.indexOf(b.made!))); this.state = state ?? { slides: 0, ground: this.ground.state, load: this.load.state, air: [] };
  }
  /** How high the loose ground lies at a point of the yard, m. */
  high(x: number, y: number) { return this.ground.high(x - GROUND.x, y - GROUND.y); }
  /** Pours along a line between two points; it lands after the time it takes to fall. Units of the ground; gives back how many fall on neither lorry nor heap. */
  pour(a: Point, b: Point, units: number) {
    const n = 16, foot = WALL - this.made.heap / Math.tan(this.made.repose * Math.PI / 180) - 2; let beside = 0; for (let k = 0; k < n; k++) { const f = (k + .5) / n, part = Math.floor(units / n) + (k < units % n ? 1 : 0), x = a[0] + (b[0] - a[0]) * f, y = a[1] + (b[1] - a[1]) * f, z = a[2] + (b[2] - a[2]) * f, fall = Math.max(0, z - this.under(x, y)); this.state.air.push({ due: this.state.slides + Math.ceil(Math.sqrt(2 * fall / 9.81) * SLIDES), x, y, units: part }); const [u, w] = inside(this.body, x, y), out = Math.max(-u, u - this.made.bodyLong, -w, w - this.made.bodyWide); if (out > 0 && (x < foot || out < NEAR)) beside += part; } return beside;
  }
  /** What lies under a point: the lorry's load, or the ground. */
  under(x: number, y: number) { const [u, w] = inside(this.body, x, y), i = this.load.at(u, w); return i < 0 ? this.high(x, y) : this.made.bodyFloor + this.load.high(u, w); }
  private land(x: number, y: number, units: number) { const i = this.load.at(...inside(this.body, x, y)); if (i >= 0) this.load.add(i, units); else this.ground.add(Math.max(0, this.ground.at(Math.min(WALL - .01, Math.max(GROUND.x, x)) - GROUND.x, Math.min(-GROUND.y - .01, Math.max(GROUND.y, y)) - GROUND.y)), units); }
  /** On by a sixtieth of a second. */
  step() {
    const s = this.state; s.slides++; let k = 0; for (const p of s.air) if (p.due <= s.slides) this.land(p.x, p.y, p.units); else s.air[k++] = p; s.air.length = k;
    this.ground.slide(); if (this.load.still) return; this.load.slide();
    // what stands above the sides of the lorry runs over them
    const { long, wide } = this.load, high = this.made.bodySide - this.made.bodyFloor, c = Math.cos(this.body.yaw), q = Math.sin(this.body.yaw);
    for (let y = 0; y < wide; y++) for (let x = 0; x < long; x += y === 0 || y === wide - 1 ? 1 : long - 1) { const v = this.load.take(y * long + x, high); if (v) { const u = (x ? x === long - 1 ? x + 4 : x : -4) * CELL, w = (y ? y === wide - 1 ? y + 4 : y : -4) * CELL; this.land(this.body.x + u * c - w * q, this.body.y + u * q + w * c, v); } }
  }
  /** All the gravel there is here, in units: on the ground, on the lorry and in the air. */
  total() { return this.ground.total() + this.load.total() + this.state.air.reduce((a, p) => a + p.units, 0); }
  fields(): World["fields"] { return [{ id: "ground", field: this.ground, at: GROUND }, { id: "lorry-load", field: this.load, at: this.body }]; }
  things(): World["things"] {
    const { bodyLong: l, bodyWide: w, bodyFloor: f, bodySide: h } = this.made, t = .12, mid = (f + h) / 2;
    // the floor with the frame under it is thick steel; the body's sides and ends, and the cab, are panels that ring
    return [{ id: "lorry", is: "lorry", at: LORRY, boxes: [
      { at: [0, 0, (f + .9) / 2], size: [l + 2 * t, w + 2 * t, f - .9], made: "heavy steel" }, { at: [0, w / 2 + t / 2, mid], size: [l + 2 * t, t, h - f], made: "steel panel" }, { at: [0, -w / 2 - t / 2, mid], size: [l + 2 * t, t, h - f], made: "steel panel" }, { at: [l / 2 + t / 2, 0, mid], size: [t, w, h - f], made: "steel panel" }, { at: [-l / 2 - t / 2, 0, mid], size: [t, w, h - f], made: "steel panel" },
      { at: [l / 2 + 1.4, 0, 1.9], size: [2, w, 2.2], made: "steel panel" }] },
      { id: "wall", is: "wall", at: { ...GROUND, x: WALL, y: 0 }, boxes: [{ at: [1.5, 0, 4], size: [3, SIDE * CELL, 8], made: "concrete" }] }];
  }
}
