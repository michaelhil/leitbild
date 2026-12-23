// The pressurizer's relief valve on its line: the coil lifts a pilot, the chamber above the main disc empties through it, the steam in front lifts the disc.
// What flows out takes the pressure down, sounds in the tailpipe and heats it. The lamp knows the coil only. It reads no clock, no file and no default: all it
// knows arrives as values. SI units inside.
import { refused, type Need, type Run, type Settings, type Simulation, type Values } from "../../shared/simulation.ts";
import { choice, line, LIST, need as n, OWN as own, telling, uneven } from "../plant-run.ts";

const needs = {
  // when it opens and shuts
  opens: n("opening-pressure", "Pa", 1e7, 1.8e7), shuts: n("reseat-pressure", "Pa", 1e7, 1.8e7), trip: n("trip-pressure", "Pa", 5e6, 1.6e7), injection: n("injection-pressure", "Pa", 5e6, 1.6e7), tripAt: n("trip-pressure", "MPa", 5, 16), injectionAt: n("injection-pressure", "MPa", 5, 16),
  // how much gets through
  bore: n("bore", "m", .01, .15), share: n("flow-coefficient", "1", .3, 1), rated: n("rated-flow", "kg/s", 1, 200),
  // the pilot, the chamber and the disc
  piston: n("piston-diameter", "m", .01, .2), balance: n("balance", "1", .1, .9), lift: n("lift", "m", .002, .05), pilot: n("pilot-stroke", "m", .002, .06), room: n("chamber-shut", "m3", 1e-5, 1e-2),
  drain: n("pilot-hole", "m", .0005, .02), feed: n("feed-hole", "m", .0001, .01), feedOpen: n("feed-hole-open", "m", .0001, .01), leak: n("ring-leak", "m", 0, .01), coilOn: n("coil-on-time", "s", 0, 5), coilOff: n("coil-off-time", "s", 0, 5),
  // what tells of it
  volts: n("coil-voltage", "V", 1, 1000), heard: n("acoustic-threshold", "kg/s", .01, 10), alarm: n("tailpipe-alarm", "K", 300, 450), heats: n("tailpipe-heats", "s", 1, 200), cools: n("tailpipe-cools", "s", 10, 1e4),
  // the block valve
  blockBore: n("block-bore", "m", .02, .3), blockStroke: n("block-stroke", "m", .02, .4), blockTime: n("block-time", "s", 1, 120),
  // steam, and what is around the valve
  ps: n("boiling-pressure", "Pa", 1e4, 2.2e7, LIST), ts: n("boiling-temperature", "K", 300, 650, LIST), rhos: n("steam-density", "kg/m3", .05, 330, LIST), k: n("steam-exponent", "1", 1, 1.4, own),
  capacity: n("steam-for-pressure", "kg", 50, 2e4, own), boil: n("evaporation-heat", "J/kg", 1e5, 3e6, own), heaters: n("heater-power", "W", 0, 1e7, own), heatersBelow: n("heaters-below", "Pa", 1e7, 1.7e7, own), sprayAbove: n("spray-above", "Pa", 1e7, 1.7e7, own), spray: n("spray-takes", "kg/s", 0, 200, own),
  surge: n("surge", "kg/s", 0, 200, own), surgeTime: n("surge-time", "s", 0, 3600, own), surgeFrom: n("surge-from", "Pa", 1e7, 1.7e7, own), hot: n("hot-water-pressure", "Pa", 1e6, 1.5e7, own),
  tank: n("tank-pressure", "Pa", 5e4, 1e6, own), behind: n("tailpipe-pressure", "Pa", 1e4, 5e6, own), air: n("room-temperature", "K", 273, 340, own), spring: n("spring-pressure", "Pa", 1e4, 2e6, own),
  // what only the picture needs
  arrow: n("arrow-distance", "m", .01, .5, own), arrows: n("arrow-speed", "m/s", .01, 2, own), wall: n("arrow-wall", "m", 0, .5, own), lampWay: n("lamp-way", "m", 0, .2, own), lampOut: n("lamp-out", "m", 0, .1, own),
} satisfies Record<string, Need>;
type Lists = "ps" | "ts" | "rhos";
/** The same values, each number a number and each list a list. */
type V = { readonly [K in keyof typeof needs]: K extends Lists ? readonly number[] : number };

/** Seconds a step takes, into how many the chamber's is split, and how long a disc needs that only its spring moves, s. */
const STEP = .01, FINE = 10, DROP = .05;
const area = (d: number) => Math.PI / 4 * d * d;
/** The most steam that gets through a square metre at this pressure in front, kg/s: Napier's law, with its correction from 1,500 psi up (API 520), in Pa. */
export const most = (p: number) => 1.4588e-3 * p * (p > 10.339e6 ? (.02764e-3 * p - 1000) / (.03324e-3 * p - 1061) : 1);
/** Of that, what still gets through when the pressure behind is this share of the one in front: all of it up to about half, then less, as on an ellipse. */
const slowed = (r: number) => r <= .55 ? 1 : r >= 1 ? 0 : Math.sqrt(1 - ((r - .55) / .45) ** 2);
/** The open part of a round bore of diameter `d` from which a round wedge as wide has risen by `up`. */
export const uncovered = (d: number, up: number) => { const s = Math.min(d, Math.max(0, up)); return area(d) - (d * d / 2 * Math.acos(s / d) - s / 2 * Math.sqrt(d * d - s * s)); };
/** The part of the bore that a disc lifted by `x` leaves free. */
const freed = (v: V, x: number) => Math.min(area(v.bore), Math.PI * v.bore * x);
/** Steam that leaves through both valves, kg/s: the narrower of the two decides. */
export const flow = (v: V, p: number, x: number, up: number) => v.share * most(p) * Math.min(freed(v, x), uncovered(v.blockBore, up));

/** The inside of the relief valve: pressure in the chamber, Pa; the disc above its seat, m; whether the pilot is up. */
export interface Inside { chamber: number; x: number; up: boolean }
/** The inside after a short time `dt`, with the pressure `front` before the disc. */
export function moved(v: V, s: Inside, front: number, dt: number): Inside {
  if (front < v.spring) return { ...s, chamber: Math.min(s.chamber, front), x: Math.max(0, s.x - v.lift * dt / DROP) };      // too little steam to hold it up against its spring
  const piston = area(v.piston), heat = (p: number) => p / line(p, v.ps, v.rhos), hold = v.balance * front, c = Math.max(s.chamber, s.x < v.lift ? hold : v.tank);      // a disc that can still rise is pushed up until the chamber holds against it
  const into = v.share * (area(s.up ? v.feedOpen : v.feed) + area(v.leak)) * most(front) * slowed(c / front) * heat(front), out = s.up ? v.share * area(v.drain) * most(c) * heat(c) : 0, net = into - out;
  // on the way the disc keeps the chamber at the pressure at which it floats: what is missing or too much there moves it
  if ((net < 0 && c <= hold && s.x < v.lift) || (net > 0 && c >= hold && s.x > 0)) return { ...s, chamber: hold, x: Math.min(v.lift, Math.max(0, s.x - net / (hold * piston) * dt)) };
  const next = c + v.k * net / (v.room - piston * s.x) * dt, past = (c - hold) * (next - hold) < 0 && (net < 0 ? s.x < v.lift : s.x > 0);
  return { ...s, chamber: past ? hold : Math.min(front, Math.max(v.tank, next)) };
}

/** The values, checked one by one and against each other. */
export function given(values: Values): V {
  const wrong = refused(needs, values), v = values as unknown as V;
  if (!wrong.length) {
    wrong.push(...uneven({ [needs.ps.fact]: v.ps, [needs.ts.fact]: v.ts, [needs.rhos.fact]: v.rhos }));
    if (!(v.injection < v.trip && v.trip < v.shuts && v.shuts < v.opens)) wrong.push("the pressures have to rise in this order: injection, shutdown, relief valve shuts, relief valve opens");
    if (v.piston <= v.bore) wrong.push(`${needs.piston.fact}: a piston no wider than the seat is never lifted`);
    if (v.pilot <= v.lift) wrong.push(`${needs.pilot.fact}: the disc would run into the pilot and shut itself off`);
    if (area(v.feed) + area(v.leak) >= area(v.drain) * v.balance) wrong.push(`${needs.drain.fact}: the chamber would fill as fast as it empties, and the disc would stay shut`);
    if (area(v.piston) * v.lift >= v.room) wrong.push(`${needs.room.fact}: the disc has no room to rise`);
    if (v.surge >= flow(v, v.opens, v.lift, v.blockStroke)) wrong.push(`${needs.surge.fact}: more than the valve lets out`);
    if (v.blockStroke < v.blockBore) wrong.push(`${needs.blockStroke.fact}: the wedge would stay in the way`);
  }
  if (wrong.length) throw new Error(`The simulation cannot run:\n  ${wrong.join("\n  ")}`);
  return v;
}

const REST: Settings = { order: "auto", valve: "shuts", block: "open" };
const mpa = (p: number) => (p / 1e6).toFixed(1), celsius = (t: number) => Math.round(t - 273.15), hundredths = (t: number) => t.toFixed(2);

function begin(values: Values, start: string): Run {
  const v = given(values);
  let set: Settings = { ...REST, valve: start === "sticks" ? "sticks" : "shuts" }, steps = 0, due = 0, p = v.surgeFrom, s: Inside = { chamber: p, x: 0, up: false }, front = p, block = 1, pipe = v.air, steam = 0, arrow = 0;
  // the order: whether the coil has power, since when, and whether that time is still to be told; `auto`: the pressure has called for it
  let lamp = false, since = 0, told = true, auto = false;
  const now = () => Math.round(steps * STEP * 100) / 100, { notes, happened, tell } = telling(now);
  happened(`The turbine suddenly takes less steam. The pressure rises; at ${mpa(v.opens)} MPa the relief valve gets the order to open.${set.valve === "sticks" ? " There is dirt in it: once its pilot is up, it will stay up." : ""}`);
  const sticks = () => set.valve === "sticks", full = () => s.x >= v.lift - 1e-9;

  function valve() {
    if (p >= v.opens) auto = true; else if (p <= v.shuts) auto = false;
    const order = set.order === "open" || (set.order === "auto" && auto), t = now();
    if (order !== lamp) { lamp = order; since = t; told = false; happened(order ? "The coil gets power and the lamp says open." : "The coil loses its power and the lamp says shut."); }
    if (lamp && t - since >= v.coilOn) s = { ...s, up: true }; else if (!lamp && t - since >= v.coilOff && !sticks()) s = { ...s, up: false };
    // in front of the disc: what the block valve lets through, or what was shut in between the two
    const gate = uncovered(v.blockBore, block * v.blockStroke), was = s.x; front = s.x > 0 ? p * Math.min(1, gate / freed(v, s.x)) : gate > 0 ? p : front;
    if (s.x === 0 && !s.up && s.chamber >= front) s = { ...s, chamber: front }; else for (let i = 0; i < FINE; i++) s = moved(v, s, front, STEP / FINE);
    if (!told && lamp && full()) { told = true; happened(`Fully open ${hundredths(now() + STEP - since)} s after the order. The steam itself has lifted the disc.`); }
    if (was === 0 && s.x > 0 && !lamp) happened("Steam reaches the disc again and lifts it, without any order: the pilot is still up.");
    if (was > 0 && s.x === 0) {
      if (s.up) happened("No steam reaches the disc any more, and its spring drops it onto the seat. The pilot above it is still up.");
      else happened(`Shut${told ? "" : ` ${hundredths(now() + STEP - since)} s after the order`}. The tailpipe is still at ${celsius(pipe)} °C and cools slowly: a hot pipe alone does not say that the valve is open.`);
      told = true;
    }
  }
  function tick() {
    const way = set.block === "open" ? 1 : -1, stood = block; block = Math.min(1, Math.max(0, block + way * STEP / v.blockTime)); if (stood !== block && (block === 0 || block === 1)) happened(`The block valve is ${block ? "open" : "shut"}.`);
    valve(); steam = flow(v, p, s.x, block * v.blockStroke);
    const surge = now() < v.surgeTime, heat = p < v.heatersBelow ? v.heaters / v.boil : 0, spray = !surge && p > v.sprayAbove ? v.spray : 0;
    p = Math.max(v.hot, p + ((surge ? v.surge : 0) + heat - spray - steam) / v.capacity * 1e6 * STEP);
    const warm = steam > 0 ? line(v.tank + v.behind * steam / v.rated, v.ps, v.ts) : v.air; pipe += (warm - pipe) * STEP / (warm > pipe ? v.heats : v.cools);
    arrow = steam > 0 ? (arrow + v.arrows * steam / v.rated * STEP) % v.arrow : 0;
    tell("hot", pipe >= v.alarm, () => `Alarm: the tailpipe has reached ${celsius(v.alarm)} °C. Steam has come through.`, 1);
    tell("stuck", !lamp && steam > v.heard && now() - since > 1, () => `The lamp says shut, and the acoustic monitor still hears steam. Believe the sound: the valve is open.${block > 0 && set.block === "open" ? " Shut the block valve." : ""}`, 2);
    tell("trip", p < v.trip, () => `Under ${mpa(v.trip)} MPa: here the plant shuts its reactor down.`, 1);
    tell("injection", p < v.injection, () => `Under ${mpa(v.injection)} MPa: here emergency pumps start to put water into the reactor.`, 2);
    tell("boils", p <= v.hot, () => "The hottest water in the loops begins to boil. The pressure hardly falls any more, but water is still being lost.", 2);
    steps++;
  }
  return {
    get time() { return now(); }, get settings() { return set; }, notes: () => notes,
    cannot: () => undefined,
    set(change) {
      const was = set, next = { ...set, ...change } as Settings; set = next;
      if (was.valve !== next.valve) happened(next.valve === "shuts" ? (s.up && !lamp ? "The pilot comes free." : "The pilot moves freely.") : s.up ? "The pilot sticks where it is: up." : "The pilot is dirty: the next time the coil lifts it, it will stay up.");
      if (was.order !== next.order) happened(next.order === "auto" ? "The switch stands on automatic: the pressure gives the order." : `The switch stands on ${next.order}.`);
      if (was.block !== next.block) happened(`The block valve is told to ${next.block === "open" ? "open" : "shut"}. Its motor needs ${Math.round(v.blockTime)} s.`);
    },
    go(seconds) {
      // what is left of a step waits for the next call, so that short ones add up
      due += seconds; for (; due >= STEP - 1e-9; due -= STEP) tick();
      if (!Number.isFinite(p + s.x + s.chamber + pipe + steam)) throw new Error("the simulation lost its numbers");
    },
    read() { return { pressure: p / 1e6, lamp: lamp ? v.volts : 0, light: lamp ? v.lampOut * 1000 : 0, shown: v.lampWay * 1000, lift: s.x * 1000, steam, pipe, block: block * v.blockStroke * 1000, pilot: (s.up ? v.pilot : s.x) * 1000, arrows: arrow * 1000, flows: steam > 0 ? v.wall * 1000 : 0 }; },
  };
}

export const simulation: Simulation = {
  label: "A relief valve that sticks open",
  about: "The pressure rises, a small pilot valve inside the relief valve (the pilot) lets it open, and then it gets the order to shut. The round lamp drawn at its coil is the one in the control room: watch it and the tailpipe. Which can you believe? End it with the block valve. Then see the same with a valve that shuts.",
  note: "For understanding, not for predicting a real plant.",
  misses: [
    "The pressurizer is one number: so much steam out, so much less pressure. How the loops cool, shrink and send water up into it is left out, and so is the water that the emergency pumps put in. A real pressure falls at another pace, and may rise again.",
    "This valve opens 25 to 40 % quicker than the one that was measured, and shuts about twice as slowly: 0.25 and 0.5 s here, 0.33 to 0.40 and 0.23 to 0.31 s there. The maker's own calculation shut it in 0.57 s.",
    "The flow counts the bore with a share measured on one valve in one laboratory. A second laboratory measured 16 % more with the same valve.",
    "The relief tank stays as it is here. In a real plant it fills and gets hot, and after some minutes its bursting disc breaks: then the steam goes into the containment.",
    "How fast the tailpipe cools is the plant simulation's number, 300 s. Our own sum for a bare pipe gives about five times as long.",
    "Only steam comes here. When water comes through the valve, two to five times the mass gets out, most for cooler water. And after cold water had stood in front of such a valve on a test stand, it did not obey the order to shut: twice it was still open when the line in front of it was shut off, 70 and 90 s later (source [6] of the valve).",
    "Real plants have changed since 1979: many now have a switch at the valve that shows where it stands.",
  ],
  needs,
  settings: [
    choice("order", "Relief valve", ["shut", "Shut"], ["auto", "Automatic"], ["open", "Open"]),
    choice("valve", "Pilot", ["shuts", "Moves freely"], ["sticks", "Sticks open"]),
    choice("block", "Block valve", ["open", "Open"], ["shut", "Shut"]),
  ],
  readings: [
    { id: "pressure", label: "Pressure", unit: "MPa", from: 7, to: 17, digits: 2, marks: [{ need: "tripAt", label: "reactor shut down", low: true }, { need: "injectionAt", label: "emergency water", low: true }] },
    // what the lamp knows, as the number it hangs on: power, or none. A 1 and a 0 would have to be explained
    { id: "lamp", label: "Lamp: power on the coil", unit: "V", from: 0, to: 140, digits: 0, part: "coil" },
    // past their alarms the page draws the hot pipe and the sensor that hears the steam red; cold and quiet they stay as they are made
    { id: "pipe", label: "Tailpipe", unit: "K", from: 293.15, to: 453.15, digits: 0, part: "tailpipe", marks: [{ need: "alarm", label: "heat alarm" }] },
    { id: "steam", label: "Steam let out", unit: "kg/s", from: 0, to: 30, digits: 1, part: "acoustic-sensor", marks: [{ need: "heard", label: "noise alarm" }] },
    { id: "lift", label: "Main disc above its seat", unit: "mm", from: 0, to: 16, digits: 1, part: "main-disc", joint: "J_disc" },
    { id: "block", label: "Block valve, wedge raised", unit: "mm", from: 0, to: 80, digits: 0, part: "block-wedge", joint: "J_block" },
    { id: "pilot", label: "Pilot", unit: "mm", from: 0, to: 20, digits: 0, joint: "J_pilot", unseen: true },
    { id: "arrows", label: "Arrows of steam", unit: "mm", from: 0, to: 60, digits: 0, joint: "J_steam", unseen: true },
    { id: "flows", label: "Arrows of steam, out of the wall", unit: "mm", from: 0, to: 60, digits: 0, joint: "J_steam_in", unseen: true },
    { id: "shown", label: "Lamp, before the box", unit: "mm", from: 0, to: 30, digits: 0, joint: "J_lamp_box", unseen: true },
    { id: "light", label: "Light of the lamp, forward", unit: "mm", from: 0, to: 10, digits: 0, joint: "J_lamp", unseen: true },
  ],
  starts: [{ id: "sticks", label: "Pilot sticks open" }, { id: "rise", label: "Valve works as it should" }],
  speeds: [1, 10, 60],
  begin,
};
