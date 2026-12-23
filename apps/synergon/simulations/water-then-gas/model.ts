// The accumulator: a tank of water under nitrogen, shut off from the reactor by two check valves that only a difference of pressure opens. When the reactor's pressure
// falls below that of the gas, the gas pushes the water in; when the water is gone, the gas follows, unless the isolation valve is shut. It reads no clock, no file
// and no default: all it knows arrives as values. SI units inside, pressures absolute.
import { refused, type Need, type Run, type Settings, type Simulation, type Values } from "../../shared/simulation.ts";
import { choice, line, LIST, need as n, OWN as own, telling, uneven } from "../plant-run.ts";

const needs = {
  // the tank and what is in it
  volume: n("volume", "m3", 1, 200), water: n("water-volume", "m3", .5, 150), straight: n("straight-length", "m", 0, 20), width: n("inside-diameter", "m", .5, 6), filled: n("gas-pressure", "Pa", 5e5, 1.5e7), tankMPa: n("gas-pressure", "MPa", .5, 15), temperature: n("temperature", "K", 280, 345), density: n("water-density", "kg/m3", 950, 1005),
  // the way into the reactor
  bore: n("line-bore", "m", .05, .5), resists: n("line-resistance", "1", 1, 40), swing: n("check-angle", "rad", .3, 1.4), stroke: n("isolation-stroke", "m", .05, .5), strokeTime: n("isolation-time", "s", 1, 200),
  // the gas
  r: n("gas-constant", "1", 280, 310, own), cp: n("gas-heat", "1", 900, 1300, own), conducts: n("gas-conducts", "1", .01, .06, own), sticky: n("gas-viscosity", "1", 1e-5, 4e-5, own), stirs: n("wall-law", "1", .02, .5, own), choked: n("gas-choked", "1", .4, .95, own), thins: n("gas-thins", "1", .4, 1, own),
  // the reactor
  service: n("reactor-pressure", "Pa", 1e7, 1.7e7, own), warm: n("reactor-temperature", "K", 500, 600, own), breakTimes: n("break-times", "s", 0, 600, LIST), breakPressures: n("break-pressures", "Pa", 5e4, 1.7e7, LIST), cooling: n("cooling-rate", "s", 5, 1000, own), falls: n("pressure-falls", "s", 1, 1000, own), slowFrom: n("slow-from", "Pa", 1e6, 1e7, own), slowTo: n("slow-to", "Pa", 1e5, 4e6, own),
  ps: n("boiling-pressure", "Pa", 1e4, 2.2e7, LIST), ts: n("boiling-temperature", "K", 300, 650, LIST), tubes: n("tube-room", "m3", 1, 100, own), nearly: n("nearly-empty", "m3", .1, 10, own),
  // what only the picture needs
  beads: n("bead-distance", "m", .02, 2, own), beadSpeed: n("bead-speed", "m/s", .01, 5, own), full: n("full-flow", "kg/s", 10, 5000, own), level: n("water-level", "m", .1, 10),
} satisfies Record<string, Need>;
type Lists = "breakTimes" | "breakPressures" | "ps" | "ts";
export type V = { readonly [K in keyof typeof needs]: K extends Lists ? readonly number[] : number };

/** Seconds a step takes. */
const STEP = .02, G = 9.81;
const area = (d: number) => Math.PI / 4 * d * d;

/** How high the water stands above the lowest point of a tank with two half balls as ends, m. */
export function height(v: Pick<V, "width" | "straight">, water: number): number {
  const r = v.width / 2, ball = 2 / 3 * Math.PI * r ** 3, wall = area(v.width) * v.straight; if (water <= 0) return 0;
  if (water > ball && water < ball + wall) return r + (water - ball) / area(v.width);
  const cap = (h: number) => Math.PI * h * h * (r - h / 3), want = water <= ball ? water : 2 * ball + wall - water; let lo = 0, hi = r; for (let i = 0; i < 40; i++) { const h = (lo + hi) / 2; if (cap(h) < want) lo = h; else hi = h; }
  return water <= ball ? lo : 2 * r + v.straight - lo;
}
/** What the gas touches with this much water below it, m²: the steel round and above it, and the water. */
export function touched(v: Pick<V, "width" | "straight">, water: number): number {
  const r = v.width / 2, h = height(v, water), top = 2 * r + v.straight, y = h < r ? r - h : h > r + v.straight ? h - r - v.straight : 0; return Math.PI * v.width * (top - h) + Math.PI * (r * r - y * y);
}

/** The gas in a tank: how much, kg, and how warm, K. */
export interface Gas { m: number; t: number }
type Law = Pick<V, "r" | "cp" | "conducts" | "sticky" | "stirs" | "temperature">;
export const pressure = (v: Pick<V, "r">, g: Gas, room: number) => g.m * v.r * g.t / room;
/** Heat that comes to the gas from a square metre of steel, W: gas that is colder than its wall stirs itself (the law for still gas on a wall, Nu = c Ra^1/3). */
export function warming(v: Law, g: Gas, room: number): number { const d = v.temperature - g.t, rho = g.m / room, ra = G / g.t * Math.abs(d) * rho * rho * v.cp / (v.sticky * v.conducts); return v.stirs * v.conducts * Math.cbrt(ra) * d; }
/** The gas after a short time: `out` kg have left it, its room has grown from `room` by `more`, and it has touched `wall` square metres. */
export function gasAfter(v: Law, g: Gas, room: number, more: number, out: number, wall: number, dt: number): Gas {
  const cv = v.cp - v.r, m = g.m - out, p = pressure(v, g, room); return { m, t: g.t + (warming(v, g, room) * wall * dt - p * more - v.r * g.t * out) / (m * cv) };
}
/** Resistance of the whole line with the wedge raised by this share of its way: none added when it is up, no way through when it is down. */
const resistance = (v: V, open: number) => open <= 0 ? Infinity : v.resists + ((1 / open - 1) / .62) ** 2;
/** Water that the gas pushes through the line, kg/s. */
export const waterFlow = (v: V, from: number, to: number, open: number) => from <= to ? 0 : area(v.bore) * Math.sqrt(2 * v.density * (from - to) / resistance(v, open));
/** Gas through the same line, kg/s: as thin as it gets on the way, and no faster than sound lets it. */
export function gasFlow(v: V, g: Gas, room: number, to: number, open: number): number {
  const p = pressure(v, g, room); if (p <= to) return 0; const x = Math.min(v.choked, 1 - to / p); return area(v.bore) * (1 - (1 - v.thins) * x / v.choked) * Math.sqrt(2 * (g.m / room) * x * p / resistance(v, open));
}

/** The values, checked one by one and against each other. */
export function given(values: Values): V {
  const wrong = refused(needs, values), v = values as unknown as V;
  if (!wrong.length) {
    wrong.push(...uneven({ [needs.ps.fact]: v.ps, [needs.ts.fact]: v.ts }), ...uneven({ [needs.breakTimes.fact]: v.breakTimes, [needs.breakPressures.fact]: v.breakPressures }));
    if (v.breakPressures.some((p, i) => i > 0 && p >= v.breakPressures[i - 1]!)) wrong.push(`${needs.breakPressures.fact}: the pressure of a broken loop only falls`);
    if (v.water >= v.volume) wrong.push(`${needs.water.fact}: no room is left for the gas`);
    if (v.filled >= v.service) wrong.push(`${needs.filled.fact}: the tank would empty itself into a reactor in service`);
    if (Math.abs((area(v.width) * v.straight + Math.PI / 6 * v.width ** 3) / v.volume - 1) > .01) wrong.push(`${needs.volume.fact}: not what the stated width and length hold`);
    if (Math.abs(height(v, v.water) - v.level) > .02) wrong.push(`${needs.level.fact}: not where the stated water stands`);
    if (!(v.slowTo < v.filled && v.filled < v.slowFrom)) wrong.push(`${needs.slowFrom.fact}: the slow start has to begin above the pressure of the gas and end below it`);
  }
  if (wrong.length) throw new Error(`The simulation cannot run:\n  ${wrong.join("\n  ")}`);
  return v;
}

const mpa = (p: number) => (p / 1e6).toFixed(1), whole = (x: number) => Math.round(x);
/** Notes that wait for nothing are told once. */
const once = () => { const done = new Set<string>(); return (id: string, so: boolean) => so && !done.has(id) && !!done.add(id); };

function begin(values: Values, start: string): Run {
  const v = given(values), slow = start === "cools";
  let set: Settings = { reactor: slow ? "cools" : "breaks", valve: start === "forgotten" ? "shut" : "open", power: "off" }, steps = 0, due = 0;
  let water = v.water, gas: Gas = { m: v.filled * (v.volume - v.water) / (v.r * v.temperature), t: v.temperature }, open = set.valve === "open" ? 1 : 0, gone = 0, flow = 0, blows = 0, swing = 0, bead = 0;
  let p = slow ? v.slowFrom : v.service, warm = slow ? line(p, v.ps, v.ts) : v.warm, broken = 0;
  const now = () => Math.round(steps * STEP * 100) / 100, { notes, happened, tell } = telling(now), first = once(), room = () => v.volume - water, inside = () => pressure(v, gas, room());
  const courses = [...v.breakTimes].reverse(), falling = [...v.breakPressures].reverse();
  happened(slow ? `After a small leak the reactor is cooled down slowly. Its pressure is ${mpa(p)} MPa and falls with the temperature. The valve in the line stands open, and its motor has no power.`
    : open ? "One of the four big pipes breaks. Nobody does anything here from now on." : "One of the four big pipes breaks. This tank is full and under pressure, as it should be. Its isolation valve was left shut after the last outage.");

  function reactor() {
    if (set.reactor === "breaks") { broken += STEP; p = Math.min(p, line(Math.min(broken, v.breakTimes.at(-1)!), v.breakTimes, v.breakPressures)); warm = Math.min(warm, line(p, v.ps, v.ts)); }
    if (set.reactor === "cools" && p > v.slowTo) { warm -= STEP / v.cooling; p = Math.max(v.slowTo, line(warm, v.ts, v.ps), p - 1e6 / v.falls * STEP); }
  }
  function tick() {
    reactor();
    const way = (set.valve === "open" ? 1 : -1) * (set.power === "on" ? 1 : 0), stood = open; open = Math.min(1, Math.max(0, open + way * STEP / v.strokeTime));
    if (open !== stood && (open === 0 || open === 1)) happened(open ? "The isolation valve is open." : gone > 1 || water <= 0 ? "The isolation valve is shut." : `The isolation valve is shut. ${whole(water)} m³ of water stay in the tank, and all of its gas.`);
    const from = inside(), before = gas, wall = touched(v, water); flow = blows = 0;
    if (from > p && open > 0) {
      if (water > 0) {
        // no more than brings the two pressures together: near the end of it the flow only follows the reactor
        const level = (from - p) * room() / (1.4 * from) * v.density, out = Math.min(waterFlow(v, from, p, open) * STEP, level, water * v.density), more = out / v.density; flow = out / STEP;
        gas = gasAfter(v, before, room(), more, 0, wall, STEP); water = Math.max(0, water - more); if (water < 1e-6) water = 0;
      } else { const out = Math.min(gasFlow(v, before, room(), p, open) * STEP, (from - p) * v.volume / (1.4 * v.r * before.t)); blows = out / STEP; gone += out; gas = gasAfter(v, before, room(), 0, out, wall, STEP); }
    } else gas = gasAfter(v, before, room(), 0, 0, wall, STEP);
    const rate = (flow + blows * 4) / v.full, wants = Math.min(1, Math.sqrt(rate) * 2) * v.swing; swing += (wants - swing) * Math.min(1, STEP / .3);
    bead = rate > 1e-6 ? (bead + v.beadSpeed * Math.max(.12, Math.min(1, rate)) * STEP) % v.beads : 0; steps++;
    if (first("opens", flow > 1)) happened(`The reactor's pressure has fallen below that of the gas, ${mpa(from)} MPa. The two check valves swing open by themselves, and the water runs in. No pump, no signal, nobody.`);
    if (first("nearly", slow && water < v.nearly && open > 0)) happened(`Nearly empty. Shut the isolation valve now: it needs ${whole(v.strokeTime)} s${set.power === "off" ? ", and its motor has no power" : ""}. Behind the water comes the gas.`, 2);
    if (first("empty", water === 0)) happened(`Empty. Nitrogen follows the water into the reactor.${set.reactor === "breaks" ? " After such a big break it does little harm: it leaves through the broken pipe." : ""}`, set.reactor === "breaks" ? 1 : 2);
    if (first("forgotten", set.reactor === "breaks" && open === 0 && p < v.filled && water === v.water)) happened("Now the water should come, and nothing moves. Level and pressure of the tank look right, as they have since the outage. Only the lamp of the isolation valve says that it is shut.", 2);
    tell("tubes", set.reactor !== "breaks" && let_in() > v.tubes, () => "There is now enough nitrogen in the reactor to fill the tubes of a whole steam generator. Gas there stops the water that carries the heat away without pumps.", 2);
  }
  /** Room the nitrogen takes that has come into the reactor, at its pressure and temperature, m³. */
  const let_in = () => gone * v.r * warm / p;
  return {
    get time() { return now(); }, get settings() { return set; }, notes: () => notes,
    cannot(setting, option) {
      if (setting === "reactor" && option !== "breaks" && set.reactor === "breaks") return "pipe broken";
      if (setting === "valve" && option !== set.valve && set.power === "off") return "no power";
      return undefined;
    },
    set(change) {
      const next = { ...set }; for (const k of ["power", "reactor", "valve"]) { const to = change[k]; if (to !== undefined && to !== set[k] && !this.cannot(k, to)) { next[k] = to; set = { ...set, [k]: to }; if (k === "power") happened(to === "on" ? "The breaker of the isolation valve is closed: its motor has power." : "The breaker of the isolation valve is open: whatever happens, it stays where it is.");
        if (k === "valve") happened(`The isolation valve is told to ${to}. Its motor needs ${whole(v.strokeTime)} s.`);
        if (k === "reactor") { if (to === "breaks") broken = p >= v.breakPressures[0]! ? 0 : line(p, falling, courses); happened(to === "breaks" ? "One of the big pipes breaks." : to === "cools" ? "The reactor is cooled down slowly, and its pressure falls." : `The reactor is held at ${mpa(p)} MPa.${p > inside() ? " As long as that is more than the gas has, no water comes, whoever wants it." : ""}`); } } }
    },
    go(seconds) {
      // what is left of a step waits for the next call, so that short ones add up
      due += seconds; for (; due >= STEP - 1e-9; due -= STEP) tick();
      if (!Number.isFinite(p + water + gas.m + gas.t + gone + swing + bead)) throw new Error("the simulation lost its numbers");
    },
    read() { return { reactor: p / 1e6, tank: inside() / 1e6, water, flow, gas: let_in(), valve: open * v.stroke * 1000, surface: height(v, water) * 1000, swing: swing * 180 / Math.PI, second: swing * 180 / Math.PI, beads: bead * 1000 }; },
  };
}

export const simulation: Simulation = {
  label: "Nobody starts it",
  about: "A big pipe of the reactor breaks. Watch the two pressures: as long as the reactor has more than the tank, nothing comes. Then two flaps swing open by themselves, and the tank is empty within a minute. Behind the water comes the gas. After a big break that does little harm. In the second start, slow cooling, it does: there you have to shut the valve in time, and first give its motor power. In the third the valve was left shut, and nothing but its lamp says so.",
  note: "For understanding, not for predicting a real plant.",
  misses: [
    "The reactor is only a pressure here, told in advance. That the cold water condenses steam and pulls the pressure down further is left out, and so is where the water goes: after a big break much of the first water is swept out of the break and does not reach the fuel.",
    "How warm the gas gets from its wall follows a textbook law that was not fitted. Held against a small tank in a test plant, its pressure stays within 3 % for 15 minutes. Without that heat it would end 23 % too low.",
    "The resistance of the line is our own sum. A plant measures it. With 5 instead of 7 the tank would be empty some 5 s sooner.",
    "In the event of 1989 the valve stood open for 70 s, and about 300 kg of nitrogen came in. The run lets in about as much with the pressure of that event, but it takes the time in which the pressures become equal, not the way there, from so rough a report.",
    "A little nitrogen is dissolved in the water and comes out as bubbles when the pressure falls. That is left out, and so is steam or hot water that leaks back into the tank.",
    "In the picture the nitrogen has no colour. How far it gets in the reactor, and which tubes it stops, is not worked out: the mark only compares its room with that of the tubes.",
  ],
  needs,
  settings: [
    choice("reactor", "Reactor", ["holds", "Steady"], ["cools", "Cools"], ["breaks", "Breaks"]),
    choice("valve", "Valve", ["open", "Open"], ["shut", "Shut"]),
    choice("power", "Motor", ["off", "No power"], ["on", "Power"]),
  ],
  readings: [
    { id: "reactor", label: "Pressure in the reactor", unit: "MPa", from: 0, to: 16, digits: 1, part: "cold-leg", marks: [{ need: "tankMPa", label: "tank's", low: true }] },
    { id: "tank", label: "Pressure in the tank", unit: "MPa", from: 0, to: 5, digits: 1, part: "tank" },
    { id: "flow", label: "Water into the reactor", unit: "kg/s", from: 0, to: 1600, digits: 0, part: "outlet-pipe" },
    // names no part: past its mark the page would colour the water red, and red is the water of the reactor
    { id: "water", label: "Water in the tank", unit: "m3", from: 0, to: 30, digits: 1, marks: [{ need: "nearly", label: "warning", low: true }] },
    { id: "gas", label: "Nitrogen in the reactor", unit: "m3", from: 0, to: 250, digits: 0, marks: [{ need: "tubes", label: "tubes' room" }] },
    { id: "valve", label: "Isolation valve, wedge raised", unit: "mm", from: 0, to: 250, digits: 0, part: "isolation-wedge", joint: "J_isolation" },
    { id: "surface", label: "Level, above the lowest point", unit: "mm", from: 0, to: 6700, digits: 0, joint: "J_level", unseen: true },
    // one number for both flaps; a joint that only followed the first would keep its cut face where it stood
    { id: "swing", label: "Flap of the first check valve, open", unit: "deg", from: 0, to: 90, digits: 0, joint: "J_flap", unseen: true },
    { id: "second", label: "Flap of the second check valve, open", unit: "deg", from: 0, to: 90, digits: 0, joint: "J_loop_flap", unseen: true },
    { id: "beads", label: "Beads in the pipe", unit: "mm", from: 0, to: 200, digits: 0, joint: "J_beads", unseen: true },
  ],
  starts: [{ id: "breaks", label: "A big pipe breaks" }, { id: "cools", label: "Slow cooling, run it at 60" }, { id: "forgotten", label: "Valve left shut" }],
  begin,
};
