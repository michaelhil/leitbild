// A vessel on its way along a route, berth to berth, by the house's law of motion: a follower that gives the steersman his orders on open
// water, and the way out of a berth and into one. Plain data in, plain data out: the caller holds the voyage and steps it.
//
//  - Open water. The vessel closes with the line of each leg, and leaves it as early as its steersman needs to come round onto the next.
//  - Docking. A vessel that states its thrusters comes in and leaves by the law at the berth (dock.ts): it follows a curve onto the berth's line, is lined up its own
//    length before the berth, and lies where it comes to rest. What its thrusters cannot hold on that way stops, and says so.
//  - Guided. Any other vessel has nothing that could push it sideways into a berth. The last stretch in and the first out follow the same curve at a drawn speed:
//    NOTHING PUSHES THE VESSEL THERE, and it says so (`does.is`). Nothing about docking can be learnt from it.
//    Either way, one that comes too far off the berth's line for a curve it could sail stops, and says so.
//  - Orders. It may be told to wait and to leave, and be taken over on open water: then it keeps the course and speed it is ordered, off its route, until it is given
//    back. NOTHING HERE KNOWS THE SHORE, the depth or other vessels: whoever has it keeps it clear of them.
//  - It never turns round to go back: it leaves a berth with whichever end points out, and sails astern when that is its stern.
import { ahead, bearing, compass, range, toLocal, turnTo, KNOT, type At, type LonLat } from "./frame.ts";
import { eases, pilot, type Pushed, type Thrusters } from "./dock.ts";
import { EASY, HALF, holds, lags, settles, STEP, steersman, step, under, type Figures, type Motion } from "./law.ts";

/** How long the guided stretches and the docking are, in the vessel's lengths: in, out, and the last of the way in that is straight along the berth's line.
 *  That is longer for one that docks: its thrusters follow the curve a little late, and it must be lined up before it comes between the fenders. */
export const GUIDED = { in: 4, out: 2, straight: 1, lined: 1.5 } as const;
const straightOf = (f: Figures): number => (f.thrusters ? GUIDED.lined : GUIDED.straight) * f.length;
/** What everybody who shows or judges a guided vessel must be told. */
export const ONLY_GUIDED = "While a vessel is guided a drawn curve moves it and nothing pushes it: nothing about docking can be learnt from that part.";
/** What everybody must be told who shows or judges a vessel that docks. */
export const BY_THRUSTERS = "Its own thrusters bring it in and out, in calm water without wind.";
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
  | { /** Its thrusters bring it in: what it has beside its motion there. */ readonly is: "docks"; readonly curve: Curve; readonly by: Pushed }
  | { /** Its thrusters bring it out. */ readonly is: "undocks"; readonly t0: number; readonly by: Pushed }
  | { readonly is: "stopped"; readonly why: string }
  | { /** Taken over: it keeps the course and speed ordered. */ readonly is: "hand" };
/** A vessel on its route, plain data. `at` is the point it lies at or came from, `way` which way along the list it goes, `ends` 1 with its bow
 *  ahead and -1 with its stern. `waits`: told to, until it is told to leave: on the water where it is, or at the berth it lies at or comes to. */
export interface Voyage { readonly m: Motion; readonly at: number; readonly way: 1 | -1; readonly ends: 1 | -1; readonly does: Does; readonly waits?: "here" | "berth" }

const RAD = Math.PI / 180, clamp = (v: number, least: number, most: number) => Math.max(least, Math.min(most, v));

/** The course that closes with a line: `aside` is how far to starboard of it the vessel is, m, and `looks` how far ahead on it the vessel steers for, m. */
export const onto = (towards: number, aside: number, looks: number) => towards - Math.atan2(aside, looks) / RAD;

/** Work for ways that are sailed only to see where they lead, in sixths of a step. What is sailed takes from it. */
export interface Work { left: number }
/** What is wrong with a route, in words; nothing where the vessel comes from berth to berth on it, there and back. `work`: what is left for this route, where several are tried together. */
export const routeFaults = (f: Figures, route: Route, work?: Work): string[] => {
  const faults: string[] = [];
  if (route.length < 2) return ["a route has two points at least"];
  if (route[0]!.berth === undefined || route.at(-1)!.berth === undefined) faults.push("a route begins and ends at a berth");
  for (const [i, p] of route.entries()) if (!(p.speed > 0 && p.speed <= f.top)) faults.push(`point ${i}: no faster than the vessel's top speed, and faster than nought`);
  for (const [i, p] of route.entries()) for (const n of [route[i - 1], route[i + 1]]) if (n !== undefined && p.berth !== undefined) {
    const long = range(p, n), off = Math.abs(turnTo(p.berth.out, bearing(p, n)));
    if (long < (GUIDED.in + (n.berth === undefined ? 0 : GUIDED.out)) * f.length) faults.push(`point ${i}: the next point lies ${Math.round(long)} m off, too near for it to come in and go out`);
    if (off > OFF_LINE) faults.push(`point ${i}: the next point lies ${Math.round(off)}° off the berth's line; it comes in and goes out along that line`);
  }
  return faults.length > 0 ? faults : tried(f, route, work);
};
/** Sails a route there and back, without lying at the berths: whether a vessel comes round the last corner in time is not to be seen from the points alone. */
const tried = (f: Figures, route: Route, work?: Work): string[] => {
  const quick = route.map((p) => p.berth === undefined ? p : { ...p, berth: { ...p.berth, stands: 0 } });
  const steps = inTime(f, quick, THERE_AND_BACK, work);
  let v = begins(f, quick);
  while (!(v.at === 0 && v.way === -1)) {
    v = toBerth(f, quick, sailOn(f, quick, v), steps);
    if (steps.over() === TOO_MUCH) return ["together with the ways of the other vessels it is too much to try. Let fewer vessels sail, let some have the same route and figures, or make routes shorter or of fewer points"];
    if (steps.over() !== undefined) return [`the way there and back ${steps.over()}. Let it sail faster, or make the route shorter or of fewer points`];
    if (v.does.is === "stopped") return [`point ${v.at + v.way}: ${v.does.why} Let it sail slower there, turn less before the berth, or begin the berth's line further out`];
  }
  return [];
};
/** Days of the vessel's own time for which a way is sailed to see where it leads: there and back, and to the next berth. */
const THERE_AND_BACK = 2, ONE_WAY = 1;
/** How much work that may be, in steps for each step of those days. A step on open water also looks at the legs it may have to slow down for: LOOKED of them are the work of a step. */
const WORK = 1.5, LOOKED = 6;
const TOO_MUCH = "is too much to try together with others";
/** The work that one route may take, there and back. */
export const MOST_WORK = THERE_AND_BACK * 86_400 / STEP * WORK * LOOKED;
interface Steps { /** Counts the step that comes next. False: they are over. */ readonly next: (v: Voyage) => boolean; /** Why they are over, or undefined. */ readonly over: () => string | undefined }
/** Counted, so that it ends whatever the clock of the vessel says. */
const inTime = (f: Figures, route: Route, days: number, together?: Work): Steps => {
  const most = days * 86_400 / STEP, looks = new Map<number, number>();
  let steps = most, work = WORK * most * LOOKED;
  /** The legs `mostNow` looks at from the leg that begins at a point, one more at most. */
  const looked = ({ at, way }: Voyage): number => {
    const key = way * (at + 1), known = looks.get(key); if (known !== undefined) return known;
    let k = at + way, far = 0, legs = 0;
    for (; route[k] !== undefined && route[k]!.berth === undefined && far < f.top ** 2 / (GENTLY.slows * f.loses); k += way, legs++) far += range(route[k]!, route[k + way]!);
    looks.set(key, legs); return legs;
  };
  return {
    next: (v) => {
      const takes = LOOKED + (v.does.is === "sails" ? looked(v) : 0); steps -= 1; work -= takes; if (together !== undefined) together.left -= takes;
      return steps >= 0 && work >= 0 && !(together !== undefined && together.left < 0);
    },
    over: () => steps < 0 ? `takes it more than ${days === 1 ? "a day" : `${days} days`}` : work < 0 ? "has too many points for a vessel that has to slow down so early" : together !== undefined && together.left < 0 ? TOO_MUCH : undefined,
  };
};
/** The voyage when it next lies at a berth, or has stopped on its way there: also where its steps are over before it comes to one. */
const toBerth = (f: Figures, route: Route, v: Voyage, steps: Steps): Voyage => {
  while (v.does.is !== "lies" && v.does.is !== "stopped") { if (!steps.next(v)) return halted(v, `The way to its berth ${steps.over()}.`); v = sailOn(f, route, v); }
  return v;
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

const lying = (f: Figures, route: Route, v: Voyage, until: number): Voyage => {
  const m = { ...v.m, t: v.m.t + STEP }; if (m.t < until || v.waits !== undefined) return { ...v, m };
  const way = route[v.at + v.way] === undefined ? -v.way as 1 | -1 : v.way, out = route[v.at]!.berth!.out;
  return { ...v, m, way, ends: Math.abs(turnTo(m.heading, out)) < 90 ? 1 : -1, does: f.thrusters ? { is: "undocks", t0: m.t, by: { side: 0, push: [0, 0, 0, 0] } } : { is: "guided-out", t0: m.t } };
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
  const s = curve.speed * t * (1 - t / (2 * over)), y = curveAt(curve, straightOf(f), s), abeam = ahead(b, towards + 180, curve.long - s);
  return { ...v, m: put(f, v, ahead(abeam, towards + 90, y.aside), towards + Math.atan(y.slope) / RAD, curve.speed * (1 - t / over) * Math.hypot(1, y.slope)) };
};

/** Docking: m and m/s within which it lies; m that a hull's end may be beside the line in the last half length, and that it may run past the berth. */
const LAYS = { near: .05, still: .01, aside: 1, past: 1 } as const;
const halted = (v: Voyage, why: string): Voyage => ({ ...v, m: { ...v.m, ordered: { course: v.m.heading, speed: 0 } }, does: { is: "stopped", why } });
/** What its thrusters push along it now, as the handle of the law on open water has it. */
const thrustOf = (f: Figures, { push }: Pushed): number => { const along = push[0] + push[2]; return clamp(along / (along < 0 ? f.loses : f.gains), -1, 1); };
const gaveUp = (f: Figures, v: Voyage, by: Pushed): Voyage => halted({ ...v, m: { ...v.m, thrust: thrustOf(f, by) } }, WEAK);
const WEAK = "Its thrusters do not hold it on its way at the berth.";

/** In by its thrusters, along the curve and at the pace a guided vessel has, but ever more gently at the end. */
const docks = (f: Figures, k: Thrusters, route: Route, v: Voyage, curve: Curve, by: Pushed): Voyage => {
  const { b, towards } = legFrom(route, v.at, v.way), { left, aside } = toLine(v.m, b, towards), y = curveAt(curve, straightOf(f), curve.long - left), tilt = Math.atan(y.slope);
  if (Math.abs(left) < LAYS.near && Math.abs(aside) < LAYS.near && Math.hypot(v.m.speed, by.side) < LAYS.still) {
    const t = v.m.t + STEP; return { ...v, m: { ...v.m, t, speed: 0, turn: 0, thrust: 0 }, at: v.at + v.way, does: { is: "lies", until: t + b.berth!.stands } };
  }
  const away = (aside - y.aside) * Math.cos(tilt), off = turnTo(towards, compass(v.ends === 1 ? v.m.heading : v.m.heading + 180)), swung = f.length / 2 * Math.abs(Math.sin(off * RAD - tilt));
  if (Math.abs(away) + swung > (left < f.length / 2 ? LAYS.aside : f.width / 2) || left < -LAYS.past || v.m.t - curve.t0 > 4 * curve.long / curve.speed) return gaveUp(f, v, by);
  const even = curve.speed * Math.sqrt(Math.max(0, left) / curve.long), { place, rest } = eases(f), gentle = left / rest, along = Math.min(even, gentle);
  const { m, p } = pilot(f, k, v.m, by, { along, gains: even < gentle ? -(curve.speed ** 2) / (2 * curve.long) : -along / rest, aside: -away / place, line: towards + tilt / RAD, turn: along * y.bend / Math.hypot(1, y.slope) ** 3 / RAD });
  return { ...v, m, does: { is: "docks", curve, by: p } };
};

/** Out by its thrusters along the berth's line, ever faster until it has its leg's speed. */
const undocks = (f: Figures, k: Thrusters, route: Route, v: Voyage, t0: number, by: Pushed): Voyage => {
  const from = route[v.at]!, { out } = from.berth!, { speed } = legFrom(route, v.at, v.way), gains = GENTLY.away * f.gains, t = v.m.t + STEP - t0, { left, aside } = toLine(v.m, from, out);
  if (-left >= GUIDED.out * f.length && Math.abs(by.side) < LAYS.still) return sailing(f, route, { ...v, m: { ...v.m, thrust: thrustOf(f, by) }, does: { is: "sails" } });
  if (Math.abs(aside) > f.width / 2 || t > 2 * (speed / gains + GUIDED.out * f.length / speed)) return gaveUp(f, v, by);
  const { m, p } = pilot(f, k, v.m, by, { along: Math.min(speed, gains * t), gains: gains * t < speed ? gains : 0, aside: -aside / eases(f).place, line: out, turn: 0 });
  return { ...v, m, does: { is: "undocks", t0, by: p } };
};

/** At the end of the open water: the curve into the berth that begins as the vessel comes, or a stop where it comes too far off for one. */
const comesIn = (f: Figures, route: Route, v: Voyage, left: number, aside: number, off: number, going: number): Voyage => {
  const straight = straightOf(f), slope = Math.tan(clamp(off, -89, 89) * RAD);
  if (left <= straight) return halted(v, "It is too near the berth, or past it, to be brought in.");
  const curve: Curve = { t0: v.m.t, speed: going * Math.cos(off * RAD), long: left, aside, slope, bend: v.m.turn * RAD / going * Math.hypot(1, slope) ** 3 };
  let bends = 0; for (let k = 0; k <= 40; k++) { const c = curveAt(curve, straight, k / 40 * (left - straight)); bends = Math.max(bends, Math.abs(c.bend) / Math.hypot(1, c.slope) ** 3); }
  // it is led round no tighter than the circle it could sail itself
  if (Math.abs(off) < OFF_HEADING && bends <= 1 / (f.circle / 2)) {
    const comes: Voyage = { ...v, ...(v.waits !== undefined && { waits: "berth" }), does: { is: "guided-in", curve } }, pull = v.m.thrust * (v.m.thrust < 0 ? f.loses : f.gains) / 2;
    return f.thrusters ? docks(f, f.thrusters, route, comes, curve, { side: 0, push: [pull, 0, pull, 0] }) : guidedIn(f, route, comes, curve);
  }
  return halted(v, `It came ${Math.round(Math.abs(aside))} m beside the berth's line and ${Math.round(Math.abs(off))}° off it: too far to be brought in.`);
};

/** On open water, by the law: it closes with the line of its leg, and goes over to the next in time to come round onto it. */
const sailing = (f: Figures, route: Route, v: Voyage): Voyage => {
  const { m } = v, { b, towards } = legFrom(route, v.at, v.way), { left, aside } = toLine(m, b, towards);
  const going = Math.max(Math.abs(m.speed), .05 * f.top), off = turnTo(towards, compass(v.ends === 1 ? m.heading : m.heading + 180));
  if (b.berth !== undefined && left <= GUIDED.in * f.length) return comesIn(f, route, v, left, aside, off, going);
  if (b.berth === undefined && left <= leadOf(f, going, turnTo(towards, legFrom(route, v.at + v.way, v.way).towards))) return sailing(f, route, { ...v, at: v.at + v.way });
  // one that points away from its way comes round by the shorter side first: closing with the line at once, it would change sides for ever
  const course = Math.abs(off) > 90 ? towards : onto(towards, aside + across(f, going, off), Math.max(f.length, LOOKS * settles(f) * going)), speed = v.waits === "here" ? 0 : v.ends * mostNow(f, route, v, left, going);
  const given = { ...m, ordered: { course: compass(v.ends === 1 ? course : course + 180), speed } };
  return { ...v, m: step(f, given, steersman(f, given)) };
};

/** The voyage one STEP on. */
export const sailOn = (f: Figures, route: Route, v: Voyage): Voyage => {
  switch (v.does.is) {
    case "lies": return lying(f, route, v, v.does.until);
    case "docks": return docks(f, f.thrusters!, route, v, v.does.curve, v.does.by);
    case "undocks": return undocks(f, f.thrusters!, route, v, v.does.t0, v.does.by);
    case "guided-out": return guidedOut(f, route, v, v.does.t0);
    case "guided-in": return guidedIn(f, route, v, v.does.curve);
    case "stopped": case "hand": return { ...v, m: step(f, v.m, steersman(f, v.m)) };
    case "sails": return sailing(f, route, v);
  }
};

// Orders. Each gives the voyage as it is from now on, or in words why it cannot be.

/** The berth it lies at or leaves, or else the next on its way: its point. */
export const berthOf = (route: Route, v: Voyage): number => {
  let k = v.does.is === "lies" || v.does.is === "guided-out" || v.does.is === "undocks" ? v.at : v.at + v.way;
  while (route[k]!.berth === undefined) k += v.way;
  return k;
};
const goesOn = ({ waits: _, ...v }: Voyage): Voyage => v;
/** It waits until it is told to leave: at the berth where it lies or is being brought in, else on the water as soon as it can stand. What cannot stand before the
 *  way into the berth begins, or would not come in from where it stands, goes in and waits at the berth. */
export const hold = (f: Figures, route: Route, v: Voyage): Voyage | string => {
  if (v.waits !== undefined) return "It is told to wait already.";
  switch (v.does.is) {
    case "hand": return "It has been taken over: order it to stop, or give it back first.";
    case "stopped": return "It has stopped already.";
    case "lies": case "guided-in": case "docks": return { ...v, waits: "berth" };
    case "guided-out": case "undocks": case "sails": {
      const here: Voyage = { ...v, waits: "here" }, steps = inTime(f, route, ONE_WAY); let w = here;
      while (w.does.is === "guided-out" || w.does.is === "undocks" || w.does.is === "sails" && Math.abs(w.m.speed) > STANDS) {
        if (!steps.next(w)) return "It would not come to stand in time. Tell it to wait when it goes slower.";
        w = sailOn(f, route, w);
      }
      return w.does.is === "sails" && toBerth(f, route, goesOn(w), steps).does.is === "lies" ? here : { ...v, waits: "berth" };
    }
  }
};
/** m/s: slower than this it stands. */
const STANDS = .05;
/** It leaves the berth now, or sails on where it was told to wait. */
export const leave = (v: Voyage): Voyage | string => {
  if (v.does.is === "hand") return "It has been taken over: give it back first.";
  if (v.does.is === "stopped") return "It has stopped, and finds no way into the berth from here: take it over.";
  if (v.does.is === "lies") return { ...goesOn(v), does: { is: "lies", until: v.m.t } };
  return v.waits === undefined ? "It is on its way already." : goesOn(v);
};
/** Somebody takes it over, on open water only. It goes on as it was ordered last, until `steer` says something else. */
export const takeOver = (v: Voyage): Voyage | string => {
  if (v.does.is === "hand") return "It has been taken over already.";
  if (v.does.is === "lies") return "It lies at its berth: tell it to leave, and take it over on open water.";
  if (v.does.is !== "sails" && v.does.is !== "stopped") return "It comes in or leaves, and nobody takes it over there: wait until it is on open water, or lies at its berth.";
  return { ...goesOn(v), m: { ...v.m, ordered: { course: v.m.heading, speed: v.m.speed, ...v.m.ordered } }, does: { is: "hand" } };
};
/** The way it is ordered to go, degrees true, and how fast, m/s: by whichever end leads. */
export const orderedOf = ({ m, ends }: Voyage): { readonly course: number; readonly speed: number } =>
  ({ course: compass((m.ordered.course ?? m.heading) + (ends === 1 ? 0 : 180)), speed: Math.max(0, ends * (m.ordered.speed ?? m.speed)) });
/** The fastest it can be ordered to sail, in whole tenths of a knot. */
export const topKnots = (f: Figures): number => Math.floor(f.top / KNOT * 10 + 1e-6) / 10;
/** Whoever has it orders the way it is to go, degrees true, and how fast, m/s, or one of the two. The end that leads goes on leading. */
export const steer = (f: Figures, v: Voyage, to: { readonly course?: number | undefined; readonly speed?: number | undefined }): Voyage | string => {
  if (v.does.is !== "hand") return "It sails by itself: take it over first.";
  const { course, speed } = { ...orderedOf(v), ...to.course !== undefined && { course: to.course }, ...to.speed !== undefined && { speed: to.speed } };
  if (!(speed >= 0 && speed <= f.top + 1e-6)) return `It sails between 0 and ${topKnots(f)} knots.`;
  return { ...v, m: { ...v.m, ordered: { course: compass(v.ends === 1 ? course : course + 180), speed: v.ends * speed || 0 } } };
};
/** How far a place is from the line between two others, m. */
const offLeg = (p: At, a: At, b: At) => { const e = b.east - a.east, n = b.north - a.north, u = clamp(((p.east - a.east) * e + (p.north - a.north) * n) / (e * e + n * n), 0, 1); return range(p, { east: a.east + u * e, north: a.north + u * n }); };
/** It sails by itself again, to the berth it was on its way to, from the leg nearest to it. Refused where it would not come into that berth from here. `work`: counts what was sailed to see that. */
export const giveBack = (f: Figures, route: Route, v: Voyage, work?: Work): Voyage | string => {
  if (v.does.is !== "hand") return "It sails by itself already.";
  let at = berthOf(route, v) - v.way, near = Infinity;
  for (let k = at; route[k] !== undefined; k -= v.way) { const off = offLeg(v.m, route[k]!, route[k + v.way]!); if (off < near) { near = off; at = k; } if (route[k]!.berth !== undefined) break; }
  const steps = inTime(f, route, ONE_WAY, work), back: Voyage = { ...v, at, does: { is: "sails" } }, end = toBerth(f, route, back, steps);
  if (steps.over() !== undefined) return `The way from here to its berth ${steps.over()}. Take it nearer, and give it back there.`;
  return end.does.is === "stopped" ? `From here it would not come into its berth. ${end.does.why} Take it further out, or nearer to the berth's line, and give it back there.` : back;
};

/** How long docking takes from so far off at such a speed, s: evenly slower, and at the end ever more gently. */
const lays = (f: Figures, left: number, going: number): number => {
  const { rest } = eases(f), gentle = (going * rest) ** 2 / Math.max(left, 1e-9), rests = (from: number) => rest * Math.log(Math.max(1, from / LAYS.near));
  return left <= gentle ? rests(left) : 2 * (left / going - rest) + rests(gentle);
};
/** How fast it is so many metres on, m/s, and how long that takes, s: with full thrust, which comes no faster than it reverses, from the speed it has to that of its leg. */
const gathers = (f: Figures, { speed: from, thrust }: { speed: number; thrust: number }, most: number, metres: number): { speed: number; seconds: number } => {
  if (from >= most) return { speed: most, seconds: metres / most };
  const T = f.top, run = T ** 2 / (2 * f.gains), needs = run * Math.log((T ** 2 - from ** 2) / Math.max(T ** 2 - most ** 2, 1e-9)), speed = needs <= metres ? most : Math.sqrt(T ** 2 - (T ** 2 - from ** 2) * Math.exp(-metres / run));
  return { speed, seconds: (1 - thrust) * f.reverses / 4 + T / f.gains * (Math.atanh(Math.min(speed / T, 1 - 1e-9)) - Math.atanh(from / T)) + Math.max(0, metres - needs) / most };
};
/** How far it has to go to the next berth of its route, m, and about how long that takes, s; nothing where it lies, waits on the water, has stopped or has been taken over. */
export const toGo = (f: Figures, route: Route, v: Voyage): { metres: number; seconds: number } | undefined => {
  if (v.does.is === "lies" || v.does.is === "stopped" || v.does.is === "hand" || v.waits === "here") return undefined;
  const comes = v.does.is === "guided-in" || v.does.is === "docks"; let metres = 0, seconds = 0, here: At = v.m, now = { speed: Math.abs(v.m.speed), thrust: Math.max(0, v.ends * v.m.thrust) };
  for (let k = v.at; ; k += v.way) {
    const { b, speed } = legFrom(route, k, v.way), long = range(here, b), last = b.berth === undefined ? 0 : comes ? long : Math.min(long, GUIDED.in * f.length);
    if (long > last) { const then = gathers(f, now, speed, long - last); now = { speed: then.speed, thrust: 1 }; seconds += then.seconds; }
    metres += long; here = b; if (b.berth === undefined) continue;
    const going = Math.max(now.speed, comes ? .1 : .05 * f.top); return { metres, seconds: seconds + (f.thrusters ? lays(f, last, going) : 2 * last / going) };
  }
};
