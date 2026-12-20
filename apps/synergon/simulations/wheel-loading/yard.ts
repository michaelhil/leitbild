// The yard a machine stands in: loose ground, a lorry to be filled, what else is solid there, and what is falling between a bucket and them. Where all that is, a layout
// says (today.ts is one). It knows no machine: a machine asks it how high the ground lies, takes from it and pours on it.
import { Ground, inside, type GroundState } from "../../shared/ground.ts";
import type { Place, World } from "../../shared/simulation.ts";

/** The size of a square, m, and the squares along each side; how many slides fit in a second. */
export const CELL = .1, SIDE = 512; const SLIDES = 60;
/** What comes down so near the lorry was meant for it, m: it counts as beside, even where the heap's foot begins. */
const NEAR = 2;
/** What the yard is made of: the gravel's slope and how much steeper it holds, degrees; its heap; the lorry's body inside, its floor and its sides. */
export interface Made { repose: number; more: number; heap: number; heapWidth: number; bodyLong: number; bodyWide: number; bodyFloor: number; bodySide: number }
/** Gravel on its way: the slide at which it lands, where, and how much, in units of the ground. */
interface Parcel { due: number; x: number; y: number; units: number }
export interface YardState { slides: number; ground: GroundState; load: GroundState; air: Parcel[] }
export type Point = readonly [number, number, number];

/** A point of the yard and a way to look. */
export interface Stand { x: number; y: number; yaw: number }
/** What a yard is made from: metres in its own frame, radians. */
export interface Layout {
  /** Where the ground that can be dug begins: from there it goes SIDE squares along x and along y. Beyond it there is the hard floor and nothing loose. */ corner: readonly [x: number, y: number];
  /** How high the hard floor lies at any point, m. */ floor(x: number, y: number): number;
  /** How much lies loose on it before anybody digs, m (nothing: 0 or less); and whether what is poured at a point comes to the heap: anywhere else it is spilt. */ loose(x: number, y: number): number; heaped(x: number, y: number): boolean;
  /** The middle of the lorry's body; its cab is ahead of it, and it is loaded from its left. */ lorry: Stand;
  /** What else is solid. */ things: World["things"];
  /** Where a machine can begin: parked with the bucket back, the bucket flat on the ground, or the bucket full. */ starts: Readonly<Record<string, Stand & { as: "parked" | "low" | "loaded" }>>;
}

/** A box that stands upright: its middle, how it is turned, half its length and half its width, and from how high to how high it goes; metres. */
export interface Box { x: number; y: number; yaw: number; a: number; b: number; lo: number; hi: number }
/** How far one box would have to move to be out of the other, m: the shortest way, along a side of either or up; 0 where they do not meet. */
export function overlap(p: Box, q: Box) {
  const dx = q.x - p.x, dy = q.y - p.y; let least = Math.min(p.hi - q.lo, q.hi - p.lo); if (least <= 0 || Math.hypot(dx, dy) >= Math.hypot(p.a, p.b) + Math.hypot(q.a, q.b)) return 0;
  for (const t of [p.yaw, p.yaw + Math.PI / 2, q.yaw, q.yaw + Math.PI / 2]) least = Math.min(least, [p, q].reduce((s, o) => s + o.a * Math.abs(Math.cos(o.yaw - t)) + o.b * Math.abs(Math.sin(o.yaw - t)), 0) - Math.abs(dx * Math.cos(t) + dy * Math.sin(t)));
  return Math.max(0, least);
}

/** How much a floor rises under something that reaches so far each way from a point and looks that way: in a metre ahead, and in a metre to its left. */
export function rises(floor: Layout["floor"], { x, y, yaw }: Stand, far: number): [ahead: number, left: number] {
  const east = (floor(x + far, y) - floor(x - far, y)) / (2 * far), north = (floor(x, y + far) - floor(x, y - far)) / (2 * far), c = Math.cos(yaw), s = Math.sin(yaw); return [east * c + north * s, north * c - east * s];
}

export class Yard {
  /** The lorry and the other things: what steel and tyres cannot go into. */ readonly solid: readonly Box[];
  readonly ground: Ground; readonly load: Ground; readonly state: YardState; /** Where the ground's corner is, the lorry's middle, and the corner of its body. */ readonly at: Place; readonly lorry: Place; readonly body: Place;
  constructor(readonly made: Made, readonly layout: Layout, state?: YardState) {
    const level = { z: 0, pitch: 0, roll: 0 }, [X, Y] = layout.corner, o = layout.lorry; this.at = { x: X, y: Y, yaw: 0, ...level }; this.lorry = { ...level, ...o, z: layout.floor(o.x, o.y) };
    this.ground = new Ground(SIDE, SIDE, CELL, made.repose, made.more, state?.ground, (x, y) => layout.floor(X + x, Y + y)); this.load = new Ground(Math.round(made.bodyLong / CELL), Math.round(made.bodyWide / CELL), CELL, made.repose, made.more, state?.load);
    const c = Math.cos(o.yaw), s = Math.sin(o.yaw), a = -made.bodyLong / 2, b = -made.bodyWide / 2; this.body = { ...this.lorry, x: o.x + a * c - b * s, y: o.y + a * s + b * c, z: this.lorry.z + made.bodyFloor }; if (!state) this.ground.lay((x, y) => layout.loose(X + x, Y + y));
    this.solid = this.things().flatMap(({ at: o, boxes }) => boxes.map(({ at: [x, y, z], size: [l, w, h] }) => ({ x: o.x + x * Math.cos(o.yaw) - y * Math.sin(o.yaw), y: o.y + x * Math.sin(o.yaw) + y * Math.cos(o.yaw), yaw: o.yaw, a: l / 2, b: w / 2, lo: o.z + z - h / 2, hi: o.z + z + h / 2 }))); this.state = state ?? { slides: 0, ground: this.ground.state, load: this.load.state, air: [] };
  }
  /** How much lies loose at a point of the yard, m; and how high the ground is there, the floor and what lies on it. */
  loose(x: number, y: number) { return this.ground.high(x - this.at.x, y - this.at.y); }
  high(x: number, y: number) { return this.layout.floor(x, y) + this.loose(x, y); }
  /** Pours along a line between two points; it lands after the time it takes to fall. Units of the ground; gives back how many fall on neither lorry nor heap. */
  pour(a: Point, b: Point, units: number) {
    const n = 16; let beside = 0; for (let k = 0; k < n; k++) { const f = (k + .5) / n, part = Math.floor(units / n) + (k < units % n ? 1 : 0), x = a[0] + (b[0] - a[0]) * f, y = a[1] + (b[1] - a[1]) * f, z = a[2] + (b[2] - a[2]) * f, fall = Math.max(0, z - this.under(x, y)); this.state.air.push({ due: this.state.slides + Math.ceil(Math.sqrt(2 * fall / 9.81) * SLIDES), x, y, units: part }); const [u, w] = inside(this.body, x, y), out = Math.max(-u, u - this.made.bodyLong, -w, w - this.made.bodyWide); if (out > 0 && (out < NEAR || !this.layout.heaped(x, y))) beside += part; } return beside;
  }
  /** What lies under a point: the lorry's load, or the ground. */
  under(x: number, y: number) { const [u, w] = inside(this.body, x, y), i = this.load.at(u, w); return i < 0 ? this.high(x, y) : this.body.z + this.load.high(u, w); }
  private land(x: number, y: number, units: number) { const i = this.load.at(...inside(this.body, x, y)); if (i >= 0) this.load.add(i, units); else { const most = SIDE * CELL - .01, on = (v: number) => Math.max(0, Math.min(most, v)); this.ground.add(this.ground.at(on(x - this.at.x), on(y - this.at.y)), units); } }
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
  fields(): World["fields"] { return [{ id: "ground", field: this.ground, at: this.at }, { id: "lorry-load", field: this.load, at: this.body }]; }
  things(): World["things"] {
    const { bodyLong: l, bodyWide: w, bodyFloor: f, bodySide: h } = this.made, t = .12, mid = (f + h) / 2;
    return [{ id: "lorry", is: "lorry", at: this.lorry, boxes: [
      { at: [0, 0, (f + .9) / 2], size: [l + 2 * t, w + 2 * t, f - .9] }, { at: [0, w / 2 + t / 2, mid], size: [l + 2 * t, t, h - f] }, { at: [0, -w / 2 - t / 2, mid], size: [l + 2 * t, t, h - f] }, { at: [l / 2 + t / 2, 0, mid], size: [t, w, h - f] }, { at: [-l / 2 - t / 2, 0, mid], size: [t, w, h - f] },
      { at: [l / 2 + 1.4, 0, 1.9], size: [2, w, 2.2] }] }, ...this.layout.things];
  }
}
