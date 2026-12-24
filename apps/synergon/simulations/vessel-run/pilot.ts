// A hand that sails the exercise by orders alone, for tests and for the script that sails it in a browser: round the marks, then onto the quay's line and up it to the berth. It sees
// what a person sees (where the vessel is, and the readings) and holds the two order levers as a person holds the arrows. Every length in it is one of the vessel's
// own (its length, its width, its turning circle, how far it runs on when the steersman stops it), so it sails a boat and a ship alike.
import { ahead, bearing, KNOT, order, range, steersman, step, turnTo, under } from "@leitbild/sea";
import type { Place, Read } from "../../shared/simulation.ts";
import { WATER } from "../practice-water.ts";
import type { Given } from "./model.ts";

/** How it sails, in the vessel's own measures. `gap`: how far off the quay's face it means to lie, widths. `looks`: how far ahead on the quay's line it
 *  steers for when it is on it, lengths; further off it closes with the line at up to half a right angle. `slow`: its speed onto the berth, as a share of its
 *  service speed, from when it is within so many lengths of the line; until then it comes at half its service speed. */
export const PILOT = { gap: .5, looks: 1.5, slow: .25, within: 2 } as const;

export function pilot(g: Given) {
  const { f, v, sea, service } = g, { quay } = sea, heads = quay.heads, knots = (share: number) => Math.max(1, Math.round(share * service / v.knot)) * v.knot / KNOT;
  const cruise = Math.max(1, Math.floor(service / v.knot + 1e-9)) * v.knot / KNOT, slow = knots(PILOT.slow);
  // the berth: the middle of the hull when it lies as it means to; the line through it along the quay
  const berth = ahead(quay.face, heads + 90, f.width / 2 + PILOT.gap * f.width), closes = (off: number) => Math.atan2(off, PILOT.looks * f.length + Math.abs(off)) * 180 / Math.PI;
  /** How far it runs on from this speed when the steersman is told to stop: sailed once, with the law. */
  const runsOn = (speed: number) => { let m = order(under(f, { east: 0, north: 0 }, 0, speed), { course: 0, speed: 0 }, v.delay); for (let i = 0; i < 36000 && Math.abs(m.speed) > WATER.alongside.still; i++) m = step(f, m, steersman(f, m)); return m.north; };
  const stops = runsOn(slow * KNOT); let phase: "marks" | "line" | "stop" = "marks";
  /** What it holds now, from where the vessel is and what its readings say. */
  return (place: Place, is: Read): { levers: { go: number; turn: number }; phase: string } => {
    const now = (id: string) => is[id] as number, at = { east: place.x, north: place.y };
    const along = (range(at, berth)) * Math.cos((bearing(at, berth) - heads) * Math.PI / 180), cross = range(at, berth) * Math.sin((bearing(berth, at) - heads) * Math.PI / 180);      // to go to the berth along the quay's line; and off that line, out from the quay
    if (phase === "marks" && now("mark") === 0) phase = "line";
    if (phase === "line" && along <= stops) phase = "stop";
    const course = phase === "marks" ? now("mark-bearing") : heads - closes(cross);
    const speed = phase === "marks" ? cruise : phase === "line" ? Math.abs(cross) < PILOT.within * f.length ? slow : Math.max(slow, cruise / 2) : 0;
    const wanted = Math.round(course / v.course) * v.course, off = turnTo(now("course"), wanted), more = speed - now("ordered");
    return { levers: { turn: Math.abs(off) < v.course / 2 ? 0 : off > 0 ? -1 : 1, go: Math.abs(more) < v.knot / KNOT / 2 ? 0 : Math.sign(more) }, phase };
  };
}
