// One reactor coolant pump, alone in its loop: rotor, motor, the loop's water, bearing oil, and the water below the first seal. It
// reads no clock, no file and no default: all it knows arrives as values. SI units inside, temperatures in kelvin.
import { refused, type Need, type Note, type Run, type Settings, type Simulation, type Values } from "../../shared/simulation.ts";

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
type Curves = "angle" | "head" | "torque" | "slips" | "torques" | "currents" | "below" | "leakAt" | "leak" | "waterAt" | "waterHeat";
/** The same values, each number a number and each list a list; `masses`: how much water there may be below the seal, from least to most. */
type V = { readonly [K in keyof typeof needs]: K extends Curves ? readonly number[] : number } & { readonly masses: readonly number[] };

/** Seconds a step takes, and into how many mixed cells the water below the seal is divided (1 mixes it all, many push it through unmixed). */
const STEP = 0.05, CELLS = 8;
/** Nobody knows well how much water there is below the seal. So many amounts are followed side by side, for a hot plug may pass early or
 *  late: what is read lies somewhere between the lowest and the highest of them. */
const MASSES = 12;
/** y at x on a curve: straight between its points, held at the ends. */
function at(x: number, xs: readonly number[], ys: readonly number[]): number {
  let i = 1; while (i < xs.length - 1 && xs[i]! < x) i++;
  return ys[i - 1]! + (ys[i]! - ys[i - 1]!) * Math.min(1, Math.max(0, (x - xs[i - 1]!) / (xs[i]! - xs[i - 1]!)));
}
/** Heat a counterflow cooler passes per kelvin between its two inlets; `one`, `other`: what the streams carry per kelvin. All W/K. */
export function cooler(size: number, one: number, other: number): number {
  const least = Math.min(one, other), ratio = least / Math.max(one, other), fall = Math.exp(-size / least * (1 - ratio));
  return least * (ratio > 0.999 ? size / (least + size) : (1 - fall) / (1 - ratio * fall));
}

/** speed rad/s (never below 0: the device against reverse rotation) · flow kg/s · winding, oil K · seals: the heat (J/kg) of each cell
 *  of water from the thermal barrier up, for each amount of water there may be. */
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
  // what the slip takes turns to heat in the rotor; it is counted with the windings, as one mass of copper and iron
  const loss = v.copper * amps * amps + v.core * flux, slipped = drive * (field - w), contact = (u.lift ? v.lifted : v.dry) * Math.max(0, 1 - w / (v.film * RPM)), friction = v.friction / rated * a + contact;
  const toWinding = u.cooled ? v.windingCooling * (s.winding - v.cooling) : 0, toOil = u.cooled ? v.oilCooling * (s.oil - v.cooling) : 0;
  const hot = at(v.hot, v.waterAt, v.waterHeat), cold = at(v.cooling, v.waterAt, v.waterHeat), fresh = at(v.injected, v.waterAt, v.waterHeat);
  const seals = s.seals.map((cells, i) => {
    const top = cells.at(-1)!, temperature = at(top, v.waterHeat, v.waterAt), leak = at(temperature, v.leakAt, v.leak), up = Math.max(0, leak - (u.injected ? v.injection * 1000 : 0));
    // injected water first; what the seals take beyond it comes up from the loop, through the thermal barrier
    const taken = up > 0 && u.cooled ? cooler(v.barrier, up * (hot - cold) / (v.hot - v.cooling), v.barrierFlow * 1000 * 4180) * (v.hot - v.cooling) : 0;
    const into = up * hot - taken + (leak - up) * fresh, cell = v.masses[i]! / CELLS;
    return { temperature, leak, up, taken, rate: cells.map((h, k) => ((k ? leak * cells[k - 1]! : into) - leak * h) / cell), in: into, out: leak * top };
  });
  return {
    rate: { speed: (drive - load - (w > 0 ? friction : Math.min(contact, Math.max(0, drive - load)))) / v.inertia, flow: (rise + u.outside - pipe) / v.inertance, winding: (loss + slipped - toWinding) / v.windingHeat, oil: (friction * w - toOil) / v.oilHeat, seals: seals.map((x) => x.rate) } satisfies State,
    amps: amps * v.current, seals, load, rise,
    // electricity and outside pressure in; heat in the water, in the rotor, to the cooling water out (the seals keep their own account)
    in: drive * field + loss + u.outside * s.flow / v.density, out: load * w - rise * s.flow / v.density + pipe * s.flow / v.density + toWinding + toOil,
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
    if (v.waterAt[0]! > Math.min(v.cooling, v.injected) || v.waterAt.at(-1)! < v.hot) wrong.push("temperature: the table of water has to reach from the cooling water to the water of the loop");
    for (const [alarm, stop] of [["oilAlarm", "oilStop"], ["sealAlarm", "sealStop"]] as const) if (v[alarm] >= v[stop]) wrong.push(`${needs[alarm].fact} is not below ${needs[stop].fact}`);
    if (v.slips[0] !== 0 || v.torques[0] !== 0) wrong.push("motor/slip-curve and motor/torque-curve have to begin at 0: no slip, no torque");
    const field = 60 * v.frequency / v.pairs, needed = v.flow / v.density * v.rise / v.efficiency;
    if (v.speed >= field) wrong.push(`rated-speed: ${v.speed} rpm is not below the ${field} rpm of the motor's field`);
    if (v.power < needed) wrong.push(`motor/rated-power: ${(v.power / 1e6).toFixed(1)} MW cannot drive a pump that takes ${(needed / 1e6).toFixed(1)} MW`);
    // the quickest things in it must be slow against a step: the motor on the steepest piece of its curve, the loop's water, a cell under the largest leak
    const quickest = Math.max(Math.max(...v.slips.slice(1).map((x, i) => Math.abs(v.torques[i + 1]! - v.torques[i]!) / (x - v.slips[i]!))) * v.power / (v.speed * RPM) / (field * RPM) / v.inertia, 4 * v.rise / v.flow / v.inertance, Math.max(...v.leak) * CELLS / Math.min(...v.below));
    if (quickest * STEP > 1) wrong.push(`with these values something changes within ${(1 / quickest).toFixed(3)} s, too quick for steps of ${STEP} s`);
  }
  if (wrong.length) throw new Error(`The simulation cannot run:\n  ${wrong.join("\n  ")}`);
  const [least, most] = v.below as readonly [number, number]; return { ...v, masses: Array.from({ length: MASSES }, (_, i) => least * (most / least) ** (i / (MASSES - 1))) };
}

const RUNNING: Settings = { motor: "on", supply: "normal", lift: "off", injected: "on", cooling: "on" };
const SUPPLY: Record<string, number> = { normal: 1, low: 0.8, none: 0 };
const inputs = (s: Settings): Inputs => ({ volts: s.motor === "on" ? SUPPLY[s.supply!]! : 0, lift: s.lift === "on", cooled: s.cooling === "on", injected: s.injected === "on", outside: 0 });
/** At rest, cool, filled and ready; or running for so long that nothing changes any more. */
export function settled(v: V, running: boolean): State {
  const seals = v.masses.map(() => Array<number>(CELLS).fill(at(v.injected, v.waterAt, v.waterHeat))); if (!running) return { speed: 0, flow: 0, winding: v.cooling, oil: v.cooling, seals };
  const u = inputs({ ...RUNNING }); let s: State = { speed: v.speed * RPM, flow: v.flow, winding: v.cooling, oil: v.cooling, seals };
  for (let i = 0; i < 1200; i++) s = step(s, u, v);
  const r = moment({ ...s, winding: v.cooling, oil: v.cooling }, u, v).rate; return { ...s, winding: v.cooling + r.winding * v.windingHeat / v.windingCooling, oil: v.cooling + r.oil * v.oilHeat / v.oilCooling };
}

/** "2 min", "40 s". */
const long = (t: number) => t < 100 ? `${Math.round(t)} s` : `${Math.round(t / 60)} min`;
function begin(values: Values, start: string): Run {
  const v = given(values), hot = settled(v, true), warm = moment(hot, inputs(RUNNING), v), heat = (t: number) => at(t, v.waterAt, v.waterHeat);
  // values that are possible one by one can still make a pump that does not run as it says it does
  const strange = [
    ...(Math.abs(hot.speed / RPM / v.speed - 1) > 0.02 || Math.abs(hot.flow / v.flow - 1) > 0.02 ? [`it would run at ${Math.round(hot.speed / RPM)} rpm and ${Math.round(hot.flow)} kg/s, and not at its rated ${v.speed} rpm and ${v.flow} kg/s`] : []),
    ...([["bearing oil", hot.oil, v.oilAlarm], ["windings", hot.winding, v.windingLimit], ["water at the seal", Math.max(...warm.seals.map((x) => x.temperature)), v.sealAlarm]] as const).flatMap(([what, is, most]) => is >= most ? [`its ${what} would always be above the limit, at ${Math.round(is)} K`] : []),
  ];
  if (strange.length) throw new Error(`The simulation cannot run: with these values\n  ${strange.join("\n  ")}`);

  let s = start === "running" ? hot : settled(v, false), steps = 0, due = 0, started: number | undefined, dried: number | undefined, shocked = false; const now = () => Math.round(steps * STEP * 100) / 100;
  let set: Settings = start === "running" ? RUNNING : { ...RUNNING, motor: "off" };
  const notes: Note[] = [{ t: 0, text: start === "running" ? "The pump has been running for hours." : "The pump stands still, cool and ready." }], open = new Map<string, Note>();
  const happened = (text: string, grave?: 1 | 2) => { notes.push({ t: now(), text, ...(grave ? { grave } : {}) }); };
  /** Told once, when it comes to be so, and marked when it no longer is. */
  const holds = (id: string, so: boolean, grave: 1 | 2, text: () => string) => {
    const n = open.get(id); if (so && !n) { const x: Note = { t: now(), text: text(), grave }; notes.push(x); open.set(id, x); } else if (!so && n) { n.over = now(); open.delete(id); }
  };
  const alarm = heat(v.sealAlarm), stop = heat(v.sealStop), hottest = () => Math.max(...s.seals.map((c) => c.at(-1)!));
  function watch() {
    const on = set.motor === "on", turns = s.speed > 0, top = hottest(), noWater = set.injected === "off" && set.cooling === "off";
    if (started !== undefined && s.speed >= 0.95 * v.speed * RPM) { happened(`Up to speed after ${long(now() - started)}.`); started = undefined; }
    if (!noWater && top < alarm) dried = undefined;      // a moment of water does not make hot seals cool
    holds("rubs", set.lift === "off" && s.speed < v.film * RPM && (on || turns), 1, () => "The thrust bearing rubs: the shaft turns too slowly to float on its oil, and the oil lift is off.");
    holds("dry", on && noWater && now() - dried! >= v.coolingsLost, 2, () => `${long(v.coolingsLost)} without any water, and the pump still runs. Stop the motor.`);
    holds("oil alarm", s.oil >= v.oilAlarm, 1, () => `The oil of the thrust bearing has reached its alarm${set.cooling === "off" ? ", because no cooling water takes its heat away" : ""}.`);
    holds("oil stop", on && s.oil >= v.oilStop, 2, () => "The thrust bearing is too hot. Stop the motor.");
    holds("oil hot", !on && s.oil >= v.oilStop, 2, () => "The thrust bearing is too hot to start.");
    holds("winding", s.winding >= v.windingLimit, 2, () => "The motor windings are hotter than they may be.");
    holds("shock", shocked, 2, () => "Cold water has reached hot seals. From here the curves look better than it is: the shock can crack them.");
    holds("seal alarm", top >= alarm, 1, () => `The water at the first seal may have reached its alarm${noWater ? "" : ": hot water that rose before is still on its way through"}.`);
    holds("seal stop", on && top >= stop, 2, () => "The seals may be too hot. Stop the motor now, and bring no cold water back: it can crack hot seals.");
    holds("seal hot", !on && top >= stop, 2, () => "The seals may be too hot. Bring no cold water back: it can crack hot seals.");
  }
  const cannot = (setting: string, option: string) => setting === "motor" && option === "on" && set.supply === "none" ? "no supply" : undefined;
  return {
    get time() { return now(); }, get settings() { return set; }, cannot, notes: () => notes,
    set(change) {
      const was = set, next: Settings = { ...set, ...change }, turned = (x: string, to: string) => was[x] !== to && set[x] === to;
      set = { ...next, ...(next.supply === "none" || (next.motor === "on" && was.motor === "off" && was.supply === "none") ? { motor: "off" } : {}) }; // a dead supply opens the breaker; nobody closes it by itself
      const on = set.motor === "on", low = set.supply === "low", noWater = set.injected === "off" && set.cooling === "off", tell: string[] = [];
      if (turned("supply", "none")) happened(was.motor === "on" ? "The supply is gone and the breaker opens. The motor stays off until somebody starts it." : "The supply is gone.");
      else if (was.supply === "none" && set.supply !== "none") happened("The supply is back. The motor stays off until somebody starts it.");
      else if (low && was.supply !== "low") happened(on && was.motor === "on" ? "The voltage falls to 80 %. The motor takes more current for the same work, and gets hotter." : "The voltage is 80 %.");
      else if (turned("supply", "normal")) happened("The voltage is normal again.");
      if (turned("motor", "on")) { happened(`Motor on. It draws a large current until the pump is up to speed${low ? "; at 80 % voltage that takes about twice as long" : ""}.`); started = now(); }
      if (turned("motor", "off")) { started = undefined; if (set.supply !== "none" && s.speed > 0) happened(`Motor off. The flywheel keeps the shaft turning for a while.${noWater ? " The seals go on heating." : ""}`); }
      if (turned("lift", "on")) happened("Oil lift on: pumped oil carries the shaft, even when it stands."); if (turned("lift", "off")) happened("Oil lift off.");
      if (was.injected !== set.injected || was.cooling !== set.cooling) {
        if (noWater) { dried ??= now(); tell.push("No water at all. Hot water of the loop rises to the seals; how fast nobody knows well, so the curve becomes a band.", ...(on ? [`Stop the motor within ${long(v.coolingsLost)}.`] : [])); }
        else if (set.injected === "off") tell.push("Injected water off. Water of the loop rises to the seals, and the thermal barrier cools it on its way. It is not filtered, so this is no way to run for long.");
        else if (set.cooling === "off") tell.push("Cooling water off. Nothing takes the heat of the bearing oil and the windings away.");
        else tell.push("Injected and cooling water are on again."); happened(tell.join(" "));
        shocked ||= was.injected === "off" && was.cooling === "off" && hottest() > stop;
      }
      watch();
    },
    go(seconds) {
      // what is left of a step waits for the next call, so that short ones add up
      const u = inputs(set); due += seconds;
      for (; due >= STEP - 1e-9; due -= STEP) { const turned = s.speed > 0; s = step(s, u, v); steps++; if (turned && s.speed === 0) happened("The shaft stands still."); watch(); }
      if (!Number.isFinite(s.speed + s.flow + s.oil + s.winding + s.seals.flat().reduce((a, b) => a + b, 0))) throw new Error("the simulation lost its numbers");
    },
    read() {
      const m = moment(s, inputs(set), v), band = (f: (x: (typeof m.seals)[number]) => number) => { const all = m.seals.map(f); return [Math.min(...all), Math.max(...all)] as const; };
      return { speed: s.speed / RPM, flow: s.flow, current: m.amps, oil: s.oil, winding: s.winding, seal: band((x) => x.temperature), leak: band((x) => x.leak) };
    },
  };
}

const choice = (id: string, label: string, ...options: [string, string][]) => ({ id, label, options: options.map(([id, label]) => ({ id, label })) });
export const simulation: Simulation = {
  label: "Run the pump",
  about: "Stop the motor or take its water away, and watch what follows.",
  note: "For understanding, not for predicting a real pump.",
  misses: [
    "One pump, alone in its loop, hot and at full pressure. Steam, vibration and the three other pumps are not in it.",
    "Nobody knows well how fast the seals heat up, so it is drawn as a band: the truth is somewhere in it. They heat up equally fast here whether the pump turns or stands.",
    "Nothing breaks here: a failed seal or bearing would change what follows.",
    "A real pump has protection that stops it by itself. Here somebody has to.",
    "Losing the supply stops only the motor here. In a plant the pumps that bring the water may stop with it.",
    "Nothing here counts how often the motor is started; a real one may start only a few times in a row.",
  ],
  needs,
  settings: [
    choice("motor", "Motor", ["on", "On"], ["off", "Off"]),
    choice("lift", "Oil lift", ["on", "On"], ["off", "Off"]),
    choice("injected", "Injected water", ["on", "On"], ["off", "Off"]),
    choice("cooling", "Cooling water", ["on", "On"], ["off", "Off"]),
    choice("supply", "Power supply", ["normal", "Normal"], ["low", "80 %"], ["none", "None"]),
  ],
  readings: [
    { id: "speed", label: "Speed", unit: "rpm", from: 0, to: 1600, digits: 0, part: "pump-shaft" },
    { id: "flow", label: "Flow", unit: "kg/s", from: 0, to: 5000, digits: 0, part: "impeller" },
    { id: "current", label: "Motor current", unit: "A", from: 0, to: 3600, digits: 0, part: "motor/stator", made: "copper" },
    { id: "oil", label: "Thrust bearing oil", unit: "K", from: 313.15, to: 373.15, end: 423.15, digits: 0, part: "motor/thrust-bearing", marks: [{ need: "oilAlarm", label: "alarm" }, { need: "oilStop", label: "stop" }] },
    { id: "winding", label: "Motor windings", unit: "K", from: 293.15, to: 433.15, end: 473.15, digits: 0, part: "motor/stator", made: "copper", marks: [{ need: "windingLimit", label: "limit" }] },
    { id: "seal", label: "Water at first seal", unit: "K", from: 293.15, to: 393.15, digits: 0, part: "seal-package/stage-1", marks: [{ need: "sealAlarm", label: "alarm" }, { need: "sealStop", label: "stop" }] },
    { id: "leak", label: "Leak past first seal", unit: "kg/s", from: 0, to: 0.5, digits: 2, part: "seal-package/stage-1" },
  ],
  starts: [{ id: "running", label: "Running" }, { id: "standing", label: "Standing still" }],
  turns: [{ by: "speed", parts: ["impeller", "pump-shaft", "pump-coupling-half", "spool-piece", "motor/rotor", "motor/flywheel"] }],
  begin,
};
