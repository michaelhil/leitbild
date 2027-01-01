// One tipper truck in a yard: what engine, brakes, springs, wheels and stone make of its levers and pedals. It reads no clock, no file and no default: all it knows arrives as
// values, and all that decides how it goes on stands in one plain record (State). SI units inside. x forward, y left, z up from the ground under the middle between the driven axles.
import { HAND, refused, STANDS, type Control, type Need, type Note, type Place, type Run, type Settings, type Simulation, type Values } from "../../shared/simulation.ts";
import { overlap, type Box, type Stand, type Yard } from "../wheel-loading/yard.ts";
import { Body, type Bed, type Made, type Round } from "./body.ts";
import { Lot, type Layout, type LotState } from "./lot.ts";
import { yard } from "./yard.ts";

const n = (fact: string, unit: string, least: number, most: number, more: Pick<Need, "own"> = {}): Need => ({ fact, unit, least, most, ...more }), own = { own: true } as const;
const needs = {
  // the truck: weights, axles, outline
  mass: n("mass", "kg", 3e3, 5e4), front: n("front-axle-load", "kg", 1e3, 2e4), bodyMass: n("tipper-body/mass", "kg", 200, 2e4), gateMass: n("tailgate/mass", "kg", 10, 3e3), gross: n("gross-limit", "t", 5, 100), payload: n("payload", "kg", 500, 8e4),
  base: n("wheelbase", "m", 2, 8), gap: n("axle-gap", "m", .8, 2.5), lastGap: n("last-axle-gap", "m", .8, 2.5), carries: n("load-point", "m", 0, 4), track: n("track", "m", 1, 3), rearTrack: n("rear-track", "m", 1, 3), tyre: n("tyre-width", "m", .1, 1), roll: n("axle-height", "m", .2, 1.5), circle: n("turning-circle", "m", 8, 40), locks: n("last-axle-locks", "m/s", 1, 30),
  length: n("length", "m", 4, 20), overhang: n("front-overhang", "m", .3, 4), width: n("width", "m", 1, 4), height: n("height", "m", 1.5, 5),
  // what drives and holds it
  power: n("power", "W", 5e4, 2e6), top: n("top-speed", "m/s", 5, 40), slows: n("engine-brake", "W", 0, 2e6),
  // its body
  long: n("body-length", "m", 2, 12), wide: n("body-width", "m", 1, 4), side: n("body-side", "m", .2, 3), ahead: n("body-front", "m", 0, 8), floor: n("floor-height", "m", .5, 3), gate: n("tailgate-height", "m", .1, 2), hingeX: n("hinge-behind", "m", 0, 8), hingeZ: n("hinge-height", "m", .3, 3), tips: n("tip-angle", "rad", .3, 1.2), up: n("raise-time", "s", 5, 120), down: n("lower-time", "s", 5, 120),
  // what is assumed of it
  gears: n("drive-share", "1", .5, 1, own), pull: n("pull-most", "N", 1e4, 1e6, own), back: n("reverse-speed", "m/s", 1, 15, own), cylinders: n("cylinders", "1", 1, 24, own), changes: n("shift-time", "s", 0, 3, own), pushes: n("push-builds", "s", .05, 3, own), idle: n("idle-speed", "rpm", 300, 1500, own), shifts: n("shift-speed", "rpm", 900, 3e3, own), brake: n("brake", "m/s2", 1, 9, own), builds: n("brake-builds", "s", .05, 2, own), holds: n("engine-brake-share", "1", 0, .4, own),
  rolling: n("rolling", "1", 0, .1, own), rollingLoose: n("rolling-loose", "1", 0, .3, own), grip: n("grip", "1", .05, 1.2, own), gripLoose: n("grip-loose", "1", .05, 1.2, own), air: n("air-area", "m2", 0, 30, own), heapHolds: n("heap-holds", "N/m", 1e4, 1e7, own), rate: n("steer-rate", "rad", .05, 2, own),
  low: n("chassis-middle", "m", .3, 2, own), bodyLow: n("body-middle", "m", 0, 1.5, own), half: n("half-base", "m", .4, 2, own), stiff: n("lean-moment", "N.m", 1e3, 1e6, own), liftBelow: n("lift-below", "kg", 0, 2e4, own), liftTime: n("lift-time", "s", .5, 30, own),
  // stone, driver of the simple way, yard
  density: n("gravel-density", "kg/m3", 800, 3e3, own), repose: n("repose", "deg", 10, 60, own), more: n("repose-more", "deg", 0, 20, own), dampDensity: n("damp-density", "kg/m3", 800, 3e3, own), dampRepose: n("damp-repose", "deg", 10, 60, own), dampLetsGo: n("damp-lets-go", "deg", 0, 90, own), slow: n("runs-slow", "m/s", .1, 6, own), fast: n("runs-fast", "m/s", .1, 6, own), opens: n("gate-opens", "rad", .01, .5, own),
  pace: n("driver-speed", "m/s", .5, 20, own), paceBack: n("driver-speed-back", "m/s", .3, 8, own), paceRaised: n("driver-speed-raised", "m/s", .2, 3, own), bends: n("driver-bend", "m/s2", .2, 5, own), heap: n("heap-height", "m", 0, 10, own), climb: n("climb", "1", 0, .3, own),
} satisfies Record<string, Need>;
export type V = { readonly [K in keyof typeof needs]: number };

/** Seconds a step takes; steps to one slide of the stone; stone in one unit, m3. */
export const STEP = 1 / 120; const SLIDE = 2, G = 9.81, UNIT = 1e-7, DEG = 180 / Math.PI, KMH = 3.6;
/** So far a wheel looks ahead for a steep heap, and rolls until it has sunk in or come up, m; so steep a heap stops it (as the loader's). */ const LOOKS = .5, STEEP = .27;
/** So much air between it and the wall, and it no longer touches, m. */ const AIR = .1;
/** Of what tips it: from here on it is told. */ const NEARLY = .55, HASTY = .75;
/** From one gear to the next it goes so many times faster, and the first ends at so many m/s; it changes down when it is so far below the end of the gear before. */ const GEAR = 1.3, FIRST = 3, BELOW = .6;
const clamp = (x: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, x)), towards = (x: number, to: number, by: number) => x < to ? Math.min(to, x + by) : Math.max(to, x - by);

/** The levers, in the order in which the record keeps them. */
export const controls: readonly Control[] = [
  { signal: "steer", label: "Steering wheel", ends: ["Right", "Left"], from: -1, lever: "wheel", by: [["station:joy_L.x"], ["-station:joy_L.x"]] },
  { signal: "body", label: "Body lever", ends: ["Lower", "Raise"], from: -1, lever: "lift", by: [["-station:joy_R.y"], ["station:joy_R.y"]], simple: true, stick: "Body", glyphs: ["arms-down", "arms-up"] },
  { signal: "throttle", label: "Accelerator", ends: ["Up", "Down"], from: 0, lever: "throttle", by: [[], ["station:pedal_3"]] },
  { signal: "brake", label: "Brake", ends: ["Up", "Down"], from: 0, lever: "brake", by: [[], ["station:pedal_2"]], simple: true },
  { signal: "horn", label: "Horn", ends: ["Off", "On"], from: 0, lever: "horn", by: [[], []], simple: true },
  // the simple way: where to, by the arrows, which W A S D and a controller's left stick are there (packages/bar/input.ts); a careful driver moves wheel, pedals and direction
  { signal: "go", label: "Go", ends: ["Back", "Forward"], from: -1, by: [["ArrowDown"], ["ArrowUp"]], stick: "Drive", glyphs: ["drive-back", "drive-ahead"] },
  { signal: "turn", label: "Turn", ends: ["Right", "Left"], from: -1, by: [["ArrowRight"], ["ArrowLeft"]], stick: "Drive", glyphs: ["steer-right", "steer-left"] },
];
type Levers = { steer: number; body: number; throttle: number; brake: number; horn: number; go: number; turn: number };
const held = (a: readonly number[]): Levers => ({ steer: a[0]!, body: a[1]!, throttle: a[2]!, brake: a[3]!, horn: a[4]!, go: a[5]!, turn: a[6]! });

/** All that decides how it goes on. */
export interface State {
  steps: number; due: number; set: Settings; levers: number[]; /** Wheel and pedals as the machine has them: a person's, or those of the simple way's driver, who has them until somebody else takes one. */ hands: { steer: number; throttle: number; brake: number }; driver: boolean; notes: Note[]; told: Record<string, number>;
  x: number; y: number; yaw: number; /** Speed, m/s, and how fast the driven wheels run on the ground beside it. */ v: number; slip: number; /** Front wheels and last axle, rad to the left; the last axle lifted, 0 to 1. */ steer: number; last: number; lifted: number; /** Left and right wheels, turns. */ turned: [number, number];
  /** The body, rad, and how far its valve is open. */ tip: number; valve: number; /** How far the brakes are on, 0 to 1; the speed it had when the foot came off the pedal. */ brakes: number; keep: number;
  /** Lean against the ground, left side up, rad, and how fast it grows; what the springs give of it: the rest is wheels that have left the ground; of what makes it fall, how much is there: 1 is all. */ lean: number; leans: number; sways: number; danger: number; /** It lies, or is falling, on its right side (1) or its left (-1). */ over: number;
  /** How high each wheel stands on loose stone, m: front left and right, rear left and right. */ stands: number[]; pitch: number; roll: number; z: number;
  /** Weight on the front and on the rear axles, N; how fast it speeds up, m/s2; the engine: speed, rpm, and how hard it works, 0 to 1. */ onFront: number; onRear: number; surge: number; gear: number; /** Seconds a change of gear still takes; the push that has built up, N. */ shift: number; pull: number; engine: number; effort: number; stirs: number; touches: number; touching: boolean; emptied: boolean; damp: boolean;
}
/** What is worked out once from the values. */
function plan(v: V) {
  const front = v.base + v.gap / 2, last = -(v.gap / 2 + v.lastGap), carries = v.gap / 2 - v.carries, tail = v.ahead - v.long, body = v.bodyMass + v.gateMass, chassis = v.mass - body, middle = (v.front * front + (v.mass - v.front) * carries) / v.mass, bodyX = (v.ahead + tail) / 2;
  // the outer edge of the outer front tyre runs on the stated circle
  return { front, last, carries, body, chassis, bodyX, chassisX: (v.mass * middle - body * bodyX) / chassis, bend: 1 / (Math.sqrt((v.circle / 2) ** 2 - front ** 2) - v.track / 2 - v.tyre / 2), bumper: front + v.overhang, end: front + v.overhang - v.length, stiff: v.stiff * DEG, full: v.gross * 1000 };
}

/** The values, checked one by one and against each other. */
export function given(values: Values): V {
  const wrong = refused(needs, values), v = values as unknown as V;
  if (!wrong.length) {
    if (v.bodyMass + v.gateMass >= v.mass) wrong.push(`${needs.bodyMass.fact}: the body is heavier than the truck`);
    if (v.front >= v.mass) wrong.push(`${needs.front.fact}: more than the whole truck weighs`);
    if (!(plan(v).bend > 0)) wrong.push(`${needs.circle.fact}: no truck this long turns in so small a circle`);
    if (v.hingeX > v.long - v.ahead) wrong.push(`${needs.hingeX.fact}: the hinge stands behind the body`);
  }
  if (wrong.length) throw new Error(`The simulation cannot run:\n  ${wrong.join("\n  ")}`); return v;
}

const WAY: Record<string, number> = { forward: 1, neutral: 0, reverse: -1 }, SWITCH = ["tip", "lower"] as const, OFF: Settings = { tip: "off", lower: "off" };
const BEGINS: Record<string, string> = { loaded: "Full, 16.8 t of gravel. Drive to a free place, choose Tip, and creep forward while it runs out.", empty: "Empty. The last axle lifts by itself.", hill: "Full, on a slope of 10 %. It holds by itself until you drive.", damp: "Full of damp gravel. It may hang in the body and come all at once: tip on level ground." };
export function first(v: V, start: string, { starts }: Layout): State {
  const { damp, load, ...p } = starts[start] ?? Object.values(starts)[0]!; return {
    steps: 0, due: 0, set: { engine: "on", direction: "neutral", "parking-brake": "on", "last-axle": "auto", ...OFF }, levers: controls.map(() => 0), hands: { steer: 0, throttle: 0, brake: 0 }, driver: true, notes: [{ t: 0, over: 0, text: BEGINS[start] ?? "" }], told: {}, ...p, v: 0, slip: 0, steer: 0, last: 0, lifted: load ? 0 : 1, turned: [0, 0], tip: 0, valve: 0, brakes: 1, keep: 0,
    lean: 0, leans: 0, sways: 0, danger: 0, over: 0, stands: [0, 0, 0, 0], pitch: 0, roll: 0, z: 0, onFront: v.front * G, onRear: (v.mass - v.front) * G, surge: 0, gear: 0, shift: 0, pull: 0, engine: v.idle, effort: 0, stirs: 0, touches: 0, touching: false, emptied: !load, damp: !!damp,
  };
}

/** What a truck asks of the place it is in: how high the hard floor lies, how much loose stone lies on it, and what is solid there (itself left out). Where other things move, that list is a new one at every step. */
export interface Around extends Round { floor(x: number, y: number): number; loose(x: number, y: number): number; /** Whether stone that is tipped at a point can lie there. */ holds(x: number, y: number): boolean; readonly solid: readonly Box[] }
/** A truck in a place that others are in too. Whoever has the place calls `tick` for each step (STEP), after every second one lets the stone go on, its body's too (`bed`), and then calls `settled`. */
export interface Truck { run: Omit<Run, "go" | "boxes">; tick(): void; settled(): void; bed(): Bed; /** What nobody else may go into. */ boxes(): Box[] }
export function truck(v: V, around: Around, body: Body, s: State): Truck {
  const p = plan(v), density = s.damp ? v.dampDensity : v.density, floor = (x: number, y: number) => around.floor(x, y), now = () => Math.round(s.steps * STEP * 100) / 100, set = (change: Settings) => { s.set = { ...s.set, ...change }; };
  const happened = (text: string, grave?: 1 | 2) => { s.notes.push({ t: now(), text, ...(grave ? { grave } : {}), over: now() }); };
  /** Said of a trouble: told when it comes, over when it is gone, and the same one still when it is back before anybody can have thought it gone. */
  const tell = (id: string, so: boolean, text: string, grave: 1 | 2 = 1) => { const n = s.notes[s.told[id] ?? -1], t = now(); if (!so) { if (n && n.over === undefined) n.over = t; } else if (n && (n.over === undefined || t - n.over < STANDS)) delete n.over; else { s.told[id] = s.notes.length; s.notes.push({ t, text, grave }); } };
  /** Whether it is said and not yet over. */ const told = (id: string) => { const n = s.notes[s.told[id] ?? -1]; return !!n && n.over === undefined; };
  /** A point beside the truck on the ground, in the yard. */ const out = (x: number, y: number): [number, number] => { const c = Math.cos(s.yaw), q = Math.sin(s.yaw); return [s.x + x * c - y * q, s.y + x * q + y * c]; };
  const bed = (): Bed => ({ x: s.x, y: s.y, z: s.z, yaw: s.yaw, pitch: s.pitch, roll: s.roll + s.sways, tip: s.tip }), kg = () => body.weight().units * UNIT * density, full = () => s.steps % SLIDE === 0, /** The body is well up and there is stone in it. */ unloads = () => s.tip > .5 && kg() > 300;

  /** The simple way: two levers say where to, and a careful driver has wheel, pedals and direction until somebody else takes one of them. He creeps with the body raised, slows down for a
   *  bend, and stops when he is told nothing more. The body lever and the brake a guest works himself. */
  function driver(h: Levers) {
    const hands = s.hands; if (Math.max(Math.abs(h.steer), h.throttle) > .1) s.driver = false; else if (Math.max(Math.abs(h.go), Math.abs(h.turn)) > .1) s.driver = true;
    if (!s.driver || s.set.engine !== "on") { hands.steer = h.steer; hands.throttle = h.throttle; hands.brake = h.brake; return; }
    const goes = Math.abs(h.go) > .1 && h.brake < .1, rolls = Math.abs(s.v) > .05, pulls = goes && !(rolls && s.v * h.go < 0), bent = Math.max(Math.abs(s.steer), Math.abs(h.turn) * .1), most = s.tip > .03 ? v.paceRaised : h.go < 0 ? v.paceBack : v.pace, pace = Math.min(most, Math.sqrt(v.bends / Math.max(1e-3, Math.tan(bent) / p.front))) * Math.abs(h.go);
    const to = pulls ? h.go > 0 ? "forward" : "reverse" : rolls ? s.set.direction! : "neutral"; if (s.set.direction !== to || pulls && s.set["parking-brake"] === "on") set({ direction: to, ...(pulls ? { "parking-brake": "off" } : {}) });
    // wheel turned as far as the speed allows, so that a held key is a bend and not a fall
    const most2 = Math.atan(p.front * Math.min(p.bend, v.bends / Math.max(.01, s.v * s.v))), want = { steer: h.turn * Math.min(1, most2 / Math.atan(p.front * p.bend)), throttle: pulls ? clamp((pace - Math.abs(s.v)) * .8, 0, .6) : 0, brake: Math.max(h.brake, goes ? pulls ? clamp((Math.abs(s.v) - pace - .3) * .3, 0, .5) : .5 : rolls ? .3 : 0) };
    for (const k of ["steer", "throttle", "brake"] as const) { const from = hands[k], aim = want[k]; hands[k] = towards(from, aim, STEP / (Math.abs(aim) < Math.abs(from) ? HAND.fall : HAND.rise)); }
  }

  /** Wheels, brakes and engine along the way. */
  function drive() {
    const { throttle, brake } = s.hands, on = s.set.engine === "on", parked = s.set["parking-brake"] === "on" || !on, want = parked ? 0 : WAY[s.set.direction!]!, against = want !== 0 && s.v * want < -.3, way = against ? 0 : want, m = v.mass + kg(), fast = Math.abs(s.v), W = m * G;
    // of the ground under the wheels: how loose it is, how much it rises, and whether a heap stands before them
    const front = [1, -1].map((q) => out(p.front, q * v.track / 2)), rear = [1, -1].map((q) => out(0, q * v.rearTrack / 2)), loose = (at: [number, number]) => clamp(around.loose(...at) / .05, 0, 1), lF = (loose(front[0]!) + loose(front[1]!)) / 2, lR = (loose(rear[0]!) + loose(rear[1]!)) / 2, share = s.onRear / (s.onFront + s.onRear), rolling = v.rolling + (v.rollingLoose - v.rolling) * (lF * (1 - share) + lR * share);
    const driven = s.onRear * (s.lifted > .5 ? 1 : 2 / 3), gripR = v.grip + (v.gripLoose - v.grip) * lR, grip = gripR * driven, hill = W * Math.sin(s.pitch), goes = fast > .01 ? Math.sign(s.v) : way || Math.sign(hill), [lead, wide, edge] = goes < 0 ? [s.lifted > .5 ? -v.gap / 2 : p.last, v.rearTrack, p.end] : [p.front, v.track, p.bumper];
    let steep = 0, deep = 0; for (const q of [1, -1]) { const y = q * wide / 2; steep = Math.max(steep, (around.loose(...out(lead + goes * LOOKS, y)) - around.loose(...out(lead, y))) / LOOKS); for (let d = 0; d < 1.5; d += .1) if (around.loose(...out(edge - goes * d, y)) > v.roll) deep = Math.max(deep, d + .1); }
    const heap = 2 * W * clamp((steep - STEEP) / .2, 0, 1) + v.heapHolds * deep;
    // the pedal asks for a share of what the engine gives; a limiter holds the top speed
    // it changes up only where it can afford the time without push: on a steep climb it stays where it is
    const tops = FIRST * GEAR ** s.gear, loses = Math.max(0, rolling * G - way * hill / m) * (v.changes + v.pushes), gear = way && fast > tops && tops < v.top && fast - loses > tops * BELOW ? s.gear + 1 : s.gear && fast < tops / GEAR * BELOW ? s.gear - 1 : s.gear; if (gear !== s.gear) { if (gear > s.gear) s.shift = v.changes; s.gear = gear; } s.shift = Math.max(0, s.shift - STEP);
    const cap = way < 0 ? v.back : v.top, pedal = on && !parked ? throttle * clamp((cap + .1 - fast) / .5, 0, 1) : 0, gives = s.shift ? 0 : pedal * clamp((1.06 * tops - fast) / (.04 * tops), 0, 1) * Math.min(v.pull, v.power * v.gears / Math.max(fast, .5)); s.pull = gives < s.pull || !way ? (way ? gives : 0) : s.pull + (gives - s.pull) * STEP / (STEP + v.pushes); const asks = s.pull, pull = way * Math.min(asks, grip * (asks > grip ? .9 : 1));
    if (throttle > .05 || brake > .05 || !way) s.keep = fast; s.slip += (way * (asks > grip ? Math.min(3, (asks / grip - 1) * 8) : 0) - s.slip) * STEP / (STEP + .15);
    // foot off: the engine brake holds the speed it had, as far as it can; hardly at a walk
    const retards = way && throttle < .05 && fast > s.keep ? Math.min(v.slows / Math.max(fast, 1), v.holds * p.full * G, grip) * clamp((fast - .5) / 1.5, 0, 1) : 0, stands = fast < .05 && throttle < .05;
    s.brakes = towards(s.brakes, Math.max(brake, parked || stands ? 1 : 0, against ? .5 : 0), STEP / v.builds); const force = s.brakes * Math.min(v.brake * p.full, (v.grip + (v.gripLoose - v.grip) * (lF + lR) / 2) * W);
    const acts = pull + hill, holds = force + retards + rolling * W + heap + .6 * v.air * s.v * s.v + (way && throttle < .05 ? .01 * W : 0), u = s.v + acts / m * STEP, b = holds / m * STEP, was = s.v; s.v = Math.abs(u) <= b ? 0 : u - Math.sign(u) * b; s.surge += ((s.v - was) / STEP - s.surge) * STEP / (STEP + .1);
    const r = fast / (FIRST * GEAR ** s.gear) * v.shifts, hums = on ? Math.max(v.idle, way ? r : v.idle + throttle * 600) : 0; s.engine += (hums - s.engine) * STEP / (STEP + .2); s.effort = on ? clamp(Math.abs(asks) * Math.max(fast, .5) / v.power + (s.valve > .1 ? .3 : 0) + (way ? 0 : throttle * .3), 0, 1) : 0;
    const idle = s.set.direction === "neutral"; tell("neutral", on && !s.driver && throttle > .1 && idle, "It is in neutral. Choose forward or reverse."); tell("parked", on && !s.driver && throttle > .1 && !idle && s.set["parking-brake"] === "on", "The parking brake is on. Let it off.");
    tell("spin", Math.abs(s.slip) > .3, "The wheels spin. Ease the pedal."); const stuck = heap > .2 * W && throttle > .2 && fast < .3, tips = way >= 0 && unloads(); tell("heap", stuck && !tips, "The heap holds the truck. Drive the other way: it does not climb loose stone."); tell("room", tips && (stuck || told("room") && fast < .1), "No room ahead: a heap stands before the truck. Lower the body and tip the rest where the way ahead is free.");
  }

  /** The way it goes: no driven axle goes sideways, and a bend is no tighter than the grip allows. */
  function goOn() {
    const most = Math.atan(p.front * p.bend), fast = Math.abs(s.v), rate = v.rate * Math.min(1, 3 / Math.max(fast, .1)) * STEP; s.steer = towards(s.steer, s.hands.steer * most, rate);
    let bend = Math.tan(s.steer) / p.front; const side = v.grip * G / Math.max(.1, s.v * s.v); bend = clamp(bend, -side, side); s.last = towards(s.last, fast > v.locks ? 0 : Math.atan(p.last * bend), 1.5 * v.rate * STEP);
    const way = s.v * STEP, mid = s.yaw + way * bend / 2; s.x += way * Math.cos(mid); s.y += way * Math.sin(mid); s.yaw += way * bend; for (const i of [0, 1] as const) { const at = s.turned[i] + (way * (1 + (i ? 1 : -1) * bend * v.rearTrack / 2) + s.slip * STEP) / (2 * Math.PI * v.roll); s.turned[i] = at - Math.round(at); } return bend;
  }

  /** Behind its tail the ground takes no stone. */ const noRoom = () => !around.holds(...out(v.ahead - v.long - LOOKS, 0));
  /** The body on its cylinder, and the last axle. */
  function oil(h: Levers) {
    const on = s.set.engine === "on"; if (Math.abs(h.body) > .1) set(OFF); let want = Math.abs(h.body) > .1 ? h.body : s.set.tip === "on" ? 1 : s.set.lower === "on" ? -1 : 0; if (!on && want > 0) want = 0;
    const no = want > 0 && s.tip < .02 && noRoom(); tell("nowhere", no, "Stone cannot be tipped here. Drive to where the ground is made ready for it."); if (no) { want = 0; set(OFF); }
    if (s.set.tip === "on" && s.tip >= v.tips || s.set.lower === "on" && s.tip <= 0) set(OFF); s.valve += (want - s.valve) * STEP / (STEP + .3); s.tip = clamp(s.tip + (Math.abs(s.valve) > .02 ? s.valve * v.tips / (s.valve > 0 ? v.up : v.down) : 0) * STEP, 0, v.tips);
    if (on) s.lifted = towards(s.lifted, s.set["last-axle"] === "auto" && s.tip < .02 && kg() < v.liftBelow * (s.lifted > .5 ? 1.2 : 1) ? 1 : 0, STEP / v.liftTime);
  }

  /** On its wheels: how the ground tilts it, how the weight lies on the axles, and how it leans on its springs. */
  function stand(bend: number) {
    // a tyre sinks half into loose stone, and only by rolling: what falls beside a standing wheel does not lift it
    const at = [[p.front, v.track / 2], [p.front, -v.track / 2], [0, v.rearTrack / 2], [0, -v.rearTrack / 2]].map(([x, y]) => out(x!, y!)), rolls = Math.min(1, Math.abs(s.v) * STEP / LOOKS); at.forEach((q, i) => { s.stands[i]! += (around.loose(...q) / 2 - s.stands[i]!) * rolls; });
    const high = at.map((q, i) => floor(...q) + s.stands[i]!) as [number, number, number, number], f = (high[0] + high[1]) / 2, r = (high[2] + high[3]) / 2; s.pitch = -Math.atan((f - r) / p.front); const tilt = Math.atan(((high[0] - high[1]) / v.track + (high[2] - high[3]) / v.rearTrack) / 2);
    const load = body.weight(), m = kg(), M = v.mass + m, c = Math.cos(s.tip), q = Math.sin(s.tip), turned = (x: number, z: number) => [-v.hingeX + (x + v.hingeX) * c - (z - v.hingeZ) * q, v.hingeZ + (x + v.hingeX) * q + (z - v.hingeZ) * c] as const, [bx, bz] = turned(p.bodyX, v.floor + v.bodyLow), [lx, lz] = turned(load.x, load.z);
    const x = (p.chassis * p.chassisX + p.body * bx + m * lx) / M, h = (p.chassis * v.low + p.body * bz + m * lz) / M, y = m * load.y / M, rear = p.carries * (1 - s.lifted), shifts = h * (s.surge - G * Math.sin(s.pitch)); s.onFront = Math.max(0, M * (G * (x - rear) - shifts) / (p.front - rear)); s.onRear = M * G - s.onFront;
    // one spring that gives until the wheels of one side carry all; past that it turns over them
    const tot = tilt + s.lean, push = s.v * s.v * bend * h / G, turns = h * Math.sin(tot) - y * Math.cos(tot) + push, most = M * G * v.half, inert = M * (h * h + 1), stiff = p.stiff, damp = .5 * Math.sqrt(stiff * inert); s.leans += (M * G * turns - clamp(stiff * s.lean, -most, most) - damp * s.leans) / inert * STEP; s.lean += s.leans * STEP;
    s.danger = Math.abs(turns) / v.half; const lifts = Math.sign(s.lean) * Math.max(0, Math.abs(s.lean) - most / stiff); s.roll = tilt + lifts; s.sways = s.lean - lifts; s.z = r + Math.abs(Math.sin(lifts)) * v.width / 2;
    const side = Math.sign(tot), falls = side * (h * Math.sin(tot) - y * Math.cos(tot)) > v.half * Math.cos(tot) && s.leans * side > 0 && lifts !== 0; if (falls) { s.over = side; s.leans = Math.max(.2, Math.abs(s.leans)); set({ engine: "off", direction: "neutral", ...OFF }); for (const id in s.told) tell(id, false, ""); tell("over", true, s.tip > .1 ? "It has fallen over. Tip on level ground, and stop when it leans. Start again." : "It has fallen over. Slow down before you bend. Start again.", 2); return; }
    // told
    const fast = Math.abs(s.v), up = s.tip > .05, away = s.levers[0]! * fast; tell("heavy", M / 1000 > v.gross, `Too heavy for the road: ${(M / 1000).toFixed(1)} t. ${v.gross.toFixed(0)} t are allowed.`); tell("raised", up && fast > 5 / KMH, "The body is up. Lower it before you drive on.", 2);
    tell("leans", up && s.danger > NEARLY, "It leans. Lower the body, or it falls over.", 2); tell("hasty", !up && (s.danger > HASTY || away !== 0 && s.danger > NEARLY && fast > 5), "Too fast for this bend. Slow down.", 2);
    const deg = (s.tip - s.pitch) * DEG; tell("hangs", s.damp && up && deg > v.repose + 2 && deg < v.dampLetsGo && m > 1000 && !body.runs, "The load hangs. It may come all at once: stay on level ground.", 1); tell("holds", body.held && fast < .1 && unloads() && !told("room"), "The heap holds stone back. Drive forward slowly with the body up.");
    tell("light", up && fast > .3 && s.onFront < .12 * M * G, "Hardly any weight in front. Drive slowly.");
    const empty = m < 100; if (empty && !s.emptied && up) happened("Empty. Lower the body before you drive on."); s.emptied = empty;
  }

  /** On its side: nothing of it works any more, and it comes to lie; what is in the body runs out. */
  function fall() {
    const far = Math.abs(s.roll); s.leans = far < 1.5 ? s.leans + 5 * Math.sin(far) * STEP : 0; s.roll = clamp(s.roll + s.over * s.leans * STEP, -1.5, 1.5); s.sways = towards(s.sways, 0, .2 * STEP); s.z = floor(s.x, s.y) + Math.abs(Math.sin(s.roll)) * v.width / 2; s.v = towards(s.v, 0, 6 * STEP); s.x += s.v * Math.cos(s.yaw) * STEP; s.y += s.v * Math.sin(s.yaw) * STEP;
    s.engine = towards(s.engine, 0, 600 * STEP); s.effort = s.stirs = s.slip = s.valve = 0; if (far > .9 && full()) body.pourOut(bed(), around, s.over);
  }

  /** The truck as upright boxes: cab, frame, and the body in slices from its tail to its front. */
  function boxes(): Box[] {
    const all: Box[] = [], add = (from: number, to: number, half: number, lo: number, hi: number) => { const [x, y] = out((from + to) / 2, 0); all.push({ x, y, yaw: s.yaw, a: (to - from) / 2, b: half, lo: s.z + lo, hi: s.z + hi }); }, half = v.width / 2, tail = v.ahead - v.long, cab = v.ahead + .65, c = Math.cos(s.tip), q = Math.sin(s.tip), n = 5;
    add(cab, p.bumper, half, .4, v.height); add(p.end, cab, half - .05, .4, 1.1); for (let i = 0; i < n; i++) { const pts = [i, i + 1].flatMap((k) => [0, v.side].map((z) => { const x = tail + v.long * k / n + v.hingeX, w = v.floor + z - v.hingeZ; return [x * c - w * q - v.hingeX, v.hingeZ + x * q + w * c] as const; })), X = pts.map((e) => e[0]), Z = pts.map((e) => e[1]); add(Math.min(...X), Math.max(...X), half, Math.min(...Z), Math.max(...Z)); } return all;
  }
  /** How deep each box is in each solid thing, with so much air around it. */ const meets = (air = 0) => boxes().flatMap((b) => around.solid.map((q) => overlap({ ...b, a: b.a + air, b: b.b + air }, q))); let solid = around.solid, deep = meets();
  /** On by a step. Steel does not go into a wall: what would take it deeper in than it stood is undone, so the way out is always open. */
  function tick() {
    s.steps++; const h = held(s.levers); driver(h); if (s.over) { fall(); return; } if (around.solid !== solid) { solid = around.solid; deep = meets(); }
    const { x, y, yaw, tip } = s, before = s.v; drive(); const bend = goOn(); oil(h); const met = meets(); if (met.some((d, i) => d > deep[i]! + 1e-9)) { Object.assign(s, { x, y, yaw, tip, v: 0, slip: 0 }); if (!s.touching) { s.touching = true; if (Math.abs(before) > .1) s.touches++; } tell("touch", true, "It touches the wall. Drive away from it.", 2); } else { deep = met; if (s.touching && full() && !meets(AIR).some((d) => d > 0)) { s.touching = false; tell("touch", false, ""); } }
    stand(bend); if (!Number.isFinite(s.x + s.v + s.z + s.lean + s.onFront + s.tip)) throw new Error("the simulation lost its numbers");
  }
  /** How much runs out, after the stone has gone on. */ const settled = () => { if (!s.over) s.stirs += (body.runs * UNIT * density / STEP / SLIDE - s.stirs) * .1; };
  const cannot = (setting: string, option: string) => s.over ? "it has fallen over" : setting === "engine" && option === "on" ? s.set.direction !== "neutral" ? "put it in neutral" : undefined : ["direction", "tip"].includes(setting) && !["neutral", "off"].includes(option) && s.set.engine !== "on" ? "start the engine" : setting === "tip" && option === "on" && s.tip < .02 && noRoom() ? "stone cannot be tipped here" : undefined;
  const run: Truck["run"] = {
    get time() { return now(); }, get settings() { return s.set; }, notes: () => s.notes, cannot,
    set(change) { for (const [id, to] of Object.entries(change)) { if (s.set[id] === to) continue; const why = cannot(id, to); if (why) { const text = `${simulation.settings.find((x) => x.id === id)!.label}: ${why}.`, last = s.notes.at(-1)!; if (last.text !== text || now() - last.t >= STANDS) happened(text, 1); continue; }
      set({ ...(to === "on" && (SWITCH as readonly string[]).includes(id) ? OFF : {}), [id]: to }); if (id === "parking-brake") happened(`The parking brake is ${to}.`); if (id === "parking-brake" || id === "direction") s.driver = false; if (id === "engine") { if (to === "off") set({ direction: "neutral", ...OFF }); else happened("The engine runs."); tell("off", to === "off", "The engine is off and the brakes hold. Start it to go on."); } } },
    steer(levers) { s.levers = controls.map((c) => clamp(Number.isFinite(levers[c.signal]) ? levers[c.signal]! : 0, c.from, 1)); },
    read() {
      const m = kg(), h = held(s.levers), last = Math.tan(s.last) / p.last, left = (l: number, b: number) => Math.atan(l * b / (1 - b * v.track / 2)) * DEG, t = (units: number) => units * UNIT * density / 1000;
      return { speed: Math.abs(s.v) * KMH, load: m / 1000, gross: (v.mass + m) / 1000, angle: s.tip * DEG, lean: Math.abs(s.roll + s.sways) * DEG, front: s.over ? 0 : s.onFront / G / 1000, rear: s.over ? 0 : s.onRear / G / 1000, tipped: t(body.state.tipped), spill: t(body.state.spilt), touches: s.touches, gear: WAY[s.set.direction!]!,
        followed: left(p.last, last), tips: s.tip * DEG, leaned: clamp(s.sways * DEG, -16, 16), lifted: s.lifted * .1, "wheel-left": s.turned[0], "wheel-right": s.turned[1], danger: s.danger,
        /* the front wheels, of as far as they go: the steering wheel turns with them */ steer: s.steer / Math.atan(p.front * p.bend), body: s.valve, throttle: s.hands.throttle, brake: s.hands.brake, horn: h.horn, go: h.go, turn: h.turn, /* in four strokes each cylinder fires once in two turns */ beat: s.engine / 60 * v.cylinders / 2, effort: s.effort, slip: Math.abs(s.slip), stirs: s.stirs };
    },
    /** The beacons on the roof turn while the body is up: our choice. */
    lamps() { const parked = s.set["parking-brake"] === "on" && Math.abs(s.v) < .05; return [...(parked ? [] : ["head"]), ...(s.brakes > .05 && !parked ? ["brake"] : []), ...(s.set.direction === "reverse" ? ["reverse"] : []), ...(s.tip > .05 ? ["beacon"] : [])]; },
    place: (): Place => ({ x: s.x, y: s.y, z: s.z, yaw: s.yaw, pitch: s.pitch, roll: s.roll }),
    world() { const b = bed(), tail = v.ahead - v.long - v.gate, half = v.wide * .45, from = body.point(b, tail, half, v.floor), to = body.point(b, tail, -half, v.floor); return { fields: [body.field()], things: [], falling: body.runs ? [{ from, to, floor: around.high((from[0] + to[0]) / 2, (from[1] + to[1]) / 2), rate: body.runs * UNIT * density / STEP / SLIDE }] : [] }; },
  };
  return { run, tick, settled, bed, boxes };
}

/** The body and its stone, from the values. `letsGo`: the angle at which the stone lets go of the steel, degrees. */
const made = (v: V, damp = false, letsGo = damp ? v.dampLetsGo : 0): Made => ({ long: v.long, wide: v.wide, side: v.side, front: v.ahead, floor: v.floor, gate: v.gate, hinge: [-v.hingeX, v.hingeZ], opens: v.opens, repose: damp ? v.dampRepose : v.repose, more: v.more, slow: v.slow, fast: v.fast, letsGo });

/** A truck in a yard where others work too, empty: a loader may fill it, and it drives off and tips. Whoever runs the yard calls the run's `go`, a sixtieth of a second at a time, and then the
 *  yard's `step`, once, for all of them. `others`: what else moves there. */
export function join(values: Values, yard: Yard, { x, y, yaw }: Stand, others: () => readonly Box[] = () => []): { run: Run; body: Body; state: State; v: V } {
  const v = given(values), { layout } = yard, state = first(v, "here", { ...layout, starts: { here: { x, y, yaw, load: 0 } } }), body = new Body(made(v)), rest = yard.solid.filter((_, i) => yard.kinds[i] !== "lorry"); state.z = layout.floor(x, y); state.notes[0]!.text = BEGINS.empty!;
  const around = { floor: layout.floor, loose: (a: number, b: number) => yard.loose(a, b), high: (a: number, b: number) => yard.high(a, b), fall: (a: number, b: number, z: number, units: number) => yard.fall(a, b, z, units), holds: (a: number, b: number) => yard.ground.at(a - yard.at.x, b - yard.at.y) >= 0, solid: [...rest, ...others()] as readonly Box[] };
  const t = truck(v, around, body, state), off = v.ahead - v.long / 2, at = (ahead: number, left: number, up: number): Place => { const c = Math.cos(state.yaw), s = Math.sin(state.yaw); return { x: state.x + ahead * c - left * s, y: state.y + ahead * s + left * c, z: state.z + up, yaw: state.yaw, pitch: 0, roll: 0 }; };
  yard.loads({ load: body.load, lorry: () => at(off, 0, 0), body: () => at(v.ahead - v.long, -v.wide / 2, v.floor), boxes: t.boxes, under: (a, b) => body.under(t.bed(), a, b), add: (a, b, units) => body.add(t.bed(), a, b, units), step() { const over = body.step(t.bed(), around); t.settled(); around.solid = [...rest, ...others()]; return over; } });
  return { run: Object.defineProperties({}, { ...Object.getOwnPropertyDescriptors(t.run), ...Object.getOwnPropertyDescriptors({ go(seconds: number) { state.due += seconds; for (; state.due >= STEP - 1e-9; state.due -= STEP) t.tick(); }, boxes: t.boxes }) }) as Run, body, state, v };
}

/** A truck and its yard from values and a start, or going on from what was kept of both; in the yard it is shown in, or in another. `letsGo`: the angle at which its stone lets go of the steel, degrees. */
export function open(values: Values, start: string, more: { lay?: Layout; letsGo?: number; kept?: { machine: State; lot: LotState } } = {}) {
  const v = given(values), damp = start === "damp", repose = damp ? v.dampRepose : v.repose, layout = more.lay ?? yard({ repose, heap: v.heap, climb: v.climb });
  const lot = new Lot(made(v, damp, more.letsGo), layout, more.kept?.lot), state = more.kept?.machine ?? first(v, start, layout);
  if (!more.kept) { const { load } = layout.starts[start] ?? Object.values(layout.starts)[0]!; if (load) lot.body.fill(load * v.payload / UNIT / (damp ? v.dampDensity : v.density)); }
  const t = truck(v, lot, lot.body, state), run: Run = Object.defineProperties({}, { ...Object.getOwnPropertyDescriptors(t.run), ...Object.getOwnPropertyDescriptors({
    go(seconds: number) { state.due += seconds; for (; state.due >= STEP - 1e-9; state.due -= STEP) { t.tick(); if (state.steps % SLIDE === 0) { lot.step(t.bed()); t.settled(); } } },
    world: () => ({ ...t.run.world!(), fields: lot.fields(), things: layout.things }),
  }) }) as Run;
  return { run, lot, state, v, kept: { machine: state, lot: lot.state } };
}

const choice = (id: string, label: string, ...options: [string, string, (string | string[])?][]) => ({ id, label, options: options.map(([id, label, by]) => ({ id, label, ...(typeof by === "string" ? { lever: by } : by ? { by } : {}) })) });
const sees = (id: string, label: string, unit: string, from: number, to: number, digits: number, more: object = {}) => ({ id, label, unit, from, to, digits, ...more }), moves = (id: string, label: string, unit: string, from: number, to: number, joint?: string) => sees(id, label, unit, from, to, 2, { unseen: true, ...(joint ? { joint } : {}) });
export const simulation: Simulation = {
  label: "Drive and tip",
  about: "Take the wheel: drive the load out, tip it over the tail, creep forward while it runs, and lower the body before you drive on.",
  note: "For understanding and first practice. Nobody learns to drive a real truck from it alone.",
  misses: [
    "Nothing is felt: no seat that sways, no frame that twists. A driver feels the lean before they see it.",
    "How far it leans before it falls rests on our own estimate of its springs; no open source states them. Never take a safe slope from here.",
    "The stone is a surface that slides, not single stones: no large one jams the tailgate.",
    "Only the yard's own ground takes stone. What is tipped far outside is counted but not drawn.",
    "The wheels never slide sideways: in a bend taken too fast it goes wide or falls over.",
    "Gears change by themselves and are only heard. Tyres, brakes and engine never get hot.",
    "Steel that touches the wall stops dead. Nothing is dented, and the truck pushes no stone away.",
  ],
  needs, controls,
  settings: [
    choice("direction", "Direction", ["forward", "Forward", ["KeyF", "button5"]], ["neutral", "Neutral", ["KeyN", "button11"]], ["reverse", "Reverse", ["KeyR", "button4"]]),
    choice("parking-brake", "Parking brake", ["on", "On", ["KeyP", "button10"]], ["off", "Off", ["KeyP", "button10"]]),
    { glyph: "pose-tip", ...choice("tip", "Tip", ["on", "On", "own 1"], ["off", "Off"]) },
    { glyph: "arms-down", ...choice("lower", "Lower", ["on", "On", "own 2"], ["off", "Off"]) },
    { short: "Axle", ...choice("last-axle", "Last axle", ["auto", "Lifts when empty"], ["down", "Down"]) },
    choice("engine", "Engine", ["off", "Engine off", ["Escape"]], ["on", "Runs", ["Escape"]]),
  ],
  readings: [
    sees("speed", "Speed", "km/h", 0, 80, 1, { simple: true }), sees("load", "Load in the body", "t", 0, 25, 1, { short: "Load", part: "tipper-body", simple: true }), sees("gross", "Whole truck", "t", 10, 40, 1, { short: "Whole", marks: [{ need: "gross", label: "allowed on the road" }] }),
    sees("angle", "Body angle", "deg", 0, 50, 0, { short: "Body", part: "tipper-body", simple: true }), sees("lean", "Lean to the side", "deg", 0, 20, 1, { short: "Lean", part: "frame" }), sees("front", "On the front axle, about", "t", 0, 12, 1, { short: "Front", part: "front-axle" }), sees("rear", "On the rear axles, about", "t", 0, 30, 1, { short: "Rear", part: "driven-axles" }), sees("tipped", "Tipped", "t", 0, 40, 1, { short: "Tipped", part: "tailgate" }),
    moves("spill", "Stone spilt beside the body", "t", 0, 20), moves("touches", "Touched the wall", "count", 0, 20), moves("gear", "Direction, below nought in reverse", "1", -1, 1), moves("danger", "Of what makes it fall over, how much is there", "1", 0, 1),
    moves("followed", "Left wheel of the last axle", "deg", -30, 20, "J_steer_last_left"), moves("tips", "Body", "deg", 0, 50, "J_tip"), moves("leaned", "Lean on the springs", "deg", -16, 16, "J_lean"), moves("lifted", "Last axle, lifted", "m", 0, .1, "J_last_axle"), moves("wheel-left", "Left wheels", "turn", -.5, .5, "J_wheel_left"), moves("wheel-right", "Right wheels", "turn", -.5, .5, "J_wheel_right"),
    moves("beat", "Cylinders that fire in a second", "Hz", 0, 120), moves("effort", "How hard the engine works, of what it can", "1", 0, 1), moves("slip", "Tyres run on the ground", "m/s", 0, 5), moves("stirs", "Stone that runs out", "kg/s", 0, 5e3),
    ...controls.map((c) => moves(c.signal, c.label, "1", c.from, 1)),
  ],
  starts: [{ id: "loaded", label: "Full, in the yard" }, { id: "empty", label: "Empty, in the yard" }, { id: "hill", label: "Full, on the hill" }, { id: "damp", label: "A damp load that hangs" }],
  speeds: [1],
  sounds: { beat: "beat", effort: "effort", rolls: "speed", slips: "slip", gravel: "stirs", knock: "touches", horn: "horn", back: "gear" },
  dash: { on: "S_main_screen", reads: ["load", "gross"], back: "gear" },
  begin: (values, start) => open(values, start).run,
};
