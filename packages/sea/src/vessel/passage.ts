// A vessel on its way along a route, berth to berth, by the house's law of motion: a follower that gives the steersman his orders on open
// water, and a guided stretch out of and into a berth. Plain data in, plain data out: the caller holds the voyage and steps it.
//
//  - Open water. The vessel closes with the line of each leg, and leaves it as early as its steersman needs to come round onto the next.
//  - Guided. No law of the house can push a hull sideways yet, so none can lay it in a berth. The last stretch in and the first out therefore
//    follow a drawn curve at a drawn speed: NOTHING PUSHES THE VESSEL THERE, and it says so (`does.is`). Nothing about docking can be learnt from it.
//    A vessel that comes too far off the berth's line for a curve it could sail stops, and says so.
//  - It never turns round to go back: it leaves a berth with whichever end points out, and sails astern when that is its stern.
import { ahead, bearing, compass, range, turnTo, type At } from "./frame.ts";
import { holds, lift, order, settles, STEP, steersman, step, under, type Figures, type Motion } from "./law.ts";

/** How long the guided stretches are, in the vessel's lengths: in, out, and the last of the way in that is straight along the berth's line. */
export const GUIDED = { in: 4, out: 2, straight: 1 } as const;
/** Of its full pull: what a vessel leaves a berth with, and what it slows down with before a slower leg. */
export const GENTLY = { away: .5, slows: .4 } as const;

/** A point of a route: a place to pass, or with `berth` one to lie at. */
export interface Point extends At {
  /** m/s through the water at most on the way to this point, whichever way the route is sailed: the slower of the two ends' for a leg. */
  readonly speed: number;
  /** The vessel's middle lies at the point. `out`: the way out to sea along the berth's line, degrees true; `stands`: how long it lies there, s. */
  readonly berth?: { readonly out: number; readonly stands: number };
}
/** `back`: at the end of the route it sails the same way back, and so on; without it, it stays at the last berth. */
export interface Route { readonly points: readonly Point[]; readonly back: boolean }

interface Curve { readonly t0: number; readonly speed: number; readonly long: number; readonly aside: number; readonly slope: number; readonly bend: number }
export type Does =
  | { readonly is: "lies"; /** The moment it leaves, by its own clock; absent, it stays. */ readonly until?: number }
  | { readonly is: "guided-out"; readonly t0: number }
  | { readonly is: "sails" }
  | { readonly is: "guided-in"; readonly curve: Curve }
  | { readonly is: "stopped"; readonly why: string };
/** A vessel on its route, plain data. `at` is the point it lies at or came from, `way` which way along the list it goes, `ends` 1 with its bow
 *  ahead and -1 with its stern. */
export interface Voyage { readonly m: Motion; readonly at: number; readonly way: 1 | -1; readonly ends: 1 | -1; readonly does: Does }

const RAD = Math.PI / 180, clamp = (v: number, least: number, most: number) => Math.max(least, Math.min(most, v));

/** The course that closes with a line: `aside` is how far to starboard of it the vessel is, m, and `looks` how far ahead on it the vessel steers for, m. */
export const onto = (towards: number, aside: number, looks: number) => towards - Math.atan2(aside, looks) / RAD;

/** What is wrong with a route, in words; nothing where it can be sailed. */
export const routeFaults = (f: Figures, route: Route): string[] => {
  const { points } = route, faults: string[] = [], first = points[0], last = points.at(-1);
  if (points.length < 2) return ["a route has two points at least"];
  if (first?.berth === undefined || last?.berth === undefined) faults.push("a route begins and ends at a berth");
  for (const [i, p] of points.entries()) if (!(p.speed > 0 && p.speed <= f.top)) faults.push(`point ${i}: no faster than the vessel's top speed, and faster than nought`);
  const least = (GUIDED.in + GUIDED.out) * f.length;
  for (const [i, p] of points.entries()) for (const n of [points[i - 1], points[i + 1]]) if (n !== undefined && p.berth !== undefined) {
    const long = range(p, n), off = Math.abs(turnTo(p.berth.out, bearing(p, n)));
    if (long < (n.berth === undefined ? GUIDED.in * f.length : least)) faults.push(`point ${i}: the next point lies ${Math.round(long)} m off, inside the guided stretch`);
    if (off > 10) faults.push(`point ${i}: the next point lies ${Math.round(off)}° off the berth's line; it comes in and goes out along that line`);
  }
  return faults;
};

/** A vessel that lies at the first berth of its route. `heading`: which way its bow points. */
export const begins = (f: Figures, route: Route, heading: number): Voyage => {
  const p = route.points[0]!, m = under(f, p, heading);
  return { m, at: 0, way: 1, ends: 1, does: { is: "lies", until: p.berth!.stands } };
};

/** The leg it is on, or that it sails next: from, to, and the bearing of its line. The way into a berth is the berth's own line. */
const legFrom = ({ points }: Route, at: number, way: 1 | -1) => {
  const a = points[at]!, b = points[at + way]!, towards = b.berth !== undefined ? compass(b.berth.out + 180) : bearing(a, b);
  return { a, b, towards, speed: Math.min(a.berth === undefined ? a.speed : Infinity, b.speed) };
};
/** Where the vessel is to a line through `end`: how far it has to go to be abreast of `end`, and how far to starboard of the line it is, m. */
const toLine = (m: At, end: At, towards: number) => { const d = range(m, end), a = (bearing(m, end) - towards) * RAD; return { left: d * Math.cos(a), aside: -d * Math.sin(a) }; };

/** The way aside on the guided curve, m, with its slope and its bend, `s` m along it: a polynomial of the fifth order that begins as the vessel comes and ends on the line. */
const curveAt = ({ aside: y, slope, bend, long }: Curve, straight: number, s: number) => {
  const b = long - straight, u = s / b; if (u >= 1) return { aside: 0, slope: 0, bend: 0 };
  const p = slope * b, q = bend * b * b, c3 = -10 * y - 6 * p - 1.5 * q, c4 = 15 * y + 8 * p + 1.5 * q, c5 = -6 * y - 3 * p - .5 * q;
  return { aside: y + u * (p + u * (q / 2 + u * (c3 + u * (c4 + u * c5)))), slope: (p + u * (q + u * (3 * c3 + u * (4 * c4 + u * 5 * c5)))) / b, bend: (q + u * (6 * c3 + u * (12 * c4 + u * 20 * c5))) / (b * b) };
};

/** One step of a guided stretch: the vessel put at a place, with the speed and the turn it has come there with. */
const put = (f: Figures, v: Voyage, at: At, towards: number, speed: number): Motion => {
  const heading = compass(v.ends === 1 ? towards : towards + 180), way = v.ends * speed || 0;
  return { ...v.m, t: v.m.t + STEP, east: at.east, north: at.north, heading, speed: way, turn: turnTo(v.m.heading, heading) / STEP, thrust: holds(f, way), helm: 0, ordered: {}, coming: [] };
};

/** The voyage one STEP on. */
export const sailOn = (f: Figures, route: Route, v: Voyage): Voyage => {
  const { does, m } = v, still = { ...m, t: m.t + STEP };
  if (does.is === "lies") {
    if (does.until === undefined || still.t < does.until) return { ...v, m: still };
    const n = route.points.length, way = v.at + v.way >= 0 && v.at + v.way < n ? v.way : -v.way as 1 | -1, out = route.points[v.at]!.berth!.out;
    return { ...v, m: still, way, ends: Math.abs(turnTo(m.heading, out)) < 90 ? 1 : -1, does: { is: "guided-out", t0: still.t } };
  }
  if (does.is === "stopped") return { ...v, m: step(f, m, steersman(f, m)) };
  const { b, towards, speed: most } = legFrom(route, v.at, v.way);
  if (does.is === "guided-out") {
    const from = route.points[v.at]!, pull = GENTLY.away * f.gains, t = m.t + STEP - does.t0, up = most / pull, gone = t < up ? pull * t * t / 2 : most * (t - up / 2), next = put(f, v, ahead(from, from.berth!.out, gone), from.berth!.out, Math.min(most, pull * t));
    return { ...v, m: next, does: gone >= GUIDED.out * f.length ? { is: "sails" } : does };
  }
  const straight = GUIDED.straight * f.length;
  if (does.is === "guided-in") {
    // it loses its way evenly, so that it has none left at the berth
    const { curve } = does, t = m.t + STEP - curve.t0, over = 2 * curve.long / curve.speed, at = Math.min(t, over), s = curve.speed * at * (1 - at / (2 * over)), y = curveAt(curve, straight, s), lies = t >= over;
    const abeam = ahead(b, towards + 180, curve.long - s), next = put(f, v, lies ? b : ahead(abeam, towards + 90, y.aside), towards + Math.atan(y.slope) / RAD, lies ? 0 : curve.speed * (1 - at / over) * Math.hypot(1, y.slope));
    if (!lies) return { ...v, m: next };
    const last = v.at + 2 * v.way, stays = !route.back && (last < 0 || last >= route.points.length);
    return { ...v, m: { ...next, turn: 0 }, at: v.at + v.way, does: { is: "lies", ...(stays ? {} : { until: next.t + b.berth!.stands }) } };
  }
  const { left, aside } = toLine(m, b, towards), going = Math.max(Math.abs(m.speed), .05 * f.top), track = compass(v.ends === 1 ? m.heading : m.heading + 180);
  let to = most;
  if (b.berth === undefined) {
    const after = legFrom(route, v.at + v.way, v.way), turn = Math.abs(turnTo(towards, after.towards)) * RAD;
    // how far before the corner it begins to come round: the way it sails while the steersman takes a course that is `turn` off (the integral of the sine of what is left of it)
    const lead = turn < .01 ? 0 : settles(f) * going * (turn - turn ** 3 / 18 + turn ** 5 / 600) / Math.sin(Math.min(turn, Math.PI / 2));
    if (left <= lead) return sailOn(f, route, { ...v, at: v.at + v.way });
    to = Math.min(most, Math.sqrt(after.speed ** 2 + 2 * GENTLY.slows * f.loses * (left - lead)));
  } else if (left <= GUIDED.in * f.length) {
    const lies = turnTo(towards, track), swing = m.turn * RAD, slope = Math.tan(clamp(lies, -89, 89) * RAD), curve: Curve = { t0: m.t, speed: going * Math.cos(lies * RAD), long: left, aside, slope, bend: swing / going * Math.hypot(1, slope) ** 3 };
    let tight = 0; for (let k = 0; k <= 40; k++) { const c = curveAt(curve, straight, k / 40 * (left - straight)); tight = Math.max(tight, Math.abs(c.bend) / Math.hypot(1, c.slope) ** 3); }
    if (Math.abs(lies) < 60 && tight <= 2 / f.circle) return sailOn(f, route, { ...v, does: { is: "guided-in", curve } });
    return { ...v, m: order(lift(m, "course"), { course: m.heading, speed: 0 }, 0), does: { is: "stopped", why: `It came ${Math.round(Math.abs(aside))} m beside the berth's line and ${Math.round(Math.abs(lies))}° off it: too far to be brought in.` } };
  }
  const course = onto(towards, aside, Math.max(f.length, 2.5 * settles(f) * going)), given = { ...m, ordered: { course: compass(v.ends === 1 ? course : course + 180), speed: v.ends * to } };
  return { ...v, m: step(f, given, steersman(f, given)) };
};

/** How far it has to go to the next berth of its route, m, and about how long that takes, s; nothing where it lies or has stopped. */
export const toGo = (f: Figures, route: Route, v: Voyage): { metres: number; seconds: number; berth: number } | undefined => {
  if (v.does.is === "lies" || v.does.is === "stopped") return undefined;
  let metres = 0, seconds = 0, here: At = v.m, going = Math.max(Math.abs(v.m.speed), .1);
  for (let k = v.at; ; k += v.way) {
    const { b, speed } = legFrom(route, k, v.way), long = range(here, b); metres += long; here = b;
    if (b.berth === undefined) { seconds += long / speed; continue; }
    const last = v.does.is === "guided-in" ? long : Math.min(long, GUIDED.in * f.length); if (v.does.is !== "guided-in") going = speed;
    return { metres, seconds: seconds + (long - last) / speed + 2 * last / going, berth: k + v.way };
  }
};
