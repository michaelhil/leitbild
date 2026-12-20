// One gate valve with its electric actuator: how far the wedge is, how hard the stem pushes, and what the motor or a person at the hand
// wheel can do against it. It reads no clock, no file and no default: all it knows arrives as values. SI units inside, speeds in rpm.
import { refused, type Need, type Note, type Run, type Settings, type Simulation, type Values } from "../../shared/simulation.ts";

const n = (fact: string, unit: string, least: number, most: number, more: Pick<Need, "own" | "as"> = {}): Need => ({ fact, unit, least, most, ...more });
const list = { as: "list" } as const, own = { own: true } as const, drive = (name: string) => `actuator/${name}`;
const needs = {
  // the valve: its travel, its thread, and what holds the wedge
  stroke: n("stroke", "m", .01, 2), lead: n("stem-lead", "m", .001, .1), pitch: n("stem-pitch", "m", .001, .05), stem: n("stem-diameter", "m", .01, .3),
  grease: n("stem-friction", "1", .03, .4), greases: n("stem-friction", "1", .03, .4, { as: "limits" }), rub: n("seat-friction", "1", .1, 1), seat: n("seat-diameter", "m", .01, 2),
  packing: n("packing-force", "N", 0, 1e5), full: n("design-difference", "Pa", 0, 4e7),
  // the actuator: gears, switch and limits
  ratio: n(drive("gear-ratio"), "1", 5, 400), running: n(drive("gear-efficiency-running"), "1", .1, .95), pullout: n(drive("gear-efficiency-pullout"), "1", .1, .95), trip: n(drive("torque-switch-setting"), "N.m", 10, 1e5), strongest: n(drive("highest-torque"), "N.m", 10, 1e5), thrust: n(drive("highest-thrust"), "kN", 1, 1e4),
  // the motor, as measured at full voltage and at 60 %; the curves between them are only compared with (model.test.ts)
  speeds: n(drive("motor-curve-speed"), "rpm", 0, 4e3, list), torques: n(drive("motor-curve-100"), "N.m", 0, 1e4, list), weak: n(drive("motor-curve-60"), "N.m", 0, 1e4, list), currents: n(drive("motor-curve-current"), "A", 0, 5e3, list),
  // by hand
  wheelRatio: n(drive("handwheel-ratio"), "1", 1, 200), wheelEfficiency: n(drive("handwheel-efficiency"), "1", .05, .95), wheel: n(drive("handwheel-diameter"), "m", .1, 1.5),
  // what is around it
  field: n("field-speed", "rpm", 500, 3600, own), flank: n("flank-angle", "deg", 0, 30, own), lean: n("seat-lean", "deg", 1, 10, own), stiffness: n("stiffness", "N/m", 1e7, 1e10, own), break: n("break-travel", "m", .0005, .05, own), free: n("free-share", "1", .3, 1, own),
  handSpeed: n("hand-speed", "rpm", 5, 60, own), handForce: n("hand-force", "N", 50, 1000, own), lever: n("lever-travel", "deg", 5, 90, own), worm: n("worm-turns", "1", 5, 100, own),
} satisfies Record<string, Need>;
type Lists = "speeds" | "torques" | "weak" | "currents" | "greases";
/** The same values, each number a number and each list a list. */
type V = { readonly [K in keyof typeof needs]: K extends Lists ? readonly number[] : number };

/** Seconds a step takes; the share of the voltage at which the weaker curve was measured; how long the lever is held down, s. */
const STEP = .01, WEAK = .6, PRESS = 1;
const RAD = Math.PI / 180;
/** y at x on a curve: straight between its points, held at the ends. */
const at = (x: number, xs: readonly number[], ys: readonly number[]): number => { let i = 1; while (i < xs.length - 1 && xs[i]! < x) i++; return ys[i - 1]! + (ys[i]! - ys[i - 1]!) * Math.min(1, Math.max(0, (x - xs[i - 1]!) / (xs[i]! - xs[i - 1]!))); };

/** Where the stem is, in metres above shut: below 0 the wedge sits, and stem and yoke are pressed together by that much. `grip`: the largest
 *  push it was shut with, N. */
export interface State { x: number; grip: number }
/** Friction of the stem thread, and the pressure difference, Pa. */
export interface Load { grease: number; difference: number }
/** The torque that a push of one newton asks for, in metres (the common formula of a trapezoidal thread). */
export const arm = (v: V, grease: number) => { const d = v.stem - v.pitch / 2, rise = v.lead / (Math.PI * d), c = Math.cos(v.flank * RAD); return d / 2 * (c * rise + grease) / (c - grease * rise); };
/** Friction of the wedge for each newton that presses on it: shutting (1) or opening (-1). */
const rubs = (v: V, way: 1 | -1) => v.rub / (Math.cos(v.lean * RAD) - way * v.rub * Math.sin(v.lean * RAD));
/** What the pressure adds to the push while the wedge slides on its seats, N, and how hard the water pushes the stem out. */
const pressed = (v: V, p: number, way: 1 | -1) => rubs(v, way) * p * Math.PI / 4 * v.seat ** 2, out = (v: V, p: number) => p * Math.PI / 4 * v.stem ** 2;
/** The push it takes to move the stem on from here, N: down while shutting, up while opening; never less than nothing, for the thread holds by itself. */
export function push(v: V, s: State, load: Load, way: 1 | -1): number {
  const p = load.difference, slide = Math.max(0, Math.min(1, (v.free * v.stroke - s.x) / (v.free * v.stroke - v.break)));
  const still = v.packing + way * out(v, p) + slide * pressed(v, p, way); if (way === 1) return Math.max(0, still - Math.min(0, s.x) * v.stiffness);
  // what wedged it holds it too, though less; the larger of the two has to be overcome
  const c = v.rub * Math.cos(v.lean * RAD), w = Math.sin(v.lean * RAD), stuck = v.packing - out(v, p) + (c - w) / (c + w) * Math.max(0, s.grip - v.packing - out(v, p));
  const loose = Math.max(0, Math.min(1, 1 - s.x / v.break)), first = Math.max(still, loose * stuck + (1 - loose) * still);
  // the nut first takes back what stem and yoke gave, and the pull rises meanwhile
  const given = seated(v, s.grip, load); return Math.max(0, s.x < 0 && given < 0 ? first * (1 - s.x / given) : first);
}
/** The largest push on the way from here: to bring the wedge off its seats, or onto them; once it sits, what presses it now. */
export const hardest = (v: V, s: State, load: Load, way: 1 | -1) => push(v, way === -1 && s.x < 0 || way === 1 && s.x > 0 ? { ...s, x: 0 } : s, load, way);
/** How far stem and yoke have given (below 0) when the wedge was shut with this push. */
export const seated = (v: V, grip: number, load: Load) => -Math.max(0, grip - v.packing - out(v, load.difference) - pressed(v, load.difference, 1)) / v.stiffness;

/** The motor's torque, N.m, and current, A, at a speed and a share of the voltage. Each speed has its own power of the voltage, from the two curves. */
export function motor(v: V, rpm: number, volts: number): { torque: number; current: number } {
  const x = rpm / v.field * v.speeds.at(-1)!, full = at(x, v.speeds, v.torques), low = at(x, v.speeds, v.weak), share = full > 0 && low > 0 ? volts ** (Math.log(low / full) / Math.log(WEAK)) : volts ** 2;
  return { torque: full * share, current: at(x, v.speeds, v.currents) * Math.sqrt(share) };
}
/** The part of the motor's work that reaches the stem nut: less near stall. */
const gears = (v: V, rpm: number) => v.pullout + (v.running - v.pullout) * Math.min(1, rpm / v.field);
/** Torque the motor can hold up at the stem nut at this speed. */
export const holds = (v: V, rpm: number, volts: number) => motor(v, rpm, volts).torque * gears(v, rpm) * v.ratio;
/** The speed at which the motor carries this torque at the stem nut: 0 if it cannot start against it, or, once it runs, is slowed down until it stands
 *  (slower than a sixtieth of its field's speed is standing). */
export function carries(v: V, torque: number, volts: number, turning: boolean): number {
  if (volts <= 0 || (!turning && holds(v, 0, volts) <= torque)) return 0;
  const pace = v.field / 60; for (let hi = v.field; hi > 0; hi -= pace) { const lo = Math.max(0, hi - pace), b = holds(v, lo, volts); if (b >= torque) { const a = holds(v, hi, volts); return lo > 0 ? hi - (hi - lo) * (b > a ? Math.max(0, torque - a) / (b - a) : 0) : 0; } } return 0;
}

/** The values, checked one by one and against each other. */
export function given(values: Values): V {
  const wrong = refused(needs, values), v = values as unknown as V;
  if (!wrong.length) {
    if (v.speeds.some((p, i, all) => i > 0 && p <= all[i - 1]!)) wrong.push(`${needs.speeds.fact} does not rise from point to point`);
    for (const k of ["torques", "weak", "currents"] as const) if (v[k].length !== v.speeds.length) wrong.push(`${needs[k].fact} has ${v[k].length} points and ${needs.speeds.fact} ${v.speeds.length}`);
    if (v.torques.some((t, i) => v.weak[i]! > t)) wrong.push(`${needs.weak.fact}: the motor cannot be stronger at 60 % of its voltage than at all of it`);
    if (v.torques.at(-1) !== 0 || v.weak.at(-1) !== 0) wrong.push(`${needs.torques.fact} has to end at 0: at the speed of its field a motor gives no torque`);
    if (v.pullout > v.running) wrong.push(`${needs.pullout.fact} is above ${needs.running.fact}`);
    if (v.lead < v.pitch) wrong.push(`${needs.lead.fact} is less than ${needs.pitch.fact}`);
    if (v.trip >= v.strongest) wrong.push(`${needs.trip.fact}: the switch would let the gears carry more than they may`);
    if (v.rub <= Math.tan(v.lean * RAD)) wrong.push(`${needs.rub.fact}: a wedge this slippery would not stay shut`);
    if (v.break >= v.free * v.stroke) wrong.push(`${needs.break.fact}: the wedge would come off its seats after it is free`);
    if (v.greases[0]! <= Math.cos(v.flank * RAD) * v.lead / (Math.PI * (v.stem - v.pitch / 2))) wrong.push(`${needs.grease.fact}: this thread would not hold by itself`);
  }
  if (wrong.length) throw new Error(`The simulation cannot run:\n  ${wrong.join("\n  ")}`);
  return v;
}

const REST: Settings = { order: "stop", supply: "100", difference: "full", grease: "usual", hand: "off" };
const SHARE: Record<string, number> = { none: 0, half: .5, full: 1 }, PEOPLE: Record<string, number> = { off: 0, open: 1, two: 2, shut: 1 };
/** Which way an order or a hand moves the stem: down (1), up (-1) or not at all. */
const way = (to: string | undefined): 1 | -1 | 0 => to === "shut" ? 1 : to === "open" || to === "two" ? -1 : 0;
const long = (t: number) => t < 100 ? `${Math.round(t)} s` : `${Math.round(t / 60)} min`, count = (x: number) => Math.round(x).toLocaleString("en"), round = (x: number) => count(Math.round(x / 10) * 10);

function begin(values: Values, start: string): Run {
  const v = given(values), most = v.handForce, one = most * v.wheel / 2 * v.wheelRatio * v.wheelEfficiency;      // what one person gives: at the rim, and at the stem nut
  const shut = (torque: number, difference: number): State => { const grip = torque / arm(v, v.grease); return { grip, x: seated(v, grip, { grease: v.grease, difference }) }; };
  let s = start === "open" ? { x: v.stroke, grip: 0 } : start === "shut-by-hand" ? shut(one, 0) : shut(v.trip, v.full), set: Settings = REST;
  // what is on now; `done`: there is nothing left to do; `began`, `turned`: when, and how many turns of the wheel ago
  let steps = 0, due = 0, rpm = 0, amps = 0, torque = 0, force = 0, effort = 0, wheel = 0, done = true, began = 0, turned = 0, lever = -Infinity;
  const now = () => Math.round(steps * STEP * 100) / 100, volts = () => set.supply === "none" ? 0 : Number(set.supply) / 100, where = () => s.x <= 0 ? "shut" : s.x >= v.stroke ? "open" : `${Math.max(1, Math.round(s.x / v.stroke * 100))} % open`;
  const load = (): Load => ({ grease: set.grease === "fresh" ? v.greases[0]! : set.grease === "dry" ? v.greases[1]! : v.grease, difference: SHARE[set.difference!]! * v.full });
  const notes: Note[] = [{ t: 0, text: start === "open" ? "The valve is open and the motor off." : start === "shut-by-hand" ? "The valve is shut. Somebody shut it by hand, before there was any pressure on it." : `The valve is shut. The motor shut it, until the torque switch stopped it at ${count(v.trip)} N·m: the wedge sits hard.` }], open = new Map<string, Note>();
  const happened = (text: string, grave?: 1 | 2) => { notes.push({ t: now(), text, ...(grave ? { grave } : {}) }); };
  /** Told once, when it comes to be so, and marked when it no longer is. */
  const tell = (id: string, so: boolean, text = () => "") => { const o = open.get(id); if (so && !o) { const x: Note = { t: now(), text: text(), grave: 2 }; notes.push(x); open.set(id, x); } else if (!so && o) { o.over = now(); open.delete(id); } };
  const rest = () => { rpm = amps = torque = force = effort = 0; done = true; tell("stall", false); tell("weak", false); };

  /** The stem on by so many turns of the nut, the wedge pressed as hard as it is now. */
  function travel(to: 1 | -1, turns: number) { const x = s.x - to * turns * v.lead; s = { x: Math.min(v.stroke, x), grip: x > v.break ? 0 : to === 1 && x <= 0 ? Math.max(s.x > 0 ? 0 : s.grip, force) : s.grip }; }
  function byMotor(to: 1 | -1) {
    const l = load(), a = arm(v, l.grease), sits = s.x <= 0, t = long(now() - began);
    if (to === -1 && s.x >= v.stroke) { rest(); happened(`Open after ${t}. The limit switch has stopped the motor.`); return; }
    force = push(v, s, l, to); torque = force * a;
    if (to === 1 && torque >= v.trip) {
      // the push at the moment the switch opens, not one step after
      const last = Math.min(force, v.trip / a); rest(); if (!sits) { happened(`The torque switch has stopped the motor, but the valve is not shut: ${Math.ceil(s.x * 1000)} mm are missing. Too much of the torque is lost in the dry thread of the stem.`, 2); return; }
      happened(`Shut after ${t}. The torque switch has stopped the motor at ${count(v.trip)} N·m; the stem pushes with ${count(last / 1000)} kN.`);
      if (last > v.thrust * 1000) happened(`The actuator may push with ${count(v.thrust)} kN at most. On fresh grease the same torque pushes harder.`, 1); return;
    }
    rpm = carries(v, torque, volts(), rpm > 0); amps = motor(v, rpm, volts()).current;
    tell("stall", !rpm, () => `The motor stands still under ${Math.round(amps)} A and gets hot fast. ${to === 1 && sits ? `The wedge sits, but the motor is too weak to reach the ${count(v.trip)} N·m at which the torque switch stops it.` : `At the stem nut it gives ${round(holds(v, 0, volts()))} N·m, and the valve asks for ${round(hardest(v, s, l, to) * a)}.`} Press Stop.`);
    if (rpm) travel(to, rpm / v.ratio / 60 * STEP); else { torque = holds(v, 0, volts()); force = torque / a; }
  }
  function byWheel(to: 1 | -1) {
    const l = load(), a = arm(v, l.grease), gear = v.wheelRatio * v.wheelEfficiency * v.wheel / 2, people = PEOPLE[set.hand!]!, t = now() - began, there = to === -1 && s.x >= v.stroke;
    force = push(v, s, l, to); torque = force * a; effort = torque / gear; const hard = effort > most * people;
    if (there || (hard && to === 1 && s.x <= 0)) { rest(); happened(t < 1 ? `It is ${there ? "open" : "shut"} already.` : `${there ? "Open" : "Shut"} by hand after ${long(t)} and ${count(Math.abs(wheel - turned))} turns of the wheel.`); return; }
    tell("weak", hard, () => {
      const all = `The wheel does not move: it asks for ${round(hardest(v, s, l, to) * a / gear)} N at its rim, and ${people > 1 ? "two people at so small a wheel give at best" : "an average person gives"} ${round(most * people)}.`, equal = hardest(v, s, { ...l, difference: 0 }, to) * a <= one * people;
      return all + (to === 1 ? ` The valve is ${where()}.` : "") + (l.difference && equal ? " Make the pressures equal first." : people > 1 ? " If two cannot move it, stop and report it: no third person on the rim, and no bar." : " The motor has wedged it: two strong people may move it, at best. No bar on the wheel.");
    });
    if (hard) { effort = most * people; torque = effort * gear; force = torque / a; return; }
    const turns = v.handSpeed / 60 * STEP; wheel -= to * turns; travel(to, turns / v.wheelRatio);
  }
  const tick = () => { if (done) return; const m = way(set.order), h = way(set.hand); if (m) byMotor(m); else if (h) byWheel(h); };
  return {
    get time() { return now(); }, get settings() { return set; }, notes: () => notes,
    cannot: (setting, option) => setting === "order" && option !== "stop" && set.supply === "none" ? "no power" : setting === "hand" && option !== "off" && set.order !== "stop" ? "press Stop" : undefined,
    set(change) {
      const was = set, next: Record<string, string> = { ...set, ...change }, dead = next.supply === "none", moving = !done; if (dead) next.order = "stop"; if (next.order !== "stop") next.hand = "off"; set = next;
      const order = set.order !== was.order, hand = set.hand !== was.hand, there = (to: 1 | -1) => to === 1 ? s.x <= 0 : s.x >= v.stroke;
      if (was.supply !== set.supply) happened(dead ? `The power is gone.${order && moving ? ` The valve stays ${where()}: the thread of its stem holds it.` : ""}` : `The voltage is ${set.supply} %.${was.supply === "none" ? " The motor waits for an order." : ""}`);
      if (was.difference !== set.difference) happened(set.difference === "none" ? "The pressure is the same on both sides." : `A shut wedge has ${(SHARE[set.difference!]! * v.full / 1e6).toFixed(1)} MPa more on one side than on the other.`);
      if (was.grease !== set.grease) happened({ fresh: "Fresh grease on the stem: its thread turns easily.", usual: "The stem is greased as usual.", dry: "The stem is dry: its thread takes more of the torque." }[set.grease!]!);
      if ((order || hand) && moving) rest();
      const to = way(set.order); if (order && to) {
        if (way(was.hand) && moving) happened("The motor has taken the clutch, and the wheel goes dead in the hands. Before anybody turns it, the breaker has to be open.", 2);
        if (there(to)) happened(`It is ${set.order} already.`); else { happened(`Motor on, to ${set.order} the valve.`); began = now(); done = false; }
      } else if (order && moving && !dead) happened(`Motor off. The valve stays ${where()}.`);
      const by = way(set.hand); if (hand && by) {
        if (!way(was.hand)) { lever = now(); happened("The lever is pressed down once and springs back. The clutch now holds the hand wheel, until the motor starts."); }
        happened(`${set.hand === "two" ? "Two people turn" : "One person turns"} the wheel ${by === 1 ? "clockwise, to shut" : "anticlockwise, to open"}.`); began = now(); turned = wheel; done = false;
      } else if (hand && moving && set.order === "stop") happened(`Nobody turns any more. The valve stays ${where()}.`);
    },
    go(seconds) {
      // what is left of a step waits for the next call, so that short ones add up
      due += seconds; for (; due >= STEP - 1e-9; due -= STEP) { steps++; tick(); }
      if (!Number.isFinite(s.x + s.grip + torque + rpm + wheel)) throw new Error("the simulation lost its numbers");
    },
    read() {
      const x = Math.max(0, s.x), part = (turns: number) => turns - Math.floor(turns);
      return { travel: x * 1000, push: force / 1000, torque, speed: rpm, current: amps, rim: effort, nut: x / v.lead, worm: -part(x / v.lead * v.worm), wheel: part(wheel), lever: v.lever * Math.sin(Math.PI * Math.min(1, (now() - lever) / PRESS)) };
    },
  };
}

const choice = (id: string, label: string, ...options: [string, string][]) => ({ id, label, options: options.map(([id, label]) => ({ id, label })) });
export const simulation: Simulation = {
  label: "Open and shut the valve",
  about: "Give the motor an order, lower its voltage, or turn the wheel by hand, and watch what it takes to move the wedge.",
  note: "For understanding, not for predicting a real valve.",
  misses: [
    "The motor and the gears follow a laboratory's measurements. A whole stroke was not measured there: how the push falls while the wedge leaves its seats is our own judgement.",
    "Friction decides, and nobody knows it well: 0.10 to 0.20 in the thread of the stem, 0.4 to 0.6 at the seats. Near a limit a real valve may stall where this one moves, or the other way round.",
    "Nothing gets hot and nothing breaks here. How long this motor stands a stall is in no open source we found.",
    "A real motor has protection that stops it when it stalls. Here somebody has to press Stop.",
    "A wedge that was shut hot and then cooled, or water locked in the bonnet, can hold it much harder than shown.",
    "People tire. Here everybody turns the wheel at the same speed for as long as it takes.",
    "The pull at the rim is one person's, measured on a larger wheel. Nothing here checks two people at the wheel at once: at so small a wheel two give less than twice one.",
    "Opening, the torque switch is bypassed while the wedge leaves its seats, as is usual: a jammed wedge then meets all the motor has, up to about 2,000 N·m.",
    "The currents are those of the 460 V motor tested; a 400 V winding of the same power draws about 15 % more. A hot motor, in a warm room, gives less than these curves.",
  ],
  needs,
  settings: [
    choice("order", "Motor", ["open", "Open"], ["stop", "Stop"], ["shut", "Shut"]),
    choice("supply", "Voltage", ["100", "100 %"], ["80", "80 %"], ["70", "70 %"], ["60", "60 %"], ["none", "None"]),
    choice("difference", "Pressure difference", ["none", "None"], ["half", "Half"], ["full", "Full"]),
    choice("grease", "Grease on the stem", ["fresh", "Fresh"], ["usual", "Usual"], ["dry", "Dry"]),
    choice("hand", "By hand", ["off", "Nobody"], ["open", "1 opens"], ["two", "2 open"], ["shut", "1 shuts"]),
  ],
  readings: [
    { id: "travel", label: "Wedge above its seat", unit: "mm", from: 0, to: 300, digits: 0, part: "stem", joint: "J_stem" },
    { id: "push", label: "Push on the stem", unit: "kN", from: 0, to: 240, digits: 0, part: "stem", marks: [{ need: "thrust", label: "limit" }] },
    { id: "torque", label: "Torque at the nut", unit: "N.m", from: 0, to: 1600, digits: 0, part: "actuator/stem-nut", marks: [{ need: "trip", label: "switch" }] },
    { id: "speed", label: "Motor speed", unit: "rpm", from: 0, to: 1600, digits: 0, part: "actuator/motor" },
    { id: "current", label: "Motor current", unit: "A", from: 0, to: 60, digits: 0, part: "actuator/motor", made: "copper" },
    { id: "rim", label: "Force at the rim", unit: "N", from: 0, to: 1000, digits: 0, part: "actuator/hand-wheel" },
    { id: "nut", label: "Turns of the stem nut", unit: "turn", from: 0, to: 24, digits: 1, part: "actuator/stem-nut", joint: "J_nut" },
    { id: "worm", label: "Worm", unit: "turn", from: -1, to: 0, digits: 2, joint: "J_worm", unseen: true },
    { id: "wheel", label: "Hand wheel", unit: "turn", from: 0, to: 1, digits: 2, joint: "J_hand_wheel", unseen: true },
    { id: "lever", label: "Declutch lever", unit: "deg", from: 0, to: 45, digits: 0, joint: "J_lever", unseen: true },
  ],
  starts: [{ id: "shut", label: "Shut by motor" }, { id: "shut-by-hand", label: "Shut by hand" }, { id: "open", label: "Open" }],
  speeds: [1, 5, 60],
  begin,
};
