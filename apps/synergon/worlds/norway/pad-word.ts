// What is said of a game controller on this page: once when it is there, for a browser tells of one only after its first press, and nobody else would know whether
// that press was heard; and once when it goes. The bar is made anew with every way of getting about (./visit.ts) and starts from nothing each time: this remembers.
import type { Pad } from "../../packages/bar/gamepad.ts";
export class PadWord {
  private there = false;
  /** Asked once a picture; what is to be said now, if anything. Of a device in no standard order nothing is said: it may be no controller at all. While the page is not in front nobody knows. */
  of(state: Pad["state"]): string | undefined { const now = state === "ready"; if (state === "away" || now === this.there) return undefined; this.there = now; return now ? "Game controller connected. Its sticks and buttons work here." : "The game controller is gone."; }
}
