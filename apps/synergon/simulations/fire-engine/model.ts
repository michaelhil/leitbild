// One fire engine on the practice road: what engine, brakes, springs, wheels and water make of its levers and pedals, and what it does at a scene. It reads no clock, no file
// and no default: all it knows arrives as values, and all that decides how it goes on stands in one plain record (State). SI units inside, but water in litres. x forward, y left,
// z up from the ground under the middle of the rear axle. Its motion follows the tipper truck's (../truck-hauling/model.ts): the driver of the simple way, the push and the lean are written
// after it, for two axles, a level road and fewer things to do. Its own: the weight goes with the water, how slippery the road is, and the pump, which takes the engine from the wheels.
import { HAND, refused, STANDS, type Control, type Need, type Note, type Place, type Run, type Settings, type Simulation, type Values } from "../../shared/simulation.ts";
import { overlap, type Box } from "../wheel-loading/yard.ts";
import { BEGIN, HYDRANTS, SOLIDS, world } from "../practice-road.ts";

const n = (fact: string, unit: string, least: number, most: number, more: Pick<Need, "own" | "as"> = {}): Need => ({ fact, unit, least, most, ...more }), own = { own: true } as const, list = { own: true, as: "list" } as const;
const needs = {
  // the vehicle: weights, axles, outline
  mass: n("mass", "kg", 3e3, 4e4), front: n("front-axle-load", "kg", 1e3, 2e4), gross: n("gross-limit", "t", 5, 60), base: n("wheelbase", "m", 2, 8), track: n("track", "m", 1, 3), rearTrack: n("rear-track", "m", 1, 3), tyre: n("tyre-width", "m", .1, 1), roll: n("axle-height", "m", .2, 1.5), circle: n("turning-circle", "m", 8, 40),
  length: n("length", "m", 4, 20), overhang: n("front-overhang", "m", .3, 4), width: n("width", "m", 1, 4), height: n("height", "m", 1.5, 5),
  // what drives and holds it
  power: n("power", "W", 5e4, 2e6), top: n("top-speed", "m/s", 5, 60), slows: n("retarder", "W", 0, 2e6), eases: n("ease", "m/s2", 0, 3, own),
  // water and crew
  water: n("water", "l", 100, 2e4), tankX: n("tank-middle", "m", -4, 8), crew: n("crew", "count", 1, 12), nozzle: n("nozzle-flow", "l/min", 1, 5e3), hydrant: n("hydrant-flow", "l/min", 1, 2e4),
  // what is assumed of it
  gears: n("drive-share", "1", .5, 1, own), pull: n("pull-most", "N", 1e4, 1e6, own), back: n("reverse-speed", "m/s", 1, 15, own), cylinders: n("cylinders", "1", 1, 24, own), pushes: n("push-builds", "s", .05, 3, own), idle: n("idle-speed", "rpm", 300, 1500, own), pumps: n("pump-speed", "rpm", 300, 3e3, own), shifts: n("shift-speed", "rpm", 900, 3e3, own), tops: n("gear-ends", "m/s", 1, 60, list), brake: n("brake", "m/s2", 1, 9, own), builds: n("brake-builds", "s", .05, 2, own),
  rolling: n("rolling", "1", 0, .1, own), air: n("air-area", "m2", 0, 30, own), dry: n("grip-dry", "1", .05, 1.2, own), wet: n("grip-wet", "1", .05, 1.2, own), snow: n("grip-snow", "1", .05, 1.2, own), rate: n("steer-rate", "rad", .05, 2, own),
  low: n("dry-middle", "m", .3, 3, own), waterZ: n("water-middle", "m", .3, 3, own), tall: n("tank-height", "m", .1, 3, own), half: n("half-base", "m", .4, 2, own), stiff: n("lean-moment", "N.m", 1e3, 1e6, own), warns: n("bend-warns", "m/s2", .5, 9, own),
  person: n("person", "kg", 40, 200, own), crewX: n("crew-place", "m", -4, 10, own), crewZ: n("crew-height", "m", .3, 4, own),
  reach: n("hydrant-reach", "m", 1, 500, own), lays: n("supply-time", "s", 0, 3600, own), lowAt: n("water-low", "1", 0, 1, own),
  pace: n("driver-speed", "m/s", .5, 30, own), paceBlue: n("driver-speed-blue", "m/s", .5, 40, own), paceBack: n("driver-speed-back", "m/s", .3, 8, own), bends: n("driver-bend", "m/s2", .2, 5, own),
} satisfies Record<string, Need>;
type Lists = "tops"; export type V = { readonly [K in Exclude<keyof typeof needs, Lists>]: number } & { readonly [K in Lists]: readonly number[] };

/** Seconds a step takes. */ export const STEP = 1 / 120; const G = 9.81, DEG = 180 / Math.PI, KMH = 3.6;
/** So much air between it and what it touched, and it no longer touches, m. */ const AIR = .1;
/** It changes down when it is so far below the end of the gear before. */ const BELOW = .75;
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

/** All that decides how it goes on. */
export interface State {
  steps: number; due: number; set: Settings; road: "dry" | "wet" | "snow"; levers: number[]; /** Wheel and pedals as the vehicle has them: a person's, or those of the simple way's driver, who has them until somebody else takes one. */ hands: { steer: number; throttle: number; brake: number }; driver: boolean; notes: Note[]; told: Record<string, number>;
  x: number; y: number; yaw: number; /** Speed, m/s, and how fast the driven wheels run on the ground beside it. */ v: number; slip: number; /** Front wheels, rad to the left. */ steer: number; /** Left and right wheels, turns. */ turned: [number, number]; /** How far the brakes are on, 0 to 1. */ brakes: number;
  /** Lean against the ground, left side up, rad, and how fast it grows; what the springs give of it: the rest is wheels that have left the ground; of what makes it fall, how much is there: 1 is all. */ lean: number; leans: number; sways: number; danger: number; /** It lies, or is falling, on its right side (1) or its left (-1). */ over: number; roll: number; z: number;
  /** Weight on the rear axle, N; how fast it speeds up, m/s2; the push that has built up, N; the engine: speed, rpm, and how hard it works, 0 to 1. */ onRear: number; surge: number; gear: number; pull: number; engine: number; effort: number; touches: number; touching: boolean;
  /** Water in the tank, l; what the hoses give and what the hydrant gives, l/min; seconds until its hose is laid; the rear hatch, 0 to 1. */ water: number; gives: number; fills: number; laying: number; hatch: number;
}
/** What is worked out once from the values. The outer edge of the outer front tyre runs on the stated circle. */
const plan = (v: V) => ({ bend: 1 / (Math.sqrt((v.circle / 2) ** 2 - v.base ** 2) - v.track / 2 - v.tyre / 2), bumper: v.base + v.overhang, end: v.base + v.overhang - v.length, stiff: v.stiff * DEG, full: v.gross * 1000, dryX: v.front * v.base / v.mass });

/** The values, checked one by one and against each other. */
export function given(values: Values): V {
  const wrong = refused(needs, values), v = values as unknown as V;
  if (!wrong.length) { if (v.front >= v.mass) wrong.push(`${needs.front.fact}: more than the whole vehicle weighs`); if (!(plan(v).bend > 0)) wrong.push(`${needs.circle.fact}: no vehicle this long turns in so small a circle`); }
  if (wrong.length) throw new Error(`The simulation cannot run:\n  ${wrong.join("\n  ")}`); return v;
}

const WAY: Record<string, number> = { forward: 1, neutral: 0, reverse: -1 };
/** Where it can begin: with how much of its water, on what road, and doing what. */
export const STARTS: Readonly<Record<string, { label: string; water: number; road: "dry" | "wet" | "snow"; at: { x: number; y: number; yaw: number }; blue?: "on"; text: string }>> = {
  dry: { label: "On the way out, dry road", water: 1, road: "dry", at: BEGIN.road, blue: "on", text: "Full tank, the crew on board. Try the bend at 40 km/h, then faster." },
  wet: { label: "On the way out, wet road", water: 1, road: "wet", at: BEGIN.road, blue: "on", text: "A wet road: it stops later, and slides wide before it falls over." },
  snow: { label: "On the way out, snow", water: 1, road: "snow", at: BEGIN.road, blue: "on", text: "Hard snow: pull away gently, and brake long before the bend." },
  scene: { label: "At the scene", water: 1, road: "dry", at: BEGIN.yard, blue: "on", text: "You have arrived. Start the pump, send the crew out, then open a nozzle. A hydrant stands behind you." },
  empty: { label: "On the way home, tank empty", water: 0, road: "dry", at: BEGIN.road, text: "The tank is empty: three tonnes less. It pulls away faster and stops sooner." },
};
export function first(v: V, start: string): State {
  const s = STARTS[start] ?? STARTS.dry!; return {
    steps: 0, due: 0, set: { direction: "neutral", "parking-brake": "on", blue: s.blue ?? "off", crew: "aboard", pump: "off", supply: "tank" }, road: s.road, levers: controls.map(() => 0), hands: { steer: 0, throttle: 0, brake: 0 }, driver: true, notes: [{ t: 0, over: 0, text: s.text }], told: {},
    ...s.at, v: 0, slip: 0, steer: 0, turned: [0, 0], brakes: 1, lean: 0, leans: 0, sways: 0, danger: 0, over: 0, roll: 0, z: 0, onRear: (v.mass - v.front) * G, surge: 0, gear: 0, pull: 0, engine: v.idle, effort: 0, touches: 0, touching: false, water: v.water * s.water, gives: 0, fills: 0, laying: 0, hatch: 0,
  };
}

function machine(v: V, solids: readonly Box[], s: State): Run {
  const p = plan(v), now = () => Math.round(s.steps * STEP * 100) / 100, set = (change: Settings) => { s.set = { ...s.set, ...change }; }, is = (id: string, option: string) => s.set[id] === option, pumps = () => !is("pump", "off");
  const happened = (text: string, grave?: 1 | 2) => { s.notes.push({ t: now(), text, ...(grave ? { grave } : {}), over: now() }); };
  /** Said of a trouble: told when it comes, over when it is gone, and the same one still when it is back before anybody can have thought it gone. */
  const tell = (id: string, so: boolean, text: string, grave: 1 | 2 = 1) => { const n = s.notes[s.told[id] ?? -1], t = now(); if (!so) { if (n && n.over === undefined) n.over = t; } else if (n?.text === text && (n.over === undefined || t - n.over < STANDS)) delete n.over; else { if (n) n.over ??= t; s.told[id] = s.notes.length; s.notes.push({ t, text, grave }); } };
  /** A point beside it on the ground. */ const out = (x: number, y: number): [number, number] => { const c = Math.cos(s.yaw), q = Math.sin(s.yaw); return [s.x + x * c - y * q, s.y + x * q + y * c]; };
  /** A litre weighs a kilogram. The crew are reckoned in it, also while they are out. */ const crew = v.crew * v.person, weight = () => v.mass + s.water + crew;
  const grip = v[s.road], /** From its side to the nearest hydrant, m. */ near = () => Math.min(...HYDRANTS.map((h) => { const [x, y] = out((p.bumper + p.end) / 2, 0); return Math.hypot(h.x - x, h.y - y); })) - v.length / 2;

  /** The siren has done its work where it stops. */ const parks = () => set({ "parking-brake": "on", ...(is("blue", "siren") ? { blue: "on" } : {}) });

  /** The simple way: two levers say where to, and a careful driver has wheel, pedals and direction until somebody else takes one of them. He slows down for a bend, brakes as gently as the road asks, and stops when he is told nothing more. */
  function driver(h: Levers) {
    const hands = s.hands; if (Math.max(Math.abs(h.steer), h.throttle) > .1) s.driver = false; else if (Math.max(Math.abs(h.go), Math.abs(h.turn)) > .1) s.driver = true;
    if (!s.driver) { hands.steer = h.steer; hands.throttle = h.throttle; hands.brake = h.brake; return; }
    const goes = Math.abs(h.go) > .1 && h.brake < .1, rolls = Math.abs(s.v) > .05, pulls = goes && !(rolls && s.v * h.go < 0) && !cannot("parking-brake", "off"), bent = Math.max(Math.abs(s.steer), Math.abs(h.turn) * .1), side = Math.min(v.bends, grip * G * .5), pace = Math.min(h.go < 0 ? v.paceBack : !is("blue", "off") ? v.paceBlue : v.pace, Math.sqrt(side / Math.max(1e-3, Math.tan(bent) / v.base))) * Math.abs(h.go);
    const to = pulls ? h.go > 0 ? "forward" : "reverse" : rolls ? s.set.direction! : "neutral"; if (s.set.direction !== to || pulls && is("parking-brake", "on")) set({ direction: to, ...(pulls ? { "parking-brake": "off" } : {}) }); if (!goes && !rolls && is("parking-brake", "off")) parks(); tell("held", goes && !pulls && !rolls && !s.over, `It stays where it is: ${cannot("parking-brake", "off")}.`);
    // the wheel turned as far as the speed allows, so that a held key is a bend and not a fall
    const most = Math.atan(v.base * Math.min(p.bend, side / Math.max(.01, s.v * s.v))), want = { steer: h.turn * Math.min(1, most / Math.atan(v.base * p.bend)), throttle: pulls ? clamp((pace - Math.abs(s.v)) * .8, 0, Math.min(.8, .8 * grip * s.onRear / v.pull)) : 0, brake: Math.max(h.brake, (goes ? pulls ? clamp((Math.abs(s.v) - pace - .3) * .3, 0, .5) : .5 : rolls ? .3 : 0) * grip / v.dry) };
    for (const k of ["steer", "throttle", "brake"] as const) { const from = hands[k], aim = want[k]; hands[k] = towards(from, aim, STEP / (Math.abs(aim) < Math.abs(from) ? HAND.fall : HAND.rise)); }
  }

  /** Wheels, brakes and engine along the way. */
  function drive() {
    const { throttle, brake } = s.hands, parked = is("parking-brake", "on"), want = parked ? 0 : WAY[s.set.direction!]!, against = want !== 0 && s.v * want < -.3, way = against ? 0 : want, m = weight(), W = m * G, fast = Math.abs(s.v), most = grip * s.onRear, tops = v.tops, last = tops.length - 1;
    s.gear = !way ? 0 : s.gear < last && fast > tops[s.gear]! ? s.gear + 1 : s.gear && fast < tops[s.gear - 1]! * BELOW ? s.gear - 1 : s.gear;
    // the pedal asks for a share of what the engine gives; a limiter holds the top speed; what is more than the grip spins the wheels
    const cap = way < 0 ? v.back : v.top, gives = way ? throttle * clamp((cap + .1 - fast) / .5, 0, 1) * Math.min(v.pull, v.power * v.gears / Math.max(fast, .5)) : 0; s.pull = gives < s.pull ? gives : s.pull + (gives - s.pull) * STEP / (STEP + v.pushes); const spins = s.pull > most, pull = way * Math.min(s.pull, most * (spins ? .9 : 1));
    s.slip += (way * (spins ? Math.min(3, (s.pull / most - 1) * 8) : 0) - s.slip) * STEP / (STEP + .15);
    // the parking brake holds the rear wheels only; foot off, the retarder takes speed away gently, as far as the rear wheels hold
    const stands = fast < .05 && throttle < .05, retards = way && throttle < .05 ? Math.min(v.slows / Math.max(fast, 5), v.eases * m, most * .8) * clamp((fast - .5) / 1.5, 0, 1) : 0;
    s.brakes = towards(s.brakes, Math.max(brake, stands ? 1 : 0, against ? .5 : 0), STEP / v.builds); const holds = Math.max(Math.min(s.brakes * v.brake * p.full + retards, grip * W), parked ? most : 0) + v.rolling * W + .6 * v.air * s.v * s.v;
    const u = s.v + pull / m * STEP, b = holds / m * STEP, was = s.v; s.v = Math.abs(u) <= b ? 0 : u - Math.sign(u) * b; s.surge += ((s.v - was) / STEP - s.surge) * STEP / (STEP + .1);
    const hums = pumps() ? v.pumps : way ? Math.max(v.idle, fast / tops[s.gear]! * v.shifts) : v.idle + throttle * 600; s.engine += (hums - s.engine) * STEP / (STEP + .2); s.effort = clamp(s.pull * Math.max(fast, .5) / v.power + (pumps() ? .15 + s.gives / 3000 : 0) + (way ? 0 : throttle * .3), 0, 1);
    const asks = !s.driver && throttle > .1; tell("neutral", asks && !pumps() && is("direction", "neutral"), "It is in neutral. Choose forward or reverse."); tell("parked", asks && !is("direction", "neutral") && parked, "The parking brake is on. Let it off."); tell("pumping", asks && pumps(), "The pump has the engine. Stop the pump before you drive."); tell("spin", Math.abs(s.slip) > .3, "The wheels spin. Ease the pedal.");
  }

  /** The way it goes: the rear axle does not go sideways, and a bend is no tighter than what brakes and push leave of the grip. */
  function goOn() {
    const fast = Math.abs(s.v), rate = v.rate * Math.min(1, 3 / Math.max(fast, .1)) * STEP; s.steer = towards(s.steer, s.hands.steer * Math.atan(v.base * p.bend), rate);
    const side = G * Math.sqrt(Math.max((.3 * grip) ** 2, grip * grip - (s.surge / G) ** 2)) / Math.max(.1, s.v * s.v), asks = Math.tan(s.steer) / v.base, bend = clamp(asks, -side, side); tell("wide", fast > 3 && Math.abs(asks) > 1.15 * side, "It slides wide: too fast for this road. Brake gently, and steer less.", 2);
    const way = s.v * STEP, mid = s.yaw + way * bend / 2; s.x += way * Math.cos(mid); s.y += way * Math.sin(mid); s.yaw += way * bend; for (const i of [0, 1] as const) { const at = s.turned[i] + (way * (1 + (i ? 1 : -1) * bend * v.rearTrack / 2) + s.slip * STEP) / (2 * Math.PI * v.roll); s.turned[i] = at - Math.round(at); } return bend;
  }

  /** On its wheels: how the weight lies on the rear axle, and how it leans on its springs. */
  function stand(bend: number) {
    const M = weight(), waterZ = v.waterZ - (1 - s.water / v.water) * v.tall / 2, x = (v.mass * p.dryX + s.water * v.tankX + crew * v.crewX) / M, h = (v.mass * v.low + s.water * waterZ + crew * v.crewZ) / M; s.onRear = clamp(M * (G * (1 - x / v.base) + h * s.surge / v.base), 0, M * G);
    // one spring that gives until the wheels of one side carry all; past that it turns over them
    const push = s.v * s.v * bend, turns = h * (Math.sin(s.lean) + push / G), most = M * G * v.half, inert = M * (h * h + 1), damp = .5 * Math.sqrt(p.stiff * inert); s.leans += (M * G * turns - clamp(p.stiff * s.lean, -most, most) - damp * s.leans) / inert * STEP; s.lean += s.leans * STEP;
    s.danger = Math.abs(turns) / v.half; const lifts = Math.sign(s.lean) * Math.max(0, Math.abs(s.lean) - most / p.stiff); s.roll = lifts; s.sways = s.lean - lifts; s.z = Math.abs(Math.sin(lifts)) * v.width / 2;
    const side = Math.sign(s.lean); if (h * Math.sin(Math.abs(s.lean)) > v.half * Math.cos(s.lean) && s.leans * side > 0 && lifts !== 0) { s.over = side; s.leans = Math.max(.2, Math.abs(s.leans)); set({ direction: "neutral", pump: "off", supply: "tank" }); s.gives = s.fills = 0; for (const id in s.told) tell(id, false, ""); tell("over", true, "It has fallen over. Slow down before the bend, not in it. Start again.", 2); return; }
    tell("hasty", Math.abs(push) > v.warns && s.v * s.v > 9, "Fast for this bend. A little more, and it falls over: slow down.", 2);
  }

  /** At the scene: the pump gives water from the tank or from the hydrant, and the hydrant fills the tank. */
  function works() {
    if (s.laying > 0 && (s.laying = Math.max(0, s.laying - STEP)) === 0) happened("Water from the hydrant."); const asks = is("pump", "one") ? v.nozzle : is("pump", "two") ? 2 * v.nozzle : 0, flows = is("supply", "hydrant") && !s.laying ? v.hydrant : 0;
    s.gives = s.water > 0 ? asks : Math.min(asks, flows); s.fills = s.water < v.water ? flows : Math.min(flows, s.gives); s.water = clamp(s.water + (s.fills - s.gives) / 60 * STEP, 0, v.water); s.hatch = towards(s.hatch, pumps() ? 1 : 0, STEP / 3);
    const uses = s.gives - s.fills; tell("dry", s.gives < asks, "The tank is empty and the nozzle runs dry. Get everybody out.", 2); tell("low", uses > 0 && s.water > 0 && s.water < v.lowAt * v.water, "Less than a quarter of the water is left. No hydrant yet? Get people out.", 2);
  }

  /** On its side: nothing of it works any more, and it comes to lie. */
  function fall() {
    const far = Math.abs(s.roll); s.leans = far < 1.5 ? s.leans + 5 * Math.sin(far) * STEP : 0; s.roll = clamp(s.roll + s.over * s.leans * STEP, -1.5, 1.5); s.sways = towards(s.sways, 0, .2 * STEP); s.z = Math.abs(Math.sin(s.roll)) * v.width / 2; s.v = towards(s.v, 0, 6 * STEP); s.x += s.v * Math.cos(s.yaw) * STEP; s.y += s.v * Math.sin(s.yaw) * STEP; s.engine = towards(s.engine, 0, 600 * STEP); s.effort = s.slip = 0;
  }

  /** How deep it is, with so much air around it, in each solid thing. */
  function meets(air = 0): number[] { const [x, y] = out((p.bumper + p.end) / 2, 0), all: Box = { x, y, yaw: s.yaw, a: v.length / 2 + air, b: v.width / 2 + air, lo: .1, hi: v.height }; return solids.map((q) => overlap(all, q)); }
  let deep = meets();
  /** On by a step. Nothing solid gives way: what would take it deeper in than it stood is undone, so the way out is always open. */
  function tick() {
    s.steps++; driver(held(s.levers)); const { x, y, yaw } = s; if (s.over) { fall(); if (meets().some((d, i) => d > deep[i]! + 1e-9)) Object.assign(s, { x, y, v: 0 }); return; }
    const before = s.v; drive(); const bend = goOn(), met = meets(); if (met.some((d, i) => d > deep[i]! + 1e-9)) { Object.assign(s, { x, y, yaw, v: 0, slip: 0 }); if (!s.touching) { s.touching = true; if (Math.abs(before) > .1) s.touches++; } tell("touch", true, "It touches something. Drive away from it.", 2); } else { deep = met; if (s.touching && s.steps % 4 === 0 && !meets(AIR).some((d) => d > 0)) { s.touching = false; tell("touch", false, ""); } }
    stand(bend); if (!s.over) works();
  }
  /** Why not. The order of work at a scene is in here: stand, pump on, crew out, water; and the other way round before it drives. */
  function cannot(setting: string, option: string): string | undefined {
    if (setting === "blue") return undefined; if (s.over) return "it has fallen over"; const first = is("parking-brake", "off") ? "put the parking brake on" : Math.abs(s.v) >= .1 ? "wait until it stands" : undefined, out = is("crew", "out");
    if (setting === "direction" && option !== "neutral" || setting === "parking-brake" && option === "off") return pumps() ? "stop the pump first" : is("supply", "hydrant") ? "take in the hydrant's hose first" : out ? "the crew are not on board" : undefined;
    if (setting === "crew") return first ?? (option === "out" ? undefined : is("pump", "one") || is("pump", "two") ? "shut the nozzles first" : is("supply", "hydrant") ? "take in the hydrant's hose first" : undefined);
    if (setting === "pump" && option !== "off") return first ? first : !is("direction", "neutral") ? "put it in neutral" : option !== "on" && !out ? "the crew are still on board" : undefined;
    if (setting === "supply" && option === "hydrant") return first ? first : !out ? "the crew are still on board" : near() > v.reach ? `none within ${v.reach.toFixed(0)} m` : undefined; return undefined;
  }
  const label = (id: string) => simulation.settings.find((x) => x.id === id)!.label;
  return {
    get time() { return now(); }, get settings() { return s.set; }, notes: () => s.notes, cannot,
    set(change) { for (const [id, to] of Object.entries(change)) { if (s.set[id] === to) continue; const why = cannot(id, to); if (why) { const text = `${label(id)}: ${why}.`, last = s.notes.at(-1)!; /* its key goes round: told once why no nozzle opens, it stops the pump */ if (id === "pump" && to === "one" && is("pump", "on") && last.text === text) set({ pump: "off" }); else if (last.text !== text || now() - last.t >= STANDS) happened(text, 1); continue; }
      // from the pump the engine goes nowhere: the hand that starts it has put it in neutral
      set({ [id]: to }); if (id === "parking-brake" || id === "direction") s.driver = false; if (id === "parking-brake") { happened(`The parking brake is ${to}.`); if (to === "on") parks(); }
      if (id === "crew") happened(to === "out" ? "The crew are out and at work." : "The crew are on board.");
      if (id === "pump" && to === "on" && is("crew", "aboard")) happened("The pump runs. Send the crew out before you open a nozzle.");
      if (id === "supply") { s.laying = to === "hydrant" ? v.lays : 0; if (to === "hydrant") happened(`The hose from the hydrant is being laid: ${Math.round(v.lays / 60)} minutes.`); } } },
    steer(levers) { s.levers = controls.map((c) => clamp(Number.isFinite(levers[c.signal]) ? levers[c.signal]! : 0, c.from, 1)); },
    go(seconds) { s.due += seconds; for (; s.due >= STEP - 1e-9; s.due -= STEP) tick(); if (!Number.isFinite(s.x + s.v + s.z + s.lean + s.onRear + s.water)) throw new Error("the simulation lost its numbers"); },
    read() {
      const h = held(s.levers), bend = Math.tan(s.steer) / v.base, uses = s.gives - s.fills, stops = Math.min(grip * G, v.brake * p.full / weight() + v.eases) + v.rolling * G, fast = Math.abs(s.v);
      return { speed: Math.abs(s.v) * KMH, stops: fast * v.builds / 2 + fast * fast / 2 / stops, water: s.water, minutes: s.water <= 0 ? 0 : uses > 0 ? Math.min(99, s.water / uses) : 99, gives: s.gives, fills: s.fills, gross: weight() / 1000, lean: Math.abs(s.roll + s.sways) * DEG, danger: s.danger, touches: s.touches, gear: WAY[s.set.direction!]!,
        steered: Math.atan(v.base * bend / (1 - bend * v.track / 2)) * DEG, leaned: clamp(s.sways * DEG, -12, 12), hatch: s.hatch * 90, "wheel-left": s.turned[0], "wheel-right": s.turned[1], steer: s.hands.steer, throttle: s.hands.throttle, brake: s.hands.brake, horn: h.horn, go: h.go, turn: h.turn, /* in four strokes each cylinder fires once in two turns */ beat: s.engine / 60 * v.cylinders / 2, effort: s.effort, slip: Math.abs(s.slip) };
    },
    lamps() { const parked = is("parking-brake", "on"), stands = Math.abs(s.v) < .05; return [...(parked && stands ? [] : ["head"]), ...(s.brakes > .05 && !(parked && stands) ? ["brake"] : []), ...(is("direction", "reverse") ? ["reverse"] : []), ...(is("blue", "off") ? [] : ["blue"])]; },
    place: (): Place => ({ x: s.x, y: s.y, z: s.z, yaw: s.yaw, pitch: 0, roll: s.roll }), world: () => WORLD,
  };
}

const WORLD = world();
/** A fire engine from values and a start, or going on from what was kept of it; on the practice road, or where other things stand. */
export function open(values: Values, start: string, more: { solids?: readonly Box[]; kept?: State } = {}) { const v = given(values), state = more.kept ?? first(v, start); return { run: machine(v, more.solids ?? SOLIDS, state), state, v }; }

const choice = (id: string, label: string, ...options: [string, string, string[]?][]) => ({ id, label, options: options.map(([id, label, by]) => ({ id, label, ...(by ? { by } : {}) })) });
const sees = (id: string, label: string, unit: string, from: number, to: number, digits: number, more: object = {}) => ({ id, label, unit, from, to, digits, ...more }), moves = (id: string, label: string, unit: string, from: number, to: number, joint?: string) => sees(id, label, unit, from, to, 2, { unseen: true, ...(joint ? { joint } : {}) });
export const simulation: Simulation = {
  label: "Drive and pump",
  about: "Drive to the scene, stop, start the pump and send the crew out. Watch the minutes: the tank is the first water, not the last.",
  note: "For understanding and first practice. Nobody learns to drive or work a real one from it alone.",
  misses: [
    "Nothing is felt: no seat that sways. A driver feels the lean before they see it.",
    "At which speed it falls over rests on our own estimate of its springs and of how high its weight lies. Never take a safe speed from here.",
    "The water does not rush about in the tank. In a tank with walls inside it moves the weight by 3 cm at most.",
    "The rear wheels never slide sideways: on snow it goes wide, but it does not spin round.",
    "This one cannot drive while it pumps; some others can.",
    "The hoses are not drawn, and nothing burns. How far a hose reaches and what pressure it needs are left out.",
    "The hydrant gives what Norwegian guidance asks for. A real one can give less.",
    "Gears change by themselves and are only heard. The siren is a switch without a sound.",
  ],
  needs, controls,
  settings: [
    choice("direction", "Direction", ["forward", "Forward", ["KeyF", "button5"]], ["neutral", "Neutral", ["KeyN", "button3"]], ["reverse", "Reverse", ["KeyR", "button4"]]),
    choice("parking-brake", "Parking brake", ["on", "On", ["KeyP", "button2"]], ["off", "Off", ["KeyP", "button2"]]),
    { short: "Blue", ...choice("blue", "Blue lights", ["off", "Off", ["KeyB", "Digit1", "button12"]], ["on", "On", ["KeyB", "Digit1", "button12"]], ["siren", "With siren", ["KeyB", "Digit1", "button12"]]) },
    choice("pump", "Pump", ["off", "Off", ["Digit2", "button13"]], ["on", "Runs", ["Digit2", "button13"]], ["one", "One nozzle", ["Digit2", "button13"]], ["two", "Two nozzles", ["Digit2", "button13"]]),
    choice("crew", "Crew", ["out", "At work", ["Digit3", "button0"]], ["aboard", "On board", ["Digit3", "button0"]]),
    { short: "Hydrant", ...choice("supply", "Water from", ["hydrant", "A hydrant", ["Digit4"]], ["tank", "The tank", ["Digit4"]]) },
  ],
  readings: [
    sees("speed", "Speed", "km/h", 0, 110, 0, { simple: true }), sees("stops", "Stops in, at best", "m", 0, 100, 0, { short: "Stops in" }), sees("water", "Water in the tank", "l", 0, 3000, 0, { short: "Water", part: "water-tank", simple: true }), sees("minutes", "Water lasts, nozzles open", "min", 0, 30, 1, { short: "Lasts", end: 30, part: "water-tank", simple: true }),
    sees("gives", "To the hoses", "l/min", 0, 1200, 0, { short: "Gives", part: "pump" }), sees("fills", "From the hydrant", "l/min", 0, 1200, 0, { short: "Takes in", part: "pump" }),
    sees("gross", "Whole vehicle", "t", 10, 20, 1, { short: "Whole", marks: [{ need: "gross", label: "allowed on the road" }] }), sees("lean", "Lean to the side", "deg", 0, 15, 1, { short: "Lean", part: "frame" }), sees("danger", "Of what makes it fall over", "1", 0, 1, 2, { short: "Tipping" }),
    moves("touches", "Touched something", "count", 0, 20), moves("gear", "Direction, below nought in reverse", "1", -1, 1), moves("steered", "Left front wheel", "deg", -38, 48, "J_steer_front_left"), moves("leaned", "Lean on the springs", "deg", -12, 12, "J_lean"), moves("hatch", "Rear hatch", "deg", 0, 90, "J_rear_hatch"), moves("wheel-left", "Left wheels", "turn", -.5, .5, "J_wheel_left"), moves("wheel-right", "Right wheels", "turn", -.5, .5, "J_wheel_right"),
    moves("beat", "Cylinders that fire in a second", "Hz", 0, 120), moves("effort", "How hard the engine works, of what it can", "1", 0, 1), moves("slip", "Tyres run on the ground", "m/s", 0, 5), ...controls.map((c) => moves(c.signal, c.label, "1", c.from, 1)),
  ],
  starts: Object.entries(STARTS).map(([id, { label }]) => ({ id, label })), speeds: [1],
  sounds: { beat: "beat", effort: "effort", slips: "slip", knock: "touches", horn: "horn", back: "gear" },
  dash: { on: "S_main_screen", reads: ["water", "minutes"], back: "gear" },
  begin: (values, start) => open(values, start).run,
};
