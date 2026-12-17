// One wheel loader in a yard: what engine, converter, gears, oil, tyres and gravel make of its levers and pedals. It reads no clock, no file and
// no default: all it knows arrives as values, and all that decides how it goes on stands in one plain record (State). SI units inside, engine speed in rpm.
// x forward, y left, z up from the joint in the middle, on the ground; the cab and the rear half are the body, the front half hangs on the joint.
import { Heap, inside } from "../../shared/ground.ts";
import { HAND, MATERIALS, refused, STANDS, type Control, type Need, type Note, type Place, type Run, type Settings, type Simulation, type Values } from "../../shared/simulation.ts";
import { GROUND, LORRY, overlap, Yard, type Box, type Point, type YardState } from "./yard.ts";

const n = (fact: string, unit: string, least: number, most: number, more: Pick<Need, "own" | "as"> = {}): Need => ({ fact, unit, least, most, ...more });
const list = { as: "list" } as const, own = { own: true } as const;
const needs = {
  // the machine: weights, frame, engine and gears
  mass: n("mass", "kg", 1e3, 2e5), half: n("axle-to-joint", "m", .5, 5), track: n("track", "m", .5, 5), bend: n("steering-angle", "rad", .2, .9), swing: n("rear-axle-swing", "rad", .05, .5), round: n("tyre-circumference", "m", 1, 12),
  speeds: n("curve-speed", "rpm", 300, 4e3, list), torques: n("curve-torque", "N.m", 10, 1e5, list), stall: n("stall-ratio", "1", 1, 4), ratios: n("gear-ratios", "1", 2, 400, list), kick: n("kick-down-speed", "m/s", .5, 10),
  // its oil and cylinders
  rated: n("pump-speed", "rpm", 500, 4e3), work: n("pump-1-flow", "m3/s", 1e-4, .05), both: n("pump-2-flow", "m3/s", 1e-4, .05), pressure: n("pump-1-pressure", "Pa(g)", 1e6, 5e7), late: n("lever-delay", "s", 0, 2), lower: n("lower-time", "s", .5, 20), breakout: n("breakout-force", "N", 1e4, 1e6),
  liftBore: n("lift-cylinder-bore", "m", .02, .5), liftStroke: n("lift-cylinder-stroke", "m", .1, 3), tiltBore: n("tilt-cylinder-bore", "m", .02, .6), tiltRod: n("tilt-cylinder-rod", "m", .01, .5), tiltStroke: n("tilt-cylinder-stroke", "m", .1, 3),
  steerBore: n("steering-cylinder-bore", "m", .02, .4), steerRod: n("steering-cylinder-rod", "m", .01, .3), steerStroke: n("steering-cylinder-stroke", "m", .1, 2),
  // its bucket, and the loads that tip it
  bucket: n("bucket-volume", "m3", .1, 60), fill: n("bucket-fill", "1", .5, 1.5), density: n("gravel-density", "kg/m3", 800, 3e3), wide: n("width", "m", .5, 8), straight: n("tipping-load-straight", "kg", 500, 1e5), bent: n("tipping-load", "kg", 500, 1e5),
  flat: n("hinge-height-ground", "m", 0, 2), carry: n("hinge-height-carry", "m", 0, 3), dump: n("dump-height", "m", 1, 8),
  // what is assumed of the machine
  cylinders: n("cylinders", "1", 1, 24, own), idle: n("idle-speed", "rpm", 300, 1500, own), top: n("highest-speed", "rpm", 1e3, 4e3, own), inertia: n("engine-inertia", "kg.m2", .1, 50, own), turning: n("turning-mass", "kg", 0, 5e4, own), standing: n("standing-load", "N.m", 0, 1e3, own), size: n("converter-size", "N.m", 50, 5e3, own), coupled: n("converter-coupled", "1", .5, .99, own),
  gears: n("gear-efficiency", "1", .5, 1, own), lock: n("lock-up-speed", "rpm", 500, 3e3, own), shift: n("shift-time", "s", 0, 2, own), builds: n("push-builds", "s", .05, 3, own), brake: n("brake", "m/s2", 1, 9, own), share: n("flow-share", "1", .3, 1, own), oil: n("oil-efficiency", "1", .3, 1, own),
  rolling: n("rolling", "1", 0, .2, own), grip: n("grip", "1", .1, 1.2, own), tyre: n("tyre-stiffness", "N/m", 1e5, 1e7, own), damp: n("tyre-damping", "1", .01, 1, own), loadX: n("load-ahead", "m", 0, 3, own), loadZ: n("load-above", "m", -1, 2, own), front: n("front-mass", "kg", 1e3, 1e5, own), arms: n("arms-mass", "kg", 100, 5e4, own), middle: n("middle-height", "m", .3, 3, own),
  sectionX: n("section-x", "m", -2, 4, { ...list, ...own }), sectionZ: n("section-z", "m", -2, 4, { ...list, ...own }), hullRear: n("hull-rear", "m", -10, 10, { ...list, ...own }), hullFront: n("hull-front", "m", -10, 10, { ...list, ...own }), boomHalf: n("boom-half", "m", .05, 1, own),
  // the driver of the simple way
  pace: n("driver-speed", "m/s", .3, 5, own), paceBent: n("driver-speed-bent", "m/s", .3, 5, own), paceHigh: n("driver-speed-high", "m/s", .3, 5, own), ease: n("driver-ease", "s", .1, 3, own), foot: n("driver-foot", "1", .35, 1, own), helps: n("driver-helps", "m", 0, 50, own),
  // gravel and yard
  repose: n("repose", "deg", 10, 60, own), more: n("repose-more", "deg", 0, 20, own), cut: n("cutting-work", "J/kg", 1, 300, own), through: n("lifting-share", "1", 0, 5, own), curls: n("curling-share", "1", 0, 2, own), shoves: n("shoving", "1", 0, 50, own), pour: n("pouring", "m3/s", .5, 30, own),
  heap: n("heap-height", "m", 1, 15, own), heapWidth: n("heap-width", "m", 1, 40, own), bodyLong: n("body-length", "m", 2, 15, own), bodyWide: n("body-width", "m", 1, 6, own), bodyFloor: n("body-floor", "m", .3, 3, own), bodySide: n("body-side", "m", .8, 5, own),
  // what is heard
  hardBlow: n("hard-blow", "m/s", .1, 10, own),
} satisfies Record<string, Need>;
type Lists = "speeds" | "torques" | "ratios" | "sectionX" | "sectionZ" | "hullRear" | "hullFront";
/** The same values, each number a number and each list a list. */
export type V = { readonly [K in keyof typeof needs]: K extends Lists ? readonly number[] : number } & { readonly [K in keyof typeof traces]: readonly number[] };
/** Where the bucket's pins stand for each place of the lift rods, and how the bucket is turned for each place of both rods: the model's own linkage. */
const traces = { pinAhead: { node: "C_bucket", of: [["J_lift", 48]], gives: "ahead" }, pinUp: { node: "C_bucket", of: [["J_lift", 48]], gives: "up" }, turned: { node: "C_bucket", of: [["J_lift", 32], ["J_tilt", 64]], gives: "turned" } } as const satisfies Simulation["traces"];

/** Seconds a step takes; steps to one slide of the ground; weight of a kilogram, N; gravel in one unit of the ground, m3. */
export const STEP = 1 / 120; /** So much gravel is a load, kg; so much air around it and it no longer touches, m. */ const LOADED = 300, AIR = .05; /** It is told that it goes too fast for its bend from this share of what tips it, and so many seconds ahead. */ const NEARLY = .8, AHEAD = 1, SLIDE = 2, G = 9.81, UNIT = 1e-7, TURN = 2 * Math.PI, RPM = 60 / TURN;
const clamp = (x: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, x)), towards = (x: number, to: number, by: number) => x < to ? Math.min(to, x + by) : Math.max(to, x - by);
/** y at x on a curve: straight between its points, held at the ends. */
const at = (x: number, xs: readonly number[], ys: readonly number[]): number => { let i = 1; while (i < xs.length - 1 && xs[i]! < x) i++; return ys[i - 1]! + (ys[i]! - ys[i - 1]!) * clamp((x - xs[i - 1]!) / (xs[i]! - xs[i - 1]!), 0, 1); };
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const circle = (d: number) => Math.PI / 4 * d * d;

/** The levers, in the order in which the record keeps them. */
export const controls: readonly Control[] = [
  { signal: "steer", label: "Steering lever", ends: ["Right", "Left"], from: -1, by: [["KeyD", "axis0", "station:joy_L.x"], ["KeyA", "-axis0", "-station:joy_L.x"]] },
  { signal: "lift", label: "Loader lever, back and forward", ends: ["Lower", "Raise"], from: -1, by: [["KeyI", "-axis3", "station:joy_R.y"], ["KeyK", "axis3", "-station:joy_R.y"]], simple: "reversed", stick: "Bucket", glyphs: ["arms-down", "arms-up"] },
  { signal: "tilt", label: "Loader lever, left and right", ends: ["Dump", "Roll back"], from: -1, by: [["KeyL", "axis2", "station:joy_R.x"], ["KeyJ", "-axis2", "-station:joy_R.x"]], simple: true, stick: "Bucket", glyphs: ["bucket-out", "bucket-in"] },
  { signal: "throttle", label: "Accelerator", ends: ["Up", "Down"], from: 0, by: [[], ["KeyW", "button7", "station:pedal_3"]] },
  { signal: "brake", label: "Brake", ends: ["Up", "Down"], from: 0, by: [[], ["Space", "station:pedal_2"]], simple: true },
  { signal: "brake-left", label: "Left brake, lets go of the drive first", ends: ["Up", "Down"], from: 0, by: [[], ["KeyS", "button6", "station:pedal_1"]] },
  { signal: "horn", label: "Horn", ends: ["Off", "On"], from: 0, by: [[], ["KeyH", "button1"]] },
  // the simple way: where to, and the loader lever and the brake above, which a guest works himself; a careful driver moves the others
  { signal: "go", label: "Go", ends: ["Back", "Forward"], from: -1, by: [["ArrowDown"], ["ArrowUp"]], stick: "Drive", glyphs: ["drive-back", "drive-ahead"] },
  { signal: "turn", label: "Turn", ends: ["Right", "Left"], from: -1, by: [["ArrowRight"], ["ArrowLeft"]], stick: "Drive", glyphs: ["steer-right", "steer-left"] },
];
/** The switches that move the bucket: each does one thing and puts itself back, and the newest of them ends the others. */
const MOVES = ["return-to-dig", "carry", "raise-to-height", "tip", "float"], STILL: Settings = Object.fromEntries(MOVES.map((id) => [id, "off"]));
type Levers = { steer: number; lift: number; tilt: number; throttle: number; brake: number; left: number; horn: number; go: number; turn: number };
const held = (a: readonly number[]): Levers => ({ steer: a[0]!, lift: a[1]!, tilt: a[2]!, throttle: a[3]!, brake: a[4]!, left: a[5]!, horn: a[6]!, go: a[7]!, turn: a[8]! }), REST = controls.map(() => 0);
/** How long the record keeps the levers, in steps: longer than the longest delay and the valves' own. */
const KEPT = Math.ceil(1.5 / STEP);

/** All that decides how it goes on. */
export interface State {
  /** `asks`: switches on their way, each with the step at which it was thrown; `told`: the latest note of each kind of trouble. */
  steps: number; due: number; set: Settings; asks: [number, string, string][]; /** The driver of the simple way has the levers: nobody else has taken them since the start, or since he was last told where to. */ driver: boolean; /** How far his foot has come down on the brake since he was told nothing more, 0 to 1. */ foot: number; levers: number[]; past: number[][]; notes: Note[]; told: Record<string, number>;
  x: number; y: number; yaw: number; bend: number; turned: number[];
  /** How fast the machine goes, and how fast its tyres run, m/s. */
  v: number; tyres: number; engine: number; gear: number; way: number; shift: number; locked: boolean; first: boolean;
  /** The two rods, m out; the valves as far as they are open; power the oil takes, W; how hard the engine works, of what it can, and how hard the pump presses, of its most. */
  lift: number; tilt: number; steers: number; lifts: number; tilts: number; oil: number; effort: number; presses: number;
  /** Nodding on the tyres: height, pitch (nose down is more) and roll (left side up is more), and how fast each changes. */
  z: number; pitch: number; roll: number; dz: number; dpitch: number; droll: number; load: number;
  /** Gravel in the bucket, in units of the ground; how hard the pile holds the edge, and the floor behind it, N; the heap as it was when the edge went in; where the edge was
   *  last, and what it has cut free since it went in that has not come over it yet. */
  bucket: number; holds: number; shoves: number; before: Int32Array | null; lip: readonly [number, number]; free: number; pours: number; /** Gravel on the move at the edge, cut free or running out, kg/s. */ stirs: number;
  /** The push of the engine as far as it has built up, N. */ pull: number; push: number; spins: number; spilt: number; touches: number; /** It stands at the lorry or the wall and has not backed off yet. */ touching: boolean;
  /** How fast it closed on what it struck at the last blow, m/s, and what that is made of, as its place in MATERIALS; how fast it slides along what it touches, m/s, over a tenth of a second; the blows so far that were hard enough to make the driver react. */ blow: number; struck: number; scrape: number; winces: number; /** The pedal has been down since the machine stood. */ asked: boolean; high: number;
  /** What the load feels besides its weight, as a share of it: forward, and up; weight on the rear tyres, N. */ surge: number; bounce: number; rear: number; /** The push the tyres can take, N. */ grip: number; /** It lies, or is falling, on its left side (-1) or its right (1). */ over: number;
}
/** The bucket's pins ahead of the joint in the middle and above the ground, m; the tilt rod at the bucket's two stops, m; the bucket's angle, rolled back is more. */
interface Arms { x: number; z: number; least: number; most: number; tilt: number }
/** Where the bucket stands for each place of the two rods. On its stops the model's bucket turns no further: the rod ends where the last of its free way leads to the stop. */
export function linkage(v: V) {
  const lifts = traces.turned.of[0][1], tilts = traces.turned.of[1][1], even = (n: number, to: number) => Array.from({ length: n + 1 }, (_, i) => to * i / n), up = even(v.pinUp.length - 1, v.liftStroke), rod = even(tilts, v.tiltStroke), rows = even(lifts, lifts).map((i) => {
    const a = v.turned.slice(i * (tilts + 1), (i + 1) * (tilts + 1)), stop = (from: number, way: number) => { let k = from; while (Math.abs(a[k + way]! - a[from]!) < 1e-3) k += way; return k === from ? rod[k]! : rod[k + way]! + (a[from]! - a[k + way]!) / (a[k + 2 * way]! - a[k + way]!) * way * rod[1]!; };
    const least = stop(0, 1), most = stop(tilts, -1), free = rod.flatMap((x, k) => x > least && x < most ? [k] : []), x = [least, ...free.map((k) => rod[k]!), most], y = [a[0]!, ...free.map((k) => a[k]!), a[tilts]!];
    return { least, most, tilt: even(tilts, 1).map((s) => at(least + (most - least) * s, x, y)) };
  });
  return (lift: number, tilt: number): Arms => {
    const f = clamp(lift / v.liftStroke * lifts, 0, lifts - 1e-9), i = Math.floor(f), u = f - i, p = rows[i]!, q = rows[i + 1]!, least = p.least + (q.least - p.least) * u, most = p.most + (q.most - p.most) * u, g = clamp((tilt - least) / (most - least) * tilts, 0, tilts - 1e-9), k = Math.floor(g), along = (r: number[]) => r[k]! + (r[k + 1]! - r[k]!) * (g - k);
    return { x: at(lift, up, v.pinAhead), z: at(lift, up, v.pinUp), least, most, tilt: along(p.tilt) + (along(q.tilt) - along(p.tilt)) * u };
  };
}
/** What is worked out once from the values. */
function plan(v: V) {
  const heap = new Heap(v.sectionX.map((x, i) => [x, v.sectionZ[i]!] as const), v.wide, v.repose); const arms = linkage(v), level = Math.max(...v.pinAhead), low = v.pinUp[0]!, from = v.pinAhead[0]!;
  // the boom lies level where its pins are furthest ahead: so much says how long it is
  const high = v.pinUp[v.pinAhead.indexOf(level)]!, boom = ((level - from) ** 2 + (high - low) ** 2) / (2 * (level - from)), foot = high;
  const rise = (to: number) => { let up = 0; while (arms(up, 0).z < to) up += 2e-4; return up; }, up = rise(v.carry); const full = v.bucket * v.fill;
  // tipping loads are stated with the boom level and the bucket rolled back
  const back = arms(v.liftStroke * v.pinAhead.indexOf(level) / (v.pinAhead.length - 1), 9).tilt, ahead = level - v.half + v.loadX * Math.cos(back) - v.loadZ * Math.sin(back);
  // the two stated tipping loads say where the halves have their weight: the rear one behind the joint, the front one beside its axle
  const rearMass = v.mass - v.front, behind = (v.straight - v.bent) * ahead / (1 - Math.cos(v.bend)) / rearMass, frameMass = v.front - v.arms, /** The middle of the arms' weight: three quarters of the way to the pins. */ reach = (a: Arms) => a.x - .25 * (a.x - level + boom);
  const frame = (v.mass * v.half - v.straight * ahead + rearMass * behind - v.arms * (level - .25 * boom)) / frameMass;
  return { arms, foot, heap, full, carry: up, dig: rise(v.flat), rearMass, behind, frameMass, frame, reach,
    radius: v.round / TURN, lift: 2 * circle(v.liftBore), back: circle(v.tiltBore), dump: circle(v.tiltBore) - circle(v.tiltRod), steer: (2 * circle(v.steerBore) - circle(v.steerRod)) * v.steerStroke / (2 * v.bend), damping: 2 * v.damp * Math.sqrt(4 * v.tyre * v.mass) / 4 };
}
type Plan = ReturnType<typeof plan>;

/** The values, checked one by one and against each other. */
export function given(values: Values): V {
  const wrong = refused(needs, values), v = values as unknown as V;
  if (!wrong.length) {
    if (v.speeds.length !== v.torques.length || v.speeds.some((p, i, all) => i > 0 && p <= all[i - 1]!)) wrong.push(`${needs.speeds.fact} has to rise from point to point and have as many as ${needs.torques.fact}`);
    if (v.ratios.some((p, i, all) => i > 0 && p >= all[i - 1]!)) wrong.push(`${needs.ratios.fact} has to fall from gear to gear`);
    if (v.bent >= v.straight) wrong.push(`${needs.bent.fact}: a bent machine tips earlier than a straight one`);
    if (v.idle >= v.rated || v.idle >= v.top) wrong.push(`${needs.rated.fact} and ${needs.top.fact} have to lie above ${needs.idle.fact}`);
    if (v.front + v.arms >= v.mass) wrong.push(`${needs.front.fact}: the front half is heavier than the machine`);
    if (v.sectionX.length !== v.sectionZ.length) wrong.push(`${needs.sectionX.fact} and ${needs.sectionZ.fact} are not as long as each other`);
    for (const [k, { of }] of Object.entries(traces) as [keyof typeof traces, { of: readonly (readonly [string, number])[] }][]) if (v[k]?.length !== of.reduce((n, [, steps]) => n * (steps + 1), 1) || !v[k].every(Number.isFinite)) wrong.push(`${k} is not read off the model`);
    if (v.late > .6) wrong.push(`${needs.late.fact} is longer than the run remembers`);
  }
  if (wrong.length) throw new Error(`The simulation cannot run:\n  ${wrong.join("\n  ")}`);
  return v;
}

const WAY: Record<string, number> = { forward: 1, neutral: 0, reverse: -1 }, PLACES: Record<string, { x: number; y: number; yaw: number }> = { yard: { x: -6, y: 0, yaw: 0 }, pile: { x: 6, y: 0, yaw: 0 }, lorry: { x: LORRY.x - 9.1 * Math.sin(LORRY.yaw), y: LORRY.y + 9.1 * Math.cos(LORRY.yaw), yaw: LORRY.yaw - Math.PI / 2 } };
export function first(v: V, start: string): State {
  const p = PLACES[start] ?? PLACES.yard!, q = plan(v), { arms } = q, loaded = start === "lorry", low = start === "pile", lift = low ? q.dig : q.carry, a = arms(lift, 9);
  let tilt = a.most; if (low) { tilt = a.least; while (arms(lift, tilt).tilt < 0) tilt += 2e-4; }
  return {
    steps: 0, due: 0, set: { engine: "on", direction: "neutral", "parking-brake": start === "yard" ? "on" : "off", "lever-lock": "off", "kick-down": "off", ...STILL, delay: "0" }, asks: [], driver: true, foot: 1, levers: [...REST], past: [], notes: [{ t: 0, over: 0, text: start === "yard" ? "The engine runs; the bucket is rolled back and low." : low ? "Before the heap, the bucket flat on the ground." : "Before the lorry with a full bucket." }], told: {},
    ...p, bend: 0, turned: [0, 0, 0, 0], v: 0, tyres: 0, engine: v.idle, gear: 1, way: 0, shift: 0, locked: false, first: false, lift, tilt, steers: 0, lifts: 0, tilts: 0, oil: 0, effort: 0, presses: 0,
    z: 0, pitch: 0, roll: 0, dz: 0, dpitch: 0, droll: 0, load: 0, bucket: loaded ? Math.round(q.full * .98 / UNIT) : 0, holds: 0, shoves: 0, before: null, lip: [0, 0], free: 0, pours: 0, stirs: 0, pull: 0, push: 0, spins: 0, spilt: 0, touches: 0, touching: false, blow: 0, struck: 0, scrape: 0, winces: 0, asked: false, high: 0, surge: 0, bounce: 0, rear: 0, grip: v.mass * G * v.grip, over: 0,
  };
}

/** A machine in its yard: it goes on from its record, and from nothing else. */
export function machine(v: V, yard: Yard, s: State): Run {
  const p = plan(v), { arms } = p, shelf = p.heap, at3 = (x: number, z: number, side = 0): Point => {   // a point of the front half, in the yard
    const c = Math.cos(s.bend), q = Math.sin(s.bend), fx = x * c - side * q, fy = x * q + side * c; return out(fx, fy, z); }, out = (x: number, y: number, z: number): Point => { const c = Math.cos(s.yaw), q = Math.sin(s.yaw), t = x + z * s.pitch, w = y - z * s.roll; return [s.x + t * c - w * q, s.y + t * q + w * c, s.z + z - s.pitch * x + s.roll * y]; };
  const now = () => Math.round(s.steps * STEP * 100) / 100, /** Said of a moment, which is over with it. */ happened = (text: string, grave?: 1 | 2) => { s.notes.push({ t: now(), text, ...(grave ? { grave } : {}), over: now() }); };
  /** Said of a trouble: told when it comes, over when it is gone, and the same one still when it is back before anybody can have thought it gone. */
  const tell = (id: string, so: boolean, text: string, grave: 1 | 2 = 1) => { const n = s.notes[s.told[id] ?? -1], t = now(); if (!so) { if (n && n.over === undefined) n.over = t; } else if (n && (n.over === undefined || t - n.over < STANDS)) delete n.over; else { s.told[id] = s.notes.length; s.notes.push({ t, text, grave }); } };
  const told = (id: string) => { const n = s.notes[s.told[id] ?? -1]; return !!n && n.over === undefined; };
  const hand = (ago: number) => { const i = s.steps - Math.round(ago / STEP); return held(i < 0 ? REST : s.past[i % KEPT] ?? REST); };
  const edge = (a: Arms, x: number, z: number) => [a.x + x * Math.cos(a.tilt) - z * Math.sin(a.tilt), a.z + x * Math.sin(a.tilt) + z * Math.cos(a.tilt)] as const, lipX = v.sectionX[0]!, lipZ = v.sectionZ[0]!, heelX = v.sectionX[1]!, heelZ = v.sectionZ[1]!;
  const set = (change: Settings) => { s.set = { ...s.set, ...change }; };

  /** The way to the middle of the lorry's body, from the side it is loaded from, for whoever holds a load above that side near enough before it: how far the edge still has to go, two fifths of the way over, and the bend that takes it there. */
  function onto() {
    const [x, z] = edge(arms(s.lift, s.tilt), lipX, lipZ), lip = at3(x, z); if (s.bucket * UNIT * v.density < LOADED || lip[2] < v.bodySide) return;
    const to = (x: number, y: number) => { const [along, across] = inside(yard.body, x, y); return [across - v.bodyWide * .6, along - v.bodyLong / 2] as const; }, [left, aside] = to(lip[0], lip[1]), [far, beside] = to(s.x, s.y), off = wrap(s.yaw + s.bend / 2 - LORRY.yaw + TURN / 4); if (left < -v.bodyWide / 2 || Math.hypot(left, aside) > v.helps || Math.abs(wrap(Math.atan2(beside, far) + off)) > TURN / 5) return;
    return { left, bend: clamp(2.5 * (-Math.atan2(aside, Math.max(1.5, left * .6)) - off), -v.bend, v.bend) };
  }

  /** The simple way: two levers say where to, and a careful driver moves the real ones and the switches, until somebody else takes a steering lever or a pedal. The loader lever
   *  and the brake a guest may work himself: the driver gives the lever oil as he does for a switch, and lets go of the drive while the brake is held, and holds the machine after.
   *  His hands and feet go no faster than a person's (HAND), and steering gets no more oil than the engine gives where he has it anyway. */
  function driver(h: Levers, delay: number) {
    const turns = Math.abs(h.turn) > .1; if (Math.max(Math.abs(h.steer), h.throttle, h.left) > .1) s.driver = false; else if (Math.abs(h.go) > .1 || turns) s.driver = true; if (!s.driver || s.set.engine !== "on") return;
    // a bucket that is rolled back in the heap he fills: he pushes on until it is back, whether or not he is still told to go on
    if (Math.abs(h.go) < .1 && s.set.carry === "on" && s.tilts > .1 && s.holds > 5e3) h.go = 1; if (h.brake > .1) h.go = 0; const goes = Math.abs(h.go) > .1;
    const fast = Math.abs(s.v), rolls = fast > .05, lorry = h.go > .1 ? onto() : undefined, pulls = goes && !(rolls && s.v * h.go < 0), i = s.steps - Math.round(delay / STEP), was = i > 0 ? s.past[(i - 1) % KEPT] ?? REST : REST; s.foot = goes ? 0 : Math.min(1, s.foot + STEP / Math.max(STEP, v.ease * (1 - s.lift / v.liftStroke)));
    // told nothing more he lets it roll on and brakes more and more, with the arms up at once; it stays in gear until it stands and his foot is down, so that short presses follow each other without a change of gear
    // told to turn round he brakes as hard as it can, but not ahead with a load, which would fly out over the edge
    const to = pulls ? h.go > 0 ? "forward" : "reverse" : rolls || goes || s.foot < 1 ? s.set.direction : "neutral"; if (s.set.direction !== to || pulls && s.set["parking-brake"] === "on") set({ direction: to!, ...(pulls ? { "parking-brake": "off" } : {}) });
    h.steer = turns || rolls || lorry ? clamp(((turns || !lorry ? h.turn * v.bend : lorry.bend) - s.bend) * 6, -1, 1) : 0;
    // what moves the bucket needs oil, whether a switch or the guest's own hand moves it: he gives it full accelerator while the left brake holds the machine
    const full = s.bucket * UNIT * v.density > LOADED, low = v.pace + (v.paceBent - v.pace) * Math.abs(s.bend) / v.bend, more = Math.min(Math.abs(h.go) * (low + (v.paceHigh - low) * s.lift / v.liftStroke), lorry ? Math.max(0, lorry.left) : Infinity) - fast, oil = (MOVES.some((id) => s.set[id] === "on") || Math.abs(h.lift) + Math.abs(h.tilt) > .1) && Math.abs(s.lifts) + Math.abs(s.tilts) > .1;
    h.throttle = pulls ? clamp(more * 4, 0, h.go < 0 || s.holds < 5e3 ? /* half the pedal to pull off, so that nothing falls out of the bucket; more once it rolls */ Math.min(full ? .6 : 1, .5 + fast / 4) : s.pull < .8 * s.grip ? 1 : 0) : oil ? 1 : 0; h.left = pulls ? (lorry && lorry.left < .05 ? 1 : clamp(-more * (lorry ? 5 : 1), 0, 1)) * v.foot : goes ? full && s.v > 0 ? v.foot : 1 : oil ? v.foot : s.foot * v.foot * Number(to !== "neutral");
    // each from where he had it a step ago, as fast as a hand moves it
    for (const [k, n] of [["steer", 0], ["throttle", 3], ["left", 5]] as const) { const from = was[n]!, aim = h[k], by = STEP / (aim * from < 0 || Math.abs(aim) < Math.abs(from) ? HAND.fall : HAND.rise); h[k] = Math.abs(aim - from) <= by ? aim : from + Math.sign(aim - from) * by; }
    const kept = s.past[i % KEPT]; if (i >= 0 && kept) [kept[0], kept[3], kept[5]] = [h.steer, h.throttle, h.left];
  }

  /** Oil: steering takes first, lift and tilt share the rest; lowering falls by its own weight. Gives the speeds of bend, lift rod and tilt rod. */
  function oil(h: Levers, a: Arms) {
    const on = s.set.engine === "on", free = on && s.set["lever-lock"] === "off", turn = v.share * s.engine / v.rated; let up = free ? h.lift : 0, back = free ? h.tilt : 0;
    if (Math.abs(up) > .1) set(STILL); if (Math.abs(back) > .1) set({ "return-to-dig": "off", carry: "off", tip: "off" }); const asks = (id: string) => free && s.set[id] === "on";
    if (asks("raise-to-height")) { if (s.lift >= v.liftStroke - .001) set(STILL); else up = 1; }
    if (asks("return-to-dig")) { const low = a.z <= v.flat + .01, flat = Math.abs(a.tilt) < .02; if (low && flat) set(STILL); else { up = low ? 0 : -clamp((a.z - v.flat) * 4, .1, 1); back = flat ? 0 : clamp(-a.tilt * 6, -1, 1); } }
    // rolled back first, a little higher meanwhile; down to where it is carried only outside the heap
    if (asks("carry")) { const rolled = s.tilt > a.most - .001, more = v.carry - a.z; if (rolled && Math.abs(more) < .02) set(STILL); else { back = rolled ? 0 : 1; up = more > 0 ? clamp(more * 4, .1, 1) : rolled && s.holds < 5e3 ? clamp(more * 4, -1, -.1) : 0; } }
    // until it is empty and so steep that nothing rests in it; the arms stay as they are, unless the edge would come down on the ground: there it lifts the machine
    if (asks("tip")) { const low = edge(a, lipX, lipZ)[1] < .2; if (s.tilt < a.least + .001 || !s.bucket && a.tilt < -(v.repose + v.more) / 360 * TURN) set(STILL); else { up = low ? 1 : 0; back = low ? 0 : -1; } }
    // the driver lowers nothing on to the lorry: he waits until the machine has backed off
    if (s.driver && up < 0 && up !== h.lift && near(true)) up = 0;
    const float = free && s.set.float === "on"; if (float) up = -1;
    const follow = STEP / (STEP + v.late / 4); s.steers += ((on ? h.steer : 0) - s.steers) * STEP / (STEP + .08); s.lifts += (up - s.lifts) * follow; s.tilts += (back - s.tilts) * follow;
    const e = .002, rise = (arms(s.lift + e, s.tilt).z - arms(s.lift - e, s.tilt).z) / (Math.min(v.liftStroke, s.lift + e) - Math.max(0, s.lift - e)), kg = s.bucket * UNIT * v.density;
    // the pile holds a flat bucket down; one that is rolled back half way it lets go, and it slows the rolling back
    const through = s.lifts > .05 ? v.through * s.holds * (1 - Math.sin(2 * clamp(a.tilt, 0, TURN / 8))) : 0, curl = s.tilts > 0 ? clamp(1 - v.curls * s.holds / v.breakout, .05, 1) : 1, force = Math.max(0, G * (kg + .8 * v.arms) + through - s.load) * rise, press = force / p.lift;
    // a pile that holds the bucket down lifts the tail instead: with the tail a hand's breadth up the arms go no further, and what holds is what the tail weighs
    const tail = through ? clamp((.05 - s.pitch) / .02, 0, 1) : 1, can = clamp((v.pressure - press) / 2e6, 0, 1) * tail;
    const rest = turn * (v.work + v.both * (1 - Math.abs(s.steers))), raise = Math.max(0, s.lifts) * can, ask = Math.max(1, raise + Math.abs(s.tilts)), qLift = rest * raise / ask, qTilt = rest * Math.abs(s.tilts) / ask;
    // what rests on the ground no longer presses on the oil: a lowered or floating bucket lies on it with its own weight
    const under = s.lifts < 0 ? clamp(1 - s.load / (G * (.45 * v.arms + kg)), float ? -1 : 0, 1) : 1, dLift = qLift / p.lift + Math.min(0, s.lifts) * v.liftStroke / v.lower * under;
    const was = s.tilt; s.lift = clamp(s.lift + dLift * STEP, 0, v.liftStroke); const b = arms(s.lift, s.tilt); s.tilt = clamp(s.tilt + Math.sign(s.tilts) * curl * qTilt / (s.tilts > 0 ? p.back : p.dump) * STEP, b.least, b.most);
    const steers = Math.abs(s.steers) * v.both * turn, moved = Math.abs(s.tilt - was) > 1e-6; s.bend = clamp(s.bend + Math.sign(s.steers) * steers / p.steer * STEP, -v.bend, v.bend);
    s.oil = (qLift * press + (moved ? qTilt * (4e6 + 14e6 * clamp(s.holds / 1e5, 0, 1)) : 0)) / v.oil; /* a rod on its stop or held by the pile lets the pump press as hard as it can */ s.presses = clamp(Math.max(s.lifts > .05 ? s.lift < v.liftStroke ? press / v.pressure : 1 : 0, Math.abs(s.tilts) > .05 ? moved ? (4e6 + 14e6 * clamp(s.holds / 1e5, 0, 1)) / v.pressure : 1 : 0), 0, 1);
    tell("stall", s.lifts > .3 && can < .1 && s.holds > 1e4, "The arms stand still: the pile holds them. Roll the bucket back a little, then lift.", 1);
    return { through: tail * (can < 1 ? Math.min(through, Math.max(0, v.pressure * p.lift / rise - G * (kg + .8 * v.arms))) : through) };
  }

  /** Engine, converter and gears: the push at the tyres' edge, N, and the mass that turns with them. */
  function drive(h: Levers) {
    const on = s.set.engine === "on", parked = s.set["parking-brake"] === "on" || !on, /** The parking brake also takes the drive off the gears. */ want = parked ? 0 : WAY[s.set.direction!]!, rolls = Math.abs(s.tyres), against = want !== 0 && s.tyres * want < -.3, cut = clamp(h.left * 3, 0, 1);
    if (want !== s.way && !against) { s.way = want; s.gear = 1; s.first = false; s.shift = v.shift; set({ "kick-down": "off" }); }
    // a pedal pressed for nothing: in neutral only where it was pressed for driving, for with the levers it makes the oil quick
    const down = on && h.throttle >= .1, alone = Math.max(Math.abs(h.lift), Math.abs(h.tilt), Math.abs(h.steer)) < .1 && MOVES.every((id) => s.set[id] === "off"), first = down && !s.asked && Math.abs(s.v) < .05, idle = s.set.direction === "neutral"; s.asked = down && (s.asked || first);
    tell("neutral", down && idle && alone && (told("neutral") || first), "It is in neutral. Choose forward or reverse."); tell("parked", down && !idle && parked && (told("parked") || alone), "The parking brake is on. Let it off.");
    const aim = on ? v.idle + (against ? 0 : h.throttle) * (v.top - v.idle) : 0, behind = (q: number) => rolls / p.radius * v.ratios[q]! * RPM, full = Math.max(1300, .9 * aim);
    if (s.set["kick-down"] === "on" && rolls < v.kick) s.first = true; if (s.way > 0 && s.holds > 3e4 && rolls < 1.5) s.first = true; if (s.first && (s.way < 0 || rolls > v.kick)) { s.first = false; set({ "kick-down": "off" }); }
    if (s.shift > 0) s.shift -= STEP; else if (s.way) { const to = s.first && s.gear > 0 ? 0 : !s.first && s.gear === 0 ? 1 : behind(s.gear) > full && s.gear < v.ratios.length - 1 && !s.first ? s.gear + 1 : s.gear > 1 && behind(s.gear - 1) < .8 * full ? s.gear - 1 : s.gear; if (to !== s.gear) { s.gear = to; s.shift = v.shift; s.locked = false; } }
    const i = v.ratios[s.gear]!, turbine = s.tyres * s.way > 0 ? behind(s.gear) : 0, w = Math.max(s.engine, 300) / RPM, works = s.effort = on ? clamp((aim + 40 - s.engine) / 80, 0, 1) : 0, engine = at(s.engine, v.speeds, v.torques) * works, drag = v.standing + (on ? 60 : 400) * s.engine / v.rated + s.oil / w;
    s.locked = s.way !== 0 && s.holds < 1e4 && turbine > v.lock * (s.locked ? .85 : 1) && cut < .1; let passed = 0;
    if (s.locked) { passed = engine - drag; s.engine += (turbine - s.engine) * STEP / (STEP + .1); }
    else {
      const slip = s.way ? turbine / Math.max(s.engine, 1) : 0, takes = s.way ? v.size * (s.engine / 1000) ** 2 * clamp(1 - slip ** 3, -.5, 1) * (1 - cut) : 0;
      passed = takes * (slip < v.coupled ? v.stall - (v.stall - .99) * slip / v.coupled : .99); s.engine = Math.max(0, s.engine + (engine - drag - takes) / v.inertia * RPM * STEP);
    }
    const less = s.shift > 0 ? .3 : 1, foot = Math.max(h.brake, clamp((h.left - .33) / .67, 0, 1), against ? .55 : 0, parked ? .8 : 0);
    // the push builds up, and is gone at once
    const whole = s.way * passed * i / p.radius * v.gears * less; if (whole * s.pull < 0) s.pull = 0; s.pull = Math.abs(whole) < Math.abs(s.pull) ? whole : s.pull + (whole - s.pull) * STEP / (STEP + v.builds);
    return { force: s.pull, brake: foot * v.brake * v.mass, turns: v.turning + (s.locked ? v.inertia * i * i / p.radius ** 2 : 0) };
  }

  /** The edge in the gravel: takes what stands above the bucket's floor, pushes on what does not fit, pours what the bucket no longer holds. */
  function dig(a: Arms) {
    const [lx, lz] = edge(a, lipX, lipZ), [hx, hz] = edge(a, heelX, heelZ), lip = at3(lx, lz), heel = at3(hx, hz), g = yard.ground, in2 = (q: Point) => [q[0] - GROUND.x, q[1] - GROUND.y] as [number, number], L = in2(lip), H = in2(heel);
    const ux = Math.cos(s.yaw + s.bend), uy = Math.sin(s.yaw + s.bend), next: [number, number] = [L[0] + ux * .3, L[1] + uy * .3], half = v.wide / 2; const low = Math.max(0, lip[2]); let ahead = 0, old = 0, seen = 0;
    g.strip(L, next, v.wide, (i) => { seen++; ahead += Math.max(0, g.heights[i]! * g.step - low); });
    if (!seen || ahead / seen < .02) { if (s.before && s.v <= 0) s.before = null; } else if (!s.before) s.before = g.heights.slice();
    if (s.before) { let m = 0; const b = s.before; g.strip(L, [L[0] + ux * .15, L[1] + uy * .15], v.wide, (i) => { m++; old += Math.max(0, b[i]! * g.step - low); }); old /= m || 1; }
    const above = Math.max(old, seen ? ahead / seen : 0); s.holds += ((a.tilt > -1.2 ? v.cut * v.density * v.wide * above : 0) - s.holds) * .3;
    // what the edge cuts free is the way it goes times what stood above it; the rest of a slide stays in front of it
    const went = (L[0] - s.lip[0]) * ux + (L[1] - s.lip[1]) * uy; s.free = above && went > -.002 ? s.free + Math.max(0, went) * above * v.wide / UNIT : 0; s.lip = L;
    // a push from behind or a brake tips the load's surface, and the more so while a bump lifts the load
    let under = 0, n = 0; g.strip(H, L, v.wide, (i, along) => { n++; under += Math.max(0, g.heights[i]! * g.step - Math.max(0, heel[2] + (lip[2] - heel[2]) * along)); });
    // a tilted floor does not cut: it runs into the gravel under it, and shoves that along
    s.shoves += ((n && a.tilt > 0 ? v.shoves * v.density * G * v.wide * under / n * Math.hypot(L[0] - H[0], L[1] - H[1]) * Math.tan(Math.min(a.tilt, 1)) : 0) - s.shoves) * .3;
    const can = Math.round(shelf.holds(a.tilt - s.pitch + Math.atan2(s.surge, Math.max(.2, 1 + s.bounce))) / UNIT); let room = Math.min(s.free, Math.max(0, can - s.bucket));
    // it comes in over the lip and nowhere else; a bucket that points down takes nothing
    if (a.tilt > -.7) g.strip([L[0] - ux * .25, L[1] - uy * .25], L, v.wide, (i, along, across) => {
      const u = g.take(i, lip[2] - Math.tan(a.tilt) * .25 * (1 - along), 12000); if (!u) return; const k = Math.min(Math.floor(room), u); s.bucket += k; s.free -= k; room -= k;
      if (u > k) { const d = .15 + (i % 3) * .1, j = g.at(L[0] + ux * d - uy * across, L[1] + uy * d + ux * across); g.add(j < 0 ? i : j, u - k); }
    });
    const over = s.bucket - can; s.pours = over > 0 && !(above > .3 && a.tilt > -.1) ? Math.min(over, Math.round(v.pour * STEP * SLIDE / UNIT)) : 0;
    const once = STEP * SLIDE; s.stirs += ((Math.max(0, went) * above * v.wide + s.pours * UNIT) * v.density / once - s.stirs) * once / (once + .1); if (!s.pours) return;
    run(s.pours, a);
  }
  /** Lets so much run out over the lip. */
  function run(units: number, a: Arms) { s.bucket -= units; const [x, z] = edge(a, lipX + .05, lipZ); s.spilt += yard.pour(at3(x, z, v.wide * .47), at3(x, z, -v.wide * .47), units) * UNIT * v.density; }
  /** On its side: nothing of it works any more, and it comes to lie. */
  function fall() {
    s.effort = s.presses = s.way = s.stirs = 0;
    const far = Math.abs(s.roll); s.droll = far < 1.45 ? s.droll + s.over * 6 * Math.sin(far) * STEP : 0; s.roll = clamp(s.roll + s.droll * STEP, -1.45, 1.45); s.z = v.track * .65 * Math.sin(Math.abs(s.roll)); s.v = s.tyres = towards(s.v, 0, 6 * STEP); s.x += s.v * Math.cos(s.yaw) * STEP; s.y += s.v * Math.sin(s.yaw) * STEP; s.engine = towards(s.engine, 0, 600 * STEP); s.push = 0;
    if (++s.steps % SLIDE === 0) { if (s.bucket) run(Math.min(s.bucket, Math.round(v.pour * STEP * SLIDE / UNIT)), arms(s.lift, s.tilt)); yard.step(); }
  }

  /** Where its weight is when it is bent so far: each part's and the whole's. */
  function weight(a: Arms, bend: number) {
    const kg = s.bucket * UNIT * v.density, c = Math.cos(bend), q = Math.sin(bend), [gx, gz] = edge(a, v.loadX, v.loadZ), ax = p.reach(a), az = a.z * .75 + .5;
    const parts = [[p.rearMass, -p.behind, 0, v.middle], [p.frameMass, p.frame * c, p.frame * q, v.middle], [v.arms, ax * c, ax * q, az], [kg, gx * c, gx * q, gz]] as const, m = v.mass + kg; let cx = 0, cy = 0, h = 0; for (const [w, x, y, z] of parts) { cx += w * x / m; cy += w * y / m; h += w * z / m; } return { c, q, gx, gz, parts, m, cx, cy, h };
  }
  /** Whether it goes too fast for the bend it has, or will have when the lever stays there for a second: whether the turn pushes the weight nearly over the line from the
   *  outer front tyre to the middle of the rear axle, which swings and holds nothing upright. */
  function hasty(a: Arms, lever: number) {
    const bend = clamp(s.bend + lever * v.share * s.engine / v.rated * v.both / p.steer * AHEAD, -v.bend, v.bend), side = Math.sign(bend), { c, q, cx, cy, h } = weight(a, bend), x = v.half * c + side * q * v.track / 2 + v.half, y = v.half * q - side * c * v.track / 2;
    return s.v ** 2 * Math.tan(Math.abs(bend) / 2) / v.half * h > NEARLY * G * side * (x * cy - y * (cx + v.half)) / Math.hypot(x, y);
  }

  /** The machine on its tyres: four springs, the rear two on one swinging axle, and the bucket where it stands on the ground. */
  function stand(a: Arms, through: number, pull: number, spin: number) {
    const { c, q, gx, gz, parts, m, cx, cy, h } = weight(a, s.bend), [lx, lz] = edge(a, lipX, lipZ), [hx, hz] = edge(a, heelX, heelZ); let ix = 3e4, iy = 4e4; for (const [w, x, y, z] of parts) { ix += w * ((y - cy) ** 2 + (z - h) ** 2); iy += w * ((x - cx) ** 2 + (z - h) ** 2); }
    const w = v.track / 2, on = [[v.half * c - w * q, v.half * q + w * c, 1], [v.half * c + w * q, v.half * q - w * c, 1], [-v.half, 0, 2]] as const, low = [lx, lz, hx, hz]; let up = 0, nod = 0, sway = 0, grip = 0, light = false; s.load = 0;
    for (const [x, y, k] of on) { const [X, Y] = out(x, y, 0), g = k === 1 ? yard.high(X, Y) : (wheelAt(-v.half, w) + wheelAt(-v.half, -w)) / 2, give = (k === 1 ? sag.front : sag.rear) + g - (s.z - s.pitch * x + s.roll * y), N = Math.max(0, k * (v.tyre * give - p.damping * (s.dz - s.dpitch * x + s.droll * y))); grip += N; up += N; if (k === 2) s.rear = N; else if (!N) light = true; nod -= N * (x - cx); sway += N * (y - cy); }
    // the bucket stands on both ends of its edge and of its heel
    for (let k = 0; k < 4; k += 2) for (const side of [-v.wide / 2, v.wide / 2]) { const x = low[k]! * c - side * q, y = low[k]! * q + side * c, z = at3(low[k]!, low[k + 1]!, side)[2]; if (z < 0) { const N = Math.max(0, -z * .75e6 - 3e4 * (s.dz - s.dpitch * x + s.droll * y)); s.load += N; up += N; nod -= N * (x - cx); sway += N * (y - cy); } }
    tell("light", light && Math.abs(s.roll) > .1, "A front wheel has left the ground. Slow down and lower the bucket.", 2); const tail = !s.rear && !through && s.pitch > .05; tell("tail", tail && a.z > 1, "The rear wheels have left the ground. Lower the load.", 2); tell("low", tail && a.z <= 1, "The tail is light. Lift less, or roll the bucket back.", 2);
    up -= through; nod += through * (lx * c - cx); const ground = m * pull + s.holds * Math.sign(pull > 0 || s.v > 0 ? 1 : 0); nod += -h * ground + (h - lz) * (ground - m * pull); sway += h * m * s.v * spin;
    const dd = nod / iy, rr = sway / ix, acc = up / m - G + dd * cx - rr * cy; s.bounce += ((acc - dd * gx) / G - s.bounce) * STEP / (STEP + .05); s.surge += ((pull + dd * (gz - h)) / G - s.surge) * STEP / (STEP + .05); s.dpitch += dd * STEP; s.droll += rr * STEP; s.dz += acc * STEP; s.z += s.dz * STEP; s.pitch += s.dpitch * STEP; s.roll += s.droll * STEP; return grip;
  }
  const wheelAt = (x: number, y: number) => { const [X, Y] = out(x, y, 0); return yard.high(X, Y); };
  /** How far the tyres give under the empty machine with its arms low: there the model stands level. */
  const sag = (() => { const a = arms(p.carry, 9), x = (p.rearMass * -p.behind + p.frameMass * p.frame + v.arms * p.reach(a)) / v.mass, share = (x + v.half) / (2 * v.half), w = v.mass * G / (2 * v.tyre); return { front: w * share, rear: w * (1 - share) }; })();

  /** The machine as upright boxes: what its halves are made of, the boom in four pieces and the bucket in slices from its back to its lip. */
  function boxes(): Box[] {
    const a = arms(s.lift, s.tilt), all: Box[] = [], upright = (at: (x: number, z: number, y: number) => Point, yaw: number, pts: readonly (readonly [number, number])[], half: number) => {
      let from = 9e9, to = -9e9, right = 9e9, left = -9e9, lo = 9e9, hi = -9e9; const o = at(0, 0, 0), c = Math.cos(yaw), q = Math.sin(yaw); for (const [x, z] of pts) for (const y of [-half, half]) { const p = at(x, z, y), along = (p[0] - o[0]) * c + (p[1] - o[1]) * q, beside = (p[1] - o[1]) * c - (p[0] - o[0]) * q; right = Math.min(right, beside); left = Math.max(left, beside); from = Math.min(from, along); to = Math.max(to, along); lo = Math.min(lo, p[2]); hi = Math.max(hi, p[2]); }
      const u = (from + to) / 2, w = (right + left) / 2; all.push({ x: o[0] + u * c - w * q, y: o[1] + u * q + w * c, yaw, a: (to - from) / 2, b: (left - right) / 2, lo, hi }); };
    const rear = (x: number, z: number, y: number) => out(x, y, z), front = s.yaw + s.bend; for (const [hull, at, yaw] of [[v.hullRear, rear, s.yaw], [v.hullFront, at3, front]] as const) for (let i = 0; i + 4 < hull.length; i += 5) upright(at, yaw, [[hull[i]!, hull[i + 3]!], [hull[i + 1]!, hull[i + 4]!], [hull[i]!, hull[i + 4]!], [hull[i + 1]!, hull[i + 3]!]], hull[i + 2]!);
    const foot = p.reach(a) * 4 - a.x * 3, h = v.boomHalf; for (let k = 0; k < 4; k++) upright(at3, front, [k, k + 1].flatMap((i) => [-h / 3, h / 3].map((d) => [foot + (a.x - foot) * i / 4, p.foot + (a.z - p.foot) * i / 4 + d] as const)), h);
    const X = v.sectionX, Z = v.sectionZ, e = X.length - 1, on = (i: number, u: number): [number, number] => [X[i]! + (X[0]! - X[i]!) * u, Z[i]! + (Z[0]! - Z[i]!) * u]; upright(at3, front, X.slice(1).map((x, i) => edge(a, x, Z[i + 1]!)), v.wide / 2); for (let k = 0; k < 4; k++) upright(at3, front, [on(1, k / 4), on(1, (k + 1) / 4), on(e, k / 4), on(e, (k + 1) / 4)].map(([x, z]) => edge(a, x, z)), v.wide / 2);
    return all;
  }
  /** The boxes last measured against the lorry and the wall, and those at the end of the step before. */ let seen: Box[] = []; const meets = () => (seen = boxes()).flatMap((b) => yard.solid.map((q) => overlap(b, q))); let deep = meets(), was = seen; const things = yard.things().flatMap((t) => t.boxes.map(() => t.is));
  /** A box with a hand's breadth of air around it, or down to below the ground. */ const aired = (b: Box, down = false): Box => ({ ...b, a: b.a + AIR, b: b.b + AIR, lo: down ? -1e3 : b.lo - AIR, hi: b.hi + AIR });
  /** Whether less than a hand's breadth of air is between it and them, or would be on its way straight down. */ const near = (down = false) => boxes().some((b) => yard.solid.some((q) => overlap(aired(b, down), q) > 0));
  /** How far a box went in a step, m. */ const moved = (a: Box, b: Box) => Math.hypot(a.x - b.x, a.y - b.y, a.lo - b.lo);
  /** At the end of a step: how fast it slides along what it touches, from each box within a hand's breadth of the lorry or the wall: how far it went, less how far nearer or further. */
  const slid = () => { let most = 0; if (s.touching) seen.forEach((a, k) => { const b = was[k]!, d = moved(a, b); if (d) for (const q of yard.solid) { const o = overlap(aired(a), q); if (o > 0) most = Math.max(most, Math.sqrt(Math.max(0, d * d - (o - overlap(aired(b), q)) ** 2))); } }); s.scrape += (most / STEP - s.scrape) * STEP / (STEP + .1); was = seen; };
  /** On by a step. Steel does not go into steel: no box of the machine may come deeper into any of the lorry or the wall than it stood. What would press it in is
   *  undone: the nodding, then the hands' part too, then the wheels' instead, then all; so the way out is always open, and only that. */
  function tick() {
    if (s.over) return fall(); if (Math.abs(s.roll) > .45 && s.roll * s.droll > 0) { s.over = Math.sign(s.roll); set({ engine: "off", direction: "neutral" }); for (const id in s.told) tell(id, false, ""); tell("over", true, "It has tipped over. Slow down before you bend, and carry the bucket low. Start again.", 2); return; }
    let hit = -1; const { x, y, yaw, bend, lift, tilt, z, pitch, roll } = s, free = () => { const now = meets(), i = now.findIndex((d, i) => d > deep[i]! + 1e-9); if (i >= 0) { hit = i; return false; } deep = now; return true; }; move();
    if (free()) { if (s.touching && s.steps % SLIDE === 0 && !near()) { s.touching = false; tell("touch", false, ""); } return slid(); }
    // a first blow: the box that struck goes on once more as it went, and how much deeper that takes it is how fast it closed
    if (!s.touching) { const n = yard.solid.length, k = Math.floor(hit / n), q = yard.solid[hit % n]!, a = seen[k]!, b = was[k]!, on = { ...a, x: 2 * a.x - b.x, y: 2 * a.y - b.y, lo: 2 * a.lo - b.lo, hi: 2 * a.hi - b.hi }, closed = overlap(on, q) - overlap(a, q); s.blow = (closed > 0 ? closed : moved(a, b)) / STEP; s.struck = yard.materials[hit % n]!; if (s.blow >= v.hardBlow) s.winces++; }
    const went = { x: s.x, y: s.y, yaw: s.yaw, v: s.v, tyres: s.tyres, bend: s.bend, lift: s.lift, tilt: s.tilt }, nod = { z, pitch, roll, dz: 0, dpitch: 0, droll: 0 }, rods = { bend, lift, tilt }, way = { x, y, yaw, v: 0, tyres: 0 };
    for (const undo of [nod, { ...nod, ...rods, x, y, yaw }, { ...nod, ...way }, { ...nod, ...rods, ...way }]) { Object.assign(s, went, undo); if ("bend" in undo && !("v" in undo)) goOn(0); if (free()) break; }
    if (!s.touching) { s.touching = true; s.touches++; } tell("touch", true, `It touches the ${things[hit % things.length]}. Back off a little.`, 2); slid();
  }
  /** A machine that bends in the middle: no axle goes sideways, so its speed and its bend say how it turns. */
  function goOn(dBend: number) {
    const half = Math.tan(s.bend / 2), rear = s.v + v.half * dBend * half / 2, turn = (rear * Math.sin(s.bend) - v.half * dBend) / (v.half * (1 + Math.cos(s.bend))), ahead = rear * STEP, side = v.half * turn * STEP, c = Math.cos(s.yaw), q = Math.sin(s.yaw);
    s.x += ahead * c - side * q; s.y += ahead * q + side * c; s.yaw += turn * STEP; return { half, rear, turn };
  }
  function move() {
    const delay = Number(s.set.delay); s.past[s.steps % KEPT] = [...s.levers]; const h = hand(delay), slow = hand(delay + v.late * .75); h.lift = slow.lift; h.tilt = slow.tilt; driver(h, delay);
    const was = arms(s.lift, s.tilt), bent = s.bend, { through } = oil(h, was), a = arms(s.lift, s.tilt), dBend = (s.bend - bent) / STEP, { force, brake, turns } = drive(h);
    // along the way: the body and the tyres go as one while the grip holds them together, each by itself when it does not
    const kg = v.mass + s.bucket * UNIT * v.density, [fx, fy] = [v.half * Math.cos(s.bend), v.half * Math.sin(s.bend)], slope = (wheelAt(fx, fy) - wheelAt(-v.half, 0)) / (2 * v.half), hill = -kg * G * slope / Math.hypot(1, slope), goes = Math.abs(s.v) > .01 ? Math.sign(s.v) : Math.sign(force), [wx, wy] = goes > 0 ? [fx, fy] : [-v.half, 0], steep = (wheelAt(wx + goes * .5 * Math.cos(goes > 0 ? s.bend : 0), wy + (goes > 0 ? .5 * Math.sin(s.bend) : 0)) - wheelAt(wx, wy)) / .5,
      /** A tyre that meets loose gravel steeper than some 15 degrees digs itself in; it does not climb. */ roll = (v.rolling + 2 * clamp((steep - .27) / .2, 0, 1)) * kg * G, dug = s.v > -.01 ? s.holds + s.shoves : 0, from = s.v;
    /** A speed after pushes that act and brakes that only hold. */ const next = (u: number, acts: number, holds: number, m: number) => { const x = u + acts / m * STEP, b = holds / m * STEP; return Math.abs(x) <= b ? 0 : x - Math.sign(x) * b; };
    const together = next(s.v, force + hill, brake + roll + (s.v + (force + hill) > 0 ? dug : 0), kg + turns), braked = s.tyres ? brake * Math.sign(s.tyres) : clamp(force, -brake, brake), needs = force - braked - turns * (together - s.v) / STEP;
    if (Math.abs(s.tyres - s.v) < 1e-6 && Math.abs(needs) <= s.grip) { s.v = s.tyres = together; s.push = needs; }
    else {
      const slips = Math.abs(s.tyres - s.v) < 1e-6 ? Math.sign(needs) : Math.sign(s.tyres - s.v), f = slips * s.grip, tyres = next(s.tyres, force - f, brake, turns), body = next(s.v, f + hill, roll + (f + hill > 0 || s.v > 0 ? dug : 0), kg); s.push = f;
      if ((tyres - body) * slips <= 0) s.v = s.tyres = (tyres * turns + body * kg) / (turns + kg); else { s.tyres = tyres; s.v = body; }
    }
    const spinning = Math.abs(s.tyres - s.v) > .3; if (spinning) s.spins += STEP; tell("spin", spinning && s.tyres > s.v && !s.touching, "The wheels spin. Raise the bucket a little, or ease the pedal.");
    const { half, rear, turn } = goOn(dBend), slip = s.tyres - s.v, w = v.track / 2, f = rear - v.half * dBend * half;
    for (const [i, u] of [f + slip - (turn + dBend) * w, f + slip + (turn + dBend) * w, rear + slip - turn * w, rear + slip + turn * w].entries()) { const at = s.turned[i]! + u * STEP / v.round; /* half a turn each way, as a wheel's joint stands */ s.turned[i] = at - Math.round(at); }
    tell("hasty", hasty(a, s.set.engine === "on" ? h.steer : 0), "Too fast for this bend. Slow down, and carry the bucket low.", 2); s.grip = v.grip * stand(a, through, (s.v - from) / STEP, turn); s.steps++; if (s.steps % SLIDE === 0) { dig(a); yard.step(); }
    if (s.bucket > 1e6 && a.z > 1.5 && Math.abs(s.v) > 1.4) s.high += STEP;
  }
  const cannot = (setting: string, option: string) => s.over ? "it has tipped over" : (setting === "float" || setting === "return-to-dig") && option === "on" && s.bucket * UNIT * v.density > LOADED ? "the bucket is loaded" : setting === "float" && option === "on" && arms(s.lift, s.tilt).z > 1.5 ? "the arms are high"
    : setting === "engine" && option === "on" ? s.set.direction !== "neutral" ? "put it in neutral" : s.levers.some((x) => Math.abs(x) > .05) ? "let go of the levers" : undefined : setting !== "delay" && setting !== "parking-brake" && setting !== "lever-lock" && s.set.engine !== "on" && option !== "off" && option !== "neutral" ? "start the engine" : undefined;
  /** A switch is thrown at the machine's end: what cannot be is refused, and why is told. */
  function thrown(id: string, to: string) {
    if (s.set[id] === to) return; const why = cannot(id, to); if (why) { const { short, label } = simulation.settings.find((x) => x.id === id)!, text = `${short ?? label}: ${why}.`, last = s.notes.at(-1)!; if (last.text !== text || now() - last.t >= STANDS) happened(text, 1); return; }
    if (id === "return-to-dig" && to === "on") { const a = arms(s.lift, s.tilt); if (a.z <= v.flat + .01 && Math.abs(a.tilt) < .02) happened("The bucket is down already. Drive into the heap.", 1); }
    set({ ...(to === "on" && MOVES.includes(id) ? STILL : {}), [id]: to }); if (id === "parking-brake") happened(`The parking brake is ${to}.`); if (id === "parking-brake" || id === "direction") s.driver = false; if (id !== "engine") return; if (to === "on") { s.engine = v.idle; happened("The engine runs."); } else set({ direction: "neutral", ...STILL, "kick-down": "off" });
    tell("off", to === "off", "The engine is off and the brakes hold. Start it to go on.");
  }
  /** Switches go the same way as the levers, and are as late. */
  const arrive = () => { const late = Math.round(Number(s.set.delay) / STEP); while (s.asks.length && s.asks[0]![0] + late <= s.steps) { const [, id, to] = s.asks.shift()!; thrown(id, to); } };
  return {
    get time() { return now(); }, get settings() { return s.set; }, notes: () => s.notes, cannot,
    set(change) { for (const [id, to] of Object.entries(change)) if (id === "delay") set({ delay: to }); else s.asks.push([s.steps, id, to]); arrive(); },
    steer(levers) { s.levers = controls.map((c) => clamp(Number.isFinite(levers[c.signal]) ? levers[c.signal]! : 0, c.from, 1)); },
    go(seconds) { s.due += seconds; for (; s.due >= STEP - 1e-9; s.due -= STEP) { arrive(); tick(); } if (!Number.isFinite(s.x + s.v + s.z + s.pitch + s.engine + s.lift + s.bucket)) throw new Error("the simulation lost its numbers"); },
    read() {
      const a = arms(s.lift, s.tilt), [ex, ez] = edge(a, lipX, lipZ), [mx, my] = at3(ex, ez), [along, across] = inside(yard.body, mx, my), w = v.track / 2, swing = Math.atan((wheelAt(-v.half, w) - wheelAt(-v.half, -w)) / v.track) - s.roll, got = hand(Number(s.set.delay) + STEP);
      return { speed: Math.abs(s.v) * 3.6, engine: s.engine, load: s.bucket * UNIT * v.density / 1000, /** Its lower end, above the hard ground: what it rests on or has over it of gravel does not count. */ edge: Math.max(0, Math.min(at3(ex, ez, v.wide / 2)[2], at3(ex, ez, -v.wide / 2)[2])), height: a.z, angle: a.tilt * 360 / TURN, push: Math.abs(s.push) / 1000, gear: s.way * (s.gear + 1), lifted: s.lift, tilted: s.tilt, bend: s.bend * 360 / TURN, axle: clamp(swing, -v.swing, v.swing) * 360 / TURN,
        "wheel-front-left": s.turned[0]!, "wheel-front-right": s.turned[1]!, "wheel-rear-left": s.turned[2]!, "wheel-rear-right": s.turned[3]!, spin: s.spins, spill: s.spilt, touches: s.touches, blow: s.blow, struck: s.struck, scrape: s.over ? 0 : s.scrape, "hard-blows": s.winces, "carried-high": s.high, rear: s.rear / G / 1000, "on-lorry": yard.load.total() * UNIT * v.density / 1000, /** Seen from above, in over the nearest of the side it is loaded from and the two ends. */ "over-lorry": Math.min(v.bodyWide - across, along, v.bodyLong - along),
        steer: got.steer, lift: got.lift, tilt: got.tilt, throttle: got.throttle, brake: got.brake, "brake-left": got.left, horn: got.horn, go: got.go, turn: got.turn,
        /* in four strokes each cylinder fires once in two turns */ beat: s.engine / 60 * v.cylinders / 2, effort: s.effort, presses: s.presses, slip: Math.abs(s.tyres - s.v), stirs: s.stirs };
    },
    place: () => ({ x: s.x, y: s.y, z: s.z, yaw: s.yaw, pitch: s.pitch, roll: s.roll }),
    world() {
      const a = arms(s.lift, s.tilt), [lx, lz] = edge(a, lipX, lipZ), l = at3(lx, lz, v.wide * .45), r = at3(lx, lz, -v.wide * .45);
      const { field, at } = shelf.lie(a.tilt - s.pitch, s.bucket * UNIT); return { fields: [...yard.fields(), { id: "bucket-load", field, at, on: "C_bucket" }], things: yard.things(), falling: s.pours ? [{ from: l, to: r, floor: yard.under((l[0] + r[0]) / 2, (l[1] + r[1]) / 2), rate: s.pours * UNIT * v.density / STEP / SLIDE }] : [] };
    },
  };
}
/** A machine and its yard from values and a start, or going on from what was kept of both. */
export function open(values: Values, start: string, kept?: { machine: State; yard: YardState }) { const v = given(values), yard = new Yard(v, kept?.yard), state = kept?.machine ?? first(v, start); return { run: machine(v, yard, state), yard, state, v, kept: { machine: state, yard: yard.state } }; }

const choice = (id: string, label: string, ...options: [string, string, string[]?][]) => ({ id, label, options: options.map(([id, label, by]) => ({ id, label, ...(by ? { by } : {}) })) });
const sees = (id: string, label: string, unit: string, from: number, to: number, digits: number, more: object = {}) => ({ id, label, unit, from, to, digits, ...more }), moves = (id: string, label: string, unit: string, from: number, to: number, joint?: string) => sees(id, label, unit, from, to, 2, { unseen: true, ...(joint ? { joint } : {}) });
export const simulation: Simulation = {
  label: "Drive, dig and load",
  about: "Take the levers: drive into the heap, fill the bucket, carry it low and tip it on the lorry.",
  note: "For understanding and first practice. Nobody learns to drive a real loader from it alone.",
  misses: [
    "Nothing is felt: no seat that nods, no lever that pushes back. An operator feels the pile before they see it.",
    "The push at the wheels, the grip of the tyres and the force of digging are our own estimates; no open source states them for this machine.",
    "The gravel is a surface that slides, not single stones: it never jams, and there is no big one that stops the bucket.",
    "The ground is hard, flat and dry. No mud, no ruts, no slope but the heap itself.",
    "The tyres never slide sideways: in a bend taken too fast it tips over, where a real one may slide first.",
    "That the parking brake also takes the drive off the wheels is our assumption; the open sources only say that springs put it on.",
    "Steel that touches the lorry or the wall stops dead. Nothing is dented and nothing is pushed away.",
    "The added delay is always the same and holds back levers, pedals and switches. A real link's delay comes and goes, and holds back the picture too.",
  ],
  needs, controls, traces,
  settings: [
    choice("direction", "Direction", ["forward", "Forward", ["KeyF", "button5"]], ["neutral", "Neutral", ["KeyN", "button3"]], ["reverse", "Reverse", ["KeyR", "button4"]]),
    choice("parking-brake", "Parking brake", ["on", "On", ["KeyP", "button2"]], ["off", "Off", ["KeyP", "button2"]]),
    choice("kick-down", "First gear", ["on", "Kick down", ["KeyG", "button0"]], ["off", "By itself"]),
    { short: "Dig", glyph: "pose-dig", ...choice("return-to-dig", "Return to dig", ["on", "On", ["KeyO", "Digit1", "button13"]], ["off", "Off"]) },
    { glyph: "pose-carry", ...choice("carry", "Carry", ["on", "On", ["Digit2"]], ["off", "Off"]) },
    { short: "Up", glyph: "arms-up", ...choice("raise-to-height", "Raise to height", ["on", "On", ["KeyU", "Digit3", "button12"]], ["off", "Off"]) },
    { glyph: "pose-tip", ...choice("tip", "Tip", ["on", "On", ["Digit4"]], ["off", "Off"]) },
    choice("float", "Float", ["on", "On", ["KeyB"]], ["off", "Off", ["KeyB"]]),
    choice("lever-lock", "Lever lock", ["on", "Locked"], ["off", "Free"]),
    choice("engine", "Engine", ["off", "Engine off", ["Escape"]], ["on", "Runs", ["Escape"]]),
    { short: "Delay", ...choice("delay", "Added delay, constant", ["0", "None"], ["0.1", "0.1 s"], ["0.2", "0.2 s"], ["0.3", "0.3 s"], ["0.5", "0.5 s"]) },
  ],
  readings: [
    sees("speed", "Speed", "km/h", 0, 40, 1, { part: "transmission", simple: true }), sees("load", "Load in the bucket", "t", 0, 10, 1, { short: "Load", part: "bucket", simple: true }),
    sees("edge", "Cutting edge above the ground", "m", 0, 6, 2, { short: "Edge", part: "bucket" }), sees("angle", "Bucket angle", "deg", -65, 60, 0, { short: "Angle", part: "bucket" }), sees("engine", "Engine speed", "rpm", 0, 2000, 0, { short: "Engine", part: "engine" }), sees("push", "Push at the wheels", "kN", 0, 300, 0, { short: "Push", part: "front-axle" }),
    moves("height", "Bucket's pins above the ground", "m", 0, 5), moves("gear", "Gear, below nought in reverse", "1", -4, 4), moves("lifted", "Lift cylinders, out", "m", 0, .768, "J_lift"), moves("tilted", "Tilt cylinder, out", "m", 0, .455, "J_tilt"), moves("bend", "Bent to the left", "deg", -37, 37, "J_steer"), moves("axle", "Rear axle, left side up", "deg", -15, 15, "J_axle"),
    moves("wheel-front-left", "Front wheel, left", "turn", -.5, .5, "J_wheel_front_left"), moves("wheel-front-right", "Front wheel, right", "turn", -.5, .5, "J_wheel_front_right"), moves("wheel-rear-left", "Rear wheel, left", "turn", -.5, .5, "J_wheel_rear_left"), moves("wheel-rear-right", "Rear wheel, right", "turn", -.5, .5, "J_wheel_rear_right"),
    moves("spin", "Time the wheels have spun", "s", 0, 60), moves("spill", "Gravel spilt on the way", "kg", 0, 5e3), moves("touches", "Touched the lorry or the wall", "count", 0, 20), moves("blow", "How fast it closed on what it struck last", "m/s", 0, 5), moves("struck", "What it struck last is made of: its place in the list of materials", "1", 0, MATERIALS.length - 1), moves("scrape", "How fast it slides along what it touches", "m/s", 0, 5), moves("hard-blows", "Blows hard enough to make the driver react", "count", 0, 20), moves("carried-high", "Time driven with a high bucket", "s", 0, 60), moves("rear", "Weight on the rear wheels", "t", 0, 25),
    sees("on-lorry", "Load on the lorry", "t", 0, 40, 1, { short: "on the lorry", unseen: true }), moves("over-lorry", "Cutting edge in over the lorry", "m", -20, 5),
    moves("beat", "Cylinders that fire in a second", "Hz", 0, 120), moves("effort", "How hard the engine works, of what it can at this speed", "1", 0, 1), moves("presses", "How hard the pump presses, of its most", "1", 0, 1), moves("slip", "Tyres run on the ground", "m/s", 0, 5), moves("stirs", "Gravel on the move at the bucket", "kg/s", 0, 1e4),
    ...controls.map((c) => moves(c.signal, c.label, "1", c.from, 1)),
  ],
  starts: [{ id: "yard", label: "In the yard" }, { id: "pile", label: "Before the heap" }, { id: "lorry", label: "At the lorry, loaded" }],
  speeds: [1],
  sounds: { beat: "beat", effort: "effort", rolls: "speed", slips: "slip", gravel: "stirs", knock: "touches", blow: "blow", struck: "struck", scrapes: "scrape", wince: "hard-blows", horn: "horn", back: "gear" },
  dash: { on: "S_main_screen", reads: ["load", "on-lorry"], back: "gear" },
  begin: (values, start) => open(values, start).run,
};
