// One unmanned ground vehicle: what its two sides, its weight and the ground make of its levers, or of what it does by itself. It reads no clock, no file and no default: all it
// knows arrives as values, and all that decides how it goes on stands in one plain record (Drive). SI units and radians; x east, y north, z up. Its own axes: ahead, left, up, from
// the ground under its middle. Who drives it and why, camera, loads and notes are the mind's (../unmanned.ts). No vehicle is named here: a row (rows.ts) says what it has.
import { refused, type Control, type Need, type Place, type Reading, type Run, type Setting, type Settings, type Simulation, type Values } from "../../shared/simulation.ts";
import { PLACE, world, type Where } from "../practice-place.ts";
import { cameraLevers, LIST, mind, need, needsOf, OWN, readingsOf, self, switches, type Common, type Point, type Row, type Self, type State } from "../unmanned.ts";
import { overlap, type Box } from "../wheel-loading/yard.ts";

/** What is said of a vehicle beside its numbers. */
export interface Vehicle extends Row {
  label: string; about: string; /** The joints of the leading wheel of each side. */ sides: { left: string; right: string };
  /** How far from its middle it stands on average, as a share of its wheelbase: three axles a third, a belt a quarter. */ arm: number;
  /** The fact of this simulation that says how far ahead of its middle its camera stands. */ eye: string;
  /** The fact that says how fast it goes by itself; and how much it may carry on rough ground, where that is less. */ alone: string; rough?: string;
  /** The joint of the mast's first tube, and how many tubes slide out, each as far as the first; the joint of its flippers. */ mast?: { joint: string; tubes: number }; flippers?: string;
}
const needs = (r: Vehicle): Record<string, Need> => ({
  ...needsOf(r), length: need("length", "m", .2, 20), width: need("width", "m", .1, 5), tall: need("height", "m", .1, 6), track: need("track", "m", .1, 5), base: need("wheelbase", "m", .1, 12), radius: need("wheel-radius", "m", .02, 2), clear: need("ground-clearance", "m", 0, 2),
  heights: need("mass-height", "m", .05, 4, LIST), payload: need("payload", "kg", 1, 5e4), ...(r.rough ? { rough: need(r.rough, "kg", 1, 5e4) } : {}), motor: need("motor-power", "W", 50, 1e6), gear: need("running-gear", "1", 0, .5), standby: need("standby-power", "W", 0, 1e5), gives: need("drive-efficiency", "1", .1, 1), energy: need("battery-energy", "J", 1e4, 1e10),
  top: need("top-speed", "m/s", .1, 40), stops: need("stopping-distance", "m", .05, 100), alone: need(r.alone, "m/s", .1, 40), steep: need("slope", "rad", .05, 1.2), across: need("side-slope", "rad", .02, 1), step: need("step", "m", .01, 1), eyeAhead: need(r.eye, "m", -5, 5, OWN), eyeHigh: need("camera-height", "m", .05, 10, r.mast ? LIST : {}),
  ...(r.mast ? { mastSpeed: need("mast-speed", "m/s", .05, 10), mastTime: need("mast-time", "s", .5, 300), mastSteep: need("slope-mast-up", "rad", .01, 1) } : {}), ...(r.flippers ? { flips: need("flipper-range", "rad", -3.2, 3.2, LIST), flat: need("step-without-flippers", "m", .01, 1, OWN), flipRate: need("flipper-rate", "rpm", .1, 60, OWN), flipClimb: need("flipper-climb", "rad", 0, 1.6, OWN) } : {}),
  resists: need("ground-resistance", "1", 0, 1, { ...LIST, ...OWN }), grips: need("ground-grip", "1", .02, 1.5, { ...LIST, ...OWN }), start: need("start-up", "m/s2", .1, 8, OWN), turns: need("turn-rate", "rpm", .1, 60, OWN), turnDelay: need("turn-delay", "s", 0, 3, OWN), seems: need("scrubbing-track", "1", 1, 3, OWN), slides: need("sliding-angle", "rad", .01, 1, OWN), follows: need("body-delay", "s", 0, 2, OWN),
  fence: need("fence", "m", 5, 1e7, OWN), gap: need("fence-gap", "m", 0, 100, OWN), unsure: need("lost-speed", "m/s", .1, 40, OWN), slowly: need("slow-gear", "1", .01, 1, OWN),
});
/** The same values, each number a number and each list a list. */
export interface V extends Common {
  length: number; width: number; tall: number; track: number; base: number; radius: number; clear: number; heights: readonly number[]; payload: number; rough?: number; motor: number; gear: number; standby: number; gives: number; energy: number;
  top: number; stops: number; alone: number; steep: number; across: number; step: number; eyeAhead: number; eyeHigh: number | readonly number[]; mastSpeed?: number; mastTime?: number; mastSteep?: number; flips?: readonly number[]; flat?: number; flipRate?: number; flipClimb?: number;
  resists: readonly number[]; grips: readonly number[]; start: number; turns: number; turnDelay: number; seems: number; slides: number; follows: number; fence: number; gap: number; unsure: number; slowly: number;
}
/** Seconds a step takes; metres between two points of its own track; kinds of ground, in the order of their facts, the last two rough. */
export const STEP = 1 / 50, PACE = 2, KINDS = ["road", "gravel", "field", "mud"] as const;
const G = 9.81, RPM = Math.PI / 30, DEG = 180 / Math.PI, /** The longest wait, minutes, and the longest way, km, that are told. */ LONG = 600, FAR = 60, STATES: readonly State[] = ["hand", "hold", "own-track", "point", "stop", "down"];
const clamp = (x: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, x)), towards = (x: number, to: number, by: number) => x + clamp(to - x, -by, by), wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/** Switches and levers: those of every unmanned machine, and its own. */
const tables = (r: Vehicle) => ({
  settings: [...switches(r, "Who drives", STATES, { hold: "Stands, braked", down: "Tipped over" }),
    { id: "slow", label: "Slow gear, a tenth", short: "Slow", options: [{ id: "off", label: "Off", lever: "own 6", by: ["button10"] }, { id: "on", label: "On", lever: "own 6", by: ["button10"] }] },
    ...(r.mast ? [{ id: "mast", label: "Mast", options: [{ id: "down", label: "Down", lever: "own 1" }, { id: "up", label: "Up", lever: "own 1" }] }] : []),
    ...(r.flippers ? [{ id: "flippers", label: "Flippers", options: [...[["back", "Back"], ["level", "Level"], ["climb", "Climb"], ["down", "Down"]].map(([id, label]) => ({ id: id!, label: label!, lever: "own 2" })), { id: "lever", label: "By their lever" }] }] : []),
    { id: "ground", label: "The ground is", short: "Ground", options: [{ id: "road", label: "Road" }, { id: "gravel", label: "Firm gravel" }, { id: "field", label: "Field" }, { id: "mud", label: "Mud or sand" }] },
  ] as Setting[],
  controls: [
    { signal: "ahead", label: "Back and ahead", ends: ["Back", "Ahead"], from: -1, lever: "go", by: [[], []], simple: true, stick: "Drive" }, { signal: "turn", label: "Turn", ends: ["Right", "Left"], from: -1, lever: "turn", by: [[], []], simple: true, stick: "Drive" },
    ...(r.flippers ? [{ signal: "flipper", label: "Flippers, down and up", ends: ["Down", "Up and back"], from: -1, lever: "lift", by: [[], []], simple: true, stick: "Flippers" }] : []), ...cameraLevers(r),
  ] as Control[],
});

/** All that decides how it goes on. */
export interface Drive extends Self {
  x: number; y: number; z: number; yaw: number; /** Nose down is more; left side up is more. */ pitch: number; roll: number;
  /** How fast it goes ahead, along the slope it is on, m/s, and turns to the left, rad/s; how far each side's wheels are round, in turns. */ v: number; turn: number; left: number; right: number;
  /** Energy taken from the battery, J; what it takes now, W, evened out over some seconds. */ used: number; draws: number;
  /** The mast, m out; the flippers, 0 level ahead, half a turn laid back. */ mast: number; flip: number; /** How near it is to tipping: 1 tips it; and the side it fell to. */ tips: number; over: number;
}
/** Where a run can begin: the way there from the pad, the way it heads, and what is special. */
const STARTS: readonly { id: string; label: string; way: readonly (readonly [number, number])[]; yaw: number; loaded?: true; low?: true }[] = [
  { id: "pad", label: "On the pad", way: [[0, 0]], yaw: Math.PI }, { id: "loaded", label: "On the pad, with all it takes", way: [[0, 0]], yaw: Math.PI, loaded: true },
  { id: "bank", label: "Before the bank", way: [[0, 0], [0, -40], [24, -40]], yaw: 0 }, { id: "far", label: "Beyond the ditch, battery low", way: [[0, 0], [-34, 0], [-60, 30]], yaw: Math.PI * 3 / 4, low: true },
];
/** How it lies where it stands: as the ground under its four corners. */
function lies(v: V, where: Where, x: number, y: number, yaw: number) {
  const c = Math.cos(yaw), q = Math.sin(yaw), a = v.base / 2, b = v.track / 2, at = (i: number, j: number) => where.high(x + i * c - j * q, y + i * q + j * c), fl = at(a, b), fr = at(a, -b), rl = at(-a, b), rr = at(-a, -b);
  return { z: (fl + fr + rl + rr) / 4, pitch: Math.atan2((rl + rr - fl - fr) / 2, v.base), roll: Math.atan2((fl + rl - fr - rr) / 2, v.track) };
}
export function first(v: V, r: Vehicle, start: string, where: Where): Drive {
  const b = STARTS.find((s) => s.id === start) ?? STARTS[0]!, [x, y] = b.way.at(-1)!, [hx, hy] = b.way[0]!, point = (x: number, y: number): Point => [x, y, where.high(x, y)], most = r.loads.filter((l) => !l.heavy).at(-1);
  const track = b.way.slice(1).flatMap(([x, y], i) => { const [p, q] = b.way[i]!, n = Math.ceil(Math.hypot(x - p, y - q) / PACE); return Array.from({ length: n }, (_, k) => point(p + (x - p) * k / n, q + (y - q) * k / n)); });
  const set = { flying: "hold", slow: "off", ...(r.mast ? { mast: "down" } : {}), ...(r.flippers ? { flippers: "back" } : {}), ground: "gravel", ...(b.loaded && most ? { load: most.id } : {}) };
  return { ...self(r, set, point(hx, hy), `${b.label}. Its brakes let go as soon as a lever is moved.`), track, ...lies(v, where, x, y, b.yaw), x, y, yaw: b.yaw, v: 0, turn: 0, left: 0, right: 0, used: b.low ? (1 - v.low / 100) * v.energy : 0, draws: v.standby, mast: 0, flip: v.flips?.at(-1) ?? 0, tips: 0, over: 0 };
}
/** What is worked out once from the values: braking, m/s2; half the track as it seems in a turn; fastest turn, rad/s; what scrubbing on the spot takes of all grip; how far the mast goes out; a turn of a wheel, m. */
const plan = (v: V, r: Vehicle) => ({ brake: v.top ** 2 / (2 * v.stops), side: v.track / 2 * v.seems, turns: v.turns * RPM, scrub: 2 * r.arm * v.base / v.track, travel: typeof v.eyeHigh === "number" ? 0 : v.eyeHigh.at(-1)! - v.eyeHigh[0]!, round: 2 * Math.PI * v.radius });

/** The values, checked one by one and against each other. */
export function given(r: Vehicle, values: Values): V {
  const wrong = refused(needs(r), values), v = values as unknown as V;
  if (!wrong.length) {
    const p = plan(v, r); if (p.scrub >= 1) wrong.push("wheelbase and track: so long and narrow a vehicle cannot turn by its two sides"); if (r.mast && p.travel <= 0) wrong.push("camera-height: the mast goes no higher than it stands");
    if (v.heights[1]! < v.heights[0]!) wrong.push("mass-height has to rise"); if (v.resists.length !== KINDS.length || v.grips.length !== KINDS.length) wrong.push(`ground-resistance and ground-grip: one for each of ${KINDS.join(", ")}`); if (v.critical >= v.low) wrong.push("battery-critical lies above battery-low"); if (v.payload > v.gross - v.mass + 1e-6) wrong.push("payload is more than gross-mass allows");
  }
  if (wrong.length) throw new Error(`The simulation cannot run:\n  ${wrong.join("\n  ")}`); return v;
}

/** A vehicle in its place: it goes on from its record, and from nothing else. */
export function vehicle(v: V, r: Vehicle, s: Drive, where: Where, table: ReturnType<typeof tables>): Run & { to(x: number, y: number, z: number, speed: number): void } {
  const p = plan(v, r), place = (): Place => ({ x: s.x, y: s.y, z: s.z, yaw: s.yaw, pitch: s.pitch, roll: s.roll }), lean = () => Math.acos(clamp(Math.cos(s.pitch) * Math.cos(s.roll), -1, 1)), kind = () => KINDS.indexOf(s.set.ground as typeof KINDS[number]), left = () => Math.max(0, 1 - s.used / v.energy);
  /** A point of the ground by the vehicle's own axes, seen from above. */ const over = (a: number, b: number) => [s.x + a * Math.cos(s.yaw) - b * Math.sin(s.yaw), s.y + a * Math.sin(s.yaw) + b * Math.cos(s.yaw)] as const;
  /** The camera, leaning with the body. */ const eye = (): Point => { const h = [v.eyeHigh].flat()[0]! + s.mast, up = h * Math.cos(s.roll), [x, y] = over(v.eyeAhead * Math.cos(s.pitch) + up * Math.sin(s.pitch), -h * Math.sin(s.roll)); return [x, y, s.z + up * Math.cos(s.pitch) - v.eyeAhead * Math.sin(s.pitch)]; };
  const m: ReturnType<typeof mind> = mind(v, r, s, where, table, STEP, PACE, {
    place, eye, wide: v.width / 2, left: () => left() * 100, lasts: (percent) => Math.max(0, left() - percent / 100) * v.energy / Math.max(s.draws, v.standby, 1),
    no: (to) => !STATES.includes(to) ? "it only drives" : to === "own-track" && s.track.length < 2 ? "it is where its track began" : undefined,
    busy: (load?: string) => Math.abs(s.v) > .05 ? "it is moving" : s.mast ? "the mast is up" : load && m.kg(load) > soft() ? "too heavy for this ground" : undefined,
    bars: (id, to) => id !== "mast" || to !== "up" ? undefined : lean() > v.mastSteep! ? "too steep here" : m.kg() ? "not with a load" : undefined,
  });
  /** The most it may carry on the ground it is on, kg. */ const soft = () => v.rough !== undefined && kind() > 1 ? v.rough : Infinity;
  /** A gear moves nothing that is seen, so it is told. */ const set = (change: Settings) => { const was = s.set.slow; m.set(change); if (s.set.slow !== was) m.happened(s.set.slow === "on" ? `Slow gear: ${(v.top * v.slowly * 3.6).toFixed(1)} km/h at most.` : `Slow gear off: ${(v.top * 3.6).toFixed(0)} km/h at most.`); };
  const put = (id: string, to: string) => { if (s.set[id] !== to) s.set = { ...s.set, [id]: to }; };
  /** Share of all grip that scrubbing takes at a turn: all it can on the spot, little in a wide bend, where the wheels point nearly the way they go. */
  const scrubs = (turn: number) => p.scrub * Math.min(1, Math.atan2(Math.abs(turn) * r.arm * v.base, Math.abs(s.v)) / v.slides);

  /** How to steer for a point: with the end ahead that is nearer to it, so that it need not turn round; slower the nearer, where it is to stop there. */
  function steerFor(to: Point, fast: number, stops: boolean) {
    const far = Math.hypot(to[0] - s.x, to[1] - s.y), at = wrap(Math.atan2(to[1] - s.y, to[0] - s.x) - s.yaw), way = Math.abs(at) > Math.PI / 2 ? -1 : 1, off = way > 0 ? at : wrap(at + Math.PI);
    return [way * Math.min(fast, stops ? Math.sqrt(p.brake * far) : fast) * Math.max(0, 1 - Math.abs(off) / .6), clamp(off * 2, -1, 1) * p.turns] as const;
  }
  /** What is asked of the drive: m/s ahead, rad/s to the left. Nothing asked is braked. */
  function wish(at: State): readonly [number, number] {
    const most = Math.min(v.top, s.mast ? v.mastSpeed! : v.top, m.knows() ? v.top : v.unsure), slow = s.set.slow === "on" ? v.slowly : 1; if (left() <= 0) return [0, 0];
    if (at === "hand") return [m.hand("ahead") * most * slow, m.hand("turn") * p.turns * slow];
    if (at === "point" && s.goal) { if (Math.hypot(s.goal[0] - s.x, s.goal[1] - s.y) > .3) return steerFor(s.goal, Math.min(most, s.pace), true); m.turn("hold"); }
    if (at === "own-track" && !s.mast) { const to = m.back(); if (to) return steerFor(to, Math.min(most, v.alone), s.track.length === 1); if (!m.lost()) { m.turn("hold"); m.happened("It is back where its track began."); } } return [0, 0];
  }
  /** Towards the fence no faster than it can stop before it: the wish is cut, so that nothing has to be reported afterwards. */
  function fenced(ahead: number) {
    const way = Math.sign(ahead), gap = (u: number, x: number) => Math.abs(u) < 1e-9 ? Infinity : Math.max(0, v.fence - v.gap - x * Math.sign(u)) / Math.abs(u), most = r.when.fence === "none" || !way ? Infinity : Math.sqrt(1.6 * p.brake * Math.min(gap(way * Math.cos(s.yaw), s.x - s.home[0]), gap(way * Math.sin(s.yaw), s.y - s.home[1])));
    m.tell("fence", most < .05, "At the fence: it goes no farther that way."); return way * Math.min(Math.abs(ahead), most);
  }
  /** Mast and flippers on their way; before it drives off by itself, or stops for good, the mast comes down. */
  function tools(at: State) {
    if (r.mast) { if (at === "own-track" || at === "stop") put("mast", "down"); s.mast = towards(s.mast, s.set.mast === "up" ? p.travel : 0, p.travel / v.mastTime! * STEP); m.tell("mast", s.mast > 0 && lean() > v.mastSteep!, "Too steep for a mast that is up: lower it, or drive to flatter ground.", 2); }
    if (r.flippers) { const hand = m.hand("flipper"), [lo, hi] = v.flips as [number, number], by = v.flipRate! * RPM * STEP, to = ({ back: hi, level: 0, climb: v.flipClimb!, down: lo } as Record<string, number | undefined>)[s.set.flippers!]; if (hand) put("flippers", "lever"); s.flip = hand ? clamp(s.flip + hand * by, lo, hi) : to === undefined ? s.flip : towards(s.flip, to, by); }
  }

  /** On by a step: what ground, motors and brakes leave of what is asked. Pushes are shares of its weight; the ground's own resistance is the motors' work and takes no grip (so are the facts meant). */
  function roll(ahead: number, turn: number) {
    const kg = m.weight(), weight = kg * G, press = Math.cos(s.pitch) * Math.cos(s.roll), up = -Math.sin(s.pitch), side = Math.sin(s.roll) * Math.cos(s.pitch), grip = v.grips[kind()]! * press, drag = (v.resists[kind()]! + v.gear) * press;
    // the outer side goes no faster than its top speed, so it slows down to turn; braking and gathering speed have their limits
    const most = Math.max(0, v.top - Math.abs(s.turn) * p.side), to = clamp(ahead, -most, most), by = (to * s.v < 0 || Math.abs(to) < Math.abs(s.v) ? p.brake : v.start) * STEP, asks = up + (towards(s.v, to, by) - s.v) / STEP / G;
    const turning = scrubs(s.turn) * grip * weight * p.side * Math.abs(s.turn), way = Math.sign(s.v || to), can = Math.max(0, v.motor - turning) / (weight * Math.max(Math.abs(s.v), .05)) - drag, push = clamp(way > 0 ? Math.min(asks, can) : way < 0 ? Math.max(asks, -can) : asks, -grip, grip);
    s.v += (push - up) * G * STEP; if (Math.abs(s.v) < 1e-6) s.v = 0; m.tell("slips", Math.abs(asks) > grip + 1e-9, "Its wheels slip: too steep or too slippery here.");
    // what the push and the bend leave of the grip is there for scrubbing: they pull at right angles; what does not fit is not turned
    const fits = (w: number) => Math.hypot(push, s.v * w / G + side, scrubs(w) * grip) <= grip + 1e-9; let share = 1; if (turn && !fits(turn)) { let no = 1; share = 0; for (let i = 0; i < 12; i++) { const half = (share + no) / 2; if (fits(turn * half)) share = half; else no = half; } }
    m.tell("turn", Math.abs(turn) > .02 && share < .1, "It cannot turn here: that takes more grip than there is. Turn while you drive, or on flatter ground."); s.turn += (turn * share - s.turn) * STEP / (STEP + v.turnDelay); if (!turn && Math.abs(s.turn) < 1e-5) s.turn = 0;
    const takes = (Math.max(0, push * s.v + drag * Math.abs(s.v)) * weight + turning) / v.gives + v.standby; s.used += takes * STEP; s.draws += (takes - s.draws) * STEP / 3;
    // tipping: what pulls aside or back at the height of its weight, against half of what it stands on
    const lift = r.mast ? s.mast / p.travel : m.kg() / v.payload, high = v.heights[0]! + (v.heights[1]! - v.heights[0]!) * lift, aside = (s.v * s.turn / G + side) / press; s.tips = Math.max(Math.abs(aside) * high / (v.track / 2), Math.abs(push / press) * high / (v.base / 2));
    m.tell("across", Math.abs(s.roll) > v.across, `Too steep to drive along: ${(v.across * DEG).toFixed(0)} degrees are allowed. Head straight up or down.`, 2); m.tell("soft", m.kg() > soft(), `Too much load for this ground: ${v.rough} kg are allowed.`);
    if (s.tips >= 1) { s.over = Math.sign(aside) || 1; m.turn("down"); m.tell("over", true, "It has tipped over, and somebody has to come. Start again.", 2); }
  }
  /** A step up before the wheels that lead, higher than it climbs and steeper: the others are pushed up from behind, or pulled. */
  function blocked(way: number) {
    const most = r.flippers && s.flip > Math.PI / 2 ? v.flat! : v.step, a = way * v.base / 2, b = a + way * most / Math.tan(v.steep); return [-v.track / 2, v.track / 2].some((y) => where.high(...over(b, y)) - where.high(...over(a, y)) > most + .02);
  }
  const box = (x: number, y: number, yaw: number): Box => ({ x, y, yaw, a: v.length / 2, b: v.width / 2, lo: s.z + v.clear, hi: s.z + v.tall + s.mast });
  /** Goes as far as that takes it. No box of the place may come deeper into it than it stood: so the way out is always open. */
  function goOn() {
    const { x, y, yaw } = s, stuck = s.v !== 0 && blocked(Math.sign(s.v)); if (stuck) s.v = 0; m.tell("step", stuck, `Too high or too steep a step before it. Go back${r.flippers && s.flip > Math.PI / 2 ? ", or put the flippers to climb" : ", or round it"}.`); s.yaw += s.turn * STEP; const mid = (yaw + s.yaw) / 2, far = s.v * Math.cos(s.pitch) * STEP; s.x += far * Math.cos(mid); s.y += far * Math.sin(mid);
    const now = box(s.x, s.y, s.yaw), was = box(x, y, yaw), hit = s.x !== x || s.y !== y || s.yaw !== yaw ? m.solids().find((q) => { const deep = overlap(now, q); return deep > 0 && deep > overlap(was, q) + 1e-9; }) : undefined; if (hit) Object.assign(s, { x, y, yaw, v: 0, turn: 0 }); m.tell("touch", !!hit, `It touches: ${hit?.is}. Back off a little.`, 2);
    s.left = (s.left + (s.v - s.turn * p.side) * STEP / p.round) % 1; s.right = (s.right + (s.v + s.turn * p.side) * STEP / p.round) % 1; const on = lies(v, where, s.x, s.y, s.yaw), k = STEP / (STEP + v.follows); s.z = on.z; s.pitch += (on.pitch - s.pitch) * k; s.roll += (on.roll - s.roll) * k;
  }
  /** On its side: nothing of it works any more. */
  const fall = () => { s.v = s.turn = 0; s.roll = towards(s.roll, s.over * Math.PI / 2, 2.5 * STEP); s.z = where.high(s.x, s.y) + v.width / 2 * Math.abs(Math.sin(s.roll)); };
  function tick() { m.decide(); const at = m.state(); if (at === "down") fall(); else { tools(at); const [ahead, turn] = wish(at); roll(fenced(ahead), turn); if (m.state() !== "down") goOn(); } m.look(); s.steps++; }

  /** A number that needs its place, or all of the scale while it does not know that. */ const known = (x: number, to: number) => m.knows() ? x : [0, to] as const;
  function read() {
    const weight = m.weight() * G, each = weight * (v.resists[kind()]! + v.gear) / v.gives + v.standby / v.alone, spare = Math.max(0, left() - v.critical / 100) * v.energy; let home = 0; s.track.reduceRight<readonly number[]>((a, b) => { home += Math.hypot(a[0]! - b[0], a[1]! - b[1]); return b; }, [s.x, s.y]); const rest = Math.max(0, spare - home * each);
    return {
      speed: Math.abs(s.v) * 3.6, battery: left() * 100, "turn-back": known(Math.min(LONG, rest / Math.max(s.draws + Math.abs(s.v) * each, 1) / 60), LONG), home: known(Math.hypot(s.x - s.home[0], s.y - s.home[1]), 300), carries: m.kg(), tips: s.tips * 100, farther: known(Math.min(FAR, rest / each / 2000), FAR), climb: -s.pitch * DEG, lean: s.roll * DEG, heading: ((90 - s.yaw * DEG) % 360 + 360) % 360, power: s.draws / 1000,
      "side-left": s.left, "side-right": s.right, ...(r.mast ? { "mast-out": s.mast, "mast-tube": s.mast / r.mast.tubes } : {}), ...(r.flippers ? { "flipper-angle": s.flip * DEG } : {}), ...m.read(),
    };
  }
  return {
    get time() { return m.now(); }, get settings() { return s.set; }, notes: () => s.notes, cannot: m.cannot, set, steer: m.steer, read, world: () => world(m.things()),
    go(seconds) { for (s.due += seconds; s.due >= STEP - 1e-9; s.due -= STEP) tick(); if (!Number.isFinite(s.x + s.y + s.z + s.yaw + s.v + s.turn + s.used + s.pan + s.tilt)) throw new Error("the simulation lost its numbers"); },
    /* what is left of a step is added, so that the picture does not judder */ place: () => ({ ...place(), x: s.x + s.v * Math.cos(s.yaw) * s.due, y: s.y + s.v * Math.sin(s.yaw) * s.due, yaw: s.yaw + s.turn * s.due }),
    /** Goes there and stands; the newest will counts. The host's and the tests' word, not a person's. */
    to(x, y, z, speed) { if (m.state() === "stop" || m.state() === "down") return; m.turn("point"); s.goal = [x, y, z]; s.pace = clamp(speed, 0, v.top); },
  };
}

const sees = (id: string, label: string, unit: string, from: number, to: number, digits: number, more: object = {}): Reading => ({ id, label, unit, from, to, digits, ...more }), moves = (id: string, label: string, unit: string, from: number, to: number, joint?: string) => sees(id, label, unit, from, to, 2, { unseen: true, ...(joint ? { joint } : {}) });
/** The simulation of one row, and the way in that tests and tables use: `open` also takes another place, or goes on from a record that was kept. */
export function ground(r: Vehicle) {
  const table = tables(r), open = (values: Values, start: string, where: Where = PLACE, kept?: Drive) => { const v = given(r, values), state = kept ?? first(v, r, start, where); return { run: vehicle(v, r, state, where, table), state, v }; };
  const simulation: Simulation = {
    label: r.label, about: r.about, needs: needs(r), settings: table.settings, controls: table.controls, speeds: [1, 10], starts: STARTS.map(({ id, label }) => ({ id, label })), begin: (values, start) => open(values, start).run,
    note: "For understanding and first practice. Plausible, not proved: no maker says how the range of such a vehicle was measured.",
    misses: [
      "How much the ground holds back and how much push it takes are our own estimates, one number for the whole place: a real field has wet corners.",
      "It never slides sideways and never sinks in. Wheels that slip only stand or roll back.",
      "It stops before a step or a ditch side that is too much for it. Nothing looks at its belly, and nothing breaks.",
      "Whatever it touches stops it dead, without a dent.",
      "The load is fixed to the deck, its middle low. One that is badly stacked tips it over sooner.",
      "No people stand in its way, and it does not look out for any. A real one slows down and stops for them.",
      "Without its position it only slows down. Its sheet says it also stops when it is no longer sure where it is.",
      "The picture is never late and never bad: that comes from the link, and belongs to the place where many are watched.",
      ...(r.flippers ? ["The flippers decide how high a step it climbs; they do not lift its nose and do not lengthen what it stands on."] : []), ...(r.mast ? ["The mast does not sway, so full zoom shows more than a real one would. There is no heat picture, the one that finds people at night."] : []),
    ],
    readings: [
      sees("speed", "Speed", "km/h", 0, 10, 1, { end: 100 }), sees("battery", "Battery", "%", 0, 100, 0), sees("turn-back", "Must turn back in, if it goes on like this", "min", 0, LONG, 0, { short: "Turn back in" }), sees("home", "Distance home", "m", 0, 300, 0, { short: "Home" }), sees("carries", "Load", "kg", 0, 50, 0, { end: 5e4 }), sees("tips", "Of what tips it over", "%", 0, 100, 0, { short: "Tips" }),
      sees("farther", "Can go farther and still get home", "km", 0, 10, 1, { end: FAR, short: "Farther" }), sees("climb", "Nose up", "deg", -45, 45, 0), sees("lean", "Left side up", "deg", -45, 45, 0, { short: "Lean" }), sees("heading", "Heading, from north to the east", "deg", 0, 360, 0, { short: "Heading" }), sees("power", "Takes from the battery", "kW", 0, 5, 1, { end: 1e3, short: "Power" }),
      ...(r.mast ? [sees("mast-out", "Mast, out", "m", 0, 2, 2), moves("mast-tube", "First tube of the mast, out", "m", 0, 1, r.mast.joint)] : []), ...(r.flippers ? [sees("flipper-angle", "Flippers, up from level", "deg", -60, 180, 0, { joint: r.flippers })] : []),
      moves("side-left", "Left wheels", "turn", -1, 1, r.sides.left), moves("side-right", "Right wheels", "turn", -1, 1, r.sides.right), ...readingsOf(r), ...table.controls.map((c) => moves(c.signal, c.label, "1", c.from, 1)),
    ],
  };
  return { simulation, open, row: r };
}
