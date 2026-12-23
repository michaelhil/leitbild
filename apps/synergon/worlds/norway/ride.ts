// Riding along: the picture of a vehicle that somebody else moves, one of those the page is told of (./others.ts draws them all, ./moving.ts says where each
// is), from behind it or from its seat (./chase.ts). One more way of getting about beside those of the page (./visit.ts `Way`). Nobody steers here: the
// two sticks move the camera. The left one goes round the vehicle and stays where it is let go; the right one looks away from it for as long as it is held.
import type { Control } from "../../shared/simulation.ts"; import type { Chase } from "./chase.ts"; import type { Others } from "./others.ts"; import type { Hands, Look, Way } from "./visit.ts"; import type { World } from "./world.ts";

export const CONTROLS: readonly Control[] = [{ signal: "camera-round", label: "Go round it", ends: ["Left", "Right"], from: -1, by: [["KeyA", "-axis0"], ["KeyD", "axis0"]], simple: true, stick: "Go round" }, { signal: "camera-up", label: "Higher or lower", ends: ["Higher", "Lower"], from: -1, by: [["KeyW", "-axis1"], ["KeyS", "axis1"]], simple: true, stick: "Go round" },
  { signal: "aside", label: "Look aside", ends: ["Left", "Right"], from: -1, by: [["ArrowLeft", "-axis2"], ["ArrowRight", "axis2"]], stick: "Look" }, { signal: "lift", label: "Look up and down", ends: ["Down", "Up"], from: -1, by: [["ArrowDown", "axis3"], ["ArrowUp", "-axis3"]], stick: "Look" }];

export class Ride implements Way {
  readonly title = "Ride along"; readonly controls = CONTROLS; readonly road = false; /** Said over the picture. */ note = "";
  constructor(private readonly others: Others, private readonly chase: Chase) {}
  private get vehicle() { return this.others.of(this.others.seat!)!; }
  get at() { return this.vehicle.middle; }
  eye() { return this.chase.eye(); }
  view() { this.chase.view(); }
  zoom(to?: number) { const { car } = this.vehicle; return car && this.chase.zoom(car, to); }
  going() { void this.vehicle.load(); }
  async begin(world: World) { if (!await this.others.join(world, this.others.seat!)) throw new Error("The library offers no vehicle to show."); world.nearest = .2; }
  step(world: World, dt: number, h: Hands): Look { const { car, yaw = 0 } = this.vehicle; return { ...this.chase.step(world, dt, car!, yaw, h), note: this.note }; }
}
