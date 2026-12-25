// Cooled by air and by falling water. A large pipe breaks: steam fills the building, condenses on the steel wall, and the wall gives its heat to water that runs down
// outside and to air that rises along it by itself. No pump, no fan. It reads no clock, no file and no default: all it knows arrives as values. SI units inside.
import { refused, type Need, type Run, type Settings, type Simulation, type Values } from "../../shared/simulation.ts";
import { LIST, OWN, choice, need, telling, uneven } from "../plant-run.ts";

const needs = {
  // the building
  room: need("free-volume", "m3", 5000, 200000), design: need("design-pressure", "bar(g)", .5, 20), wide: need("steel-diameter", "m", 10, 70), steelHigh: need("steel-height", "m", 10, 120), thick: need("steel-wall", "m", .005, .2), tank: need("roof-water", "m3", 100, 10000),
  // the heat, and what the break lets out
  power: need("thermal-power", "W", 1e7, 1e10, OWN), at: need("decay-at", "s", 1, 1e7, LIST), share: need("decay-share", "1", 1e-4, .1, LIST), coolant: need("coolant", "kg", 1e4, 1e6, OWN), holds: need("coolant-heat", "J/kg", 5e5, 1.7e6, OWN),
  // inside
  before: need("air-before", "K", 273, 330, OWN), reach: need("wall-in-reach", "m2", 500, 30000, OWN), inner: need("condensing", "W/(m2.K)", 20, 5000, OWN), concrete: need("concrete", "m2", 0, 50000, OWN), soaks: need("soaks", "J/(m2.K.s0.5)", 100, 5000, OWN),
  // outside
  outside: need("air-outside", "K", 230, 325, OWN), gap: need("gap", "m", .05, 3, OWN), rise: need("rise", "m", 5, 150, OWN), drag: need("drag", "1", 1, 100, OWN),
  flows: need("flows", "kg/s", .1, 500, LIST), steps: need("steps", "1", 0, 1, LIST), wetted: need("wetted", "1", 0, 1, LIST), cold: need("water-cold", "K", 274, 330, OWN), topUp: need("top-up", "kg/s", 0, 100, OWN), later: need("later", "s", 0, 1e6, OWN),
} satisfies Record<string, Need>;
type Lists = "at" | "share" | "flows" | "steps" | "wetted";
export type V = { readonly [K in keyof typeof needs]: K extends Lists ? readonly number[] : number };

/** Seconds a step takes; how many times faster than life it runs: three days pass in a minute or so at the first. */
const STEP = 5, SPEEDS = [3600, 600, 60] as const;
const G = 9.81, C0 = 273.15, ROOM = 101325, R_AIR = 287, R_STEAM = 461.5, CP_AIR = 1007, CP_WATER = 4190, STEEL = 7850 * 490, SHUT = .1;

/** Pressure of steam over boiling water at a temperature in K, Pa: the international formula of 1995. */
export function boils(t: number): number {
  const c = 1 - t / 647.096; return 22.064e6 * Math.exp(647.096 / t * (-7.85951783 * c + 1.84408259 * c ** 1.5 - 11.7866497 * c ** 3 + 22.6807411 * c ** 3.5 - 15.9618719 * c ** 4 + 1.80122502 * c ** 7.5));
}
/** Heat it takes to make a kilogram of steam, J/kg; a straight line, within 1 % from 20 to 150 °C. */
export const latent = (t: number) => 2.502e6 - 2430 * (t - C0);
/** Kilograms of steam in a cubic metre over boiling water. */
export const steamIn = (t: number) => boils(t) / R_STEAM / t;
/** Decay heat as a share of full power, between the points of the table on straight lines of its logarithms, and beyond the last one on along the last. */
export function decay(v: Pick<V, "at" | "share">, seconds: number): number {
  const s = Math.max(seconds, v.at[0]!); let i = 1; while (i < v.at.length - 1 && v.at[i]! < s) i++;
  return v.share[i - 1]! * (s / v.at[i - 1]!) ** (Math.log(v.share[i]! / v.share[i - 1]!) / Math.log(v.at[i]! / v.at[i - 1]!));
}
const airInside = (v: V) => ROOM / R_AIR / v.before * v.room;
/** Pressure inside over that outside, Pa: the air that was there, warmer now, and the steam. */
export const inside = (v: V, t: number) => airInside(v) * R_AIR * t / v.room + boils(t) - ROOM;
/** How warm the building is when all the coolant has come out and part of it has turned to steam: as much heat after as before. */
export function broken(v: V): number {
  let lo = v.before, hi = 480;
  for (let k = 0; k < 50; k++) { const t = (lo + hi) / 2, steam = steamIn(t) * v.room, heat = v.coolant * CP_WATER * (t - C0) + steam * latent(t) + airInside(v) * 718 * (t - v.before); if (heat > v.coolant * v.holds) hi = t; else lo = t; }
  return lo;
}
/** Water that runs onto the steel with so much left in the tank, kg/s, and the share of the steel it keeps wet. */
export function water(v: V, left: number): [flow: number, wet: number] {
  if (left <= 0) return [0, 0]; const share = left / v.tank, [f, w] = [v.flows, v.wetted], n = v.steps.findIndex((s) => share > s); if (n >= 0) return [f[n]!, w[n]!];
  const last = v.steps.at(-1)!, k = share / last; return [f[4]! + (f[3]! - f[4]!) * k, w[4]! + (w[3]! - w[4]!) * k];
}
/** What steel of this temperature gives away outside. `open`: how much of the inlets is open. The air rises because it is warm and moist; how warm it gets depends on how much rises. */
export function outside(v: V, wall: number, flow: number, wet: number, open: number) {
  const way = Math.PI * v.wide * v.gap, cool = ROOM / R_AIR / v.outside; let air = 100, steam = 0, sensible = 0, speed = 0;
  for (let k = 0; k < 12; k++) {
    const leaves = v.outside + sensible / (air * CP_AIR), pv = Math.min(steam / air / .622 * ROOM, .9 * ROOM), light = (ROOM - pv) / R_AIR / leaves + pv / R_STEAM / leaves;
    // it warms on its way up: over the height it is half as light as at its end
    const pushed = Math.max(0, cool - light) / 2 * G * v.rise; speed = Math.sqrt(2 * pushed / (v.drag / open ** 2) / cool); air = Math.max(.5, (air + speed * way * cool) / 2);
    const mean = (v.outside + leaves) / 2, passes = Math.max(4, .023 * (speed * 2 * v.gap / 1.8e-5) ** .8 * .88 * .028 / (2 * v.gap)), shines = .85 * 5.67e-8 * (wall ** 4 - v.outside ** 4) / Math.max(1, wall - v.outside);
    sensible = Math.max(0, (passes * (wall - mean) + shines * (wall - v.outside) * .5) * v.reach);
    steam = Math.max(0, Math.min(flow, passes / (cool * CP_AIR * .9) * (steamIn(wall) - pv / 2 / R_STEAM / leaves) * v.reach * wet));
  }
  return { speed, air, steam, heat: sensible + steam * latent(wall) + flow * CP_WATER * Math.max(0, wall - v.cold) * .6 };
}

/** The values, checked one by one and against each other. */
export function given(values: Values): V {
  const wrong = refused(needs, values), v = values as unknown as V;
  if (!wrong.length) {
    wrong.push(...uneven({ [needs.at.fact]: v.at, [needs.share.fact]: v.share }));
    if (v.flows.length !== 5 || v.wetted.length !== 5 || v.steps.length !== 3) wrong.push(`${needs.flows.fact}, ${needs.wetted.fact} and ${needs.steps.fact}: five, five and three numbers are needed`);
    if (v.steps.some((s, i) => i > 0 && s >= v.steps[i - 1]!)) wrong.push(`${needs.steps.fact} have to fall`);
    if (v.reach > Math.PI * v.wide * v.steelHigh) wrong.push(`${needs.reach.fact}: more than the whole steel vessel has`);
    if (2 * v.gap >= v.wide) wrong.push(`${needs.gap.fact}: wider than the vessel`);
  }
  if (wrong.length) throw new Error(`The simulation cannot run:\n  ${wrong.join("\n  ")}`);
  return v;
}

function begin(values: Values, start: string): Run {
  const v = given(values), steel = v.reach * v.thick * STEEL, air = airInside(v);
  let set: Settings = { water: "runs", inlets: "open" }, steps = 0, due = 0, t = broken(v), wall = v.before, left = v.tank, most = 0, out = outside(v, wall, 0, 0, 1), soaked = 0;
  const now = () => steps * STEP, { notes, happened, tell } = telling(now), hours = (s: number) => `${Math.round(s / 3600)} hours`;
  const flowing = () => { const [f, w] = set.water === "none" ? [0, 0] : water(v, left); return set.water === "more" && f < v.topUp ? [v.topUp, v.wetted[4]!] as const : [f, w] as const; };

  function tick() {
    const s = now(), [flow, wet] = flowing(); out = outside(v, wall, flow, wet, set.inlets === "open" ? 1 : SHUT);
    const made = v.power * decay(v, s), taken = v.inner * v.reach * (t - wall);
    // concrete that has been warm for a while takes less and less, with the root of the time
    soaked = v.concrete * v.soaks * Math.max(0, t - v.before) / Math.sqrt(Math.PI * Math.max(s, 60));
    const more = steamIn(t + .5) - steamIn(t - .5), room = v.room * more * latent(t) + air * 718;
    t += (made - taken - soaked) / room * STEP; wall += (taken - out.heat) / steel * STEP;
    left = Math.max(0, left - (set.water === "none" ? 0 : Math.max(0, flow - (set.water === "more" ? v.topUp : 0))) * STEP / 1000); most = Math.max(most, inside(v, t));
    steps++;
    tell("over", inside(v, t) / 1e5 > v.design, () => `The pressure is over what the vessel is designed for: ${v.design.toFixed(1)} bar. That is no breaking point, but nobody may count on more.`, 2);
    tell("empty", left <= 0, () => `The roof tank is empty after ${hours(now())}. ${set.water === "more" ? "The small pump on the ground carries on." : "Only air cools the steel now. Have water pumped up?"}`, 1);
  }
  happened(`The coolant has come out. ${Math.round(100 * steamIn(t) * v.room / v.coolant)} % of it is steam, and the building is full of it.`, 1);
  const run: Run = {
    get time() { return now(); }, get settings() { return set; }, notes: () => notes, cannot: () => undefined,
    set(change) {
      const was = set, next = { ...set, ...change } as Settings; set = next;
      if (was.water !== next.water) happened(next.water === "none" ? "The valves under the roof tank stay shut. The steel is dry." : next.water === "more" ? `A small pump on the ground brings up ${v.topUp} kg of water a second.` : left > 0 ? "Water runs from the roof tank over the steel, by its own weight." : "The roof tank is empty.");
      if (was.inlets !== next.inlets) happened(next.inlets === "open" ? "All air inlets are open." : "Nine of ten air inlets are covered.");
    },
    go(seconds) {
      // what is left of a step waits for the next call, so that short ones add up
      due += seconds; for (; due >= STEP - 1e-9; due -= STEP) tick();
      if (!Number.isFinite(t + wall + left)) throw new Error("the simulation lost its numbers");
    },
    read: () => ({ pressure: inside(v, t) / 1e5, warm: t, steel: wall, made: v.power * decay(v, now()) / 1e6, taken: out.heat / 1e6, left, steam: out.steam, speed: out.speed }),
  };
  if (start === "later") { run.go(v.later); notes.length = 0; happened(`${hours(v.later)} after the break. ${Math.round(left)} m³ of water are left on the roof.`); }
  return run;
}

export const simulation: Simulation = {
  label: "Cooled by air and falling water",
  about: "A large pipe breaks, and steam fills the building. It condenses on the steel wall. Water from the roof runs down the outside and evaporates, and air rises along it by itself: no pump, no fan. Watch the heat that is taken away catch up with the heat that is made. Then keep the water shut, or cover the air inlets: which of the two matters more?",
  note: "For understanding, not for predicting a real plant.",
  misses: [
    "The whole building is one room of one temperature, always full of saturated steam. In truth it is warmer at the top, and air gathers low down.",
    "All the coolant comes out at once here. In truth it takes about half a minute, and the pressure has a first peak of its own.",
    "All decay heat makes steam from the first second. In truth cold water from the tanks takes much of it up in the first hours, so the real pressure falls sooner.",
    "How well steam condenses beside air is one number of our own; it is the one that matters most for the first hours.",
    "The published flows of the roof water are used, but the times at which they step down are our own, chosen so that the tank lasts the published three days.",
    "After about three hours the decay heat is our own continuation of a published table.",
    "Dry steel is cooled by a usual formula for a smooth gap. How far the pressure climbs once the tank is empty hangs on it, and is the least certain thing here.",
    "Wind is left out. It can help the draught or hinder it.",
  ],
  needs,
  settings: [
    choice("water", "Water from the roof", ["runs", "Runs by itself"], ["none", "Stays shut"], ["more", "Topped up"]),
    choice("inlets", "Air inlets", ["open", "Open"], ["covered", "Nine of ten covered"]),
  ],
  readings: [
    { id: "pressure", label: "Pressure inside, gauge", unit: "bar(g)", from: 0, to: 5, end: 8, digits: 1, part: "roof", marks: [{ need: "design", label: "designed for" }] },
    { id: "made", label: "Heat made", unit: "MW", from: 0, to: 100, digits: 0 },
    { id: "taken", label: "Heat taken away outside", unit: "MW", from: 0, to: 100, digits: 0 },
    { id: "warm", label: "Steam and air inside", unit: "K", from: 273.15, to: 433.15, end: 473.15, digits: 0 },
    { id: "steel", label: "Steel wall", unit: "K", from: 273.15, to: 433.15, end: 473.15, digits: 0 },
    { id: "left", label: "Water left on the roof", unit: "m3", from: 0, to: 3000, digits: 0, part: "roof" },
    { id: "steam", label: "Water that evaporates", unit: "kg/s", from: 0, to: 30, digits: 1 },
    { id: "speed", label: "Air that rises along the steel", unit: "m/s", from: 0, to: 6, digits: 1 },
  ],
  speeds: SPEEDS,
  starts: [{ id: "break", label: "Pipe breaks" }, { id: "later", label: "Third day" }],
  begin,
};
