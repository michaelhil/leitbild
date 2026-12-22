// One patrol car on a level road: what engine, brakes, tyres and hands make of its pedals and its wheel. It reads no clock, no file and no default: all it knows arrives as values, and
// all that decides how it goes on stands in one plain record (State). SI units inside. x forward, y left, z up from the ground under the middle of the rear axle.
import { HAND, refused, STANDS, type Control, type Need, type Note, type Place, type Run, type Settings, type Simulation, type Values, type World } from "../../shared/simulation.ts";
import { BEGIN, ROAD, SOLIDS, world } from "../practice-road.ts";
import { overlap } from "../wheel-loading/yard.ts";

const n = (fact: string, unit: string, least: number, most: number, more: Pick<Need, "own"> = {}): Need => ({ fact, unit, least, most, ...more }), own = { own: true } as const;
const needs = {
  mass: n("mass", "kg", 800, 6e3), base: n("wheelbase", "m", 2, 5), track: n("track", "m", 1, 2.5), tyre: n("tyre-width", "m", .1, .5), roll: n("tyre-radius", "m", .2, .6), circle: n("turning-circle", "m", 8, 20), length: n("length", "m", 3, 8), overhang: n("front-overhang", "m", .3, 2), width: n("width", "m", 1, 3), height: n("height", "m", 1, 4),
  power: n("power", "W", 3e4, 1e6), top: n("top-speed", "m/s", 10, 90), along: n("grip-along", "1", .05, 1.5), grip: n("grip", "1", .05, 1.5), air: n("air-area", "m2", 0, 10),
  crew: n("crew-mass", "kg", 0, 600, own), gears: n("drive-share", "1", .5, 1, own), spins: n("turning-mass", "1", 0, .3, own), pull: n("pull-most", "N", 1e3, 1e5, own), builds: n("push-builds", "s", .02, 2, own), back: n("reverse-speed", "m/s", 1, 20, own), holds: n("engine-holds", "m/s2", 0, 3, own), brakes: n("brake-builds", "s", .02, 1, own), parks: n("parking-brake", "m/s2", 1, 9, own), bendShare: n("brake-in-bend", "1", .3, 1, own), rolling: n("rolling", "1", 0, .1, own), wet: n("wet", "1", .1, 1, own), reaction: n("reaction", "s", .3, 3, own), atOnce: n("at-once", "m", 1, 30, own),
  rate: n("steer-rate", "rad", .1, 5, own), answers: n("answers", "s", .01, 1, own), beyond: n("beyond", "1", 1, 3, own),
  cylinders: n("cylinders", "1", 1, 16, own), idle: n("idle-speed", "rpm", 300, 1500, own), shifts: n("shift-speed", "rpm", 1000, 7e3, own),
  pace: n("driver-speed", "m/s", 1, 40, own), paceBlue: n("driver-speed-blue", "m/s", 1, 60, own), paceBack: n("driver-speed-back", "m/s", .3, 10, own), bends: n("driver-bend", "m/s2", .3, 8, own),
} satisfies Record<string, Need>;
export type V = { readonly [K in keyof typeof needs]: number };

/** Seconds a step takes. */
export const STEP = 1 / 120; const G = 9.81, DEG = 180 / Math.PI, KMH = 3.6;
/** From one gear to the next it goes so many times faster, and the first ends at so many m/s; only heard. */ const GEAR = 1.45, FIRST = 4, GEARS = 8;
/** The stop line of the practice road, and how far before it somebody who has to stand may stand, m. */ const LINE = 120, BEFORE = 8;
const clamp = (x: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, x)), towards = (x: number, to: number, by: number) => x < to ? Math.min(to, x + by) : Math.max(to, x - by);

/** The levers, in the order in which the record keeps them. */
export const controls: readonly Control[] = [
  { signal: "steer", label: "Steering wheel", ends: ["Right", "Left"], from: -1, by: [["KeyD", "axis0", "station:joy_L.x"], ["KeyA", "-axis0", "-station:joy_L.x"]] },
  { signal: "throttle", label: "Accelerator", ends: ["Up", "Down"], from: 0, by: [[], ["KeyW", "button7", "station:pedal_3"]] },
  { signal: "brake", label: "Brake", ends: ["Up", "Down"], from: 0, by: [[], ["Space", "button6", "station:pedal_2"]], simple: true },
  { signal: "horn", label: "Horn", ends: ["Off", "On"], from: 0, by: [[], ["KeyH", "button1"]] },
  // the simple way: where to; a careful driver moves wheel, pedals and direction
  { signal: "go", label: "Go", ends: ["Back", "Forward"], from: -1, by: [["ArrowDown"], ["ArrowUp"]], stick: "Drive", glyphs: ["drive-back", "drive-ahead"] },
  { signal: "turn", label: "Turn", ends: ["Right", "Left"], from: -1, by: [["ArrowRight"], ["ArrowLeft"]], stick: "Drive", glyphs: ["steer-right", "steer-left"] },
];
type Levers = { steer: number; throttle: number; brake: number; horn: number; go: number; turn: number };
const held = (a: readonly number[]): Levers => ({ steer: a[0]!, throttle: a[1]!, brake: a[2]!, horn: a[3]!, go: a[4]!, turn: a[5]! });

export const STARTS: Readonly<Record<string, { label: string; wet?: true; text: string }>> = {
  dry: { label: "Dry road", text: "A straight of 350 m, a stop line, and a bend of 50 m radius. The task is not urgent: the blue lights are off." },
  wet: { label: "Wet road", wet: true, text: "The road is wet. It stops much later, and runs wide sooner." },
};
/** All that decides how it goes on. */
export interface State {
  steps: number; due: number; set: Settings; levers: number[]; /** Wheel and pedals as the car has them: a person's, or those of the simple way's driver. */ hands: { steer: number; throttle: number; brake: number }; driver: boolean; notes: Note[]; told: Record<string, number>; wet: boolean;
  x: number; y: number; yaw: number; /** Speed, m/s, below nought in reverse; the front wheels, rad to the left; the bend it drives, 1/m; wheels, turns. */ v: number; steer: number; bend: number; turned: number[];
  /** The push that has built up, N; how far the brakes are on, 0 to 1; what the tyres give, of what they could, 0 to 1; how much wider it goes than its wheels point, 1/m. */ push: number; brakes: number; used: number; wide: number; gear: number; engine: number; effort: number;
  /** It stood before the stop line since it last crossed it; blows. */ stood: boolean; touches: number; touching: boolean;
}

/** The tightest bend, 1/m: the outer front tyre's outer edge runs on the stated circle. */
const tightest = (v: V) => 1 / (Math.sqrt((v.circle / 2) ** 2 - v.base ** 2) - v.track / 2 - v.tyre / 2);
export function given(values: Values): V {
  const wrong = refused(needs, values), v = values as unknown as V; if (!wrong.length && !(tightest(v) > 0)) wrong.push(`${needs.circle.fact}: no car this long turns in so small a circle`);
  if (wrong.length) throw new Error(`The simulation cannot run:\n  ${wrong.join("\n  ")}`); return v;
}
export const first = (v: V, start: string): State => {
  const s = STARTS[start] ?? STARTS.dry!; return { steps: 0, due: 0, set: { direction: "neutral", "parking-brake": "on", blue: "off", indicator: "off" }, levers: controls.map(() => 0), hands: { steer: 0, throttle: 0, brake: 0 }, driver: true, notes: [{ t: 0, over: 0, text: s.text }], told: {}, wet: !!s.wet, ...BEGIN.road, v: 0, steer: 0, bend: 0, turned: [0, 0, 0, 0], push: 0, brakes: 1, used: 0, wide: 0, gear: 0, engine: v.idle, effort: 0, stood: false, touches: 0, touching: false };
};
const WAY: Record<string, number> = { forward: 1, neutral: 0, reverse: -1 };

export function machine(v: V, s: State): Run {
  const m = v.mass + v.crew, share = s.wet ? v.wet : 1, along = v.along * share * G, side = v.grip * share * G, most = Math.atan(v.base * tightest(v)), now = () => Math.round(s.steps * STEP * 100) / 100, set = (change: Settings) => { s.set = { ...s.set, ...change }; };
  const happened = (text: string, grave?: 1 | 2) => { s.notes.push({ t: now(), text, ...(grave ? { grave } : {}), over: now() }); };
  /** Said of a trouble: told when it comes, over when it is gone, and the same one still when it is back before anybody can have thought it gone. */
  const tell = (id: string, so: boolean, text: string, grave: 1 | 2 = 1) => { const q = s.notes[s.told[id] ?? -1], t = now(); if (!so) { if (q && q.over === undefined) q.over = t; } else if (q && (q.over === undefined || t - q.over < STANDS)) delete q.over; else { s.told[id] = s.notes.length; s.notes.push({ t, text, grave }); } };
  /** Ways, m: with the foot on the brake, the air helping, and with the second before it. */ const air = .6 * v.air / m, brakes = (u: number) => u * v.brakes / 2 + Math.log(1 + air * u * u / (along + v.rolling * G)) / (2 * air), stops = (u: number) => u * v.reaction + brakes(u);
  /** How far the front wheels may turn for this push to the side, rad. */ const angle = (push: number) => Math.atan(v.base * Math.min(tightest(v), push / Math.max(.01, s.v * s.v)));

  /** The simple way: two levers say where to, and a careful driver has wheel, pedals and direction until somebody else takes one of them. The driver slows down for a bend, and stops when told nothing more. */
  function driver(h: Levers) {
    const { hands } = s; if (Math.max(Math.abs(h.steer), h.throttle) > .1) s.driver = false; else if (Math.max(Math.abs(h.go), Math.abs(h.turn)) > .1) s.driver = true;
    if (!s.driver) { hands.steer = h.steer; hands.throttle = h.throttle; hands.brake = h.brake; return; }
    const u = Math.abs(s.v), goes = Math.abs(h.go) > .1 && h.brake < .1, rolls = u > .05, pulls = goes && !(rolls && s.v * h.go < 0), bends = Math.min(v.bends, side * .6), /* the bend that is asked for, 1/m: a little of the lever is a wide one; held all the way it slows down, and the bend gets tighter as it does */ asked = tightest(v) * h.turn * h.turn, bent = Math.max(Math.abs(Math.tan(s.steer)) / v.base, asked), pace = Math.min(h.go < 0 ? v.paceBack : s.set.blue === "off" ? v.pace : v.paceBlue, Math.sqrt(bends / Math.max(1e-4, bent))) * Math.abs(h.go);
    const to = pulls ? h.go > 0 ? "forward" : "reverse" : rolls ? s.set.direction! : "neutral"; if (s.set.direction !== to || pulls && s.set["parking-brake"] === "on") set({ direction: to, ...(pulls ? { "parking-brake": "off" } : {}) });
    const want = { steer: Math.sign(h.turn) * Math.min(Math.atan(v.base * asked), angle(bends)) / most, throttle: pulls ? clamp((pace - u) * .5, 0, .8) : 0, brake: Math.max(h.brake, goes ? pulls ? clamp((u - pace - .3) * .25, 0, .35) : .4 : rolls ? .35 : 0) };
    for (const k of ["steer", "throttle", "brake"] as const) { const from = hands[k], aim = want[k]; hands[k] = towards(from, aim, STEP / (Math.abs(aim) < Math.abs(from) ? HAND.fall : HAND.rise)); }
  }

  /** Engine, brakes and tyres: one grip for both, so that who brakes has less left for the bend. */
  function drive() {
    const { throttle, brake } = s.hands, parked = s.set["parking-brake"] === "on", want = WAY[s.set.direction!]!, u = Math.abs(s.v), against = want !== 0 && s.v * want < -.3, way = parked || against ? 0 : want, cap = way < 0 ? v.back : v.top;
    const asks = way ? throttle * clamp((cap - u) / .5, 0, 1) * Math.min(v.pull, v.power * v.gears / Math.max(u, 1)) : 0; s.push = asks < s.push ? asks : s.push + (asks - s.push) * STEP / (STEP + v.builds);
    // the front wheels: hands turn them no further than a little past what the grip can use, and back three times as fast
    const far = s.driver ? most : Math.min(most, angle(side) * v.beyond), aim = s.hands.steer * far, home = Math.abs(aim) < Math.abs(s.steer) || aim * s.steer < 0; s.steer = towards(s.steer, aim, v.rate * Math.min(1, 6 / Math.max(u, .1)) * (home ? 3 : 1) * STEP);
    const points = Math.tan(s.steer) / v.base, wants = u * u * Math.abs(points), steers = clamp(wants / side * 2, 0, 1);
    s.brakes = towards(s.brakes, against ? Math.max(brake, .5) : brake, STEP / v.brakes); const force = Math.min(along * (1 - (1 - v.bendShare) * steers), s.brakes * along), pull = way * Math.min(s.push / m, along), stands = u < .05 && throttle < .05;
    const tyres = Math.min(along, force + (parked ? v.parks : 0) + (way && throttle < .05 ? v.holds * clamp(u / 3, 0, 1) : 0)), slows = tyres + (stands ? 1 : 0) + v.rolling * G + air * s.v * s.v, heavier = 1 + (force > 0 ? 0 : v.spins), w = s.v + pull / heavier * STEP, b = slows / heavier * STEP; s.v = Math.abs(w) <= b ? 0 : w - Math.sign(w) * b;
    // what is left of the grip holds the bend; if that is not enough the car goes wider than its wheels point
    const lengthways = Math.min(1, Math.max(u > .1 ? tyres : 0, Math.abs(pull)) / along), left = side * Math.sqrt(Math.max(.05, 1 - lengthways ** 2)), limit = left / Math.max(.01, s.v * s.v), bend = clamp(points, -limit, limit); s.wide = Math.abs(points) - Math.abs(bend); s.bend += (bend - s.bend) * STEP / (STEP + v.answers); s.used = Math.min(1, Math.hypot(lengthways, u * u * s.bend / side));
    const tops = FIRST * GEAR ** s.gear; if (u > tops && s.gear < GEARS - 1) s.gear++; else if (s.gear && u < tops / GEAR * .75) s.gear--; const hums = way ? Math.max(v.idle, u / (FIRST * GEAR ** s.gear) * v.shifts) : v.idle + throttle * 1500; s.engine += (hums - s.engine) * STEP / (STEP + .15); s.effort = clamp(way ? s.push * Math.max(u, 1) / v.power : throttle * .2, 0, 1);
    const idle = s.set.direction === "neutral"; tell("neutral", !s.driver && throttle > .1 && idle && u < 1, "It is in neutral. Choose forward or reverse."); tell("parked", !s.driver && throttle > .1 && !idle && parked, "The parking brake is on. Let it off.");
    tell("wide", s.wide > .08 * Math.abs(points) && u > 4, "It runs wide: the tyres can give no more. Ease the pedals and the wheel.", 2);
  }
  /** On along its bend, no tyre sideways; steel does not go into a wall. */
  function goOn() {
    const { x, y, yaw } = s, way = s.v * STEP, mid = yaw + way * s.bend / 2; s.x += way * Math.cos(mid); s.y += way * Math.sin(mid); s.yaw += way * s.bend;
    const middle = v.base + v.overhang - v.length / 2, box = { x: s.x + middle * Math.cos(s.yaw), y: s.y + middle * Math.sin(s.yaw), yaw: s.yaw, a: v.length / 2, b: v.width / 2, lo: .2, hi: v.height }, deep = Math.max(...SOLIDS.map((q) => overlap(box, q))), was = Math.max(...SOLIDS.map((q) => overlap({ ...box, x: x + middle * Math.cos(yaw), y: y + middle * Math.sin(yaw), yaw }, q)));
    if (deep > 0 && deep > was) { Object.assign(s, { x, y, yaw, v: 0 }); if (!s.touching) { s.touching = true; s.touches++; } } else if (deep <= 0) s.touching = false; tell("touch", s.touching, "It has hit something. Drive the other way.", 2);
    // left and right in front, left and right behind
    [[1, v.base], [-1, v.base], [1, 0], [-1, 0]].forEach(([q, a], i) => { const on = 1 - q! * s.bend * v.track / 2, at = s.turned[i]! + way * Math.sign(on || 1) * Math.hypot(on, a! * s.bend) / (2 * Math.PI * v.roll); s.turned[i] = at - Math.round(at); });
    line(x);
  }
  /** The stop line: who has no blue lights stands before it; who has them must be able to stop at once. */
  function line(before: number) {
    const nose = v.base + v.overhang, here = Math.abs(s.y + ROAD.radius) < ROAD.wide / 2 && Math.cos(s.yaw) > .8, was = before + nose, is = s.x + nose; if (!here) return; if (Math.abs(s.v) < .3 && is < LINE + .5 && is > LINE - BEFORE) s.stood = true;
    if (was < LINE && is >= LINE) { const u = s.v, far = stops(u); if (s.set.blue === "off") happened(s.stood ? "You stood before the line. Good." : "You passed the stop line without standing. Only blue lights allow that, and only slowly.", s.stood ? undefined : 1); else happened(far <= v.atOnce ? "Slow enough at the line: you could have stopped at once." : `Too fast at the line. At red you must be able to stop at once; from ${Math.round(u * KMH)} km/h it takes ${Math.round(far)} m.`, far <= v.atOnce ? undefined : 1); s.stood = false; }
  }
  return {
    get time() { return now(); }, get settings() { return s.set; }, notes: () => s.notes, cannot: () => undefined,
    set(change) {
      for (const [id, to] of Object.entries(change)) {
        if (s.set[id] === to) continue; set({ [id]: to }); if (id === "parking-brake" || id === "direction") s.driver = false; if (id === "parking-brake") happened(`The parking brake is ${to}.`);
        if (id === "blue") happened(to === "off" ? "Blue lights off: you drive like everybody else." : to === "siren" ? "Siren on. Use it only where the lights are not enough." : "Blue lights on: you ask others for free way.");
      }
    },
    steer(levers) { s.levers = controls.map((c) => clamp(Number.isFinite(levers[c.signal]) ? levers[c.signal]! : 0, c.from, 1)); },
    go(seconds) { s.due += seconds; for (; s.due >= STEP - 1e-9; s.due -= STEP) { s.steps++; driver(held(s.levers)); drive(); goOn(); } if (!Number.isFinite(s.x + s.y + s.v + s.yaw + s.steer)) throw new Error("the simulation lost its numbers"); },
    read() {
      const h = held(s.levers), u = Math.abs(s.v); return {
        speed: u * KMH, stops: u < .1 ? 0 : stops(u), braking: u < .1 ? 0 : brakes(u), used: s.used * 100, touches: s.touches, gear: WAY[s.set.direction!]!, siren: s.set.blue === "siren" ? 1 : 0, slip: s.wide * u * u,
        "front-left": s.turned[0]!, "front-right": s.turned[1]!, "rear-left": s.turned[2]!, "rear-right": s.turned[3]!, steer: s.steer / most, throttle: s.hands.throttle, brake: s.hands.brake, horn: h.horn, go: h.go, turn: h.turn, beat: s.engine / 60 * v.cylinders / 2, effort: s.effort,
      };
    },
    lamps() { const u = Math.abs(s.v), parked = s.set["parking-brake"] === "on"; return [...(parked ? [] : ["head"]), ...(s.brakes > .05 && !(parked && u < .05) ? ["brake"] : []), ...(s.set.direction === "reverse" ? ["reverse"] : []), ...(s.set.blue === "off" ? [] : ["blue"]), ...(s.set.indicator === "off" ? [] : [s.set.indicator!])]; },
    place: (): Place => ({ x: s.x, y: s.y, z: 0, yaw: s.yaw, pitch: 0, roll: 0 }), world: () => PLACE,
  };
}
/** The practice road with posts beside it, 25 m apart, by which speed is seen. */
const PLACE: World = world(Array.from({ length: Math.floor(ROAD.straight / 25) + 1 }, (_, i) => -ROAD.straight / 2 + 25 * i).flatMap((x, i) => [-1, 1].map((q) => ({ id: `post-${i + 1}-${q > 0 ? "left" : "right"}`, is: "mark-post", at: { x, y: -ROAD.radius + q * (ROAD.wide / 2 + .8), z: 0, yaw: 0, pitch: 0, roll: 0 }, boxes: [{ at: [0, 0, .5] as const, size: [.1, .12, 1] as const }] }))));

/** A car on the road from values and a start, or going on from what was kept. */
export function open(values: Values, start: string, kept?: State) { const v = given(values), state = kept ?? first(v, start); return { run: machine(v, state), state, v }; }

const choice = (id: string, label: string, ...options: [string, string, string[]?][]) => ({ id, label, options: options.map(([id, label, by]) => ({ id, label, ...(by ? { by } : {}) })) });
const sees = (id: string, label: string, unit: string, from: number, to: number, digits: number, more: object = {}) => ({ id, label, unit, from, to, digits, ...more }), moves = (id: string, label: string, unit: string, from: number, to: number, joint?: string) => sees(id, label, unit, from, to, 2, { unseen: true, ...(joint ? { joint } : {}) });
export const simulation: Simulation = {
  label: "Drive",
  about: "Take the wheel: drive the straight, stop at the line, and see how fast the bend can be taken, with and without blue lights.",
  note: "For understanding and first practice. Nobody learns emergency driving from it alone. The car is made up and has nothing to do with the police.",
  misses: [
    "Nothing is felt: no seat, no pedal that shakes when the brakes work at their limit.",
    "When the tyres can give no more it always runs wide. A real car can also swing its tail out and spin.",
    "The body does not lean or dip, and nothing in the boot moves.",
    "There is no other traffic here, and nobody who gives way. On the Norway page there is; there the car keeps to gentler limits and never runs wide.",
    "The speeds with and without blue lights are our own choice for practice, not rules of the police.",
    "Gears change by themselves and are only heard. Tyres and brakes never get hot.",
  ],
  needs, controls,
  settings: [
    choice("direction", "Direction", ["forward", "Forward", ["KeyF", "button5"]], ["neutral", "Neutral", ["KeyN", "button3"]], ["reverse", "Reverse", ["KeyR", "button4"]]),
    choice("parking-brake", "Parking brake", ["on", "On", ["KeyP", "button2"]], ["off", "Off", ["KeyP", "button2"]]),
    { short: "Blue", ...choice("blue", "Blue lights", ...(["off:Off", "on:On", "siren:With siren"].map((x) => [...x.split(":"), ["KeyB", "Digit1", "button12"]]) as [string, string, string[]][])) },
    choice("indicator", "Indicator", ["left", "Left", ["KeyQ", "button14"]], ["off", "Off", ["KeyX", "button13"]], ["right", "Right", ["KeyE", "button15"]]),
  ],
  readings: [
    sees("speed", "Speed", "km/h", 0, 180, 0, { simple: true }), sees("stops", "Stops in, with a second to react", "m", 0, 200, 0, { short: "Stops in", simple: true }), sees("braking", "Of that with the foot on the brake", "m", 0, 160, 0, { short: "Braking" }), sees("used", "Grip in use", "%", 0, 100, 0, { short: "Grip", part: "wheel" }),
    moves("touches", "Hit something", "count", 0, 20), moves("gear", "Direction, below nought in reverse", "1", -1, 1), moves("siren", "Siren", "1", 0, 1), moves("slip", "Goes wide", "m/s2", 0, 10),
    moves("front-left", "Front left wheel", "turn", -.5, .5, "J_wheel_front_left"), moves("front-right", "Front right wheel", "turn", -.5, .5, "J_wheel_front_right"), moves("rear-left", "Rear left wheel", "turn", -.5, .5, "J_wheel_rear_left"), moves("rear-right", "Rear right wheel", "turn", -.5, .5, "J_wheel_rear_right"),
    moves("beat", "Cylinders that fire in a second", "Hz", 0, 200), moves("effort", "How hard the engine works, of what it can", "1", 0, 1), ...controls.map((c) => moves(c.signal, c.label, "1", c.from, 1)),
  ],
  starts: Object.entries(STARTS).map(([id, { label }]) => ({ id, label })),
  speeds: [1],
  sounds: { beat: "beat", effort: "effort", rolls: "speed", slips: "slip", knock: "touches", horn: "horn", siren: "siren" },
  begin: (values, start) => open(values, start).run,
};
