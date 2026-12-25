// The law of a vessel's motion, the first one: what every vessel does with its two handles, thrust and helm, from nine figures. The caller
// holds the motion and steps it; nothing is kept here. Steering by orders is the same law with a steersman on the handles (`steersman`), who
// holds the course and the speed that were ordered (`order`), each order taking effect a stated time after it was given.
//
//  - Way. Full ahead gains `gains` from rest, the water takes it back with the square of the speed, and the two meet at `top`. Astern the
//    handle gives `loses`. The thrust follows its handle no faster than `reverses` from full ahead to full astern.
//  - Turning. The helm follows its handle no faster than `helms` from hard over to hard over. The rate of turn follows helm times speed over
//    half the turning circle, with the lag `answers`. No vessel is pressed sideways harder than SIDE, which makes a fast boat's circle
//    grow with its speed.
//  - A hull that turns loses way: PIVOT lengths times the square of its rate of turn.
//  - The hull follows its own middle line. What that and the rest leave out stands in MISSES, for every page that sails a vessel to show.
// At a berth, where a hull must also be pushed sideways, dock.ts takes over for a vessel that states its thrusters.
import type { Thrusters } from "./dock.ts";
import { type At, compass, turnTo } from "./frame.ts";

/** The law's step, s. The caller steps it at this pace and no other. */
export const STEP = .1;
/** The hardest a vessel is pressed sideways in a turn, m/s²: half its weight. */
export const SIDE = 5;
/** The way a turning hull loses, in lengths times the square of its rate of turn. It pivots some 0.4 lengths ahead of its middle and slides
 *  sideways by that much times its rate of turn; the water it drags along counts as much again. Held against the rule of thumb from many
 *  ships' trials for the speed kept in a hard turn (Lyster and Knight, in the ABS Guide for Vessel Maneuverability, appendix 4): 0.074 for
 *  each length of tactical diameter, and 0.149. */
export const PIVOT = .8;
/** The steersman's own limits: no more than half the helm, and nobody aboard pressed sideways harder than this, m/s². */
export const HALF = .5, EASY = 1;

/** What this law leaves out or gets wrong, for whoever sails by it. */
export const MISSES: readonly string[] = [
  "The hull follows its own middle line, like a train. It does not slide sideways: the stern does not swing out in a turn, and it cannot be walked sideways to a quay. In a hard turn a real ship's stern lies up to half its beam outside the hull drawn here.",
  "It steers only by the water that passes it: not at rest, and no better for a burst of thrust. A real rudder behind a screw answers to that burst and hardly at all once the screw stops; thrusters and an outboard engine steer at rest.",
  "With the handle at stop it runs on against one drag, the one it has at top speed. A ship whose screw is stopped or set flat, and a boat that falls off the plane, really lose their way in a quarter of that distance; a sailing yacht runs on longer.",
  "A stop keeps its heading. A real ship going full astern swings, up to a right angle, and cannot be steered meanwhile.",
  "The handle is thrust, not an engine telegraph: the engine, the pitch or the thrusters take only the stated time to reverse. Astern it makes as much speed as its thrust astern allows, which is more than most ships make.",
  "No wind, no current, no waves, no shallow water, no bank, no quay that pushes or pulls, and no other vessel. Under sail the wind only gives it a speed.",
  "Held against the one published sea trial it was compared with, a container ship of 149 m: it stops in its stated distance and within a seventh of the measured time; its advance in a hard turn comes out 7 % short, 10 degrees of new heading come a quarter late, and it checks a swing with some two thirds of the real overshoot.",
];

/** What the law holds of a vessel; `figures` makes them from its facts (figures.ts). */
export interface Figures {
  readonly length: number; readonly width: number;       // m
  /** The speed full ahead ends at, m/s. */
  readonly top: number;
  /** What full ahead gains from rest, and what full astern takes off, m/s². */
  readonly gains: number; readonly loses: number;
  /** From full ahead to full astern, and from hard over to hard over, s. */
  readonly reverses: number; readonly helms: number;
  /** The circle it turns with the helm hard over, across, m. */
  readonly circle: number;
  /** How long its rate of turn lags behind the helm, s. */
  readonly answers: number;
  /** Its thrusters, where it states them: with them it docks by the law of dock.ts. */
  readonly thrusters?: Thrusters;
  /** Every rule that stood in for a fact nobody stated, as a sentence for whoever sails it. */
  readonly assumed: readonly string[];
}

/** The two handles: thrust from full astern (-1) to full ahead (1), helm from hard to port (-1) to hard to starboard (1). */
export interface Hands { readonly thrust: number; readonly helm: number }
/** An order: a course, degrees true, a speed through the water, m/s (astern below nought), or both. */
export interface Order { readonly course?: number; readonly speed?: number }

/** A vessel's motion, plain data the caller holds. */
export interface Motion extends At {
  readonly t: number;                 // s
  readonly heading: number;           // degrees true
  readonly speed: number;             // m/s through the water along its heading, astern below nought
  readonly turn: number;              // rate of turn, degrees a second, to starboard above nought
  readonly thrust: number;            // as the vessel has it now, which lags behind the handle
  readonly helm: number;              // as the vessel has it now, which lags behind the handle too
  readonly ordered: Order;            // the orders in effect
  readonly coming: readonly (Order & { readonly at: number })[];   // given, and not yet in effect
}

const RAD = Math.PI / 180, clamp = (v: number, least = -1, most = 1) => Math.max(least, Math.min(most, v));

/** What the water takes back from a speed ahead, m/s², astern below nought. */
export const drag = (f: Figures, speed: number) => f.gains * speed * Math.abs(speed) / (f.top * f.top);
/** The thrust that holds a speed. */
export const holds = (f: Figures, speed: number) => clamp(speed * Math.abs(speed) / (f.top * f.top) * (speed < 0 ? f.gains / f.loses : 1));

/** A vessel at a place on a heading, steady at a speed (at rest unless said), with no orders. */
export const under = (f: Figures, at: At, towards: number, speed = 0): Motion =>
  ({ t: 0, east: at.east, north: at.north, heading: compass(towards), speed, turn: 0, thrust: holds(f, speed), helm: 0, ordered: {}, coming: [] });

/** An order given now: it takes effect `delay` seconds from now, and stands until another takes its place. */
export const order = (m: Motion, given: Order, delay: number): Motion => ({ ...m, coming: [...m.coming, { ...given, at: m.t + Math.max(0, delay) }] });
/** No order of that kind any more, in effect or coming: whoever takes a handle takes it from the steersman. */
export const lift = (m: Motion, what: "course" | "speed"): Motion => {
  const without = <T extends Order>(o: T): T => { const rest: { course?: number; speed?: number } = { ...o }; delete rest[what]; return rest as T; };
  return { ...m, ordered: without(m.ordered), coming: m.coming.map(without).filter(o => o.course !== undefined || o.speed !== undefined) };
};

/** The law: the motion one STEP on, with the handles as they stand. */
export const step = (f: Figures, m: Motion, hands: Hands): Motion => {
  const t = m.t + STEP, due = m.coming.filter(o => o.at <= t + 1e-9);
  const ordered = due.reduce<Order>((o, d) => ({ ...o, ...d.course === undefined ? {} : { course: compass(d.course) }, ...d.speed === undefined ? {} : { speed: d.speed } }), m.ordered);
  const pace = 2 * STEP / f.reverses, thrust = m.thrust + clamp(clamp(hands.thrust) - m.thrust, -pace, pace), over = 2 * STEP / f.helms, helm = m.helm + clamp(clamp(hands.helm) - m.helm, -over, over);
  // way: what the water and the turn take back, which never push it the other way, then the pull of the handle
  const swing = m.turn * RAD, held = (Math.abs(drag(f, m.speed)) + PIVOT * f.length * swing * swing) * STEP;
  const speed = Math.sign(m.speed) * Math.max(0, Math.abs(m.speed) - held) + thrust * (thrust > 0 ? f.gains : f.loses) * STEP;
  // turning: towards what the helm asks at this speed, and never pressed sideways harder than SIDE
  const most = SIDE / Math.max(Math.abs(speed), 1e-6) / RAD;
  const turn = clamp(m.turn + (helm * speed / (f.circle / 2) / RAD - m.turn) * (1 - Math.exp(-STEP / f.answers)), -most, most);
  const mid = (m.heading + turn * STEP / 2) * RAD, run = (m.speed + speed) / 2 * STEP;
  return { t, east: m.east + run * Math.sin(mid), north: m.north + run * Math.cos(mid), heading: compass(m.heading + turn * STEP), speed, turn, thrust, helm, ordered, coming: due.length ? m.coming.filter(o => !due.includes(o)) : m.coming };
};

/** How long the steersman takes to have all but a third of a turn behind him, s: he asks for as much turn as would bring him round in that time, so that he comes to a course
 *  without swinging past. Whoever gives him courses must allow for it. */
export const settles = (f: Figures) => 4 * (f.answers + f.helms / 4);
/** How far off the ordered speed the steersman uses all the thrust there is, m/s: nearer to it he takes it off, in time for it to reverse. */
const nears = (f: Figures) => Math.max(f.gains, f.loses) * f.reverses / 2 + .02 * f.top;
/** How long a vessel comes behind an order that falls evenly, s. Whoever orders it slower must allow for it. */
export const lags = (f: Figures) => nears(f) / f.loses;

/** The steersman: the handles that hold the orders in effect. Where nothing is ordered, the caller's own hand stays (`own`: the helm
 *  amidships and the thrust as it is, unless said). He uses no more than half the helm, presses nobody sideways harder than EASY, and eases
 *  the helm so that it comes to the course without swinging past; he takes the thrust off in time for it to reverse. He knows the vessel's
 *  figures, as a pilot does. */
export const steersman = (f: Figures, m: Motion, own: Hands = { thrust: m.thrust, helm: 0 }): Hands => {
  const { course, speed } = m.ordered;
  const way = (m.speed < 0 ? -1 : 1) * Math.max(Math.abs(m.speed), .05 * f.top);
  return {
    helm: course === undefined ? own.helm : clamp(clamp(turnTo(m.heading, course) / settles(f) * RAD, -EASY / Math.abs(way), EASY / Math.abs(way)) * (f.circle / 2) / way, -HALF, HALF),
    thrust: speed === undefined ? own.thrust : clamp(holds(f, speed) + (speed - m.speed) / nears(f)),
  };
};
