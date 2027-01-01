// Riding along: the picture of a vehicle that somebody else moves, one of those the page is told of (./others.ts draws them all, ./moving.ts says where each
// is), from behind it or from its seat (./chase.ts). One more way of getting about beside those of the page (./visit.ts `Way`). Nobody steers here: there is
// one stick, the look, on the arrows and the mouse. Behind a vehicle it goes round it and stays; from the seat it comes back by itself.
import type { Keys } from "@leitbild/view"; import { keyedLevers } from "../../packages/bar/levers.ts"; import type { Control } from "../../shared/simulation.ts"; import type { Chase } from "./chase.ts"; import type { Others } from "./others.ts"; import type { Hands, Look, Way } from "./visit.ts"; import type { World } from "./world.ts";

/** Looking is the arrows, a controller's right stick and a drag on the picture, whatever one does (./visit.ts turns it into `Hands.look`). As a table of its own, and for the table of a way that has more. */
export const LOOKS: readonly Control[] = [{ signal: "camera-round", label: "Look round", ends: ["Left", "Right"], from: -1, lever: "-look across", by: [[], []], stick: "Look" }, { signal: "camera-up", label: "Look up and down", ends: ["Down", "Up"], from: -1, lever: "look up", by: [[], []], stick: "Look" }];
export const LOOK = keyedLevers(LOOKS);
/** Up and down in the air, whoever flies. */
export const RISES: readonly Control[] = [{ signal: "up", label: "Up and down", ends: ["Down", "Up"], from: -1, lever: "climb", by: [[], []], simple: true, stick: "Up, down" }];
/** Whoever is their own eye, on foot or in the air, has nothing for the right hand to work: there a controller's right stick looks, as it does wherever it is free, and its triggers are down and up. */
export const EYE: Keys = { label: "On foot and in the air", called: {}, works: { "right stick left": ["look across"], "right stick right": ["-look across"], "right stick up": ["look up"], "right stick down": ["-look up"], "left trigger": ["-climb"], "right trigger": ["climb"], "key j": [], "key l": [] } };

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
