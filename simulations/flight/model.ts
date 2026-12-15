// How an aircraft without a pilot on board flies: on rotors, on a wing, or on rotors first and then on a wing. One set of forces for all of them, and one way to ask for
// them; a machine is a row of names (rows.ts) and its sheet of facts. It reads no clock, no file and no default, and all that decides how it goes on stands in one plain
// record (State). SI units inside. x east, y north, z above the sea, yaw 0 to the east; pitch is nose down, roll is left side up, so a turn to the left has a roll below nought.
// Facts come by name from the sheets. A bare number here is our own pilot's manner, how eagerly it steers and how much it keeps in hand, and says nothing about a machine.
import { refused, type Control, type Need, type Place, type Read, type Reading, type Run, type Setting, type Simulation, type Values } from "../../shared/simulation.ts";
import { PAD, PLACE, world, type Where } from "../practice-place.ts";
import { cameraLevers, LIST, mind, need, needsOf, OWN, readingsOf, self, switches, type Common, type Point, type Row, type Self, type State as Does } from "../unmanned.ts";

/** Where a run begins: above the pad or beside it, m east, north and above the ground; with so much left, %. */
export interface Start { id: string; label: string; text: string; at: Point; yaw?: number; left?: number; load?: string; stands?: true; /** The way it came. */ came?: readonly Point[] }
/** One aircraft: names only. */
export interface Flyer extends Row {
  label: string; about: string; misses: readonly string[]; starts: readonly Start[];
  /** What hands ask for, and what it does when they let go. `place`: a speed over the ground; it holds its place. `lean`: a lean, and push or a height that is held, by a switch; it levels and coasts. `wing`: air speed and bank; it flies straight on. */
  hands: "place" | "lean" | "wing";
  /** What turns, as its sheet names the part: what lifts it, what drives it along on its wing, and the fact that says how fast that turns at full power. */ rotors?: string; propeller?: { part: string; full: string };
  /** Its engine has a turbo: its power is also stated for the height at which it works. */ turbo?: true;
  /** Facts by name: the speed a full lever asks for, the height it climbs to before it goes home, its fence. */ full?: string; back?: string; fence?: "fence-near" | "fence-far";
  /** The same: how fast it may run into a wall and fly on (none: its blades break at the first touch); the strongest wind it may fly in, on rotors and on its wing. */ bumps?: string; wind?: string; windWing?: string;
}

export function needsFor(r: Flyer): Record<string, Need> {
  const wing = r.hands === "wing", lift = !!r.rotors, speed = (fact: string) => need(fact, "m/s", .1, 150), m = (fact: string) => need(fact, "m", .02, 2e4), own = (fact: string, unit: string, least: number, most: number) => need(fact, unit, least, most, OWN);
  return {
    ...needsOf(r), long: m("length"), wide: m(wing ? "span" : "width"), tall: m("height"), touch: speed("touch-speed"), top: speed("top-speed"), cruise: speed("cruise-speed"), climb: speed("climb-speed"), sink: speed("sink-speed"),
    ...(lift ? { count: need("rotors", "count", 1, 20), above: need("rotors-per-arm", "count", 1, 4), disc: m("rotor-diameter"), thrust: need("greatest-thrust", "N", 1, 1e5), lean: need("greatest-lean", "rad", .05, 1.3), turns: need("turn-rate", "rpm", .5, 200), store: need("battery-energy", "J", 1e3, 1e9) } : {}),
    ...(lift && !wing ? { time: need("time-empty", "s", 60, 1e5), timeSpeed: need("time-empty-speed", "m/s", 0, 60), loadedTime: need("time-loaded", "s", 60, 1e5), loadedMass: need("time-loaded-mass", "kg", .1, 1e4), loadedSpeed: need("time-loaded-speed", "m/s", 0, 60), topLoaded: speed("top-speed-loaded"), full: speed(r.full!) } : {}),
    ...(lift && wing ? { time: need("hover-time", "s", 10, 1e4), climbRotors: speed("hover-climb-speed"), sinkRotors: speed("hover-sink-speed"), pace: own("hover-pace", "m/s", 1, 30), liftLow: own("hover-low", "%", 1, 90), spare: own("hover-kept", "%", 0, 90), side: own("side-area", "m2", .01, 50), change: own("change-height", "m", 5, 500) } : {}),
    ...(wing ? { area: need("wing-area", "m2", .05, 200), stall: speed("stall-speed"), still: need("drag-still", "1", .005, .5), lifted: need("drag-lift", "1", .001, .5), bank: need("greatest-bank", "rad", .1, 1.3), rolls: need("roll-rate", "rpm", .1, 60), engine: need("engine-power", "W", 10, 1e7), propeller: need("propeller-share", "1", .2, 1), standby: need("standby-power", "W", 0, 1e5), fuel: need("fuel", "kg", .01, 1e4), flow: need("fuel-flow", "kg/s", 1e-7, 1), flowSpeed: speed("time-cruise-speed"), circle: m("circle-radius"),
      slowest: own("slowest", "1", 1, 2), help: own("rotors-help", "1", 1, 2), kept: own("bank-kept", "rad", .05, 1), usual: own("bank-usual", "1", .3, 1), runUp: own("run-up", "m/s2", .1, 20), generator: own("generator-share", "1", .3, 1), fades: own("engine-fades", "1", 0, 3) } : {}),
    ...(r.propeller ? { spins: own(r.propeller.full, "rpm", 10, 3e4) } : {}), ...(r.turbo ? { high: need("engine-power-high", "W", 10, 1e7), works: m("working-height") } : {}), ...(r.back ? { back: m(r.back) } : {}), ...(r.fence ? { fence: need(r.fence, "m", 10, 1e6, { ...OWN, ...LIST }), limit: m("height-limit") } : {}),
    ...(r.bumps ? { bumps: speed(r.bumps) } : {}), ...(r.wind ? { windy: speed(r.wind) } : {}), ...(r.windWing ? { windyWing: speed(r.windWing) } : {}),
    air: own("air-density", "kg/m3", .5, 2), swirl: own("rotor-loss", "1", 1, 2), rub: own("rotor-drag", "1", 0, .1), motor: own("motor-share", "1", .3, 1), pullNumber: own("thrust-number", "1", .01, .5), loadDrag: own("load-drag", "1", .1, 3), lag: own("lean-time", "s", .02, 3), gear: own("slow-gear", "1", .01, 1), gently: own("landing-speed", "m/s", .05, 3), from: own("landing-from", "m", .5, 30), rise: own("take-off-height", "m", 1, 50), stands: own("landing-slope", "rad", .02, 1), slowDown: own("slow-down", "m/s2", .1, 20),
    gust: own("gust-share", "1", 0, 1), gusts: need("gust-periods", "s", .5, 600, { ...OWN, ...LIST }), builds: own("wind-builds", "m/s2", .05, 20), lows: own("wind-low", "1", 0, 1),
  };
}
type Numbers = "long" | "wide" | "tall" | "touch" | "top" | "cruise" | "climb" | "sink" | "count" | "above" | "disc" | "thrust" | "lean" | "turns" | "store" | "time" | "timeSpeed" | "loadedTime" | "loadedMass" | "loadedSpeed" | "topLoaded" | "full" | "climbRotors" | "sinkRotors" | "pace" | "liftLow" | "area" | "stall" | "still" | "lifted" | "bank" | "rolls" | "engine" | "propeller" | "standby" | "fuel" | "flow" | "flowSpeed" | "circle" | "slowest" | "help" | "kept" | "usual" | "runUp" | "generator" | "fades" | "spins" | "high" | "works" | "back" | "limit" | "air" | "swirl" | "motor" | "pullNumber" | "loadDrag" | "lag" | "gear" | "gently" | "from" | "rise" | "stands" | "slowDown" | "gust" | "builds" | "spare" | "side" | "change" | "bumps" | "windy" | "windyWing" | "rub" | "lows";
/** The same as numbers; what its row does not ask for is not there. */
export type V = Common & { readonly [k in Numbers]: number } & { readonly fence: readonly number[]; readonly gusts: readonly number[] };

export const STEP = 1 / 50, G = 9.81; const TURN = 2 * Math.PI, DEG = 360 / TURN;
const clamp = (x: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, x)), wrap = (a: number) => a - TURN * Math.round(a / TURN), unit = (x: number) => clamp(x, -1, 1);
/** How dense the air is at a height above the sea, against that at the sea: the standard atmosphere up to 11 km. */
export const thin = (z: number) => (1 - 2.25577e-5 * z) ** 4.2559;

// ---- what it takes to fly
/** Rotors by one stated time in the air: the energy used in it, J; all discs, m2 (a pair above each other counts once); weight, kg; time, s; speed, m/s; and the lean at which it flies its top speed. A second time, with a load, says how power grows with weight. */
export interface Stated { energy: number; disc: number; mass: number; time: number; speed: number; lean: number; top: number; loaded?: { mass: number; time: number; speed: number } }
export interface Air { air: number; swirl: number; motor: number; rub: number }
/** Power of a set of rotors: pushing air down, moving the machine against drag and weight, and turning the blades. The last is set from the stated time. */
export function lifting(o: Stated, { air, swirl, motor, rub }: Air) {
  const full = o.mass * G, push = air * o.top ** 2 / 2, [c, q] = [Math.cos(o.lean), Math.sin(o.lean)], /** Drag area, m2: at its top speed its greatest lean just pushes it through the air. What flying costs goes by that. */ whole = full * q / c / push;
  /** The part of it that is its body, once its rotors have theirs: that is for how it leans, brakes and coasts. What the rotors' part costs at the shaft nobody states, and the figures held back speak for the whole (table.ts). */ const area = full * (q - rub * o.top * c * c) / (c * (1 + rub * o.top * q)) / push;
  /** For a pull of T newtons, with the air coming through the discs and past them at so many m/s. Going down gives nothing back. */
  const moves = (T: number, through: number, past: number, dense: number) => { const k = T / (2 * air * dense * o.disc), a = Math.max(0, through); let v = Math.sqrt(k); for (let i = 0; i < 6; i++) v = (v + k / Math.max(1e-9, Math.hypot(past, a + v))) / 2; return T * (swirl * v + a); };
  const lean = (mass: number, speed: number, more: number, dense: number) => { const W = mass * G, D = .5 * air * dense * (whole + more) * speed * speed, T = Math.hypot(W, D); return { T, through: speed * D / T, past: speed * W / T, W }; };
  const first = lean(o.mass, o.speed, 0, 1), blades = (motor * o.energy / o.time - moves(first.T, first.through, first.past, 1)) / (first.T / full) ** 1.5; let grows = 0;
  const power = (T: number, through: number, past: number, dense: number, W: number) => T <= 0 ? 0 : (moves(T, through, past, dense) + blades * (T / full) ** 1.5 / Math.sqrt(dense)) / motor * (W / full) ** grows;
  /** Flying level through the air at this speed; `more`: drag area of a load. */ const level = (mass: number, speed: number, more = 0, dense = 1) => { const a = lean(mass, speed, more, dense); return power(a.T, a.through, a.past, dense, a.W); };
  const l = o.loaded, weight = l ? Math.log(o.time / l.time) / Math.log(l.mass / o.mass) : 1.5; if (l) grows = Math.log(o.energy / l.time / level(l.mass, l.speed)) / Math.log(l.mass / o.mass);
  return { area, /** The rest of it. */ rest: whole - area, blades, /** The power of weight that the two times say. */ weight, power, level };
}
/** Everything worked out once from the values. */
function plan(v: V, r: Flyer) {
  const wing = r.hands === "wing", own = v.mass + (r.fitted ?? []).reduce((a, f) => a + (v["fitted:" + f] as number), 0), size = Math.max(v.long, v.wide), lag = v.lag * Math.sqrt(size), disc = r.rotors ? v.count / v.above * Math.PI / 4 * v.disc ** 2 : 0;
  const law = r.rotors ? lifting({ energy: wing ? v.store * (1 - v.spare / 100) : v.store, disc, mass: wing ? own : v.mass, time: v.time, speed: wing ? 0 : v.timeSpeed, lean: v.lean, top: v.top, ...(wing ? {} : { loaded: { mass: v.loadedMass, time: v.loadedTime, speed: v.loadedSpeed } }) }, v) : undefined;
  /** Drag, N, of a wing that lifts so much in air that pushes so hard; what the engine then gives at the shaft; what it can give. */
  const drag = (q: number, lift: number) => q * v.area * v.still + v.lifted * lift * lift / Math.max(1, q * v.area), shaft = (push: number, speed: number) => push * speed / v.propeller + v.standby / v.generator, fades = r.turbo ? Math.log(v.high / v.engine) / Math.log(thin(v.works)) : v.fades, engine = (dense: number) => v.engine * Math.min(1.05, dense ** fades);
  const dense = r.turbo ? thin(v.works) : 1, W = (own - v.fuel / 2) * G, burns = wing ? v.flow / shaft(drag(.5 * v.air * dense * v.flowSpeed ** 2, W), v.flowSpeed) : 0;
  return { wing, own, law, lag, /** Time to come to another speed. */ slow: 2.5 * lag, /** How hard it goes back to a point: so much speed for each metre. */ stiff: 1 / (6 * lag), round: (v.long + v.wide) / 4, half: v.tall / 2, drag, shaft, engine, /** Fuel for each joule at the shaft, kg. */ burns, area: wing ? v.area * v.still : law!.area, rest: wing ? 0 : law!.rest, full: wing ? v.fuel : v.store };
}
/** The values, checked one by one and against each other. */
export function given(r: Flyer, values: Values): V {
  const wrong = refused(needsFor(r), values), v = values as unknown as V;
  if (!wrong.length) {
    const p = plan(v, r); if (p.law && (p.law.weight < 1.2 || p.law.weight > 1.8)) wrong.push(`the two times in the air make power grow with weight to the ${p.law.weight.toFixed(2)}: they do not belong together (1.2 to 1.8)`);
    if (p.law && !p.wing && p.law.area <= 0) wrong.push("rotor-drag: its rotors alone would drag more than its greatest lean can push at its top speed"); if (p.law && p.law.blades <= 0) wrong.push("its rotors would need more than its battery gives: the time in the air is too long for their size"); if (p.law && v.thrust < 1.1 * p.own * G) wrong.push("greatest-thrust: it cannot leave the ground"); if (p.own > v.gross + 1e-6) wrong.push("gross-mass: it is heavier than that without a load");
    if (p.wing && v.cruise < v.slowest * v.stall) wrong.push("cruise-speed is slower than the slowest it accepts"); if (v.critical >= v.low) wrong.push("battery-critical has to lie below battery-low");
  }
  if (wrong.length) throw new Error(`The simulation cannot run:\n  ${wrong.join("\n  ")}`); return v;
}

/** All that decides how it goes on. */
export interface State extends Self {
  x: number; y: number; z: number; vx: number; vy: number; vz: number; yaw: number; pitch: number; roll: number; /** The wind without its gusts, m/s to the east. */ wind: number;
  /** The height it holds, m. */ level: number | null; /** What pulls and pushes it, N: rotors, propeller, wing. */ thrust: number; push: number; lift: number;
  /** Used of its battery, J, or of its fuel, kg; of its lift battery, J; and how fast the first goes, a second, over the last few. */ used: number; spent: number; rate: number;
  /** Turns away from the fence: to the left 1, to the right -1. */ avoids: number; /** Times it has touched something; on it now. */ hits: number; touching: boolean;
}

/** One aircraft where it is: it goes on from its record, and from nothing else. */
export function aircraft(r: Flyer, v: V, s: State, where: Where, table: Pick<Simulation, "settings"> & { controls: readonly Control[] }) {
  const p = plan(v, r), { law, wing } = p, high = (x = s.x, y = s.y) => where.high(x, y), onWing = () => wing && s.set.lift !== "rotors";
  /** What it weighs now, kg; a load's share of the heaviest for which a speed is stated. */ const mass = (load?: string) => m.weight(load) - (wing ? s.used : 0), dragged = (load = s.set.load) => load && load !== "none" && v["size:" + load] ? v.loadDrag * m.bulk(load)[1] * m.bulk(load)[2] : 0;
  const topNow = (load?: string) => wing ? v.pace : v.top + (v.topLoaded - v.top) * clamp((m.weight(load) - v.mass) / (v.loadedMass - v.mass), 0, 1), cruise = () => wing ? v.pace : Math.min(v.cruise, topNow()), climb = wing ? v.climbRotors : v.climb, sink = wing ? v.sinkRotors : v.sink;
  const left = () => 100 * (1 - s.used / p.full), /** Of what is stated of its lift battery; below nought it flies on what is kept. */ liftLeft = () => 100 * (1 - s.spent / (v.store * (1 - v.spare / 100))), flat = () => s.spent >= v.store;
  /** Seconds that its rotors need to bring it down from here, and that they have. */ const needs = () => { const h = Math.max(0, s.z - high()); return Math.max(0, h - v.from) / sink + Math.min(h, v.from) / v.gently; }, has = () => v.time * Math.max(0, liftLeft()) / 100;
  /** The wind where it is: in gusts, less near the ground, and none under a roof. It is worked out once a step. */ let breath = 0; const blows = () => breath, comes = () => {
    if (s.z < roof && m.solids().some((b) => { const c = Math.cos(b.yaw), q = Math.sin(b.yaw), dx = s.x - b.x, dy = s.y - b.y; return b.lo > s.z && Math.abs(dx * c + dy * q) < b.a && Math.abs(dy * c - dx * q) < b.b; })) return 0;
    const t = s.steps * STEP; return s.wind * (1 + v.gust * v.gusts.reduce((a, T) => a + Math.sin(TURN * t / T), 0) / v.gusts.length) * Math.min(1, (Math.max(0, s.z - high() + p.half) / 10) ** v.lows);
  };
  /** The more it carries, the less its rotors have to spare: it leans more slowly, and so do the steps that stand on that (plan). */ let { lag, slow, stiff } = p; const feel = () => { const k = Math.max(1, m.weight() / p.own); lag = p.lag * k; slow = p.slow * k; stiff = p.stiff / k; };
  const top = r.fence ? Math.min(v.limit, s.home[2] + v.fence[1]!) : Infinity, fenced = () => r.fence && m.knows();
  const m: ReturnType<typeof mind> = mind(v, r, s, where, table, STEP, Math.max(.5, v.long), {
    place: () => s, eye: () => [s.x, s.y, s.z + p.half], wide: p.round, left, lasts: (share) => s.rate > 0 ? (left() - share) / 100 * p.full / s.rate : Infinity, busy: () => m.state() === "ground" ? undefined : "in the air",
    no: (to: Does) => m.state() === "ground" ? to === "rise" ? undefined : "it is on the ground" : to === "rise" ? "it is in the air" : to === "land" && !r.rotors ? "it needs a runway" : to === "circle" && !onWing() ? "it is on its rotors" : undefined,
    bars: (id, to) => id !== "lift" ? undefined : m.state() === "ground" ? "it is on the ground" : to === "rotors" ? flat() ? "the lift battery is empty" : undefined : s.z - high() < v.back - .5 ? `rise to ${v.back.toFixed(0)} m first` : undefined,
  });
  /** The way it needs from its wing to a stand, m, from so many m/s over the ground. */ const stops = (g: number) => g * g / (2 * v.slowDown) + 2 * g;
  const put = (id: string, to: string) => { s.set = { ...s.set, [id]: to }; };

  // ---- the way home, and how long that still works
  /** Speed over the ground on a straight way there, at most: what is left of its air speed after the wind, which it also has to lean into. */
  const makes = (dx: number, dy: number, air: number) => { const d = Math.hypot(dx, dy) || 1, along = s.wind * dx / d, across = s.wind * dy / d; return Math.abs(across) >= air ? 0 : along + Math.sqrt(air * air - across * across); };
  const way = () => { if (r.when.link !== "own-track") return Math.hypot(s.home[0] - s.x, s.home[1] - s.y); let d = 0, at: Point = [s.x, s.y, s.z]; for (let i = s.track.length - 1; i >= 0; i--) { const to = s.track[i]!; d += Math.hypot(to[0] - at[0], to[1] - at[1], to[2] - at[2]); at = to; } return d; };
  /** What the way home takes, J or kg of fuel, with this load; without end where it cannot make it against the wind. */
  function homeward(load?: string) {
    const dx = s.home[0] - s.x, dy = s.home[1] - s.y, d = way(), kg = mass(load), dense = thin(s.z), above = Math.max(s.z, s.home[2] + (r.back ? v.back : 0)) - s.home[2];
    if (wing) { const air = v.cruise / Math.sqrt(dense), g = makes(dx, dy, air); return g < 1 ? Infinity : d / g * p.burns * p.shaft(p.drag(.5 * v.air * v.cruise ** 2, kg * G), air); }
    const g = Math.min(v.cruise, makes(dx, dy, .95 * topNow(load))), area = dragged(load); if (g < .5) return Infinity; const through = Math.hypot(d ? g * dx / Math.hypot(dx, dy) - s.wind : s.wind, d ? g * dy / Math.hypot(dx, dy) : 0) || 0, hover = law!.level(kg, Math.abs(s.wind), area, dense);
    const up = Math.max(0, s.home[2] + above - s.z); return d / g * law!.level(kg, through, area, dense) + up / v.climb * law!.power(kg * G, v.climb, Math.abs(s.wind), dense, kg * G) + (Math.max(0, above - v.from) / v.sink + v.from / v.gently) * hover;
  }
  /** Seconds it can stay as it is here and still come home with what is nearly nothing; nought when it no longer can. */
  function stays(load?: string) {
    const dense = thin(s.z), kg = mass(load), now = wing ? p.burns * p.shaft(p.drag(.5 * v.air * v.cruise ** 2, kg * G), v.cruise / Math.sqrt(dense)) : law!.level(kg, Math.abs(s.wind), dragged(load), dense);
    return Math.max(0, (left() - v.critical) / 100 * p.full - homeward(load)) / now;
  }

  // ---- what is asked of it, on its rotors
  interface Wish { /** Speeds over the ground and up, m/s; or a lean, rad, where it does not know where it is. */ x: number; y: number; up: number; turn: number; lean?: readonly [number, number]; /** A side of the fence is near in this direction: braking there comes first. */ first?: readonly [boolean, boolean] }
  /** Towards a point, so that it can stop there. */ const toward = (x: number, y: number, pace: number) => { const dx = x - s.x, dy = y - s.y, d = Math.hypot(dx, dy) || 1e-9, u = Math.min(pace, d * stiff, Math.sqrt(2 * v.slowDown * d)); return [dx / d * u, dy / d * u] as const; };
  /** Up or down to a height. */ const climbs = (to: number) => clamp((to - s.z) * stiff, -sink, climb), holds = () => { if (s.level === null && Math.abs(s.vz) < .3) s.level = s.z; return s.level === null ? 0 : climbs(s.level); };
  const place = () => { if (!s.goal && Math.hypot(s.vx, s.vy) < .3) s.goal = [s.x, s.y, s.z]; return s.goal ? toward(s.goal[0], s.goal[1], cruise()) : [0, 0] as const; };
  function wishes(at: Does): Wish {
    const gear = s.set.slow === "on" ? v.gear : 1, f = m.hand("ahead"), l = m.hand("aside"), u = m.hand("up"), long = Math.max(1, Math.hypot(f, l)), cy = Math.cos(s.yaw), sy = Math.sin(s.yaw), turn = m.hand("turn") * v.turns * TURN / 60 * gear, /* shifted aside while it lands, never so fast that it would fall over */ full = (at === "land" ? v.touch / 2 : wing ? v.pace : Math.min(v.full, topNow())) * gear / long;
    if (u || at === "land") s.level = null; const down = -Math.min(sink, v.gently + Math.max(0, s.z - high() - v.from)); let up = at === "land" ? down : u > 0 ? u * climb * gear : u < 0 ? (r.hands === "lean" ? -sink : down) * -u * gear : holds();
    if (at === "rise") { s.level = high() + (wing ? v.back : v.rise); up = climbs(s.level); if (s.z > s.level - .5) m.turn("hold"); }
    /* too high for its rotors: down on its wing first */ if (at === "land" && wing && needs() > has() && s.z - high() > v.change + 10) put("lift", "wing");
    if (r.hands === "lean" || !m.knows()) return { x: 0, y: 0, up, turn, lean: [f / long * v.lean, -l / long * v.lean] };
    const by = Math.abs(f) + Math.abs(l) > .02, hold = () => { const [x, y] = place(); return { x, y, up, turn }; };
    if (at === "home") {
      const dx = s.home[0] - s.x, dy = s.home[1] - s.y, d = Math.hypot(dx, dy), low = s.home[2] + v.back - 1; if (d > 1.5 && s.z < low) { s.level = null; return { ...hold(), up: climb, turn: 0 }; }
      if (wing && (d > 1.2 * stops(v.cruise / Math.sqrt(thin(s.z)) + Math.abs(s.wind) * (1 + v.gust)) || needs() > has() && s.z - high() > v.change + 10)) { put("lift", "wing"); s.goal = null; } if (d < 1 && Math.hypot(s.vx, s.vy) < .5) { m.turn("land", s.by); s.goal = [s.home[0], s.home[1], s.z]; } const [x, y] = toward(s.home[0], s.home[1], cruise()); return { x, y, up: holds(), turn: 0 };
    }
    if (at === "own-track") { const to = m.back(); if (!to) { if (!m.lost()) m.turn("hold"); s.goal ??= [s.x, s.y, s.z]; return hold(); } s.level = null; s.goal = null; const [x, y] = toward(to[0], to[1], v.cruise); return { x, y, up: climbs(to[2]), turn }; }
    if (at === "point" && s.goal) { s.level = s.goal[2]; const [x, y] = toward(s.goal[0], s.goal[1], Math.min(s.pace, topNow())); return { x, y, up: climbs(s.goal[2]), turn: 0 }; }
    if (!by || at === "rise") return hold(); s.goal = null; return { x: (f * cy - l * sy) * full, y: (f * sy + l * cy) * full, up, turn };
  }
  /** Never faster towards a limit than it can still stop before it: the wind that blows there is taken out of the braking first, and both ways may have to brake at once. */
  function kept(w: Wish, kg: number, dense: number) {
    w.up = Math.min(w.up, Math.max(-sink, (top - s.z - .5) * stiff)); if (w.lean) return w;
    /* and never faster through the air than its top speed */ if (!wing) { const g = Math.hypot(w.x, w.y), most = Math.max(0, makes(w.x, w.y, topNow())); if (g > most) { w.x *= most / g; w.y *= most / g; } } if (!fenced()) return w;
    const brakes = (blow: number) => Math.max(.3, .8 * (G * Math.tan(v.lean) - .5 * v.air * dense * p.area * Math.max(0, blow) ** 2 * (1 + v.gust) ** 2 / kg - v.rub * G * Math.max(0, blow) * (1 + v.gust)) / Math.SQRT2), side = (x: number, u: number, blow: number) => { const d = v.fence[0]! - p.round - x - Math.max(0, u) * slow - 1; return d > 0 ? Math.sqrt(2 * brakes(blow) * d) : d * stiff; };
    const x = s.x - s.home[0], y = s.y - s.home[1], west = side(-x, -s.vx, -s.wind), east = side(x, s.vx, s.wind), south = side(-y, -s.vy, 0), north = side(y, s.vy, 0);
    w.x = clamp(w.x, -west, east); w.y = clamp(w.y, -south, north); w.first = [s.vx > .8 * east || s.vx < -.8 * west, s.vy > .8 * north || s.vy < -.8 * south]; return w;
  }
  /** The way its rotors pull. */ const axis = (): Point => { const [cy, sy, cp, sp, cr, sr] = [Math.cos(s.yaw), Math.sin(s.yaw), Math.cos(s.pitch), Math.sin(s.pitch), Math.cos(s.roll), Math.sin(s.roll)]; return [sp * cr * cy + sr * sy, sp * cr * sy - sr * cy, cp * cr]; };
  /** The way its wing carries: square to the air that comes, leaning with the bank. */
  const carries = (ux: number, uy: number, U: number): Point => { const hor = Math.hypot(ux, uy), hx = hor > .1 ? ux / hor : Math.cos(s.yaw), hy = hor > .1 ? uy / hor : Math.sin(s.yaw), sin = U > 2 ? s.vz / U : 0, cos = U > 2 ? hor / U : 1, sr = Math.sin(s.roll), cr = Math.cos(s.roll); return [-hx * sin * cr + hy * sr, -hy * sin * cr - hx * sr, cos * cr]; };
  /** What the air does against it, N: to its body or wing; to its rotors, which drag in their own plane as hard as they pull; to a broad side on its rotors. And how fast the air comes along the way they pull. */
  function resist(T: number, [a, b, c]: Point, ux: number, uy: number, dense: number, U: number) {
    const q = .5 * v.air * dense, D = wing ? p.drag(q * U * U, s.lift) / Math.max(.1, U) : q * (p.area + dragged()) * U, k = T * v.rub, n = ux * a + uy * b + s.vz * c, cy = Math.cos(s.yaw), sy = Math.sin(s.yaw), l = uy * cy - ux * sy, S = wing && !onWing() ? q * v.side * Math.abs(l) * l : 0;
    return [D * ux + k * (ux - n * a) - S * sy, D * uy + k * (uy - n * b) + S * cy, D * s.vz + k * (s.vz - n * c), n] as const;
  }
  /** Leans and pulls so that it comes to what is asked. Its height goes first when it cannot do all: the lean stays. */
  function byRotors(at: Does, kg: number, dense: number, ux: number, uy: number, U: number) {
    const w = kept(wishes(at), kg, dense), cy = Math.cos(s.yaw), sy = Math.sin(s.yaw), ahead = Math.max(0, ux * cy + uy * sy), [rx, ry, rz, along] = resist(s.thrust, axis(), ux, uy, dense, U), [lx, ly, lz] = carries(ux, uy, U);
    /* hands off, what has a wing turns its nose into the air that comes: from the side it would be carried off */ if (wing && (at !== "hand" || !m.moved()) && !m.hand("turn") && Math.hypot(ux, uy) > 3) w.turn = clamp(wrap(Math.atan2(uy, ux) - s.yaw) * 2, -v.turns * TURN / 60, v.turns * TURN / 60);
    const all = kg * (G + Math.max(-2, (w.up - s.vz) / slow)) + rz, least = .3 * kg * G; s.lift = wing ? clamp(all - least, 0, p.own * G * (ahead * Math.sqrt(dense) / (v.help * v.stall)) ** 2) : 0; s.push = 0; const Fz = Math.max(least, all - s.lift * lz); let pitch: number, roll: number;
    if (w.lean) [pitch, roll] = w.lean; else {
      let Fx = kg * (w.x - s.vx) / slow + rx - s.lift * lx, Fy = kg * (w.y - s.vy) / slow + ry - s.lift * ly; const most = Fz * Math.tan(v.lean);
      /* what it wants ahead beyond its lean its propeller gives, as many real ones do: so it holds its place in wind */ if (wing && s.used < v.fuel) { const a = clamp(Fx * cy + Fy * sy - .8 * most, 0, Math.min(kg * v.runUp, (p.engine(dense) - v.standby / v.generator) * v.propeller / Math.max(1, U))); s.push = a; Fx -= a * cy; Fy -= a * sy; } const h = Math.hypot(Fx, Fy); if (h > most) { const [a, b] = w.first ?? [], rest = (F: number) => Math.sqrt(most ** 2 - F ** 2); if (a === b) { Fx *= most / h; Fy *= most / h; } else if (a) { Fx = clamp(Fx, -most, most); Fy = clamp(Fy, -rest(Fx), rest(Fx)); } else { Fy = clamp(Fy, -most, most); Fx = clamp(Fx, -rest(Fy), rest(Fy)); } }
      const f = Fx * cy + Fy * sy, l = Fy * cy - Fx * sy; pitch = Math.atan2(f, Fz); roll = -Math.asin(l / Math.hypot(f, l, Fz));
    }
    const k = STEP / (STEP + lag); s.pitch += (pitch - s.pitch) * k; s.roll += (roll - s.roll) * k; s.yaw = wrap(s.yaw + w.turn * STEP); s.thrust = clamp(Fz / (Math.cos(s.pitch) * Math.cos(s.roll)), 0, v.thrust * dense);
    /* its height by hand: the lever is push, and its middle just carries it when it is level. Running into its own air a rotor loses pull */ if (r.hands === "lean" && s.set.height !== "held" && (at === "hand" || at === "hold")) { const u = m.hand("up"), W = kg * G, most = v.thrust * dense; s.level = null; s.thrust = clamp((u > 0 ? W + u * (most - W) : W * (1 + u)) * (1 - v.rub * along), 0, most); }
    m.tell("wind", !w.lean && !wing && Math.abs(s.wind) > .95 * topNow(), "The wind is stronger than it can hold: it is carried off.", 2);
  }

  // ---- and on its wing: an air speed, a bank and a climb; what it makes over the ground comes out
  /** Bank that brings its way over the ground into this direction; `more`: what a circle asks for all the time, m/s2. */
  const course = (dx: number, dy: number, air: number, more = 0) => { const d = Math.hypot(dx, dy) || 1, across = -blows() * -dy / d, to = Math.atan2(dy, dx) + Math.asin(unit(across / Math.max(1, air))); return Math.atan((air * wrap(to - Math.atan2(s.vy, s.vx - blows())) / 3 + more) / G); };
  /** Round a point to the left, or there first. The circle is wide enough for the wind behind it. */
  const around = (c: Point, air: number, wide = v.circle) => { const R = Math.max(wide, (air + Math.abs(s.wind)) ** 2 / (G * Math.tan(v.usual * v.bank))), ex = s.x - c[0], ey = s.y - c[1], d = Math.hypot(ex, ey) || 1, a = Math.atan(2 * (d - R) / R), ca = Math.cos(a), sa = Math.sin(a); return course((-ey * ca - ex * sa) / d, (ex * ca - ey * sa) / d, air, (s.vx ** 2 + s.vy ** 2) / R * ca * ca); };
  /** The highest ground between here and home, looked for more closely the nearer to home. */ const over = () => { const dx = s.x - s.home[0], dy = s.y - s.home[1], d = Math.hypot(dx, dy); let top = high(); for (let a = 0; a < d; a += Math.max(5, a / 10)) top = Math.max(top, high(s.home[0] + dx * a / d, s.home[1] + dy * a / d)); return top; };
  /** Home, or down, where rotors can land it: the bank for it. First it climbs or sinks on a circle to the height from which they bring it down safely; then it flies straight in and changes over. */
  function homing(at: Does, air: number) {
    const dx = s.home[0] - s.x, dy = s.home[1] - s.y, d = Math.hypot(dx, dy), g = Math.hypot(s.vx, s.vy), fast = air + Math.abs(s.wind), turns = fast ** 2 / (G * Math.tan(v.usual * v.bank));
    if (s.level === null || s.steps % 50 === 0) s.level = (at === "home" ? over() : high()) + v.change; const low = s.z < s.level + 5, change = () => { put("lift", "rotors"); s.level = s.goal = null; return 0; };
    if (at === "land" && low) return change(); if (at === "land" || s.z < s.level - v.change / 4) { s.goal ??= [s.x - v.circle * Math.sin(s.yaw), s.y + v.circle * Math.cos(s.yaw), s.z]; return m.knows() ? around(s.goal, air) : Math.atan(air * air / (v.circle * G)); } s.goal = null;
    const aims = (s.vx * dx + s.vy * dy) / Math.max(1, g * d), near = stops(fast) + turns; if (low && aims > .9 && d < stops(g)) return change(); return d < near + 2 * turns && !(low && (aims > .3 || d > near)) ? around(s.home, air, near + 2 * turns) : course(dx, dy, air);
  }
  /** How near a turn to the left (1) or right (-1) that begins now would bring it to the fence, m, at the nearest of the four sides. Its way outwards until it flies inwards, wind included, and first the way it needs to roll. */
  function room(to: number, air: number, steep: number) {
    const w = G * Math.tan(steep) / Math.max(1, air), heads = Math.atan2(s.vy, s.vx - blows()), blow = s.wind * (1 + v.gust); let least = Infinity;
    for (let i = 0; i < 4; i++) { const n = i * TURN / 4, c = Math.cos(n), q = Math.sin(n), d = v.fence[0]! - (s.x - s.home[0]) * c - (s.y - s.home[1]) * q, out = Math.max(0, blow * c), a = to * wrap(heads - n), end = Math.acos(unit(-out / Math.max(1, air))), late = Math.abs(to * steep + s.roll) / (v.rolls * TURN / 60); least = Math.min(least, d - Math.max(0, air * Math.cos(a) + out) * late - (a < end ? Math.max(0, air / w * (Math.sin(end) - Math.sin(a)) + out * (end - a) / w) : 0)); }
    return least;
  }
  function byWing(at: Does, kg: number, dense: number, ux: number, uy: number, U: number) {
    const W = kg * G, thick = Math.sqrt(dense), stall = v.stall * Math.sqrt(W / (p.own * G)), shown = U * thick, slowest = v.slowest * stall / Math.sqrt(Math.cos(v.kept)), steep = Math.min(v.bank, Math.acos(unit((v.slowest * stall / Math.max(1, shown)) ** 2))), f = m.hand("ahead"), u = m.hand("up"), alone = at !== "hand";
    if (at === "circle" && !s.goal) s.goal = s.lock ?? [s.x, s.y, s.z]; if (at === "point" && s.goal) s.level = s.goal[2];
    let bank = at === "circle" || at === "point" ? m.knows() ? around(s.goal!, U) : Math.atan(U * U / (v.circle * G)) : r.rotors && (at === "home" || at === "land") ? homing(at, U) : (at === "home" || at === "glide") && m.knows() ? around(s.home, U) : alone ? 0 : m.hand("turn") * v.bank; if (alone) bank = clamp(bank, -v.usual * v.bank, v.usual * v.bank);
    if (fenced() && s.steps % 5 === 0) { const b = Math.max(.1, Math.min(v.usual * v.bank, steep)), [to, fro] = [room(1, U, b), room(-1, U, b)], near = p.round + U / 2; if (!s.avoids && Math.max(to, fro) < near && !inward()) s.avoids = to > fro ? 1 : -1; else if (s.avoids && inward()) s.avoids = 0; } else if (!fenced()) s.avoids = 0;
    if (s.avoids) bank = s.avoids * v.bank; m.tell("fence", !!s.avoids, "The fence is near: it turns away by itself."); bank = clamp(bank, -steep, steep); const now = -s.roll + clamp(bank + s.roll, -v.rolls * TURN / 60 * STEP, v.rolls * TURN / 60 * STEP); s.roll = -now;
    // it climbs with what the engine leaves; where that is too little even to stay up there, speed goes first, and height only at its slowest or without an engine
    const want = Math.max(slowest, v.slowest * stall / Math.sqrt(Math.cos(bank)), at === "point" ? Math.min(v.top, s.pace * thick) : alone ? v.cruise : f > 0 ? v.cruise + f * (v.top - v.cruise) : v.cruise + f * (v.cruise - slowest)) / thick, D = p.drag(.5 * v.air * dense * U * U, s.lift), gains = clamp((want - U) / 2, -v.slowDown, v.runUp);
    const most = at === "glide" || s.used >= v.fuel ? 0 : Math.min((p.engine(dense) - v.standby / v.generator) * v.propeller / Math.max(1, U), D + kg * v.runUp); if (u) s.level = null; else if (s.level === null && Math.abs(s.vz) < .5) s.level = s.z;
    let up = u > 0 ? u * v.climb : u < 0 ? u * v.sink : s.level === null ? 0 : (s.level - s.z) * .3; const spare = (most - D - (shown < slowest ? kg * Math.max(0, gains) : 0)) * U / W;
    up = Math.min(clamp(up, -v.sink, v.climb), (top - s.z - 1) * .3, spare < 0 && most > 0 ? spare * clamp((1.05 - shown / slowest) / .05, 0, 1) : spare);
    const sin = U > 2 ? unit(s.vz / U) : 0, cos = Math.sqrt(1 - sin * sin), F = s.push = clamp(D + kg * gains + W * sin, 0, most), ahead = Math.hypot(Math.max(0, ux * Math.cos(s.yaw) + uy * Math.sin(s.yaw)), s.vz) * thick, N = (kg * (G + clamp((up - s.vz) / 1.5, -3, 3)) - (F - D) * sin) / (Math.cos(now) * cos);
    s.lift = clamp(N, 0, p.own * G * (ahead / (v.stall * (r.rotors ? v.help : 1))) ** 2); s.thrust = r.rotors && !flat() ? clamp(N - s.lift, 0, v.thrust * dense) : 0;
    // it turns its nose into the air that comes; a lift number of 0.2 more or less is worth some two degrees of nose
    if (U > 3) s.yaw = wrap(s.yaw + clamp(wrap(Math.atan2(uy, ux) - s.yaw) * 2, -(r.rotors ? v.turns * TURN / 60 : 9), r.rotors ? v.turns * TURN / 60 : 9) * STEP); const steady = p.own * G / v.cruise ** 2, nose = -Math.asin(sin) - (s.lift / Math.max(1, shown * shown) - steady) / (.5 * v.air * v.area) / 5; s.pitch += (clamp(nose, -.35, .35) - s.pitch) * STEP / (STEP + lag);
  }
  /** Whether it flies away from every side of the fence that is near. */
  const inward = () => [[1, 0], [-1, 0], [0, 1], [0, -1]].every(([a, b]) => s.vx * a! + s.vy * b! <= 0 || v.fence[0]! - (s.x - s.home[0]) * a! - (s.y - s.home[1]) * b! > 4 * (s.vx ** 2 + s.vy ** 2) / (G * Math.tan(v.usual * v.bank)));

  // ---- what it meets
  const tallest = () => m.solids().reduce((a, b) => Math.max(a, b.hi), -Infinity); let roof = tallest();
  /** The box it is deepest in, with the way out and how far; its own outline is a flattened ball. */
  function meets() {
    const zc = s.z + p.half; let worst: { n: Point; deep: number; is: string; broad: boolean } | undefined; if (s.z > roof) return undefined;
    for (const b of m.solids()) {
      const dx = s.x - b.x, dy = s.y - b.y; if (zc - p.half > b.hi || zc + p.half < b.lo || dx * dx + dy * dy > (Math.hypot(b.a, b.b) + p.round) ** 2) continue;
      const c = Math.cos(b.yaw), q = Math.sin(b.yaw), a = [(dx * c + dy * q) / p.round, (dy * c - dx * q) / p.round, (zc - (b.lo + b.hi) / 2) / p.half], half = [b.a / p.round, b.b / p.round, (b.hi - b.lo) / 2 / p.half], o = a.map((x, i) => x - clamp(x, -half[i]!, half[i]!)), d = Math.hypot(o[0]!, o[1]!, o[2]!); if (d >= 1) continue;
      const e = d > 1e-6 ? [o[0]! / d / p.round, o[1]! / d / p.round, o[2]! / d / p.half] : [0, 0, 1 / p.half], g = Math.hypot(e[0]!, e[1]!, e[2]!), deep = (1 - d) / g; if (!worst || deep > worst.deep) worst = { n: [(e[0]! * c - e[1]! * q) / g, (e[0]! * q + e[1]! * c) / g, e[2]! / g], deep, is: b.is, broad: b.a > p.round / 2 && b.b > p.round / 2 };
    }
    return worst;
  }
  function still(z: number) { s.vx = s.vy = s.vz = 0; s.z = z; s.thrust = s.push = s.lift = 0; s.level = null; s.avoids = 0; m.tell("wind", false, ""); m.tell("fence", false, ""); }
  /** It stands on what is broad enough if it comes down slowly. Anything else breaks its blades at the first touch, unless it is made to bump into walls: then it is pushed back, up to the speed it stands. */
  function contact(at: Does) {
    const t = meets(); if (t) {
      const [nx, ny, nz] = t.n, into = -(s.vx * nx + s.vy * ny + s.vz * nz); if (!s.touching) { s.touching = true; s.hits++; }
      const top = nz > .7 && t.broad && !onWing() && into <= v.touch; if (at !== "fall" && !top && into > (r.bumps ? v.bumps : 0)) { m.happened(`It ran into the ${t.is} at ${into.toFixed(1)} m/s${r.bumps || onWing() ? "" : ": its blades broke"}.`, 2); m.turn("fall"); } else if (top && at !== "fall" && into >= 0 && (at === "land" || m.hand("up") < 0)) { still(s.z + t.deep); s.pitch = s.roll = 0; m.turn("ground"); m.happened(`It stands on the ${t.is}.`); return; }
      if (into > 0) { s.vx += 1.3 * into * nx; s.vy += 1.3 * into * ny; s.vz += 1.3 * into * nz; } s.x += nx * t.deep; s.y += ny * t.deep; s.z += nz * t.deep;
    } else s.touching = false; m.tell("touch", !!t && m.state() !== "fall", `It touches the ${t?.is}. Back off a little.`, 2);
    const z = high(); if (s.z >= z) return; const e = p.round, sx = (high(s.x + e) - high(s.x - e)) / (2 * e), sy = (high(s.x, s.y + e) - high(s.x, s.y - e)) / (2 * e), fast = Math.hypot(s.vx, s.vy, s.vz), lost = at === "fall" ? "It has fallen to the ground." : onWing() ? "It came down away from a runway." : fast > v.touch ? Math.hypot(s.vx, s.vy) > v.touch && r.when.position !== "none" && !m.knows() ? `It was still drifting at ${Math.hypot(s.vx, s.vy).toFixed(1)} m/s when it touched the ground, and fell over. It could not feel that it drifted: its eyes downwards are lost too.` : `It hit the ground at ${fast.toFixed(1)} m/s.` : Math.atan(Math.hypot(sx, sy)) > v.stands ? "It tipped over: the ground is too steep to stand on." : "";
    still(z); s.pitch = -Math.atan(sx * Math.cos(s.yaw) + sy * Math.sin(s.yaw)); s.roll = Math.atan(sy * Math.cos(s.yaw) - sx * Math.sin(s.yaw)); m.turn(lost ? "down" : "ground"); m.happened(lost || "It stands on the ground.", lost ? 2 : undefined);
  }

  // ---- a step
  function fly(at: Does) {
    const kg = mass(), dense = thin(s.z), wx = blows(), ux = s.vx - wx, uy = s.vy, U = Math.hypot(ux, uy, s.vz); if (at === "fall") s.thrust = s.push = s.lift = 0; else if (onWing()) byWing(at, kg, dense, ux, uy, U); else byRotors(at, kg, dense, ux, uy, U);
    const cy = Math.cos(s.yaw), sy = Math.sin(s.yaw), T = s.thrust, sin = U > 2 ? s.vz / U : 0, cos = Math.sqrt(1 - sin * sin);
    /* on its wing the rotors help the way that carries */ const wings = carries(ux, uy, U), pulls = onWing() ? wings : axis(), [rx, ry, rz, along] = resist(T, pulls, ux, uy, dense, U);
    const ax = (T * pulls[0] + s.lift * wings[0] + s.push * cy * cos - rx) / kg, ay = (T * pulls[1] + s.lift * wings[1] + s.push * sy * cos - ry) / kg, az = (T * pulls[2] + s.lift * wings[2] + s.push * sin - rz) / kg - G;
    const across = Math.max(0, U * U - along * along), takes = law ? law.power(T, T ? along - v.rub * across + .5 * v.air * dense * p.rest * U ** 3 / T : 0, Math.sqrt(across), dense, kg * G) : 0, rate = wing ? at === "fall" || at === "glide" ? 0 : p.burns * p.shaft(s.push, U) : takes;
    if (wing) s.spent = Math.min(v.store ?? 0, s.spent + takes * STEP); s.used = Math.min(p.full, s.used + rate * STEP); s.rate += (rate - s.rate) * (s.rate ? STEP / 5 : 1);
    s.vx += ax * STEP; s.vy += ay * STEP; s.vz += az * STEP; s.x += s.vx * STEP; s.y += s.vy * STEP; s.z += s.vz * STEP; contact(at);
    // an empty battery ends the flight whatever its sheet says of it; an empty tank ends it on the rotors, or gliding
    const after = m.state(); if (after === "ground" || after === "down" || after === "fall") return;
    if (wing ? !onWing() && flat() : left() <= 0) { m.happened(`The ${wing ? "lift battery" : r.store.toLowerCase()} is empty.`, 2); m.turn("fall"); } else if (wing && left() <= 0 && onWing() && after !== "glide") { m.happened("The tank is empty: the engine stops.", 2); m.turn(r.rotors && !flat() ? "land" : "glide"); }
    if (wing && r.rotors) m.tell("high", !onWing() && needs() > has(), "Its rotors cannot bring it down from here: go on the wing, and come down on that first.", 2); if (wing && r.rotors) m.tell("lift", !onWing() && liftLeft() < v.liftLow, "The lift battery is low: land now, or go on the wing.", 2);
    if (s.steps % 50 === 0) m.tell("late", m.knows() && after !== "land" && after !== "glide" && stays() <= 0 && Math.hypot(s.home[0] - s.x, s.home[1] - s.y) > 5, "What is left no longer brings it home.", 2);
  }
  function tick() {
    s.wind += clamp(Number(s.set.wind) - s.wind, -v.builds * STEP, v.builds * STEP); feel(); breath = comes(); m.decide(); const at = m.state();
    const most = onWing() ? r.windWing && v.windyWing : r.wind && v.windy; m.tell("gale", !!most && at !== "down" && s.wind * (1 + v.gust) > most, `More wind than it may fly in, gusts and all: ${most} m/s.`);
    if (at === "ground" && m.hand("up") > .1 && left() > v.critical) m.turn("hand"); if (at !== "ground" && at !== "down") fly(at); else s.rate = 0; m.look(); s.steps++;
  }
  breath = comes(); const run: Run = {
    get time() { return m.now(); }, get settings() { return s.set; }, notes: () => s.notes, cannot: m.cannot, steer: m.steer, set(change) { m.set(change); roof = tallest(); },
    go(seconds) { s.due += seconds; for (; s.due >= STEP - 1e-9; s.due -= STEP) tick(); if (!Number.isFinite(s.x + s.y + s.z + s.vx + s.vy + s.vz + s.yaw + s.pitch + s.roll + s.used + s.rate)) throw new Error("the simulation lost its numbers"); },
    place: (): Place => ({ x: s.x + s.vx * s.due, y: s.y + s.vy * s.due, z: s.z + s.vz * s.due, yaw: s.yaw, pitch: s.pitch, roll: s.roll }), world: () => world(m.things()),
    read(): Read {
      const known = m.knows(), U = Math.hypot(s.vx - (onWing() ? blows() : 0), s.vy, onWing() ? s.vz : 0), all = (x: number, end: number) => known ? x : [0, end] as const, LATE = wing ? 3600 : 60, END = wing ? 30 : 60;
      return {
        height: s.z - high(), speed: onWing() ? U * Math.sqrt(thin(s.z)) : all(U, 100), battery: left(), "turn-back": all(Math.min(END, stays() / LATE), END), "distance-home": all(way(), wing ? 5e4 : 5e3), load: m.kg(),
        "turn-back-without": all(Math.min(END, stays(r.loads.length ? "none" : undefined) / LATE), END), "above-home": s.z - s.home[2], climb: s.vz, lean: Math.acos(unit(Math.cos(s.pitch) * Math.cos(s.roll))) * DEG, wind: blows(), power: (wing ? (s.push ? p.shaft(s.push, U) : 0) : s.rate) / 1000, "over-ground": all(Math.hypot(s.vx, s.vy), 100), mass: mass(),
        rotor: law ? 60 * Math.sqrt(s.thrust / (v.count * v.pullNumber * v.air * thin(s.z) * v.disc ** 4)) : 0, ...(wing ? { propeller: s.push > 0 ? v.spins * Math.cbrt(p.shaft(s.push, U) / v.engine) : 0 } : {}), ...(wing && r.rotors ? { hover: has() } : {}), touches: s.hits, ...m.read(),
      };
    },
  };
  return { run, state: s, v, plan: p, /** Goes to a point and holds there, or circles round it on its wing: one will at a time, the latest counts. */ to(x: number, y: number, z: number, speed: number) { if (m.state() === "down" || !m.knows()) return; m.turn("point"); s.goal = [x, y, z]; s.pace = speed; }, meets };
}

/** An aircraft from its values and a start, as it stands or flies there at first; `more`: what is otherwise then (for tests and the table). */
export function open(r: Flyer, values: Values, start: string, where: Where = PLACE, more: Partial<State> = {}) {
  const v = given(r, values), sim = table(r), q = r.starts.find((x) => x.id === start) ?? r.starts[0]!, base = plan(v, r), home: Point = more.home ?? [PAD.x, PAD.y, where.high(PAD.x, PAD.y)], x = home[0] + q.at[0], y = home[1] + q.at[1], yaw = q.yaw ?? 0, z = more.z ?? where.high(x, y) + q.at[2], flies = base.wing && !q.stands;
  const speed = flies ? v.cruise / Math.sqrt(thin(z)) : 0, full = base.full, own = { flying: q.stands ? "ground" : "hold", wind: "0", ...(r.hands === "place" ? { slow: "off" } : {}), ...(r.hands === "lean" ? { height: "hand" } : {}), ...(base.wing && r.rotors ? { lift: flies ? "wing" : "rotors" } : {}), ...(q.load ? { load: q.load } : {}) };
  const s: State = { ...self(r, own, home, q.text), x, y, z, vx: speed * Math.cos(yaw), vy: speed * Math.sin(yaw), vz: 0, yaw, pitch: 0, roll: 0, wind: 0, level: q.stands ? null : z, thrust: 0, push: 0, lift: flies ? base.own * G : 0, used: full * (1 - (q.left ?? 100) / 100), spent: 0, rate: 0, avoids: 0, hits: 0, touching: false, track: (q.came ?? []).map(([a, b, c]) => [home[0] + a, home[1] + b, where.high(home[0] + a, home[1] + b) + c]), ...more };
  return aircraft(r, v, s, where, sim);
}

// ---- what a person sees of it
const sees = (id: string, label: string, unit: string, from: number, to: number, digits: number, more: Partial<Reading> = {}): Reading => ({ id, label, unit, from, to, digits, ...more });
function table(r: Flyer): { settings: readonly Setting[]; controls: readonly Control[]; readings: readonly Reading[] } {
  const wing = r.hands === "wing", both = wing && !!r.rotors, aside = [["KeyD", "axis2"], ["KeyA", "-axis2"]] as const, lean = r.hands === "lean";
  const states: Does[] = ["hand", "hold", ...(wing ? ["circle"] as const : []), ...(r.when.link === "own-track" ? ["own-track"] as const : r.when.position === "none" ? [] : ["home"] as const), ...(r.rotors ? ["rise", "land"] as const : []), ...(r.when.position === "none" ? [] : ["point"] as const), ...(wing ? ["glide"] as const : []), ...(r.rotors ? ["fall", "ground"] as const : []), "down"];
  const controls: Control[] = [
    { signal: "ahead", label: wing ? "Speed" : lean ? "Lean, back and ahead" : "Back and ahead", ends: wing ? ["Slower", "Faster"] : ["Back", "Ahead"], from: -1, by: [["KeyS", "ArrowDown", "axis3"], ["KeyW", "ArrowUp", "-axis3"]] }, ...(wing ? [] : [{ signal: "aside", label: lean ? "Lean, right and left" : "Aside, right and left", ends: ["Right", "Left"], from: -1, by: aside } as const]),
    { signal: "turn", label: wing ? "Bank, right and left" : "Turn, right and left", ends: ["Right", "Left"], from: -1, by: [["KeyE", "ArrowRight", "axis0"], ["KeyQ", "ArrowLeft", "-axis0"]] }, { signal: "up", label: lean ? "Less and more push" : "Down and up", ends: lean ? ["Less", "More"] : ["Down", "Up"], from: -1, by: [["KeyF", "Digit6", "axis1"], ["KeyR", "Digit5", "-axis1"]] }, ...cameraLevers(r, wing ? aside : undefined),
  ];
  const settings: Setting[] = [
    ...switches(r, "Who flies", states, { hold: wing ? "Flies straight on" : lean ? "Levels out and coasts" : "Holds its place", home: "Flies home" }), ...(both ? [{ id: "lift", label: "Carried by", options: [{ id: "wing", label: "Its wing", short: "Wing", by: ["KeyI", "button10"] }, { id: "rotors", label: "Its rotors", short: "Rotors", by: ["KeyI", "button10"] }] }] : []),
    ...(r.hands === "place" ? [{ id: "slow", label: "Slow gear, a tenth", short: "Slow", options: [{ id: "off", label: "Off", by: ["KeyU", "button10"] }, { id: "on", label: "On", by: ["KeyU", "button10"] }] }] : []),
    ...(lean ? [{ id: "height", label: "Its height", short: "Height", options: [{ id: "hand", label: "By hand", short: "Hand", by: ["KeyU", "button10"] }, { id: "held", label: "Held", short: "Held", by: ["KeyU", "button10"] }] }] : []), { id: "wind", label: "Wind from the west, with gusts", short: "Wind", options: [["0", "None"], ["5", "5 m/s"], ["10", "10 m/s"], ["15", "15 m/s"]].map(([id, label]) => ({ id: id!, label: label! })) },
  ];
  const far = wing ? 5e4 : 5e3, late = wing ? { unit: "h", to: 10, end: 30, digits: 1 } : { unit: "min", to: 30, end: 60, digits: 0 }, /* never known without a receiver */ blind = r.when.position === "none" ? { unseen: true } as const : {}, readings = [
    sees("height", "Height above the ground", "m", 0, wing ? 2000 : 50, wing ? 0 : 1, { short: "Height" }), sees("speed", wing ? "Speed through the air, as its instrument shows it" : "Speed over the ground", "m/s", 0, wing ? 70 : lean ? 40 : 25, 1, { short: "Speed", ...blind }), sees("battery", r.store, "%", 0, 100, 0, { short: r.store, marks: [{ need: "critical", label: "nearly empty", low: true }, { need: "low", label: "low", low: true }] }),
    sees("turn-back", "Latest moment to turn back, from now", late.unit, 0, late.to, late.digits, { short: "Latest turn", end: late.end, ...blind }), sees("distance-home", r.when.link === "own-track" ? "Home, the way it came" : "Distance home", "m", 0, wing ? 1e4 : 500, 0, { short: "Home", end: far, ...blind }), ...(r.loads.length ? [sees("load", "Load", "kg", 0, 30, 1, { short: "Load" })] : []), ...(both ? [sees("hover", "Left for its rotors", "s", 0, 200, 0, { short: "Hover" })] : []), ...readingsOf(r),
    ...([["turn-back-without", "Latest moment to turn back, without its load", late.unit, 0, late.end], ["above-home", "Height above home", "m", -50, 8000], ["climb", "Climbs", "m/s", -10, 25], ["lean", "Leans", "deg", 0, 60], ["wind", "Wind now", "m/s", 0, 20], ["power", "Power", "kW", 0, 120], ["over-ground", "Speed over the ground", "m/s", 0, 80], ["mass", "Weight now", "kg", 0, 1500], ["rotor", "Rotors turn", "rpm", 0, 2e4], ...(wing ? [["propeller", "Propeller turns", "rpm", 0, 8000]] : []), ["touches", "Touched something", "count", 0, 20]] as [string, string, string, number, number][]).map(([id, label, u, from, to]) => sees(id, label, u, from, to, 1, { unseen: true })), ...controls.map((c) => sees(c.signal, c.label, "1", c.from, 1, 2, { unseen: true })),
  ];
  return { settings, controls, readings };
}
/** The simulation of one aircraft. */
export const flight = (r: Flyer): Simulation => ({
  label: r.label, about: r.about, note: "For understanding and first practice. Nobody learns to fly a real one from it alone.", misses: r.misses, needs: needsFor(r), ...table(r), starts: r.starts.map(({ id, label }) => ({ id, label })), speeds: r.hands === "wing" ? [1, 10] : [1],
  turns: [...(r.rotors ? [{ by: "rotor", parts: [r.rotors] }] : []), ...(r.propeller ? [{ by: "propeller", parts: [r.propeller.part] }] : [])], begin: (values, start) => open(r, values, start).run,
});
