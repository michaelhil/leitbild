// The lot one tipper works on by itself: the ground, its body and the stone in the air between them. The truck only says where its body is and how far it is tipped; it never moves a stone itself.
import { Ground, type GroundState } from "../../shared/ground.ts";
import type { Place, World } from "../../shared/simulation.ts";
import { CELL, SIDE, type Box, type Point, type Stand } from "../wheel-loading/yard.ts";
import { Body, type Bed, type BodyState, type Made } from "./body.ts";

/** Slides in a second. */ const SLIDES = 60;
export interface Layout {
  /** Where the ground that holds loose stone begins; from there it goes `side` squares each way, or SIDE. */ corner: readonly [number, number]; side?: number;
  floor(x: number, y: number): number; loose(x: number, y: number): number; things: World["things"];
  starts: Readonly<Record<string, Stand & { load: number; damp?: true }>>;
}
/** Stone in the air: the slide at which it lands, where, how much, and whether it comes from above, so that it may land in the body. */
interface Parcel { due: number; x: number; y: number; units: number; above: boolean }
/** `beyond`: what fell where no ground is drawn. */
export interface LotState { slides: number; ground: GroundState; body: BodyState; air: Parcel[]; beyond: number }

export class Lot {
  readonly at: Place; readonly ground: Ground; readonly body: Body; readonly state: LotState; readonly solid: readonly Box[];
  constructor(made: Made, readonly layout: Layout, state?: LotState) {
    const [x, y] = layout.corner, side = layout.side ?? SIDE; this.at = { x, y, z: 0, yaw: 0, pitch: 0, roll: 0 };
    this.ground = new Ground(side, side, CELL, made.repose, made.more, state?.ground, (a, b) => layout.floor(x + a, y + b)); if (!state) this.ground.lay((a, b) => layout.loose(x + a, y + b));
    this.body = new Body(made, state?.body); this.state = state ?? { slides: 0, ground: this.ground.state, body: this.body.state, air: [], beyond: 0 };
    this.solid = layout.things.flatMap(({ at: o, boxes }) => boxes.map(({ at: [a, b, c], size: [l, w, h] }) => ({ x: o.x + a * Math.cos(o.yaw) - b * Math.sin(o.yaw), y: o.y + a * Math.sin(o.yaw) + b * Math.cos(o.yaw), yaw: o.yaw, a: l / 2, b: w / 2, lo: o.z + c - h / 2, hi: o.z + c + h / 2 })));
  }
  floor(x: number, y: number) { return this.layout.floor(x, y); }
  /** Stone may be tipped anywhere here. */ holds() { return true; }
  loose(x: number, y: number) { return this.ground.high(x - this.at.x, y - this.at.y); }
  high(x: number, y: number) { return this.layout.floor(x, y) + this.loose(x, y); }
  total() { return this.ground.total() + this.body.load.total() + this.state.beyond + this.state.air.reduce((a, p) => a + p.units, 0); }

  /** Pours along a line between two points from above, as a loader does; it lands after the time it takes to fall, in the body or beside it. */
  pour(bed: Bed, a: Point, b: Point, units: number, n = 16) {
    for (let k = 0; k < n; k++) { const f = (k + .5) / n, x = a[0] + (b[0] - a[0]) * f, y = a[1] + (b[1] - a[1]) * f, z = a[2] + (b[2] - a[2]) * f; this.drop(x, y, z - (this.body.under(bed, x, y) ?? this.high(x, y)), Math.floor(units / n) + (k < units % n ? 1 : 0), true); }
  }
  fall(x: number, y: number, z: number, units: number) { this.drop(x, y, z - this.high(x, y), units, false); }
  private drop(x: number, y: number, far: number, units: number, above: boolean) { if (units > 0) this.state.air.push({ due: this.state.slides + Math.ceil(Math.sqrt(2 * Math.max(0, far) / 9.81) * SLIDES), x, y, units, above }); }
  private land(bed: Bed, { x, y, units, above }: Parcel) {
    if (above) { if (this.body.add(bed, x, y, units)) return; this.body.state.spilt += units; }
    const g = this.ground.at(x - this.at.x, y - this.at.y); if (g < 0) this.state.beyond += units; else this.ground.add(g, units);
  }
  /** On by a sixtieth of a second. */
  step(bed: Bed) {
    const s = this.state; s.slides++; let k = 0; for (const p of s.air) if (p.due <= s.slides) this.land(bed, p); else s.air[k++] = p; s.air.length = k;
    if (!this.ground.still) this.ground.slide(); this.body.step(bed, this);
  }
  fields(): World["fields"] { return [{ id: "ground", field: this.ground, at: this.at }, this.body.field()]; }
}
