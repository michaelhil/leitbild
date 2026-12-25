// Riding along: the picture of a vehicle that somebody else moves, one of those the page is told of (./others.ts draws them all, ./moving.ts says where each
// is), from behind it or from its seat (./chase.ts). One more way of getting about beside those of the page (./visit.ts `Way`). Nobody steers here: there is
// one stick, the look, on the arrows and the mouse. Behind a vehicle it goes round it and stays; from the seat it comes back by itself.
import type { Control } from "../../shared/simulation.ts"; import type { Chase } from "./chase.ts"; import type { Others } from "./others.ts"; import type { Hands, Look, Way } from "./visit.ts"; import type { World } from "./world.ts";

/** Looking is the arrows, a controller's right stick and a drag on the picture, whatever one does (./visit.ts turns it into `Hands.look`). */
export const LOOK: readonly Control[] = [{ signal: "camera-round", label: "Look round", ends: ["Left", "Right"], from: -1, by: [["ArrowLeft", "-axis2"], ["ArrowRight", "axis2"]], stick: "Look" }, { signal: "camera-up", label: "Look up and down", ends: ["Down", "Up"], from: -1, by: [["ArrowDown", "axis3"], ["ArrowUp", "-axis3"]], stick: "Look" }];
/** Up and down in the air, whoever flies: beside W A S D, and on a controller's triggers. */
export const RISES: readonly Control[] = [{ signal: "up", label: "Up and down", ends: ["Down", "Up"], from: -1, by: [["KeyQ"], ["KeyE"]], simple: true, stick: "Up, down" }, { signal: "sink", label: "Down", ends: ["Up", "Down"], from: 0, by: [[], ["button6"]] }, { signal: "rise", label: "Up", ends: ["Up", "Down"], from: 0, by: [[], ["button7"]] }];

export class Ride implements Way {
  readonly title = "Ride along"; readonly controls = LOOK; readonly road = false; /** Said over the picture. */ note = "";
  constructor(private readonly others: Others, private readonly chase: Chase) {}
  private get vehicle() { return this.others.of(this.others.seat!)!; }
  get at() { return this.vehicle.middle; }
  eye() { return this.chase.eye(this.vehicle.floats ? "At the helm" : undefined); }
  view() { this.chase.view(); }
  zoom(to?: number) { const { seen } = this.vehicle; return seen && this.chase.zoom(seen, to); }
  going() { void this.vehicle.load(); }
  async begin(world: World) { if (!await this.others.join(world, this.others.seat!)) throw new Error("The library offers no vehicle to show."); world.nearest = .2; }
  step(world: World, dt: number, h: Hands): Look { const { seen, yaw = 0 } = this.vehicle; return { ...this.chase.step(world, dt, seen!, yaw, h), note: this.note }; }
}
