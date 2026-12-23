// The safety injection pump against the reactor's pressure: what it adds falls with the square of the flow; the lines take their share with the square of theirs.
// What the motor puts in and the water does not carry off warms the little water in the pump and the steel round it, until it boils. The lamp knows the breaker only.
// It reads no clock, no file and no default: all it knows arrives as values. SI units inside.
import { refused, type Need, type Run, type Settings, type Simulation, type Values } from "../../shared/simulation.ts";
import { choice, need as n, OWN as own, telling } from "../plant-run.ts";

const needs = {
  // the pump
  highest: n("shutoff-rise", "Pa", 1e6, 3e7), low: n("rise-at-largest", "Pa", 1e5, 3e7), largest: n("largest-flow", "kg/s", 1, 500), rated: n("rated-flow", "kg/s", 1, 500), ratedRise: n("rated-rise", "Pa", 1e5, 3e7), front: n("suction-pressure", "Pa", 5e4, 2e6),
  speed: n("speed", "rpm", 500, 8000), runUp: n("run-up-time", "s", .5, 60), share: n("efficiency", "1", .3, .95), idle: n("power-without-flow", "W", 1e3, 5e6), back: n("return-flow", "kg/s", .1, 50),
  water: n("water-inside", "kg", 5, 2000), steel: n("steel-inside", "kg", 10, 2e4), boils: n("boils-at", "K", 350, 500), tank: n("tank-temperature", "K", 273, 330), reachAt: n("reach", "MPa", 1, 30),
  // what it presses against, and how it is ruined
  reactor: n("reactor-at-start", "Pa", 1e6, 2e7, own), falls: n("reactor-falls", "Pa", 0, 1e7, own), lowest: n("reactor-lowest", "Pa", 1e5, 2e7, own), air: n("air-pressure", "Pa", 5e4, 2e5, own),
  waterHeat: n("water-heat", "J/(kg.K)", 3500, 5000, own), steelHeat: n("steel-heat", "J/(kg.K)", 300, 900, own), density: n("water-density", "kg/m3", 800, 1100, own),
  coast: n("coast-time", "s", 1, 600, own), valve: n("valve-time", "s", .5, 120, own), steam: n("steam-time", "s", 1, 600, own), rub: n("rub-time", "s", 1, 3600, own), dry: n("power-in-steam", "W", 1e3, 1e6, own),
  // what only the picture needs
  beads: n("bead-speed", "m/s", .001, 2, own), beadsBack: n("bead-speed-back", "m/s", .001, 2, own), out: n("bead-out", "m", .01, .5, own), home: n("bead-back", "m", .01, .5, own), intake: n("bead-in", "m", .01, .5, own),
  door: n("door-lift", "m", .001, .2, own), floats: n("door-floats", "kg/s", .1, 100, own), plug: n("plug-lift", "m", .001, .3, own), scale: n("scale-step", "m", .001, .3, own), lamp: n("lamp-out", "m", .001, .2, own),
} satisfies Record<string, Need>;
type V = { readonly [K in keyof typeof needs]: number };

/** Seconds a step takes. */
const STEP = .02;
/** What the pump adds at this flow, Pa, turning at the share `n` of its speed, with the share `gas` of its impellers full of steam. */
export const rise = (v: V, q: number, n = 1, gas = 0) => Math.max(0, v.highest * n * n - (v.highest - v.low) * (q / v.largest) ** 2) * (1 - gas);
/** What flows with this pressure at the outlet, kg/s: back to the tank, through a valve open by `open`, and into the reactor. */
const backAt = (v: V, p: number, open: number) => open * v.back * Math.sqrt(Math.max(0, p - v.front) / v.highest);
/** The pipes to the reactor are such that the pump has its largest flow when the reactor is empty. */
const inAt = (v: V, p: number, reactor: number) => { const most = v.front + v.low; return (v.largest - backAt(v, most, 1)) * Math.sqrt(Math.max(0, p - reactor) / (most - v.air)); };
/** Pressure at the outlet and the two flows, when the pump and what it presses against agree. */
export function flows(v: V, reactor: number, n: number, open: number, gas = 0): { outlet: number; back: number; into: number } {
  let lo = v.front, hi = v.front + rise(v, 0, n, gas);
  for (let i = 0; i < 40; i++) { const p = (lo + hi) / 2; if (v.front + rise(v, backAt(v, p, open) + inAt(v, p, reactor), n, gas) > p) lo = p; else hi = p; }
  return { outlet: hi, back: backAt(v, hi, open), into: inAt(v, hi, reactor) };
}
/** Power at the shaft, W: that without flow, and more in a straight line up to the rated flow; in steam only friction. */
export const power = (v: V, q: number, n = 1, gas = 0) => { const rated = v.rated * v.ratedRise / v.density / v.share; return ((v.idle + (rated - v.idle) * q / v.rated) * (1 - gas) + v.dry * gas) * n ** 3; };

export function given(values: Values): V {
  const wrong = refused(needs, values), v = values as unknown as V;
  if (!wrong.length) {
    if (v.low >= v.highest) wrong.push(`${needs.low.fact}: it has to add less at its largest flow than without flow`);
    if (v.largest <= v.rated) wrong.push(`${needs.largest.fact}: it has to be more than the rated flow`);
    if (v.lowest >= v.reactor) wrong.push(`${needs.lowest.fact}: the reactor's pressure could not fall`);
    if (v.reactor <= v.front + v.highest) wrong.push(`${needs.reactor.fact}: the pump would deliver at once, and there would be nothing to see`);
    if (v.tank >= v.boils) wrong.push(`${needs.tank.fact}: the water would boil in the tank`);
    if (v.dry >= v.idle) wrong.push(`${needs.dry.fact}: more than in water`);
  }
  if (wrong.length) throw new Error(`The simulation cannot run:\n  ${wrong.join("\n  ")}`);
  return v;
}

const mpa = (p: number) => (p / 1e6).toFixed(1), celsius = (t: number) => Math.round(t - 273.15);

function begin(values: Values, start: string): Run {
  const v = given(values), holds = v.water * v.waterHeat + v.steel * v.steelHeat;
  let set: Settings = { pump: "runs", back: start === "open" ? "open" : "shut", reactor: start === "open" ? "falls" : "high" }, steps = 0, due = 0;
  // turning at `n` of its speed, return valve open by `open`, water at `warm`, `gas` of the impellers in steam, for how long it has rubbed
  let n = 0, open = set.back === "open" ? 1 : 0, warm = v.tank, gas = 0, rubbed = 0, ruined = false, reactor = v.reactor, now = flows(v, reactor, n, open), kw = 0, ran = false, entered = false;
  const beads = { out: 0, back: 0, in: 0 }, time = () => Math.round(steps * STEP * 100) / 100, { notes, happened, tell } = telling(time);
  happened(`The reactor loses water, and a signal starts the pump.${set.back === "open" ? "" : " What nobody has noticed: the valve in its small return line is shut."}`);

  function tick() {
    const on = set.pump === "runs";
    n = on ? Math.min(1, n + STEP / v.runUp) : Math.max(0, n - STEP / (ruined ? 1 : v.coast));
    open = Math.min(1, Math.max(0, open + (set.back === "open" ? 1 : -1) * STEP / v.valve));
    if (set.reactor === "falls") reactor = Math.max(v.lowest, reactor - v.falls / 60 * STEP);
    now = flows(v, reactor, n, open, gas); const q = now.back + now.into; kw = power(v, q, n, gas);
    // what the water does not take with it as pressure stays as heat; what flows through carries it off
    const heat = kw - q * (now.outlet - v.front) / v.density - q * v.waterHeat * (warm - v.tank), next = warm + heat / holds * STEP;
    warm = Math.min(v.boils, next); gas = Math.min(1, Math.max(0, gas + (next >= v.boils ? 1 : -1) * STEP / v.steam));
    if (gas >= 1 && n > 0) rubbed += STEP;
    beads.out = (beads.out + v.beads * now.into / v.rated * STEP) % v.out; beads.back = (beads.back + v.beadsBack * now.back / v.back * STEP) % v.home; beads.in = (beads.in + v.beads * q / v.rated * STEP) % v.intake;
    if (!ran && n >= 1) { ran = true; happened(now.into > 0 ? `The pump runs. Its pressure is higher than the reactor's, and water flows in.` : `The pump runs, and the lamp says so. Its outlet has ${mpa(now.outlet)} MPa. But the reactor has ${mpa(reactor)}: it holds the check valve shut, and no water gets in.`); }
    if (!entered && now.into > .1) { entered = true; happened(`The reactor has fallen to ${mpa(reactor)} MPa, below what the pump reaches. The door of the check valve opens, and the first water flows in.`); }
    if (entered && now.into <= 0) entered = false;
    tell("shut-in", n >= 1 && q < .05 && gas === 0 && warm > v.tank + 10, () => `No water goes through the pump at all: not to the reactor, and not back to the tank. ${Math.round(kw / 1000)} kW heat the ${Math.round(v.water)} kg of water in it.`, 1);
    tell("boils", gas > 0 && !ruined, () => `The water in the pump boils, at ${celsius(v.boils)} °C. Steam gets into the impellers: pressure and power fall. The lamp still says that it runs.`, 2);
    steps++;
    if (rubbed >= v.rub && !ruined) { ruined = true; set = { ...set, pump: "stopped" }; happened("The shaft has rubbed dry on the casing and sticks. The breaker opens, and only now the lamp goes out. This pump is ruined.", 2); }
  }
  return {
    get time() { return time(); }, get settings() { return set; }, notes: () => notes,
    cannot: (setting, option) => ruined && setting === "pump" && option === "runs" ? "the shaft sticks" : undefined,
    set(change) {
      const was = set, next: Settings = { ...set, ...change, ...(ruined ? { pump: "stopped" } : {}) } as Settings; set = next;
      if (was.pump !== next.pump) { happened(next.pump === "runs" ? "The pump is started." : "The pump is switched off."); ran = false; }
      if (was.back !== next.back) happened(next.back === "open" ? (gas >= 1 ? "The return valve opens, too late: a pump full of steam presses nothing through it." : "The return valve opens. Water from the tank comes through the pump again and carries its heat away.") : "The return valve shuts.");
      if (was.reactor !== next.reactor) happened(next.reactor === "falls" ? "The reactor's pressure begins to fall." : `The reactor's pressure stays at ${mpa(reactor)} MPa.`);
    },
    go(seconds) {
      // what is left of a step waits for the next call, so that short ones add up
      due += seconds; for (; due >= STEP - 1e-9; due -= STEP) tick();
      if (!Number.isFinite(now.outlet + warm + kw + reactor)) throw new Error("the simulation lost its numbers");
    },
    read() {
      return { outlet: now.outlet / 1e6, reactor: reactor / 1e6, into: now.into, back: now.back, water: warm, power: kw / 1000, speed: n * v.speed,
        lamp: set.pump === "runs" ? v.lamp * 1000 : 0, needle: now.outlet / 1e6 * v.scale * 1000, needle2: reactor / 1e6 * v.scale * 1000, door: v.door * Math.min(1, Math.sqrt(now.into / v.floats)) * 1000, plug: open * v.plug * 1000, beadsOut: beads.out * 1000, beadsBack: beads.back * 1000, beadsIn: beads.in * 1000 };
    },
  };
}

const unseen = (id: string, label: string, to: number, joint: string) => ({ id, label, unit: "mm", from: 0, to, digits: 0, joint, unseen: true as const });
export const simulation: Simulation = {
  label: "A pump that runs for nothing",
  about: "The pump has just been started. On the board behind it the lamp comes on, and the blue pointer, the pump's pressure, climbs. The purple pointer is the reactor's. Watch the beads in the pipes and the water in the pump: does any of it get into the reactor? The first start has a mistake in it. Can you save the pump before its water boils?",
  note: "For understanding, not for predicting a real plant.",
  misses: [
    "The flow is held against a published table for a four-loop plant, and is 5 to 9 % above it as long as the reactor is under 7 MPa. Above that the gap grows: 25 % at 9, nearly double at 9.7. That table is no measurement: its pump was made weaker on purpose, for a safety calculation. No measured curve of such a pump was found.",
    "How soon the water boils is our own sum: 65 kg of water and 335 kg of steel share one temperature. A real pump has its hottest places near the last impellers, and its thick barrel takes up some heat too. Published reports say only: within a few minutes, and for another pump as little as one.",
    "What happens after the first steam is a guess: 20 seconds until it no longer presses, 30 more until the shaft sticks. The bearings and the seals may fail earlier.",
    "The reactor's pressure falls evenly to 7.6 MPa and stays there. In a real plant it depends on the size of the leak, and the water that the pump brings changes it too.",
    "Only one pump is shown. A plant has a second one like it, two others that reach a higher pressure, and tanks under gas that empty by themselves at low pressure.",
    "Gas in the pipe from the tank is left out. It gives the same picture from the start: the lamp on, the pressure and the power low.",
  ],
  needs,
  settings: [choice("pump", "Pump", ["runs", "Runs"], ["stopped", "Off"]), choice("back", "Return line", ["open", "Open"], ["shut", "Shut"]), choice("reactor", "Reactor", ["high", "Stays high"], ["falls", "Falls"])],
  readings: [
    { id: "outlet", label: "Pump's pressure", unit: "MPa", from: 0, to: 14, digits: 1 },
    { id: "reactor", label: "Reactor's pressure", unit: "MPa", from: 0, to: 14, digits: 1, marks: [{ need: "reachAt", label: "pump's reach" }] },
    { id: "into", label: "Into the reactor", unit: "kg/s", from: 0, to: 45, digits: 1 },
    { id: "back", label: "Back to the tank", unit: "kg/s", from: 0, to: 2.5, digits: 2 },
    { id: "water", label: "Water in the pump", unit: "K", from: 293.15, to: 413.15, digits: 0, marks: [{ need: "boils", label: "boiling point" }] },
    { id: "power", label: "Power taken", unit: "kW", from: 0, to: 360, digits: 0, part: "motor" },
    { id: "speed", label: "Speed", unit: "rpm", from: 0, to: 4000, digits: 0, unseen: true },
    unseen("lamp", "Light of the lamp, forward", 28, "J_lamp"), unseen("needle", "Pointer: the pump", 560, "J_pointer_pump"), unseen("needle2", "Pointer: the reactor", 560, "J_pointer_reactor"),
    unseen("door", "Door of the check valve", 22, "J_door"), unseen("plug", "Plug of the return valve", 42, "J_return"),
    unseen("beadsOut", "Beads to the reactor", 60, "J_beads_out"), unseen("beadsBack", "Beads in the return line", 40, "J_beads_back"), unseen("beadsIn", "Beads from the tank", 80, "J_beads_in"),
  ],
  turns: [{ by: "speed", parts: ["rotor", "coupling-half", "coupling-spacer", "motor-rotor"] }],
  warmth: { what: "Water in the pump", unit: "K", from: 298.15, to: 406.7, of: [{ by: "water", parts: ["water", "stage-water-upper", "stage-water-lower"] }] },
  starts: [{ id: "shut", label: "Return line shut" }, { id: "open", label: "Return line open" }],
  speeds: [10, 1, 60],
  begin,
};
