// One reactor coolant pump, alone in its loop: rotor, motor, the loop's water, bearing oil, and the water below the first seal. It
// reads no clock, no file and no default: all it knows arrives as values. SI units inside, temperatures in kelvin.
import { refused, type Need, type Run, type Settings, type Simulation, type Values } from "../../shared/simulation.ts";

const RPM = Math.PI / 30;
const n = (fact: string, unit: string, least: number, most: number, more: Pick<Need, "own" | "as"> = {}): Need => ({ fact, unit, least, most, ...more });
const list = { as: "list" } as const, limits = { as: "limits" } as const, own = { own: true } as const;
const needs = {
  // the pump at its rated point, and its curves in all directions of flow
  flow: n("rated-flow", "kg/s", 100, 20e3), rise: n("rated-pressure-rise", "Pa", 5e4, 3e6), speed: n("rated-speed", "rpm", 300, 3600), density: n("rated-density", "kg/m3", 500, 1010), hot: n("rated-temperature", "K", 280, 620), efficiency: n("efficiency", "1", 0.3, 0.95),
  angle: n("characteristic-angle", "deg", -90, 90, list), head: n("characteristic-head", "1", -5, 5, list), torque: n("characteristic-torque", "1", -5, 5, list),
  // what turns, and what holds it back
  inertia: n("rotor-inertia", "kg.m2", 100, 2e4), friction: n("friction-power", "W", 1e3, 1e6), lifted: n("breakaway-torque-lifted", "N.m", 1, 1e5), dry: n("breakaway-torque-dry", "N.m", 1, 1e5), film: n("motor/film-speed", "rpm", 1, 500),
  // the motor
  power: n("motor/rated-power", "W", 1e6, 2e7), frequency: n("motor/frequency", "Hz", 40, 70), pairs: n("motor/pole-pairs", "count", 1, 8), current: n("motor/rated-current", "A", 50, 5e3),
  slips: n("motor/slip-curve", "1", 0, 1, list), torques: n("motor/torque-curve", "1", 0, 5, list), currents: n("motor/current-curve", "1", 0.05, 12, list),
  copper: n("motor/copper-loss", "W", 1e3, 1e6), core: n("motor/core-loss", "W", 1e3, 1e6), windingHeat: n("motor/winding-heat-capacity", "J/K", 1e5, 1e8), windingCooling: n("motor/winding-cooling", "W/K", 10, 1e5), windingLimit: n("motor/winding-limit", "K", 350, 500),
  oilHeat: n("motor/oil-heat-capacity", "J/K", 1e5, 1e8), oilCooling: n("motor/oil-cooling", "W/K", 10, 1e5), oilAlarm: n("motor/bearing-alarm", "K", 310, 420), oilStop: n("motor/bearing-stop", "K", 310, 420),
  // the seals
  injection: n("seal-package/injection-flow", "m3/s", 1e-5, 0.01), injected: n("seal-package/injection-temperature", "K", 280, 380), below: n("seal-package/water-below-seal", "kg", 5, 1e3, limits), barrier: n("seal-package/barrier-cooling", "W/K", 2500, 1e5), barrierFlow: n("seal-package/barrier-flow", "m3/s", 1e-4, 0.1),
  leakAt: n("seal-package/leak-temperature", "K", 275, 620, list), leak: n("seal-package/leak-sound", "kg/s", 0.01, 10, list), sealAlarm: n("seal-package/temperature-alarm", "K", 310, 450), sealStop: n("seal-package/temperature-stop", "K", 310, 450), coolingsLost: n("seal-package/both-coolings-lost", "s", 10, 3600),
  // what is around it
  inertance: n("inertance", "1/m", 50, 1e3, own), cooling: n("cooling-water-temperature", "K", 275, 330, own), waterAt: n("temperature", "K", 273, 640, { ...own, ...list }), waterHeat: n("enthalpy", "J/kg", 0, 2e6, { ...own, ...list }),
} satisfies Record<string, Need>;
/** The same values, with each number a number and each list a list. */
type Given = { readonly [K in keyof typeof needs]: (typeof needs)[K] extends { as: string } ? readonly number[] : number };
type Curves = "angle" | "head" | "torque" | "slips" | "torques" | "currents" | "below" | "leakAt" | "leak" | "waterAt" | "waterHeat";
type V = { readonly [K in keyof Given]: K extends Curves ? readonly number[] : number };

/** Seconds a step takes, and into how many mixed cells the water below the seal is divided (1 mixes it all, many push it through unmixed). */
const STEP = 0.05, CELLS = 8;
/** y at x on a curve: straight between its points, held at the ends. */
function at(x: number, xs: readonly number[], ys: readonly number[]): number {
  let i = 1; while (i < xs.length - 1 && xs[i]! < x) i++;
  return ys[i - 1]! + (ys[i]! - ys[i - 1]!) * Math.min(1, Math.max(0, (x - xs[i - 1]!) / (xs[i]! - xs[i - 1]!)));
}
/** Heat a counterflow cooler passes per kelvin between its two inlets; `one`, `other`: what the streams carry per kelvin. All W/K. */
function cooler(size: number, one: number, other: number): number {
  const least = Math.min(one, other), ratio = least / Math.max(one, other), fall = Math.exp(-size / least * (1 - ratio));
  return least * (ratio > 0.999 ? size / (least + size) : (1 - fall) / (1 - ratio * fall));
}

/** speed rad/s (never below 0: the device against reverse rotation) · flow kg/s · winding, oil K · seals: the heat (J/kg) of each cell
 *  of water from the thermal barrier up, for the least and for the most water there can be. */
export interface State { speed: number; flow: number; winding: number; oil: number; seals: number[][] }
/** `volts`: the supply over the rated one, 0 with the breaker open. `outside`: pressure from other loops, Pa. */
export interface Inputs { volts: number; lift: boolean; cooled: boolean; injected: boolean; outside: number }

/** All that happens at one moment: how fast each state changes, what a person reads, and the power that enters and leaves. */
export function moment(s: State, u: Inputs, v: V) {
  const w = s.speed, rated = v.speed * RPM, a = w / rated, q = s.flow / v.flow, size = a * a + q * q, angle = Math.atan2(q, a) * 180 / Math.PI;
  const rise = v.rise * at(angle, v.angle, v.head) * size, pipe = v.rise * q * Math.abs(q), hydraulic = v.flow / v.density;
  const load = v.rise * hydraulic / v.efficiency / rated * at(angle, v.angle, v.torque) * size;
  const field = 2 * Math.PI * v.frequency / v.pairs, slip = u.volts ? (field - w) / field : 0, flux = u.volts * u.volts;
  const drive = v.power / rated * at(Math.abs(slip), v.slips, v.torques) * Math.sign(slip) * flux, amps = at(Math.abs(slip), v.slips, v.currents) * u.volts;
  const loss = v.copper * amps * amps + v.core * flux, contact = (u.lift ? v.lifted : v.dry) * Math.max(0, 1 - w / (v.film * RPM)), friction = v.friction / rated * a + contact;
  const toWinding = u.cooled ? v.windingCooling * (s.winding - v.cooling) : 0, toOil = u.cooled ? v.oilCooling * (s.oil - v.cooling) : 0;
  const hot = at(v.hot, v.waterAt, v.waterHeat), cold = at(v.cooling, v.waterAt, v.waterHeat), fresh = at(v.injected, v.waterAt, v.waterHeat);
  const seals = s.seals.map((cells, i) => {
    const top = cells.at(-1)!, temperature = at(top, v.waterHeat, v.waterAt), leak = at(temperature, v.leakAt, v.leak), up = Math.max(0, leak - (u.injected ? v.injection * 1000 : 0));
    // injected water first; what the seals take beyond it comes up from the loop, through the thermal barrier
    const taken = up > 0 && u.cooled ? cooler(v.barrier, up * (hot - cold) / (v.hot - v.cooling), v.barrierFlow * 1000 * 4180) * (v.hot - v.cooling) : 0;
    const into = up * hot - taken + (leak - up) * fresh, cell = v.below[i]! / CELLS;
    return { temperature, leak, up, taken, rate: cells.map((h, k) => ((k ? leak * cells[k - 1]! : into) - leak * h) / cell), in: into, out: leak * top };
  });
  return {
    rate: { speed: (drive - load - (w > 0 ? friction : Math.min(contact, Math.max(0, drive - load)))) / v.inertia, flow: (rise + u.outside - pipe) / v.inertance, winding: (loss - toWinding) / v.windingHeat, oil: (friction * w - toOil) / v.oilHeat, seals: seals.map((x) => x.rate) } satisfies State,
    amps: amps * v.current, seals, load, rise,
    // electricity and outside pressure in; heat in the water, in the rotor, to the cooling water out (the seals keep their own account)
    in: drive * field + loss + u.outside * s.flow / v.density, out: load * w - rise * s.flow / v.density + pipe * s.flow / v.density + drive * (field - w) + toWinding + toOil,
  };
}
const move = (s: State, r: State, dt: number): State => ({ speed: s.speed + r.speed * dt, flow: s.flow + r.flow * dt, winding: s.winding + r.winding * dt, oil: s.oil + r.oil * dt, seals: s.seals.map((c, i) => c.map((h, k) => h + r.seals[i]![k]! * dt)) });
/** One step of `dt` seconds (fourth-order Runge-Kutta). */
export function step(s: State, u: Inputs, v: V, dt = STEP): State {
  const a = moment(s, u, v).rate, b = moment(move(s, a, dt / 2), u, v).rate, c = moment(move(s, b, dt / 2), u, v).rate, d = moment(move(s, c, dt), u, v).rate;
  const next = move(move(move(move(s, a, dt / 6), b, dt / 3), c, dt / 3), d, dt / 6); return next.speed < 0 ? { ...next, speed: 0 } : next;
}

/** The values, checked one by one and against each other. */
export function given(values: Values): V {
  const wrong = refused(needs, values), v = values as unknown as V;
  if (!wrong.length) {
    for (const [x, ...ys] of [["angle", "head", "torque"], ["slips", "torques", "currents"], ["leakAt", "leak"], ["waterAt", "waterHeat"]] as Curves[][]) {
      if (v[x!].some((p, i, all) => i > 0 && p <= all[i - 1]!)) wrong.push(`${needs[x!].fact} does not rise from point to point`);
      for (const y of ys) if (v[y].length !== v[x!].length) wrong.push(`${needs[y].fact} has ${v[y].length} points and ${needs[x!].fact} ${v[x!].length}`);
    }
    if (v.waterHeat.some((p, i, all) => i > 0 && p <= all[i - 1]!)) wrong.push("enthalpy does not rise with temperature");
    if (v.slips[0] !== 0 || v.torques[0] !== 0) wrong.push("motor/slip-curve and motor/torque-curve have to begin at 0: no slip, no torque");
    const field = 60 * v.frequency / v.pairs, needed = v.flow / v.density * v.rise / v.efficiency;
    if (v.speed >= field) wrong.push(`rated-speed: ${v.speed} rpm is not below the ${field} rpm of the motor's field`);
    if (v.power < needed) wrong.push(`motor/rated-power: ${(v.power / 1e6).toFixed(1)} MW cannot drive a pump that takes ${(needed / 1e6).toFixed(1)} MW`);
    // the quickest things in it must be slow against a step: the motor near full speed, the loop's water, a cell under the largest leak
    const quickest = Math.max(v.torques[1]! / v.slips[1]! * v.power / (v.speed * RPM) / (field * RPM) / v.inertia, 4 * v.rise / v.flow / v.inertance, Math.max(...v.leak) * CELLS / Math.min(...v.below));
    if (quickest * STEP > 1) wrong.push(`with these values something changes within ${(1 / quickest).toFixed(3)} s, too quick for steps of ${STEP} s`);
  }
  if (wrong.length) throw new Error(`The simulation cannot run:\n  ${wrong.join("\n  ")}`);
  return v;
}

const SUPPLY: Record<string, number> = { normal: 1, low: 0.8, none: 0 };
const inputs = (s: Settings): Inputs => ({ volts: s.motor === "on" ? SUPPLY[s.supply!]! : 0, lift: s.lift === "on", cooled: s.water === "both", injected: s.water !== "none", outside: 0 });
/** At rest, cool, filled and ready; or running for so long that nothing changes any more. */
export function settled(v: V, running: boolean): State {
  const seals = v.below.map(() => Array<number>(CELLS).fill(at(v.injected, v.waterAt, v.waterHeat))); if (!running) return { speed: 0, flow: 0, winding: v.cooling, oil: v.cooling, seals };
  const u = inputs({ motor: "on", supply: "normal", lift: "off", water: "both" }); let s: State = { speed: v.speed * RPM, flow: v.flow, winding: v.cooling, oil: v.cooling, seals };
  for (let i = 0; i < 1200; i++) s = step(s, u, v);
  const r = moment({ ...s, winding: v.cooling, oil: v.cooling }, u, v).rate; return { ...s, winding: v.cooling + r.winding * v.windingHeat / v.windingCooling, oil: v.cooling + r.oil * v.oilHeat / v.oilCooling };
}

function begin(values: Values, start: string): Run {
  const v = given(values); let s = settled(v, start === "running"), steps = 0, due = 0, lost = 0, scalded = false; const now = () => Math.round(steps * STEP * 100) / 100;
  let set: Settings = { motor: start === "running" ? "on" : "off", supply: "normal", lift: "off", water: "both" };
  const clock = (t: number) => `${Math.floor(t / 60)} min${t % 60 >= 1 ? ` ${Math.floor(t % 60)} s` : ""}`;
  return {
    get time() { return now(); }, get settings() { return set; },
    set(change) {
      const before = set; set = { ...set, ...change };
      if (set.supply === "none") set = { ...set, motor: "off" }; // a dead supply opens the breaker; nobody closes it by itself
      if (set.water === "none" && before.water !== "none") lost = now();
      if (set.water !== "none" && before.water === "none") scalded = Math.max(...moment(s, inputs(set), v).seals.map((x) => x.temperature)) > v.sealStop;
    },
    go(seconds) {
      // what is left of a step waits for the next call, so that short ones add up
      const u = inputs(set); due += seconds; for (; due >= STEP - 1e-9; due -= STEP) { s = step(s, u, v); steps++; }
      if (!Number.isFinite(s.speed + s.flow + s.oil + s.winding + s.seals.flat().reduce((a, b) => a + b, 0))) throw new Error("the simulation lost its numbers"); },
    read() {
      const m = moment(s, inputs(set), v), band = (f: (x: (typeof m.seals)[number]) => number) => { const all = m.seals.map(f); return [Math.min(...all), Math.max(...all)] as const; };
      return { speed: s.speed / RPM, flow: s.flow, current: m.amps, oil: s.oil, winding: s.winding, seal: band((x) => x.temperature), leak: band((x) => x.leak) };
    },
    says() {
      const on = set.motor === "on", hottest = Math.max(...moment(s, inputs(set), v).seals.map((x) => x.temperature)), slow = s.speed < v.film * RPM;
      return [
        ...(set.supply === "none" ? ["No supply: the breaker is open."] : []),
        ...(slow && (on || s.speed > 0) && set.lift === "off" ? ["The thrust bearing rubs: it turns slowly with the oil lift off."] : []),
        ...(on && set.supply === "low" && slow ? ["The voltage is low; the motor may take long to start, or not start at all."] : []),
        ...(on && set.water === "none" ? [now() - lost < v.coolingsLost ? `Both coolings are lost. Bring one back or stop the pump within ${clock(v.coolingsLost)}; ${clock(Math.ceil((v.coolingsLost - now() + lost) / 15) * 15)} left.` : `Both coolings have been lost for longer than ${clock(v.coolingsLost)}. The pump should be stopped.`] : []),
        ...(s.oil >= v.oilStop ? [on ? "The bearing is too hot. Stop the pump." : "The bearing is too hot to start."] : s.oil >= v.oilAlarm ? ["Bearing temperature alarm."] : []),
        ...(s.winding >= v.windingLimit ? ["The motor windings are hotter than they may be."] : []),
        ...(hottest >= v.sealStop ? ["The seal water may be too hot: the seals can fail."] : hottest >= v.sealAlarm ? ["The seal water may have reached its alarm."] : []),
        ...(scalded ? ["Cool water has reached hot seals. The curves look better than it is: the shock can break them."] : []),
      ];
    },
  };
}

const choice = (id: string, label: string, ...options: [string, string][]) => ({ id, label, options: options.map(([id, label]) => ({ id, label })) });
export const simulation: Simulation = {
  label: "Run the pump",
  about: "One pump alone in its loop, hot and at full pressure. Stop the motor, or take its water away, and watch what follows.",
  note: "For understanding, not for predicting a real pump.",
  misses: [
    "Nobody knows well how fast the seal heats up. It is drawn as a band, from the fastest to the slowest published case.",
    "Nothing breaks here: a failed seal or bearing would change what follows.",
    "Steam, vibration and the three other pumps are not in it.",
    "A real pump has protection that stops it by itself. Here somebody has to.",
  ],
  needs,
  settings: [
    choice("motor", "Motor", ["on", "On"], ["off", "Off"]),
    choice("lift", "Oil lift", ["on", "On"], ["off", "Off"]),
    choice("water", "Water to the pump", ["both", "Both"], ["injected", "Injected only"], ["none", "None"]),
    choice("supply", "Power supply", ["normal", "Normal"], ["low", "80 %"], ["none", "None"]),
  ],
  readings: [
    { id: "speed", label: "Speed", unit: "rpm", from: 0, to: 1600, digits: 0, part: "pump-shaft" },
    { id: "flow", label: "Flow", unit: "kg/s", from: 0, to: 5000, digits: 0, part: "impeller" },
    { id: "current", label: "Motor current", unit: "A", from: 0, to: 3600, digits: 0, part: "motor/stator" },
    { id: "oil", label: "Oil of the thrust bearing", unit: "K", from: 293.15, to: 393.15, digits: 0, part: "motor/thrust-bearing", marks: [{ need: "oilAlarm", label: "alarm" }, { need: "oilStop", label: "stop" }] },
    { id: "winding", label: "Motor windings", unit: "K", from: 293.15, to: 473.15, digits: 0, part: "motor/stator", marks: [{ need: "windingLimit", label: "limit" }] },
    { id: "seal", label: "Water at the first seal", unit: "K", from: 293.15, to: 593.15, digits: 0, part: "seal-package/stage-1", marks: [{ need: "sealAlarm", label: "alarm" }, { need: "sealStop", label: "stop" }] },
    { id: "leak", label: "Leak past the first seal", unit: "kg/s", from: 0, to: 1.5, digits: 2, part: "seal-package/stage-1" },
  ],
  starts: [{ id: "running", label: "Running" }, { id: "standing", label: "Standing still" }],
  turns: { by: "speed", parts: ["impeller", "pump-shaft", "pump-coupling-half", "spool-piece", "motor/rotor", "motor/flywheel"] },
  begin,
};
