// A vessel on its way along a route, berth to berth, by the house's law of motion: a follower that gives the steersman his orders on open
// water, and a guided stretch out of and into a berth. Plain data in, plain data out: the caller holds the voyage and steps it.
//
//  - Open water. The vessel closes with the line of each leg, and leaves it as early as its steersman needs to come round onto the next.
//  - Guided. No law of the house can push a hull sideways yet, so none can lay it in a berth. The last stretch in and the first out therefore
//    follow a drawn curve at a drawn speed: NOTHING PUSHES THE VESSEL THERE, and it says so (`does.is`). Nothing about docking can be learnt from it.
//    A vessel that comes too far off the berth's line for a curve it could sail stops, and says so.
//  - It never turns round to go back: it leaves a berth with whichever end points out, and sails astern when that is its stern.
import { ahead, bearing, compass, range, toLocal, turnTo, KNOT, type At, type LonLat } from "./frame.ts";
import { EASY, HALF, holds, lags, settles, STEP, steersman, step, under, type Figures, type Motion } from "./law.ts";

/** How long the guided stretches are, in the vessel's lengths: in, out, and the last of the way in that is straight along the berth's line. */
export const GUIDED = { in: 4, out: 2, straight: 1 } as const;
/** What everybody who shows or judges a guided vessel must be told. */
export const ONLY_GUIDED = "While a vessel is guided a drawn curve moves it and nothing pushes it: nothing about docking can be learnt from that part.";
/** Of its full pull: what a vessel leaves a berth with, and what it slows down with before a slower leg. */
const GENTLY = { away: .5, slows: .4 } as const;
/** Degrees: how far the point next to a berth may lie off the berth's line, and how far off that line a vessel may head and still be brought in. */
const OFF_LINE = 10, OFF_HEADING = 60;
/** How far ahead on its line a vessel steers for, in what it sails while its steersman settles on a course. */
const LOOKS = 1.5;

/** A point of a route: a place to pass, or with `berth` one to lie at. */
export interface Point extends At {
  /** m/s through the water at most to and from this point, whichever way the route is sailed: between two points the slower of the two holds. */
  readonly speed: number;
  /** The vessel's middle lies at the point. `out`: the way out to sea along the berth's line, degrees true; `stands`: how long it lies there, s. */
  readonly berth?: { readonly out: number; readonly stands: number };
}
/** From berth to berth. At its end the vessel sails the same way back, and so on. */
export type Route = readonly Point[];

/** A route given by places on the map: on a flat sheet about `origin`, with the speed in service, m/s, where a place says none. */
export const routeOf = (origin: LonLat, places: readonly { readonly at: readonly [number, number]; readonly knots?: number | undefined; readonly berth?: { readonly out: number; readonly stands: number } | undefined }[], service: number): Route =>
  places.map(({ at: [lon, lat], knots, berth }) => ({ ...toLocal(origin, { lon, lat }), speed: knots === undefined ? service : knots * KNOT, ...(berth && { berth: { out: berth.out, stands: berth.stands } }) }));

interface Curve { readonly t0: number; readonly speed: number; readonly long: number; readonly aside: number; readonly slope: number; readonly bend: number }
export type Does =
  | { readonly is: "lies"; /** The moment it leaves, by its own clock. */ readonly until: number }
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

/** What is wrong with a route, in words; nothing where the vessel comes from berth to berth on it, there and back. */
export const routeFaults = (f: Figures, route: Route): string[] => {
  const faults: string[] = [];
  if (route.length < 2) return ["a route has two points at least"];
  if (route[0]!.berth === undefined || route.at(-1)!.berth === undefined) faults.push("a route begins and ends at a berth");
  for (const [i, p] of route.entries()) if (!(p.speed > 0 && p.speed <= f.top)) faults.push(`point ${i}: no faster than the vessel's top speed, and faster than nought`);
  for (const [i, p] of route.entries()) for (const n of [route[i - 1], route[i + 1]]) if (n !== undefined && p.berth !== undefined) {
    const long = range(p, n), off = Math.abs(turnTo(p.berth.out, bearing(p, n)));
    if (long < (GUIDED.in + (n.berth === undefined ? 0 : GUIDED.out)) * f.length) faults.push(`point ${i}: the next point lies ${Math.round(long)} m off, inside the guided stretch`);
    if (off > OFF_LINE) faults.push(`point ${i}: the next point lies ${Math.round(off)}° off the berth's line; it comes in and goes out along that line`);
  }
  return faults.length > 0 ? faults : tried(f, route);
};
/** Sails a route there and back, without lying at the berths: whether a vessel comes round the last corner in time is not to be seen from the points alone. */
const tried = (f: Figures, route: Route): string[] => {
  const quick = route.map((p) => p.berth === undefined ? p : { ...p, berth: { ...p.berth, stands: 0 } });
  let v = begins(f, quick);
  while (!(v.does.is === "lies" && v.at === 0 && v.way === -1)) {
    v = sailOn(f, quick, v);
    if (v.does.is === "stopped") return [`point ${v.at + v.way}: ${v.does.why} Let it sail slower there, turn less before the berth, or begin the berth's line further out`];
  }
  return [];
};

/** A vessel that lies at the first berth of its route, with its bow out. */
export const begins = (f: Figures, route: Route): Voyage => {
  const p = route[0]!, { out, stands } = p.berth!;
  return { m: under(f, p, out), at: 0, way: 1, ends: 1, does: { is: "lies", until: stands } };
};

/** The leg it is on, or that it sails next: from, to, and the bearing of its line. The way into a berth is the berth's own line. */
const legFrom = (route: Route, at: number, way: 1 | -1) => {
  const a = route[at]!, b = route[at + way]!, towards = b.berth !== undefined ? compass(b.berth.out + 180) : bearing(a, b);
  return { a, b, towards, speed: Math.min(a.speed, b.speed) };
};
/** Where the vessel is to a line through `end`: how far it has to go to be abreast of `end`, and how far to starboard of the line it is, m. */
const toLine = (m: At, end: At, towards: number) => { const d = range(m, end), a = (bearing(m, end) - towards) * RAD; return { left: d * Math.cos(a), aside: -d * Math.sin(a) }; };

/** How far a vessel at `speed` still sails across a line while its steersman brings it round onto the line's course, m, from `degrees` off that course: to
 *  starboard where it is off to starboard. He turns it as fast as he may (`fastest`) until what is left of the turn is small (`eases`), and that he takes out ever more gently. */
const across = (f: Figures, speed: number, degrees: number): number => {
  const turn = Math.abs(degrees) * RAD, fastest = Math.min(EASY / speed, HALF * speed / (f.circle / 2)), eases = Math.min(turn, fastest * settles(f));
  const steady = speed / fastest * (Math.cos(eases) - Math.cos(turn)), gentle = speed * settles(f) * (eases - eases ** 3 / 18 + eases ** 5 / 600);
  return Math.sign(degrees) * (steady + gentle);
};
/** How far before a corner it begins to come round, m, so that it is on the next line when it has. */
const leadOf = (f: Figures, speed: number, degrees: number): number => Math.abs(degrees) < .5 ? 0 : Math.abs(across(f, speed, degrees)) / Math.sin(Math.min(Math.abs(degrees), 90) * RAD);
/** The most a vessel may sail now, m/s: its leg's speed, and slow enough that it comes to every slower leg before the next berth at that leg's speed. */
const mostNow = (f: Figures, route: Route, v: Voyage, left: number, going: number): number => {
  const pull = GENTLY.slows * f.loses; let leg = legFrom(route, v.at, v.way), most = leg.speed, far = left;
  for (let k = v.at + v.way; leg.b.berth === undefined && far < f.top ** 2 / pull; k += v.way) {
    const after = legFrom(route, k, v.way), before = Math.min(going, leg.speed), lead = leadOf(f, before, turnTo(leg.towards, after.towards)) + before * lags(f);
    most = Math.min(most, Math.sqrt(after.speed ** 2 + 2 * pull * Math.max(0, far - lead)));
    far += range(after.a, after.b); leg = after;
  }
  return most;
};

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

const lying = (route: Route, v: Voyage, until: number): Voyage => {
  const m = { ...v.m, t: v.m.t + STEP }; if (m.t < until) return { ...v, m };
  const way = route[v.at + v.way] === undefined ? -v.way as 1 | -1 : v.way, out = route[v.at]!.berth!.out;
  return { ...v, m, way, ends: Math.abs(turnTo(m.heading, out)) < 90 ? 1 : -1, does: { is: "guided-out", t0: m.t } };
};

/** Straight out along the berth's line, from rest, ever faster until it has its leg's speed. */
const guidedOut = (f: Figures, route: Route, v: Voyage, t0: number): Voyage => {
  const from = route[v.at]!, { out } = from.berth!, { speed } = legFrom(route, v.at, v.way);
  const pull = GENTLY.away * f.gains, t = v.m.t + STEP - t0, up = speed / pull;
  const gone = t < up ? pull * t * t / 2 : speed * (t - up / 2);
  return { ...v, m: put(f, v, ahead(from, out, gone), out, Math.min(speed, pull * t)), does: gone >= GUIDED.out * f.length ? { is: "sails" } : v.does };
};

/** In along the curve. It loses its way evenly, so that it has none left at the berth. */
const guidedIn = (f: Figures, route: Route, v: Voyage, curve: Curve): Voyage => {
  const { b, towards } = legFrom(route, v.at, v.way), t = v.m.t + STEP - curve.t0, over = 2 * curve.long / curve.speed;
  if (t >= over) { const m = put(f, v, b, towards, 0); return { ...v, m: { ...m, turn: 0 }, at: v.at + v.way, does: { is: "lies", until: m.t + b.berth!.stands } }; }
  const s = curve.speed * t * (1 - t / (2 * over)), y = curveAt(curve, GUIDED.straight * f.length, s), abeam = ahead(b, towards + 180, curve.long - s);
  return { ...v, m: put(f, v, ahead(abeam, towards + 90, y.aside), towards + Math.atan(y.slope) / RAD, curve.speed * (1 - t / over) * Math.hypot(1, y.slope)) };
};

/** At the end of the open water: the curve into the berth that begins as the vessel comes, or a stop where it comes too far off for one. */
const comesIn = (f: Figures, route: Route, v: Voyage, left: number, aside: number, off: number, going: number): Voyage => {
  const straight = GUIDED.straight * f.length, slope = Math.tan(clamp(off, -89, 89) * RAD);
  const curve: Curve = { t0: v.m.t, speed: going * Math.cos(off * RAD), long: left, aside, slope, bend: v.m.turn * RAD / going * Math.hypot(1, slope) ** 3 };
  let bends = 0; for (let k = 0; k <= 40; k++) { const c = curveAt(curve, straight, k / 40 * (left - straight)); bends = Math.max(bends, Math.abs(c.bend) / Math.hypot(1, c.slope) ** 3); }
  // it is led round no tighter than the circle it could sail itself
  if (Math.abs(off) < OFF_HEADING && bends <= 1 / (f.circle / 2)) return guidedIn(f, route, { ...v, does: { is: "guided-in", curve } }, curve);
  const why = `It came ${Math.round(Math.abs(aside))} m beside the berth's line and ${Math.round(Math.abs(off))}° off it: too far to be brought in.`;
  return { ...v, m: { ...v.m, ordered: { course: v.m.heading, speed: 0 } }, does: { is: "stopped", why } };
};

/** On open water, by the law: it closes with the line of its leg, and goes over to the next in time to come round onto it. */
const sailing = (f: Figures, route: Route, v: Voyage): Voyage => {
  const { m } = v, { b, towards } = legFrom(route, v.at, v.way), { left, aside } = toLine(m, b, towards);
  const going = Math.max(Math.abs(m.speed), .05 * f.top), off = turnTo(towards, compass(v.ends === 1 ? m.heading : m.heading + 180));
  if (b.berth !== undefined && left <= GUIDED.in * f.length) return comesIn(f, route, v, left, aside, off, going);
  if (b.berth === undefined && left <= leadOf(f, going, turnTo(towards, legFrom(route, v.at + v.way, v.way).towards))) return sailing(f, route, { ...v, at: v.at + v.way });
  const course = onto(towards, aside + across(f, going, off), Math.max(f.length, LOOKS * settles(f) * going)), speed = v.ends * mostNow(f, route, v, left, going);
  const given = { ...m, ordered: { course: compass(v.ends === 1 ? course : course + 180), speed } };
  return { ...v, m: step(f, given, steersman(f, given)) };
};

/** The voyage one STEP on. */
export const sailOn = (f: Figures, route: Route, v: Voyage): Voyage => {
  switch (v.does.is) {
    case "lies": return lying(route, v, v.does.until);
    case "guided-out": return guidedOut(f, route, v, v.does.t0);
    case "guided-in": return guidedIn(f, route, v, v.does.curve);
    case "stopped": return { ...v, m: step(f, v.m, steersman(f, v.m)) };
    case "sails": return sailing(f, route, v);
  }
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
