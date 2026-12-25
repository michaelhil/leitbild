// A reactor full of lead has lost all power. Its core still makes heat, and only the air that rises round the vessel takes it away. Days pass in seconds. The laws are those of
// LFR-01's own calculation, written again: the heat of what dies away in the fuel, group by group; the air, whose warming is where what the stack can carry and what the
// wall gives agree; and the lead in four pieces, for that plant's fifteen: hot side, upper and lower part of the cold side beside the wall, bottom. The lead circulates by its own warmth.
// It reads no clock, no file and no default: all it knows arrives as values. SI units inside, heat in megawatts.
import { refused, type Need, type Run, type Settings, type Simulation, type Values } from "../../shared/simulation.ts";
import { choice, LIST, need as n, OWN as own, telling } from "../plant-run.ts";

const needs = {
  // the cooling
  heat: n("heat", "MW", .01, 100), hotHeat: n("heat-hot", "MW", .01, 100), wall: n("wall-temperature", "K", 500, 1100), hotWall: n("hot-wall", "K", 500, 1200), outside: n("outside-air", "K", 230, 320), rise: n("air-rise", "dK", 10, 400), drop: n("wall-drop", "dK", 0, 200), leak: n("leak", "1", 0, .5),
  spring: n("damper-time", "s", 1, 3600), hand: n("hand-time", "s", 1, 36000),
  // the lead and its limits
  power: n("reactor-power", "MW", 1, 6000), alarm: n("cold-alarm", "K", 500, 900), action: n("cold-action", "K", 500, 900), freezes: n("freezes-at", "K", 500, 700), link: n("hot-link", "K", 600, 1000), standby: n("standby", "K", 500, 900),
  release: n("decay-heat", "1", 0, 10, LIST), rates: n("decay-rates", "1", 0, 10, LIST), fission: n("fission-heat", "1", 150, 250, own), captures: n("captures", "1", 0, 3, own), uHeat: n("uranium-heat", "1", 0, 5, own), npHeat: n("neptunium-heat", "1", 0, 5, own), uRate: n("uranium-rate", "1", 1e-6, 1, own), npRate: n("neptunium-rate", "1", 1e-8, 1, own), ran: n("time-at-power", "s", 1e5, 1e9, own),
  hotKeeps: n("hot-heat", "MJ/K", 1, 1e4, own), upperKeeps: n("upper-heat", "MJ/K", 1, 1e4, own), coldKeeps: n("cold-heat", "MJ/K", 1, 1e4, own), lowKeeps: n("bottom-heat", "MJ/K", 1, 1e4, own), above: n("upper-share", "1", 0, 1, own), below: n("bottom-share", "1", 0, 1, own), lead: n("lead-heat", "kJ/kg", .05, 5, own), moves: n("lead-by-itself", "kg/s", 1, 1e4, own),
  hotStart: n("hot-start", "K", 600, 1100, own), upperStart: n("upper-start", "K", 600, 1000, own), coldStart: n("cold-start", "K", 600, 1000, own), fuel: n("fuel-gives", "MJ", 0, 1e5, own), lowStart: n("bottom-start", "K", 600, 1000, own), thirdStart: n("third-start", "K", 600, 1000, own), third: n("third-hour", "s", 0, 1e7, own), air: n("air-heat", "kJ/kg", .5, 2, own), comes: n("hand-comes", "s", 0, 1e7, own), winter: n("winter", "K", 220, 300, own), summer: n("summer", "K", 280, 330, own),
  // what only the picture needs
  step: n("arrow-step", "mm", 10, 5000, own), pace: n("arrow-time", "s", 1, 1e6, own), grows: n("steel-grows", "mm", 0, 5, own), shines: n("gap-shines", "m2", 0, 1e4, own), gas: n("gap-gas", "W/K", 0, 1e6, own), bends: n("bends", "1", .3, 1, own), whole: n("duct-share", "1", 1, 1e4, own),
} satisfies Record<string, Need>;
type V = { readonly [K in keyof typeof needs]: K extends "release" | "rates" ? readonly number[] : number };

const STEP = 60, HALVINGS = 28;
/** The heat at which the lead's own circulation is stated, MW. */
const MOVED_BY = 1.1;
/** What a black wall of one square metre gives off for each kelvin to the fourth, MW. */
const BLACK = 5.67e-14;

export function given(values: Values): V {
  const wrong = refused(needs, values), v = values as unknown as V;
  if (!wrong.length) {
    if (v.rates.length !== v.release.length) wrong.push(`${needs.rates.fact}: there are ${v.release.length} groups and ${v.rates.length} rates`);
    if (v.hotWall <= v.wall || v.hotHeat <= v.heat) wrong.push(`${needs.hotHeat.fact}: a hotter wall has to give more heat`);
    if (!(v.freezes < v.action && v.action < v.alarm && v.alarm < v.standby && v.standby < v.link)) wrong.push(`${needs.alarm.fact}: freezing, act, alarm, standby and the link have to follow one another`);
  }
  if (wrong.length) throw new Error(`The simulation cannot run:\n  ${wrong.join("\n  ")}`);
  return v;
}

/** Heat the core still makes `t` seconds after its shutdown, MW. */
export function decay(v: V, t: number): number {
  const groups = v.release.reduce((sum, a, i) => { const r = v.rates[i]!; return sum + a / r * -Math.expm1(-r * v.ran) * Math.exp(-r * t); }, 0);
  // uranium-239 becomes neptunium-239; after years at power there is as much of each as is made
  const u = Math.exp(-v.uRate * t), np = (v.uRate * Math.exp(-v.npRate * t) - v.npRate * u) / (v.uRate - v.npRate);
  return v.power / v.fission * (groups + v.captures * (v.uHeat * u + v.npHeat * np));
}
/** The share of the way for the air that is open: at the edges of a shut leaf a little stays. */
export const way = (v: V, damper: number) => v.leak + (1 - v.leak) * damper;
/** What the air takes from the vessels beside lead of this temperature, MW, how much it warms, K, and how much of it flows, kg/s. */
export function cooling(v: V, lead: number, open: number, outside: number) {
  const apart = v.wall - v.outside - v.rise / 2, power = Math.log(v.hotHeat / v.heat) / Math.log((v.hotWall - v.outside - v.rise * (v.hotHeat / v.heat) ** (2 / 3) / 2) / apart);
  const carries = (rise: number) => v.heat * open * v.outside / outside * (rise / v.rise) ** 1.5, gives = (rise: number, mw: number) => v.heat * (Math.max(0, lead - v.drop * mw - outside - rise / 2) / apart) ** power;
  let low = 0, high = Math.max(0, lead - outside);
  for (let i = 0; i < HALVINGS; i++) { const rise = (low + high) / 2, mw = carries(rise); if (mw < gives(rise, mw)) low = rise; else high = rise; }
  const rise = (low + high) / 2, mw = carries(rise); return { mw, rise, flow: rise ? mw * 1000 / (v.air * rise) : 0 };
}
/** How hot the outer vessel is, K, when this heat crosses the gap from the inner one: as radiation, and a little through the gas. Only its growth needs it. */
export function outer(v: V, lead: number, mw: number) {
  const inner = lead - v.drop * mw, crosses = (at: number) => BLACK * v.shines * (inner ** 4 - at ** 4) + v.gas / 1e6 * (inner - at);
  let low = 0, high = inner; for (let i = 0; i < HALVINGS; i++) { const at = (low + high) / 2; if (crosses(at) > mw) low = at; else high = at; } return (low + high) / 2;
}
/** How far the leaf is shut, in degrees, when it lets this share through: a leaf holds back little until it is nearly shut. */
export const leaf = (v: V, damper: number) => { const loss = Math.max(0, (1 / way(v, damper) ** 2 - 1) * v.whole); return Math.asin(1 - Math.min(1, 1 / (v.bends * (1 + Math.sqrt(loss))))) * 180 / Math.PI; };

const OPEN: Readonly<Record<string, number>> = { open: 1, half: .5, shut: 0 };
const NAMES: Readonly<Record<string, string>> = { open: "open", half: "half shut", shut: "shut" };
const celsius = (kelvin: number) => Math.round(kelvin - 273.15), kw = (mw: number) => Number((1000 * mw).toPrecision(2)).toLocaleString("en-US");

function begin(values: Values, start: string): Run {
  const v = given(values), third = start !== "alone" && start !== "winter";
  let set: Settings = { dampers: start === "shut" ? "shut" : "open", outside: start === "winter" ? "winter" : "mild" };
  const keeps = v.hotKeeps + v.upperKeeps + v.coldKeeps + v.lowKeeps, from = (t: number) => third ? v.thirdStart : t + v.fuel / keeps;
  let hot = from(v.hotStart), upper = from(v.upperStart), cold = from(v.coldStart), low = from(v.lowStart), steps = 0, due = 0, damper = OPEN[set.dampers!]!, arrows = 0, over = 0, frozen = false, waits = start === "alone" ? v.comes : Infinity, falls = false, best = 0, bestAt = 0;
  // in every start the clock begins at nought; the core is as old as the start says
  const age = third ? v.third : 0, time = () => steps * STEP, { notes, happened, tell } = telling(time);
  // the model is drawn as the outer vessel stands with lead of `wall` inside and open dampers
  const drawn = outer(v, v.wall, cooling(v, v.wall, 1, v.outside).mw);
  const outside = () => set.outside === "winter" ? v.winter : set.outside === "summer" ? v.summer : v.outside;
  const mean = () => (v.hotKeeps * hot + v.upperKeeps * upper + v.coldKeeps * cold + v.lowKeeps * low) / keeps, wall = () => (upper + cold) / 2, now = () => cooling(v, wall(), way(v, damper), outside()), makes = () => decay(v, age + time());
  const hours = (t: number) => t < 36 * 3600 ? `${Math.round(t / 3600)} hours` : `${Math.round(t / 86400 * 2) / 2} days`;
  happened(third ? `The third day after the shutdown. The lead has ${celsius(v.thirdStart)} °C, and the core still makes ${kw(makes())} kW.` : "All power is gone. The reactor is shut down, no pump runs, and the springs have opened the dampers.");

  function change(next: Settings, why?: string) {
    const was = set; set = next;
    if (was.dampers !== set.dampers) happened(why ?? `The dampers go to ${NAMES[set.dampers!]}.`);
    if (was.outside !== set.outside) happened(`The air outside now has ${celsius(outside())} °C.`);
  }
  function tick() {
    if (frozen) { steps++; return; }
    if (time() >= waits) { waits = Infinity; change({ ...set, dampers: "half" }, "Somebody winds all four dampers half shut by hand. Watch the air and the heat."); }
    const asked = OPEN[set.dampers!]!; damper += Math.max(-STEP / v.hand, Math.min(STEP / v.spring, asked - damper));
    const mw = makes(), air = now(), moves = v.moves * (mw / MOVED_BY) ** (1 / 3) * v.lead / 1000;
    // the lead goes round: bottom, core, hot side, down the cold side; each piece takes the mean of what it had and what comes
    const h = hot, u = upper, c = cold, l = low;
    hot += (mw + moves * (l - h)) / v.hotKeeps * STEP; upper += (moves * (h - u) - v.above * air.mw) / v.upperKeeps * STEP; cold += (moves * (u - c) - (1 - v.above - v.below) * air.mw) / v.coldKeeps * STEP; low += (moves * (c - l) - v.below * air.mw) / v.lowKeeps * STEP;
    arrows = (arrows + air.flow / (v.heat * 1000 / (v.air * v.rise)) * STEP / v.pace) % 1; steps++;
    const m = mean(); if (m > best) { best = m; bestAt = time(); }
    over = cold > v.link ? over + STEP : 0;
    if (over > STEP && set.dampers !== "open") change({ ...set, dampers: "open" }, `The cold lead has passed ${celsius(v.link)} °C. An automatic switch lets the dampers go, and their springs open them. Nobody can hold them shut now.`);
    tell("rises", !third && mw > air.mw + .02, () => `The core still makes ${kw(mw)} kW, and the air takes ${kw(air.mw)}. The lead gets hotter.`, 1);
    if (!third && !falls && time() > 4 * 3600 && m < best - .2) { falls = true; happened(`The lead was hottest after ${hours(bestAt)}, ${celsius(best)} °C on average. Now the air takes more than the core makes, and it cools.`); }
    tell("alarm", low < v.alarm, () => `The coldest lead is below ${celsius(v.alarm)} °C: alarm. The air now cools too well.`, 1);
    tell("action", low < v.action, () => `Below ${celsius(v.action)} °C. The dampers have to be shut now, before lead freezes at the bottom.`, 2);
    if (low <= v.freezes) { frozen = true; happened(`After ${hours(time())} the lead at the bottom begins to freeze. Here the calculation ends.`, 2); }
  }
  return {
    get time() { return time(); }, get settings() { return set; }, notes: () => notes,
    cannot: (setting, option) => frozen ? "the lead is freezing" : setting === "dampers" && option !== "open" && cold > v.link ? "too hot: they stay open" : undefined,
    set(wish) { const next = { ...set, ...wish } as Record<string, string>; for (const k of Object.keys(next)) if (next[k] !== set[k] && this.cannot(k, next[k]!)) next[k] = set[k]!; if (wish.dampers) waits = Infinity; change(next); },
    go(seconds) {
      // what is left of a step waits for the next call, so that short ones add up
      due += seconds; for (; due >= STEP - 1e-9; due -= STEP) tick();
      if (!Number.isFinite(hot + upper + cold + low + damper)) throw new Error("the simulation lost its numbers");
    },
    read() {
      const air = now(), out = outside(), at = arrows * v.step;
      return { mean: mean(), coldest: Math.min(low, cold), makes: 1000 * makes(), takes: 1000 * air.mw, flow: air.flow, leaves: out + air.rise,
        leaf: leaf(v, damper), hangs: v.grows * (outer(v, wall(), air.mw) - drawn), hot, comes: out, third1: out + air.rise / 3, third2: out + air.rise * 2 / 3, arrowIn: at, arrowDuct: at, arrowDown: at, arrowRight: at, arrowLeft: at, arrowLow: at, arrowMiddle: at, arrowHigh: at, arrowOut: at, arrowStack: at };
    },
  };
}

const arrow = (id: string, label: string, joint: string) => ({ id, label: `Arrows: ${label}`, unit: "mm", from: 0, to: 600, digits: 0, joint, unseen: true as const }), warm = (id: string, label: string) => ({ id, label, unit: "K", from: 240, to: 700, digits: 0, unseen: true as const });
export const simulation: Simulation = {
  label: "Days on air alone",
  about: "All power is gone, and only air cools the reactor. A day passes in six seconds. Watch the lead: first it gets hotter, then it cools. After sixty hours the dampers, the flaps in the air ducts, go half shut. Does the air now take only half the heat?",
  note: "For understanding, not for predicting a real plant. The plant it belongs to is fictional.",
  misses: [
    "We checked this run against our simulated plant LFR-01, and the two agree. That does not show that a real plant would do the same.",
    "That so narrow a ring with ribs carries this heat is our choice. A cautious sum of ours gives 4 to 7 % less, and nothing here has been measured.",
    "The lead is calculated in four pieces. The plant has fifteen, and a real vessel has currents that neither knows.",
    "Dampers half shut: that is the share of the way that is open, not the angle. The leaf then stands about 66 of 90 degrees shut.",
    "Wind, rain, the warmth kept in the concrete and people who bring power back are left out.",
    "The arrows are far too large and far too slow. In truth the air is through in about half a minute. How far the outer vessel grows and shrinks is drawn true, three centimetres at most.",
  ],
  needs,
  settings: [choice("dampers", "Dampers", ["open", "Open"], ["half", "Half"], ["shut", "Shut"]), choice("outside", "Outside air", ["winter", "-20 °C"], ["mild", "15 °C"], ["summer", "35 °C"])],
  readings: [
    { id: "mean", label: "Lead, on average", unit: "K", from: 573.15, to: 873.15, digits: 0 },
    { id: "coldest", label: "Coldest lead", unit: "K", from: 573.15, to: 873.15, digits: 0, marks: [{ need: "alarm", label: "alarm", low: true }, { need: "action", label: "limit", low: true }, { need: "freezes", label: "freezing point", low: true }] },
    { id: "makes", label: "Heat the core still makes", unit: "kW", from: 0, to: 2000, end: 10000, digits: 0 },
    { id: "takes", label: "Heat the air takes", unit: "kW", from: 0, to: 2000, digits: 0 },
    { id: "flow", label: "Air", unit: "kg/s", from: 0, to: 8, digits: 1, part: "cold-duct" },
    { id: "leaf", label: "Leaf of the damper", unit: "deg", from: 0, to: 90, digits: 0, joint: "J_leaf", unseen: true }, { id: "hangs", label: "The outer vessel grows", unit: "mm", from: -25, to: 45, digits: 0, joint: "J_grows", unseen: true },
    { id: "hot", label: "Hot side of the lead", unit: "K", from: 500, to: 900, digits: 0, unseen: true }, warm("comes", "Air that comes in"), warm("third1", "Air, a third warmed"), warm("third2", "Air, two thirds warmed"), { ...warm("leaves", "Air that leaves"), to: 773.15 },
    arrow("arrowIn", "in", "J_air_in"), arrow("arrowDuct", "duct", "J_air_duct"), arrow("arrowDown", "down", "J_air_down"), arrow("arrowRight", "under, right", "J_air_right"), arrow("arrowLeft", "under, left", "J_air_left"), arrow("arrowLow", "up, low", "J_air_low"), arrow("arrowMiddle", "up, middle", "J_air_middle"), arrow("arrowHigh", "up, high", "J_air_high"), arrow("arrowOut", "to the stack", "J_air_out"), arrow("arrowStack", "stack", "J_air_stack"),
  ],
  warmth: { what: "Air", unit: "K", from: 253.15, to: 523.15, of: [{ by: "comes", parts: ["air-in", "air-duct", "air-down", "air-right", "air-left"] }, { by: "third1", parts: ["air-low"] }, { by: "third2", parts: ["air-middle"] }, { by: "leaves", parts: ["air-high", "air-out", "air-stack"] }] },
  starts: [{ id: "alone", label: "Air alone" }, { id: "winter", label: "The same in winter" }, { id: "third", label: "Third day, dampers open" }, { id: "shut", label: "Third day, dampers shut" }],
  speeds: [14400, 3600, 600],
  begin,
};
