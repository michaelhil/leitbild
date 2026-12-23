// A control rod drive: three coils get their orders one after the other, latches follow the currents, and the rod hangs on whichever latches hold it, or falls.
// The counter counts the orders, the indicator feels the rod. It reads no clock, no file and no default: all it knows arrives as values. SI units inside.
import { refused, type Need, type Run, type Settings, type Simulation, type Values } from "../../shared/simulation.ts";
import { choice, LIST, need as n, OWN as own, telling } from "../plant-run.ts";

const needs = {
  // the rod and its steps
  step: n("step", "m", .001, .1), steps: n("travel-steps", "count", 10, 1000), stepTime: n("step-time", "s", .1, 10), interval: n("step-interval", "s", .1, 60),
  mass: n("falling-mass", "kg", 10, 1000), weight: n("weight-in-water", "N", 100, 1e4), brake: n("brake-steps", "count", 0, 200),
  // the currents
  liftFull: n("lift-pull-current", "A", 1, 200), liftHold: n("lift-hold-current", "A", 1, 200), full: n("gripper-current", "A", .5, 50), hold: n("holding-current", "A", .5, 50),
  // what shows where the rod is
  spacing: n("indicator-spacing", "m", .01, 1), alarm: n("difference-alarm", "count", 1, 100), longest: n("longest-fall", "s", .5, 10),
  out: n("orders-out", "s", 0, 10, LIST), in: n("orders-in", "s", 0, 10, LIST), fullTime: n("lift-full", "s", .001, 5, own),
  lag: n("coil-lag", "s", .005, 1, own), pull: n("latch-pull", "A", .1, 50, own), drop: n("latch-drop", "A", .05, 50, own), liftPull: n("lift-pull", "A", .5, 200, own), liftDrop: n("lift-drop", "A", .1, 200, own),
  latchTime: n("latch-time", "s", .001, 1, own), liftTime: n("lift-time", "s", .001, 1, own), catches: n("catch-speed", "m/s", .001, 1, own),
  fast: n("fall-speed", "m/s", .1, 20, own), slow: n("brake-speed", "m/s", .05, 20, own), bounce: n("bounce", "1", 0, .9, own),
  from: n("start-steps", "count", 1, 1000, own), wait: n("start-wait", "s", 0, 60, own),
  // what only the picture needs
  small: n("small-travel", "m", .05, 5, own), stroke: n("armature-stroke", "m", .001, .1, own),
} satisfies Record<string, Need>;
type V = { readonly [K in keyof typeof needs]: K extends "out" | "in" ? readonly number[] : number };

/** Seconds a step of the calculation takes. */
const DT = .001;

/** The values, checked one by one and against each other. */
export function given(values: Values): V {
  const wrong = refused(needs, values), v = values as unknown as V;
  if (!wrong.length) {
    for (const k of ["out", "in"] as const) if (v[k].length !== 6 || v[k].some((t, i) => i > 0 && t <= v[k][i - 1]!) || v[k][5]! >= v.stepTime) wrong.push(`${needs[k].fact}: six times are needed, each later than the one before and all within the step`);
    if (v.interval < v.stepTime) wrong.push(`${needs.interval.fact}: the next step would begin before this one has ended`);
    if (!(v.drop < v.pull && v.pull < v.hold && v.hold <= v.full)) wrong.push("the currents of the latches have to rise in this order: they fall open, they close, holding, during a step");
    if (!(v.liftDrop < v.liftHold && v.liftHold < v.liftPull && v.liftPull < v.liftFull)) wrong.push("the currents of the lift have to rise in this order: it lets go, it is held, it pulls up, full");
    if (v.brake >= v.steps || v.from > v.steps) wrong.push(`${needs.steps.fact}: the rod's way is shorter than what lies on it`);
    if (v.slow >= v.fast) wrong.push(`${needs.slow.fact}: the narrow tubes would not brake the rod`);
  }
  if (wrong.length) throw new Error(`The simulation cannot run:\n  ${wrong.join("\n  ")}`);
  return v;
}

/** A coil with what it moves: its current, whether it pulls, and how far what it moves has gone, 0 to 1. */
interface Coil { i: number; on: boolean; at: number }
/** The coil after one step of the calculation, with so much current ordered. With a `pull` that no current reaches, what it moves stays open or falls open. */
function followed(c: Coil, order: number, lag: number, pull: number, drop: number, time: number): Coil {
  const i = c.i + (order - c.i) * DT / lag;
  const on = c.on ? i > drop && pull < Infinity : i >= pull;
  return { i, on, at: Math.min(1, Math.max(0, c.at + (on ? DT : -DT) / time)) };
}
/** Speed of the falling rod after one step: its weight pulls, the water holds it back with the square of the speed. */
export const fallen = (v: V, height: number, speed: number) => { const most = height > v.brake * v.step ? v.fast : v.slow; return speed + v.weight / v.mass * (1 - speed * Math.abs(speed) / most ** 2) * DT; };
/** What the indicator says for a rod so many steps out: the coil that is nearest. */
export const felt = (v: V, steps: number) => { const six = Math.round(v.spacing / v.step); return six * Math.floor((steps + six / 2) / six); };

function begin(values: Values, start: string): Run {
  const v = given(values), trip = start === "trip", top = v.steps * v.step;
  let set: Settings = { command: trip ? "hold" : "out", breakers: "closed", fault: start === "counter" ? "latches" : "none" };
  let ticks = 0, due = 0, counter = trip ? v.steps : v.from, x = counter * v.step, speed = 0;
  let lift: Coil = { i: 0, on: false, at: 0 }, movable: Coil = { ...lift }, stationary: Coil = { i: v.hold, on: true, at: 1 };
  // which latches carry the rod, and where the rod hangs on the movable ones when they are down
  let held = true, carried = false, base = x;
  // the step under way: its way and the time since its first order; and when the next may begin
  let way: "out" | "in" | undefined, phase = 0, next = v.wait, dropped: number | undefined, falling = false, braked = false, tripAt = trip ? v.wait : Infinity;
  const now = () => Math.round(ticks * DT * 1000) / 1000, { notes, happened, tell } = telling(now);
  const place = () => x / v.step, indicator = () => felt(v, place()), closed = () => set.breakers === "closed", dead = () => set.fault === "coil", counted = () => Math.round(counter);
  happened(trip ? "The rod is all the way out, held by the stationary latches. In a moment the trip breakers open." : start === "counter" ? "The rod is half way out and will be told to go further. All currents are as they should be. But dirt keeps the movable latches from closing."
    : "The rod is half way out and will be told to go further. Go to 0.1 times to see one coil after the other.");

  const stop = () => { set = { ...set, command: "hold" }; };
  function open() { set = { ...set, breakers: "open", command: "hold" }; way = undefined; dropped = now(); happened("The trip breakers are open: all three coils lose their current."); }
  /** The current ordered for each coil now. */
  function orders(): [lift: number, movable: number, stationary: number] {
    if (!closed()) return [0, 0, 0];
    if (dead()) return [0, v.hold, 0];
    if (!way) return [0, carried && !held ? v.hold : 0, v.hold];      // the movable latches keep the rod until the stationary ones have it
    const t = phase, on = (a: number, b: number) => t >= a && t < b, o = v[way];
    const [up, down, m0, m1, s0, s1] = way === "out" ? [o[2]!, o[5]!, o[0]!, o[4]!, o[1]!, o[3]!] : [o[0]!, o[3]!, o[1]!, o[5]!, o[2]!, o[4]!];
    return [on(up, down) ? (t < up + v.fullTime ? v.liftFull : v.liftHold) : 0, on(m0, m1) ? v.full : 0, on(s0, s1) ? 0 : v.full];
  }
  function tick() {
    if (now() >= tripAt) { tripAt = Infinity; if (closed()) open(); }
    if (!way && closed() && !dead() && set.command !== "hold" && now() >= next) {
      if (set.command === "out" ? counter >= v.steps : counter <= 0) { happened(set.command === "out" ? "The counter is at its end. No more steps out." : "The counter is at zero. No more steps in."); stop(); }
      else { way = set.command as "out" | "in"; phase = 0; next = now() + v.interval; }
    }
    const [l, m, s] = orders();
    lift = followed(lift, l, v.lag, v.liftPull, v.liftDrop, v.liftTime); movable = followed(movable, m, v.lag, set.fault === "latches" ? Infinity : v.pull, v.drop, v.latchTime); stationary = followed(stationary, s, v.lag, v.pull, v.drop, v.latchTime);
    if (way) { phase += DT; if (phase >= v.stepTime) { counter += way === "out" ? 1 : -1; way = undefined; } }
    // who holds the rod
    const slow = Math.abs(speed) <= v.catches, groove = (h: number) => Math.min(top, Math.max(0, Math.round(h / v.step) * v.step)), were = held || carried;
    const holds = stationary.on && stationary.at === 1 && (held || slow), carries = movable.on && movable.at === 1 && (carried || slow), up = lift.at * v.step;
    if (holds && !held && !carried) x = groove(x);
    if (carries && !carried) base = held || holds ? x - up : groove(x) - up;
    held = holds; carried = carries;
    if (held) { speed = 0; if (carried) base = x - up; } else if (carried) { speed = 0; x = Math.min(top, Math.max(0, base + up)); } else fall(were);
    tell("differ", Math.abs(counter - indicator()) >= v.alarm, () => `Alarm: the counter says ${counted()}, the indicator ${indicator()}. Believe the indicator: it feels the rod.`, 2);
    ticks++;
  }
  function fall(began: boolean) {
    if (x <= 0 && speed === 0) return;
    if (began) { falling = true; braked = false; happened(!closed() ? "The latches have let go. The rod falls." : dead() ? "Nobody holds the rod any more. It falls." : "The stationary latches have let go, as ordered. The movable latches have not closed. The rod falls.", closed() ? 2 : undefined); }
    speed = fallen(v, x, speed); x -= speed * DT;
    if (!braked && x <= v.brake * v.step) { braked = true; if (dropped !== undefined) happened(`${(now() - dropped).toFixed(2)} s after the current went, the rod reaches the narrow tubes that brake it. At most ${v.longest} s are allowed.`); }
    if (x > 0) return;
    x = 0; speed = speed > v.catches ? -speed * v.bounce : 0;
    if (falling) { falling = false; happened(`The rod is on the bottom${dropped === undefined ? "" : `, ${(now() - dropped).toFixed(2)} s after the current went`}. The bottom light is on. The counter still says ${counted()}: it counts orders, not the rod.`, closed() ? 2 : undefined); dropped = undefined; }
  }
  return {
    get time() { return now(); }, get settings() { return set; }, notes: () => notes,
    cannot(setting, option) {
      if (setting !== "command" || option === "hold") return undefined;
      return !closed() ? "breakers open" : dead() ? "stopped by the alarm" : option === "out" ? (counter >= v.steps ? "at the end" : undefined) : counter <= 0 ? "at zero" : undefined;
    },
    set(change) {
      const was = set, asked = { ...set, ...change } as Settings;
      if (asked.fault !== was.fault) {
        set = { ...set, fault: asked.fault! };
        if (asked.fault === "coil") { way = undefined; stop(); if (closed()) happened("Alarm: the current of the stationary coil is not what was ordered. The control stops all steps and gives the movable coil current, to save the rod.", 2); }
        else happened(asked.fault === "latches" ? "Dirt keeps the movable latches open from now on, whatever current their coil has." : was.fault === "coil" ? "The coil has its current again, and the alarm is reset." : "The movable latches close again.");
      }
      if (asked.breakers !== was.breakers) {
        if (asked.breakers === "open") { tripAt = Infinity; open(); }
        else { set = { ...set, breakers: "closed" }; dropped = undefined; next = now() + v.interval; if (x === 0) { counter = 0; happened("The breakers are closed, and somebody sets the counter to zero by hand. Now both say the same."); } else happened("The breakers are closed again. Closing latches do not catch a rod that falls."); }
      }
      if (asked.command !== was.command && set.command === was.command && !this.cannot("command", asked.command!)) {
        set = { ...set, command: asked.command! }; next = Math.max(next, now());
        happened(set.command === "hold" ? "Hold. The step under way is finished, then nothing moves." : `Ordered: steps ${set.command}, ${Math.round(60 / v.interval)} a minute.`);
      }
    },
    go(seconds) {
      // what is left of a step waits for the next call, so that short ones add up
      due += seconds; for (; due >= DT - 1e-9; due -= DT) tick();
      if (!Number.isFinite(x + speed + lift.i + movable.i + stationary.i)) throw new Error("the simulation lost its numbers");
    },
    read() {
      const mm = v.small / v.steps * 1000;
      return {
        counter, indicator: indicator(), rod: place(), lift: lift.i, movable: movable.i, stationary: stationary.i,
        raised: lift.at * v.step * 1000, ring: movable.at * v.stroke * 1000, lower: stationary.at * v.stroke * 1000, groove: x % v.step * 1000,
        counterUp: counter * mm, indicatorUp: indicator() * mm, rodUp: place() * mm,
      };
    },
  };
}

export const simulation: Simulation = {
  label: "The counter climbs, the rod has fallen",
  about: "The rod is ordered out, step by step. Watch three things on the small drive: the blue pointer is the counter, the orange one the position indicator, and the rod between them is the rod itself. Which one do you believe? Then see a healthy drive slowly, coil after coil. And open the trip breakers: they cut the current of all drives at once, to shut the reactor down.",
  note: "For understanding, not for predicting a real plant.",
  misses: [
    "Published are the order of the coils in a step, the 780 ms it takes, and the currents. The times of the single orders inside a step are our own choice, and so is how quickly a current rises and falls.",
    "The fall is fitted to one plant, 1.55 s to the narrow tubes. In a second plant, which it was not fitted to, the rods took 1.44 to 1.47 s: ours is 6 to 8 % slower.",
    "The last piece is fitted to an older, smaller plant. How high the rod bounces is our own choice.",
    "A rod that starts to fall from half way takes less time than the limit is made for: that counts from the top.",
    "The latches swing 1.6 mm in reality, and lift the rod by as much when they take it over. The swing is drawn much larger, the lifting is left out.",
    "The control sees only currents. A coil without current gives an alarm at once, and all steps stop. Latches that do not close give none: only the position indicator tells.",
    "In a real plant several rods move together, and the reactor's power falls when one drops. Both are left out.",
  ],
  needs,
  settings: [
    choice("command", "Rod", ["in", "In"], ["hold", "Hold"], ["out", "Out"]),
    choice("breakers", "Breakers", ["closed", "Closed"], ["open", "Open"]),
    choice("fault", "Fault", ["none", "None"], ["latches", "Latches fail"], ["coil", "Coil fails"]),
  ],
  readings: [
    { id: "counter", label: "Counter, steps", unit: "1", from: 0, to: 240, digits: 0, part: "counter-pointer" },
    { id: "indicator", label: "Indicator, steps", unit: "1", from: 0, to: 240, digits: 0, part: "indicator-pointer" },
    { id: "rod", label: "The rod itself, steps", unit: "1", from: 0, to: 240, digits: 0, part: "small-rod" },
    { id: "lift", label: "Lift coil", unit: "A", from: 0, to: 45, digits: 0, part: "coil-stack" },
    { id: "movable", label: "Movable coil", unit: "A", from: 0, to: 9, digits: 1, part: "movable-gripper" },
    { id: "stationary", label: "Stationary coil", unit: "A", from: 0, to: 9, digits: 1, part: "stationary-gripper" },
    { id: "raised", label: "Movable latches raised", unit: "mm", from: 0, to: 16, digits: 1, joint: "J_lift", unseen: true },
    { id: "ring", label: "Ring of the movable latches", unit: "mm", from: 0, to: 17, digits: 1, joint: "J_movable", unseen: true },
    { id: "lower", label: "Ring of the stationary latches", unit: "mm", from: 0, to: 17, digits: 1, joint: "J_stationary", unseen: true },
    { id: "groove", label: "Drive rod within one step", unit: "mm", from: 0, to: 16, digits: 1, joint: "J_groove", unseen: true },
    { id: "counterUp", label: "Pointer of the counter", unit: "mm", from: 0, to: 910, digits: 0, joint: "J_counter", unseen: true },
    { id: "indicatorUp", label: "Pointer of the indicator", unit: "mm", from: 0, to: 910, digits: 0, joint: "J_indicator", unseen: true },
    { id: "rodUp", label: "Rod in the small drive", unit: "mm", from: 0, to: 910, digits: 0, joint: "J_rod", unseen: true },
  ],
  starts: [{ id: "counter", label: "Latches fail, rod out" }, { id: "healthy", label: "Healthy drive, rod out" }, { id: "trip", label: "Breakers open, rod falls" }],
  // the three windings are drawn by their current: blue without, red from what a set of latches gets in a step
  warmth: { what: "Current in a coil", unit: "A", from: 0, to: 8, of: [{ by: "lift", parts: ["coil-stack:winding_lift"] }, { by: "movable", parts: ["coil-stack:winding_movable"] }, { by: "stationary", parts: ["coil-stack:winding_stationary"] }] },
  speeds: [1, .1, 10],
  begin,
};
