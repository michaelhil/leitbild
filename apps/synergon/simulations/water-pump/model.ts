// A water pump with its motor, between the water it takes and a valve behind it. Which pump, and where it stands, rows.ts says. It reads no
// clock, no file and no default: all it knows arrives as values. SI units inside, temperatures in kelvin; heads in metres of water.
import { refused, type Need, type Note, type Run, type Settings, type Simulation, type Values } from "../../shared/simulation.ts";

const RPM = Math.PI / 30, G = 9.81, WATER = 997, HEAT = 4180;
/** Seconds a step takes. */
export const STEP = 0.05;
const n = (fact: string, unit: string, least: number, most: number, more: Pick<Need, "own" | "as"> = {}): Need => ({ fact, unit, least, most, ...more }), own = { own: true } as const, list = { as: "list" } as const;

/** What differs from pump to pump: where its values stand, and the words for the water before it. */
export interface Pump {
  about: string;
  /** The fact with the inertia of what turns beside the motor; the parts that are seen to turn, about an upright shaft. */
  inertia: string; turns?: readonly string[];
  /** Facts, "own/…" for one of the simulation's own: how high it lifts, what it is offered and needs in front of it, the water that comes and the water inside. `still`: what it needs
   *  with next to no flow, from where the need rises evenly; without it the need rises with the square of the flow. `basin`: it takes the water from an open basin, and has to lift it higher when that runs low. */
  lift: string; offered: string; low: string; still?: string; needed: string; comes: string; held: string; basin?: true;
  words: { water: string; full: string; low: string; short: string; spare: string };
  impeller: string; most: { flow: number; head: number; power: number };
}
const at = (fact: string, unit: string, least: number, most: number) => fact.startsWith("own/") ? n(fact.slice(4), unit, least, most, own) : n(fact, unit, least, most);
const needsOf = (p: Pump) => ({
  flow: n("rated-flow", "m3/s", 1e-3, 30), head: n("rated-head", "m", 2, 3000), efficiency: n("efficiency", "1", .2, .95), flows: n("curve-flow", "m3/s", 0, 40, list), heads: n("curve-head", "m", 0, 4000, list), speed: n("rated-speed", "rpm", 100, 6000), hot: n("highest-temperature", "K", 300, 500),
  power: n("motor/rated-power", "W", 1e3, 2e7), rated: n("motor/rated-power", "kW", 1, 2e4), motorSpeed: n("motor/rated-speed", "rpm", 100, 6000), pairs: n("motor/pole-pairs", "count", 1, 20), frequency: n("motor/frequency", "Hz", 40, 70), current: n("motor/rated-current", "A", 1, 5e3),
  pulls: n("motor/start-torque-ratio", "1", .2, 4), most: n("motor/breakdown-torque-ratio", "1", 1.2, 5), draws: n("motor/start-current-ratio", "1", 2, 12), rotor: n("motor/inertia", "kg.m2", .01, 5e3),
  wet: n(p.inertia, "kg.m2", .001, 5e3), ...(p.still ? { still: at(p.still, "m", 0, 100) } : {}),
  lift: at(p.lift, "m", 0, 500), offered: at(p.offered, "m", 0, 100), low: at(p.low, "m", 0, 100), needed: at(p.needed, "m", 0, 100), comes: at(p.comes, "K", 274, 370), held: at(p.held, "kg", 1, 1e5),
  valveTime: n("valve-time", "s", 1, 600, own), half: n("valve-half", "1", .01, 100, own), nearly: n("valve-nearly", "1", 1, 1e4, own), inertance: n("inertance", "1/m", 1, 1e5, own),
}) satisfies Record<string, Need>;
type V = { readonly [K in Exclude<keyof ReturnType<typeof needsOf>, "flows" | "heads" | "still">]: number } & { readonly flows: readonly number[]; readonly heads: readonly number[]; readonly still?: number };
/** The pump as it is reckoned with: head = shut - bend · flow² at rated speed, the inertia of all that turns, the motor's field, and the slip at its highest torque. */
export type Made = V & { readonly shut: number; readonly bend: number; readonly inertia: number; readonly field: number; readonly slip: number; readonly peak: number; readonly pipe: number; readonly basin: boolean };

/** The values, checked one by one and against each other. */
export function given(p: Pump, values: Values): Made {
  const wrong = refused(needsOf(p), values), v = values as unknown as V; let made: Made | undefined;
  if (!wrong.length) {
    if (v.flows.length !== v.heads.length) wrong.push(`curve-head has ${v.heads.length} points and curve-flow ${v.flows.length}`);
    // the straight line of head over the square of the flow that lies nearest to the published points
    const xs = v.flows.map((q) => q * q), mx = xs.reduce((a, x) => a + x, 0) / xs.length, my = v.heads.reduce((a, y) => a + y, 0) / xs.length, bend = -xs.reduce((a, x, i) => a + (x - mx) * (v.heads[i]! - my), 0) / xs.reduce((a, x) => a + (x - mx) ** 2, 0), shut = my + bend * mx;
    if (!(bend > 0)) wrong.push("curve-head does not fall with the flow"); const rated = shut - bend * v.flow ** 2;
    if (Math.abs(rated / v.head - 1) > .04) wrong.push(`rated-head: the curve gives ${rated.toFixed(0)} m at the rated flow, and not ${v.head.toFixed(0)}`);
    if (v.lift >= rated) wrong.push("it has to lift the water higher than it can");
    const field = 2 * Math.PI * v.frequency / v.pairs, slip = 1 - v.motorSpeed * RPM / field; if (!(slip > 0 && slip < .2)) wrong.push(`motor/rated-speed: ${v.motorSpeed} rpm is not a little below the ${(field / RPM).toFixed(0)} rpm of the motor's field`);
    const takes = WATER * G * v.flow * rated / v.efficiency; if (takes > v.power) wrong.push(`motor/rated-power: ${(v.power / 1e3).toFixed(0)} kW cannot drive a pump that takes ${(takes / 1e3).toFixed(0)} kW`);
    if (v.low >= v.offered) wrong.push("the low water is not lower than the full"); if (v.offered <= v.needed) wrong.push("with full water it would already have too little in front of it");
    made = { ...v, shut, bend, field, slip, peak: slip * (v.most + Math.sqrt(v.most ** 2 - 1)), pipe: (rated - v.lift) / v.flow ** 2, inertia: v.rotor + v.wet, basin: !!p.basin };
  }
  if (wrong.length) throw new Error(`The simulation cannot run:\n  ${wrong.join("\n  ")}`); return made!;
}

/** speed rad/s · flow m³/s · valve: how much of its opening is free, 0 shut to 1 · water: the water inside, K. */
export interface State { speed: number; flow: number; valve: number; water: number }
/** `volts`: the supply over the rated one, 0 with the breaker open. `valve`: where the valve is told to go. `offered`: metres of water in front of it. `lift`: how high it has to lift. */
export interface Inputs { volts: number; valve: number; offered: number; lift: number }

/** The motor's torque over its rated one, and its current over its rated one: the usual curve of a squirrel cage up to its highest torque, from there
 *  a straight line to what it pulls standing still. */
export function motor(v: Made, slip: number): { torque: number; current: number } {
  const s = Math.max(0, slip), usual = 2 * v.most / (s / v.peak + v.peak / Math.max(s, 1e-9)), torque = s <= v.peak ? usual : v.most + (v.pulls - v.most) * Math.min(1, (s - v.peak) / (1 - v.peak));
  // idle it takes some 0.3 of its rated current; loaded, the working part adds to it squarewise; past its highest torque it goes to what it draws standing still
  const works = (t: number) => Math.sqrt(.09 + .91 * t * t); return { torque, current: s <= v.peak ? works(torque) : works(v.most) + (v.draws - works(v.most)) * Math.min(1, (s - v.peak) / (1 - v.peak)) ** .5 };
}
/** What the pump asks at its shaft, N·m. The efficiency rises and falls with the flow as a parabola through nothing and its rated point. */
export function load(v: Made, speed: number, flow: number, head: number): number {
  const rated = v.speed * RPM, a = speed / rated; if (a < 1e-6) return 0; const x = Math.min(1.6, flow / v.flow / a);
  return a * a * WATER * G * v.flow * (v.shut - v.bend * (x * v.flow) ** 2) * (head / Math.max(1e-9, v.shut * a * a - v.bend * flow * flow)) / (v.efficiency * (2 - x)) / rated;
}
/** The metres of water it needs in front of it. */
export const needs = (v: Made, flow: number) => { const x = flow / v.flow; return v.still === undefined ? v.needed * x * x : v.still + (v.needed - v.still) * x; };
/** How much of its head is left when it has less than that. */
export const starved = (v: Made, flow: number, offered: number) => Math.min(1, offered / Math.max(1e-9, needs(v, flow)));
export const headOf = (v: Made, s: Pick<State, "speed" | "flow">, offered: number) => Math.max(0, v.shut * (s.speed / v.speed / RPM) ** 2 - v.bend * s.flow ** 2) * starved(v, s.flow, offered);

/** One step. The flow and the speed follow so quickly that they are worked out as they will stand at its end, so that no step is too long for them. */
export function step(v: Made, s: State, u: Inputs, dt = STEP): State {
  const way = Math.sign(u.valve - s.valve), valve = way > 0 ? Math.min(u.valve, s.valve + dt / v.valveTime) : Math.max(u.valve, s.valve - dt / v.valveTime);
  // the water in the pipes: pushed by the pump, held back by height, pipe and valve; the non-return valve lets nothing back
  const a = s.speed / v.speed / RPM, left = starved(v, s.flow, u.offered), hold = left * v.bend + (valve > 1e-4 ? v.pipe * resists(v, valve) : Infinity), push = left * v.shut * a * a - u.lift, slow = v.inertance / G / dt;
  const flow = hold === Infinity ? 0 : Math.max(0, (-slow + Math.sqrt(Math.max(0, slow * slow + 4 * hold * (slow * s.flow + push)))) / (2 * hold));
  const head = headOf(v, { speed: s.speed, flow }, u.offered), drive = (w: number) => u.volts ? motor(v, 1 - w / v.field).torque * u.volts ** 2 * v.power / (v.motorSpeed * RPM) : 0, holds = load(v, s.speed, flow, head);
  const pull = (w: number) => drive(w) - holds * (s.speed > 1e-6 ? (w / s.speed) ** 2 : 0) - (w > 0 ? v.power / v.field * .004 : 0), e = .01, steep = Math.min(0, (pull(s.speed + e) - pull(s.speed)) / e), speed = Math.max(0, s.speed + dt * pull(s.speed) / (v.inertia - dt * steep));
  // what the pump does not turn into pressure warms the water in it, and the water that passes takes it along
  const lost = Math.max(0, holds * s.speed - WATER * G * flow * head), passes = WATER * flow / v.held, water = (s.water + dt * (lost / v.held / HEAT + passes * v.comes)) / (1 + dt * passes);
  return { speed: speed < .05 && !u.volts ? 0 : speed, flow, valve, water };
}
/** What the pipes and the valve take, against the pipes alone. The valve's own share goes from nothing, open, through its stated places at 0.5 and 0.15. */
export function resists(v: Made, valve: number): number {
  const points = [[1, 0], [.5, v.half], [.15, v.nearly]] as const, i = valve >= .5 ? 0 : 1; if (valve <= .15) return 1 + v.nearly * (.15 / valve) ** 2;
  const [x0, y0] = points[i]!, [x1, y1] = points[i + 1]!; if (!i) return 1 + y1 * ((x0 - valve) / (x0 - x1)) ** 2; return 1 + y0 * (y1 / y0) ** ((x0 - valve) / (x0 - x1));
}

const OPEN: Record<string, number> = { open: 1, half: .5, nearly: .15, shut: 0 }, SUPPLY: Record<string, number> = { normal: 1, low: .8, none: 0 }, RUNNING: Settings = { motor: "on", outlet: "open", water: "full", supply: "normal" };
export const inputs = (v: Made, set: Settings): Inputs => { const offered = set.water === "low" ? v.low : v.offered; return { volts: set.motor === "on" ? SUPPLY[set.supply!]! : 0, valve: OPEN[set.outlet!]!, offered, lift: v.lift + (v.basin ? v.offered - offered : 0) }; };
/** Running for so long that nothing changes any more. */
export function settled(v: Made, u: Inputs): State { let s: State = { speed: v.speed * RPM, flow: v.flow, valve: u.valve, water: v.comes }; for (let i = 0; i < 4000; i++) s = step(v, s, u); return s; }

const long = (t: number) => t < 100 ? `${Math.round(t)} s` : `${Math.round(t / 60)} min`, per = (q: number) => Math.round(q * 3600 / 10) * 10;
const choice = (id: string, label: string, ...options: [string, string][]) => ({ id, label, options: options.map(([id, label]) => ({ id, label })) });
export function waterPump(p: Pump): Simulation {
  function begin(values: Values, start: string): Run {
    const v = given(p, values), full = inputs(v, RUNNING), usual = settled(v, full);
    if (Math.abs(usual.flow / v.flow - 1) > .03 || Math.abs(usual.speed / RPM / v.speed - 1) > .01) throw new Error(`The simulation cannot run: with these values it would run at ${Math.round(usual.speed / RPM)} rpm and ${per(usual.flow)} m³/h, and not at its rated ${v.speed} rpm and ${per(v.flow)} m³/h`);
    let set: Settings = start === "running" ? RUNNING : { ...RUNNING, motor: "off", outlet: "shut" }, s: State = start === "running" ? usual : { speed: 0, flow: 0, valve: 0, water: v.comes }, steps = 0, due = 0, started: number | undefined, arrived = true;
    const now = () => Math.round(steps * STEP * 100) / 100, notes: Note[] = [{ t: 0, text: start === "running" ? "The pump has been running for hours, its outlet open." : "The pump stands still, filled, its outlet shut." }], open = new Map<string, Note>();
    const happened = (text: string, grave?: 1 | 2) => { notes.push({ t: now(), text, ...(grave ? { grave } : {}) }); };
    const holds = (id: string, so: boolean, grave: 1 | 2, text: () => string) => { const n = open.get(id); if (so && !n) { const x: Note = { t: now(), text: text(), grave }; notes.push(x); open.set(id, x); } else if (!so && n) { n.over = now(); open.delete(id); } };
    const shaft = () => { const u = inputs(v, set); return load(v, s.speed, s.flow, headOf(v, s, u.offered)) * s.speed; };
    function watch() {
      const u = inputs(v, set), turns = s.speed > .5 * v.speed * RPM;
      if (started !== undefined && s.speed >= .95 * v.speed * RPM) { happened(`Up to speed after ${(now() - started).toFixed(1)} s.`); started = undefined; }
      if (!arrived && s.valve === u.valve) { arrived = true; happened(u.valve ? `The valve stands where it was told to. ${turns ? `${per(s.flow)} m³/h pass.` : ""}`.trim() : "The outlet is shut."); }
      holds("no flow", turns && s.flow < .02 * v.flow, 1, () => "It turns and moves no water. All its power now heats the water inside.");
      holds("starved", turns && starved(v, s.flow, u.offered) < .98, 2, () => p.words.short);
      holds("hot", s.water >= v.hot, 2, () => `The water in the pump is hotter than it may be${s.speed > 0 ? ". Stop it, or open the outlet" : ""}.`);
      holds("overload", !!u.volts && turns && shaft() > v.power, 1, () => "The pump asks more than the motor is rated for: it would get too hot in time.");
      holds("weak", started !== undefined && now() - started > 20, 2, () => "It does not come up to speed. The current stays high, and burns the windings within a minute or so. Switch it off.");
    }
    return {
      get time() { return now(); }, get settings() { return set; }, notes: () => notes, cannot: (setting, option) => setting === "motor" && option === "on" && set.supply === "none" ? "no supply" : undefined,
      set(change) {
        const was = set, next: Settings = { ...set, ...change }; set = { ...next, ...(next.supply === "none" || (next.motor === "on" && was.motor === "off" && was.supply === "none") ? { motor: "off" } : {}) };
        const turned = (x: string, to: string) => was[x] !== to && set[x] === to;
        if (turned("supply", "none")) happened(was.motor === "on" ? "The supply is gone and the breaker opens. The motor stays off until it is started again." : "The supply is gone."); else if (was.supply === "none" && set.supply !== "none") happened("The supply is back. The motor stays off until somebody, or the plant's automatic, starts it.");
        else if (turned("supply", "low")) happened("The voltage is 80 %: the motor pulls with less than two thirds of its torque."); else if (turned("supply", "normal")) happened("The voltage is normal again.");
        if (turned("motor", "on")) { started = now(); happened(`Motor on, the outlet ${s.valve > .9 ? "open" : s.valve < .02 ? "shut" : "partly open"}. For a moment it draws ${Math.round(v.draws * (SUPPLY[set.supply!] ?? 1))} times its usual current.`); }
        if (turned("motor", "off")) { started = undefined; if (set.supply !== "none" && s.speed > 0) happened("Motor off. There is no flywheel: the pump runs down within half a minute, and the non-return valve behind it falls shut."); }
        if (was.outlet !== set.outlet) { arrived = false; happened(`The outlet valve goes to "${{ open: "open", half: "half shut", nearly: "nearly shut", shut: "shut" }[set.outlet!]}", in ${long(v.valveTime * Math.abs(OPEN[set.outlet!]! - s.valve))}.`); }
        if (was.water !== set.water) happened(set.water === "low" ? `${p.words.low}.` : `${p.words.full}.`); watch();
      },
      go(seconds) {
        const u = inputs(v, set); due += seconds; for (; due >= STEP - 1e-9; due -= STEP) { const turned = s.speed > 0; s = step(v, s, u); steps++; if (turned && s.speed === 0) happened("The shaft stands still."); watch(); }
        if (!Number.isFinite(s.speed + s.flow + s.water)) throw new Error("the simulation lost its numbers");
      },
      read() { const u = inputs(v, set); return { speed: s.speed / RPM, flow: s.flow * 3600, head: headOf(v, s, u.offered), power: shaft() / 1000, current: u.volts ? motor(v, 1 - s.speed / v.field).current * u.volts * v.current : 0, spare: u.offered - needs(v, s.flow), water: s.water }; },
    };
  }
  return {
    label: "Run the pump", about: p.about, note: "For understanding, not for predicting a real pump.",
    misses: ["The head follows a maker's chart, read by eye and moved to this pump's size and speed. The efficiency beside the rated flow is assumed: no maker publishes it. So the power there is a guess.", "What air or vapour does to a starved pump is drawn as a loss of pressure only. In a real one it also hammers and wears.", "The other train, the coolers and the plant's automatic starts are not in it. Nothing breaks here."],
    needs: needsOf(p),
    settings: [choice("motor", "Motor", ["on", "On"], ["off", "Off"]), choice("outlet", "Outlet valve", ["open", "Open"], ["half", "Half shut"], ["nearly", "Nearly shut"], ["shut", "Shut"]), choice("water", p.words.water, ["full", "Normal"], ["low", "Low"]), choice("supply", "Power supply", ["normal", "Normal"], ["low", "80 %"], ["none", "None"])],
    readings: [
      { id: "flow", label: "Flow", unit: "m3/h", from: 0, to: p.most.flow, digits: 0, part: p.impeller }, { id: "head", label: "Head", unit: "m", from: 0, to: p.most.head, digits: 0, part: p.impeller },
      { id: "speed", label: "Speed", unit: "rpm", from: 0, to: 1600, digits: 0, part: p.impeller }, { id: "power", label: "Power at the shaft", unit: "kW", from: 0, to: p.most.power, digits: 0, part: "motor", marks: [{ need: "rated", label: "rated" }] },
      { id: "current", label: "Motor current", unit: "A", from: 0, to: 450, digits: 0, part: "motor/stator" }, { id: "spare", label: p.words.spare, unit: "m", from: -4, to: 16, digits: 1, part: p.impeller },
      { id: "water", label: "Water in the pump", unit: "K", from: 283.15, to: 393.15, end: 453.15, digits: 0, part: p.impeller, marks: [{ need: "hot", label: "limit" }] },
    ],
    starts: [{ id: "running", label: "Running" }, { id: "standing", label: "Standing still" }], ...(p.turns ? { turns: [{ by: "speed", parts: p.turns }] } : {}), begin,
  };
}
