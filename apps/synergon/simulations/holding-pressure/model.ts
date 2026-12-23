// The pressurizer at work: water pushed in and drawn out by the loops, heaters, spray, and steam let off at the top. What water and steam do in
// the vessel is vessel.ts; here is what stands round it: the reactor and its loops as one body of water that swells, shrinks and, when the
// pressure is gone, boils; the controls; and what a person sets. It reads no clock, no file and no default: all it knows arrives as values.
import { refused, type Need, type Note, type Run, type Settings, type Simulation, type Values } from "../../shared/simulation.ts";
import { Vessel, boiling, line, water, type Shape, type Table } from "./vessel.ts";

const n = (fact: string, unit: string, least: number, most: number, more: Pick<Need, "own" | "as"> = {}): Need => ({ fact, unit, least, most, ...more });
const own = { own: true } as const, list = { own: true, as: "list" } as const;
const needs = {
  // the vessel
  room: n("volume", "m3", 1, 200), across: n("inside-diameter", "m", .3, 5), straight: n("cylinder-length", "m", 1, 30), thick: n("wall-thickness", "m", .01, .3), loses: n("heat-loss", "kW", 0, 1000),
  pressure: n("operating-pressure", "MPa", 1, 18), level: n("level", "%", 20, 90), resting: n("level-zero-power", "%", 18, 90), cutoff: n("level-heaters-off", "%", 5, 50),
  fine: n("heaters-proportional", "kW", 0, 5000), backup: n("heaters-backup", "kW", 0, 1e4), spray: n("spray-flow", "kg/s", 1, 500), drip: n("spray-bypass", "kg/s", 0, 5),
  // its valves and set points, absolute
  opens: n("relief-opens", "MPa", 1, 18), closes: n("relief-closes", "MPa", 1, 18), relief: n("relief-flow", "kg/s", 1, 200), block: n("block-valve-time", "s", 1, 120),
  lifts: n("safety-opens", "MPa", 1, 18), safety: n("safety-flow", "kg/s", 1, 1000), accumulation: n("safety-accumulation", "1", .001, .2), blowdown: n("safety-blowdown", "1", .001, .3),
  heat: n("heaters-on-below", "MPa", 1, 18), wets: n("spray-on-above", "MPa", 1, 18), low: n("low-pressure-stop", "MPa", 1, 18), high: n("high-pressure-stop", "MPa", 1, 18), injection: n("injection-starts", "MPa", 1, 18),
  // what stands round it
  loops: n("loops-room", "m3", 10, 1000, own), hot: n("hot-side", "K", 450, 615, own), cold: n("cold-side", "K", 400, 610, own), calm: n("resting", "K", 400, 610, own), settles: n("settles", "s", 5, 600, own), pushes: n("pushes", "kg/s", 1, 200, own), yields: n("yields", "kg/s", 50, 4000, own),
  wide: n("spray-full-at", "MPa", 1, 18, own), fineFrom: n("heaters-fine-from", "MPa", 1, 18, own), fineTo: n("heaters-fine-to", "MPa", 1, 18, own), watery: n("water-share", "1", 1, 6, own), rises: n("relief-rises", "1", .001, .2, own),
  conducts: n("wall-conducts", "W/K", 5, 400, own), holds: n("wall-holds", "J/K", 1e6, 1e7, own), change: n("at-boiling", "W/(m2.K)", 100, 1e5, own), still: n("at-water", "W/(m2.K)", 10, 1e5, own), dry: n("at-steam", "W/(m2.K)", 0, 1e4, own), stirs: n("stirs", "1", 0, 200, own),
  // water and steam
  p: n("boiling-pressure", "MPa", .1, 22, list), t: n("boiling-temperature", "K", 300, 650, list), hw: n("boiling-water-heat", "kJ/kg", 100, 2100, list), hs: n("steam-heat", "kJ/kg", 2000, 2900, list), ds: n("steam-density", "kg/m3", .5, 330, list), tHot: n("hot-steam-temperature", "K", 300, 900, list), dHot: n("hot-steam-density", "kg/m3", .5, 330, list),
  h: n("water-heat", "kJ/kg", 0, 2100, list), th: n("water-temperature", "K", 270, 650, list), d: n("water-density", "kg/m3", 300, 1010, list), dMore: n("water-density-pressed", "kg/m3", 300, 1020, list),
} satisfies Record<string, Need>;
type Lists = keyof Table;
/** The same values, each number a number and each list a list. */
type V = { readonly [K in keyof typeof needs]: K extends Lists ? readonly number[] : number };

/** Seconds a step takes, and in which water finds its way between loops and vessel; by how many % the level has to be back before the heaters may work again; how much of the loops' water may go before the run stops; how many pieces the drawn water, cooler water, spray and bubbles have;
 *  and how far the pieces of spray and the bubbles go, m: the two are drawn, not worked out. */
const STEP = .05, EVENS = .5, AGAIN = 3, ENDS = .4, WARM = 6, COOL = 4, DROPS = 6, BUBBLES = 3, FALLS = 1.8, CLIMBS = 1.8;
/** The room of the two half balls is one ball's. Height of the water above the lower end of the straight part, m, for a share of the room. */
export const height = (v: V, share: number) => { const r = v.across / 2; return Math.max(0, Math.min(v.straight, (share * v.room - 2 / 3 * Math.PI * r ** 3) / (Math.PI * r * r))); };

/** The values, checked one by one and against each other. */
export function given(values: Values): V {
  const wrong = refused(needs, values), v = values as unknown as V;
  if (!wrong.length) {
    const rising = ["injection", "low", "heat", "fineFrom", "fineTo", "wets", "wide"] as const; for (let i = 1; i < rising.length; i++) if (v[rising[i]!] < v[rising[i - 1]!]) wrong.push(`${needs[rising[i]!].fact} is below ${needs[rising[i - 1]!].fact}`);
    for (const [a, b] of [["closes", "opens"], ["wets", "opens"], ["opens", "lifts"], ["pressure", "wide"], ["cold", "hot"], ["cutoff", "resting"], ["resting", "level"]] as const) if (v[a] >= v[b]) wrong.push(`${needs[a].fact} is not below ${needs[b].fact}`);
    for (const group of [["p", "t", "hw", "ds"], ["h", "th"]] as const) for (const k of group) if (v[k].some((x, i, all) => i > 0 && x <= all[i - 1]!)) wrong.push(`${needs[k].fact} does not rise from point to point`);
    for (const [a, all] of [["p", ["t", "hw", "hs", "ds", "tHot", "dHot"]], ["h", ["th", "d", "dMore"]]] as const) for (const k of all) if (v[k].length !== v[a].length) wrong.push(`${needs[k].fact} has ${v[k].length} points and ${needs[a].fact} ${v[a].length}`);
    if (!wrong.length && line(v.lifts * (1 + v.accumulation), v.p, v.t) > v.t.at(-1)!) wrong.push(`${needs.p.fact} ends below the pressure at which the safety valves are open`);
    if (v.fine + v.backup <= v.loses) wrong.push(`${needs.loses.fact}: the heaters could not make up for it`);
    if (!wrong.length && line(v.hot, v.t, v.p) >= v.low) wrong.push(`${needs.hot.fact}: the loops would boil in service`);
  }
  if (wrong.length) throw new Error(`The simulation cannot run:\n  ${wrong.join("\n  ")}`);
  return v;
}
export const table = (v: V): Table => ({ p: v.p, t: v.t, hw: v.hw, hs: v.hs, ds: v.ds, tHot: v.tHot, dHot: v.dHot, h: v.h, th: v.th, d: v.d, dMore: v.dMore });
export const shape = (v: V): Shape => ({ room: v.room, across: v.across, loses: v.loses, stirs: v.stirs, wall: { thick: v.thick, conducts: v.conducts / 1000, holds: v.holds / 1000, change: v.change / 1000, calm: v.still / 1000, dry: v.dry / 1000 } });

const REST: Settings = { loops: "steady", control: "auto", relief: "works", block: "open" };
const share = (x: number) => Math.max(0, Math.min(1, x));
const mpa = (x: number) => x.toFixed(1), pc = (x: number) => Math.round(x * 100);

function begin(values: Values, start: string): Run {
  const v = given(values), w = table(v), busy = start === "power", heatAt = (t: number) => line(t, v.th, v.h);
  const vessel = new Vessel(w, shape(v), { p: v.pressure, full: (busy ? v.level : v.resting) / 100 });
  // the loops: how warm their hot and their middle part are, the kilograms in them, and the kilograms that fill them, which are fewer the warmer they are
  let hot = busy ? v.hot : v.calm, mean = busy ? (v.hot + v.cold) / 2 : v.calm, runs = busy, swollen = 0;
  const fills = () => v.loops / water(w, heatAt(mean), Math.max(vessel.p, line(mean, v.t, v.p))).v - swollen; let loops = fills();
  let set: Settings = REST, steps = 0, due = 0, ended = false, open = false, lift = 0, blocked = 0, surge = 0, dry = false, heaters = 0, spray = 0, vent = 0;
  const now = () => Math.round(steps * STEP * 100) / 100, notes: Note[] = [], standing = new Map<string, Note>();
  const happened = (text: string, grave?: 1 | 2) => { notes.push({ t: now(), text, ...(grave ? { grave } : {}) }); };
  /** Told once, when it comes to be so, and marked when it no longer is. */
  const tell = (id: string, so: boolean, text: () => string, grave: 1 | 2 = 1) => { const o = standing.get(id); if (so && !o) { const x: Note = { t: now(), text: text(), grave }; notes.push(x); standing.set(id, x); } else if (!so && o) { o.over = now(); standing.delete(id); } };
  const once = new Set<string>(), first = (id: string, so: boolean, text: () => string, grave?: 1 | 2) => { if (so && !once.has(id)) { once.add(id); happened(text(), grave); } };
  happened(busy ? `Full power. The pressure is ${mpa(v.pressure)} MPa, and water boils here at ${Math.round(boiling(w, v.pressure).t - 273.15)} °C.` : `The reactor is shut down and hot. The pressure is still ${mpa(v.pressure)} MPa, and the level lower: the loops are cooler and take less room.`);

  /** What the heaters and the spray do now: by themselves, or as somebody has set them. */
  function control() {
    const p = vessel.p, wet = vessel.full * 100 >= v.cutoff + (dry ? AGAIN : 0), by = set.control;
    const fine = by === "auto" ? share((v.fineTo - p) / (v.fineTo - v.fineFrom)) : by === "heat" || by === "both" ? 1 : 0, all = by === "auto" ? (p < v.heat ? 1 : p > v.fineFrom ? 0 : heaters > v.fine ? 1 : 0) : by === "heat" || by === "both" ? 1 : 0;
    dry = !wet; heaters = wet ? fine * v.fine + all * v.backup : 0; spray = Math.max(v.drip, by === "auto" ? share((p - v.wets) / (v.wide - v.wets)) * v.spray : by === "spray" || by === "both" ? v.spray : 0);
    tell("dry", !wet, () => `The level is below ${Math.round(v.cutoff)} %. The heaters are cut off, before they stand dry and burn out.`, 2);
  }
  /** What the relief path and the safety valves let off, kg/s as steam. */
  function valves() {
    const p = vessel.p, was = open; open = open ? p > v.closes : p >= v.opens; const stuck = set.relief === "stuck", at = stuck ? 1 : open ? Math.max(.25, share((p - v.closes) / (v.opens * (1 + v.rises) - v.closes))) : 0;
    if (open !== was && !stuck) happened(open ? `The relief valve has opened by itself at ${mpa(p)} MPa.` : `The relief valve has closed again at ${mpa(p)} MPa.`);
    blocked = share(blocked + (set.block === "shut" ? 1 : -1) * STEP / v.block);
    const full = v.lifts * (1 + v.accumulation), seats = v.lifts * (1 - v.blowdown); lift = lift > 0 ? (p > seats ? Math.max(.05, share((p - seats) / (full - seats))) : 0) : p >= v.lifts ? .05 : 0;
    tell("safety", lift > 0, () => `The safety valves have opened at ${mpa(p)} MPa. Nothing and nobody can hold them shut.`, 2);
    vent = (at * (1 - blocked) * v.relief / v.opens + lift * v.safety / full) * p * (vessel.steam.m > 1 ? 1 : v.watery);
  }
  /** Water between the loops and the vessel, kg/s: up is above 0. */
  function between() {
    if (runs) { const p = vessel.p, why = p < v.low ? "low" : p > v.high ? "high" : ""; if (why) { runs = false; happened(`The reactor has shut itself down: the pressure is ${why === "low" ? "below" : "above"} ${why === "low" ? v.low : v.high} MPa. The loops cool and their water shrinks, so water runs down out of the vessel.`, 1); } }
    if (!runs) { const f = STEP / (v.settles / 2); mean += (v.calm - mean) * f; hot += (v.calm - hot) * f; }
    swollen += (set.loops === "warm" ? v.pushes : set.loops === "cool" ? -v.pushes : 0) * STEP;
    // what the loops cannot hold goes up, and what they lack comes down; but once their water boils, its steam fills the room and pushes, as long as the vessel stands under less
    const over = (loops - fills()) / EVENS, steam = (line(hot, v.t, v.p) - vessel.p) * v.yields, most = v.yields / 2;
    surge = Math.max(-Math.min(most, (vessel.upper.m + vessel.lower.m) / 2 / STEP), Math.min(most, Math.max(over, steam))); loops -= (surge + spray) * STEP;
  }
  function tick() {
    if (ended) return; control(); valves(); between();
    vessel.step(STEP, { surge, surgeHeat: heatAt(hot), spray, sprayHeat: heatAt(runs ? v.cold : Math.min(v.cold, mean)), heaters, vent });
    steps++; tellAll();
  }
  function tellAll() {
    const p = vessel.p, full = vessel.full, left = loops / fills(), leaks = set.relief === "stuck" && blocked < 1;
    first("injection", p < v.injection, () => `Below ${mpa(v.injection)} MPa a real plant pumps water into its loops by itself. This run leaves that out.${leaks ? " In 1979 the pumps started, and the crew cut the flow back, because the level here was high." : ""}`);
    first("boils", left < .99 && surge > 1 && p < line(hot, v.t, v.p) + .1, () => `The water in the loops has begun to boil. Its steam pushes water up into this vessel: the level rises, and the reactor is losing its water.`, 2);
    tell("solid", full > (standing.has("solid") ? .9 : .985), () => leaks || left < .97 ? `The gauge says full. ${pc(1 - left)} % of the water of the reactor and its loops is gone.` : "The vessel is full of water. Nothing is left in it that gives way: from now on every litre more makes the pressure jump.", 2);
    for (const gone of [.2, .4]) first(`gone-${gone}`, left < 1 - gone && full > .5, () => `The level still stands at ${pc(full)} %, and ${pc(gone)} % of the water round the reactor is gone. No gauge on this vessel shows it.`, 2);
    first("falls-back", once.has("gone-0.2") && blocked >= 1 && full < .5, () => "The leak is shut and the heaters have raised the pressure. The steam in the loops turns to water again, and what stood in this vessel runs back down. Only now does the level show that water is missing.", 1);
    if (left < ENDS) { ended = true; happened("The run ends here. What happens in a reactor with so little water is beyond it.", 2); }
  }
  control(); valves();
  return {
    get time() { return now(); }, get settings() { return set; }, notes: () => notes, cannot: () => undefined,
    set(change) {
      const was = set; set = { ...set, ...change } as Settings;
      if (was.loops !== set.loops) happened({ steady: "The loops keep their temperature: no more water comes or goes on their account.", warm: `The loops warm up. Their water swells, and ${v.pushes} kg/s of it come in from below.`, cool: `The loops cool down. Their water shrinks, and ${v.pushes} kg/s run out below.` }[set.loops!]!);
      if (was.control !== set.control) happened({ auto: "Heaters and spray work by themselves again.", heat: "All heaters on, spray shut.", spray: "Spray fully open, heaters off.", both: `Heaters and spray are both fully on. They pull against each other, and the spray is far stronger.`, off: "Heaters and spray are off." }[set.control!]!);
      if (was.relief !== set.relief) happened(set.relief === "stuck" ? "The relief valve has opened and does not close. Steam leaves at the top." : "The relief valve is free again and closes.", set.relief === "stuck" ? 2 : undefined);
      if (was.block !== set.block) happened(set.block === "shut" ? `The block valve is closing: it takes ${v.block} s.` : "The block valve is opening.");
    },
    go(seconds) { due += seconds; for (; due >= STEP - 1e-9; due -= STEP) tick(); if (!Number.isFinite(vessel.p + vessel.full + loops)) throw new Error("the simulation lost its numbers"); },
    read() {
      const t = vessel.temperatures(), top = height(v, vessel.full), cool = Math.min(height(v, vessel.cool), top), out: Record<string, number> = {}, piece = v.straight / WARM, warm = Math.min(cool, Math.max(0, top - piece));
      // the drawn water: pieces of one length, spread evenly between the cooler water and the surface; the cooler water behind them the same way. Each reading is
      // how far its piece stands from where it is drawn, which is where it stands at full power
      const up = Math.max(piece, top), drawn = height(v, v.level / 100), spread = (i: number, low: number, high: number, all: number) => low + i / (all - 1) * (high - piece - low);
      for (let i = 0; i < WARM; i++) out[`warm-${i + 1}`] = spread(i, warm, up, WARM) - spread(i, 0, drawn, WARM);
      for (let i = 0; i < COOL; i++) out[`cool-${i + 1}`] = spread(i, 0, Math.min(up, Math.max(piece, Math.min(cool, COOL * piece))), COOL);
      for (let i = 0; i < DROPS; i++) out[`drops-${i + 1}`] = spray / v.spray * FALLS * (i + 1) / DROPS;
      for (let i = 0; i < BUBBLES; i++) out[`bubbles-${i + 1}`] = heaters / (v.fine + v.backup) * CLIMBS * (i + 1) / BUBBLES;
      return { pressure: vessel.p, level: vessel.full * 100, loops: Math.min(100, loops / fills() * 100), surge, heaters: heaters / 1000, spray, vent, steam: t.steam, lower: t.lower ?? t.upper, plume: Math.min(1, vent / v.relief), ...out };
    },
  };
}

const choice = (id: string, label: string, ...options: [string, string][]) => ({ id, label, options: options.map(([id, label]) => ({ id, label })) });
const pieces = (id: string, joint: string, label: string, many: number, from: number, to: number) => Array.from({ length: many }, (_, i) => ({ id: `${id}-${i + 1}`, label: `${label} ${i + 1}`, unit: "m", from, to, digits: 2, joint: `J_${joint}_${i + 1}`, unseen: true as const }));
export const simulation: Simulation = {
  label: "Hold the pressure",
  about: "Push water in, draw it out, heat it, spray it, or let the relief valve stick open. Watch the pressure and the level, and whether they tell the same story.",
  note: "For understanding, not for predicting a real plant.",
  misses: [
    "The reactor and its loops are one body of water, everywhere equally warm once the reactor is shut down. In truth the hottest places boil first, and the pumps mix steam and water for a long time. How fast the level climbs is therefore a guide, not a forecast.",
    "Emergency injection, charging and let-down are left out. In a real plant they add or take water, and hide or slow what is shown here.",
    "Cooler water that comes in stays below, in one even layer, as it did in the tests. At a plant the inflow stirs it more.",
    "What the spray does was fitted to one test at 12.5 MPa. Even so the run is there 0.4 MPa too high on average, and up to 0.8. Published computer codes were up to 1 MPa too high in the same test.",
    "Bubbles are taken to leave the water at once. In truth they lift the level a little while the pressure falls fast.",
    "Heaters are cut off in time. What a dry heater does is not shown.",
    "The published plants have two relief valves; here, as in the plant simulation, there is one.",
  ],
  needs,
  settings: [
    choice("loops", "Water in the loops", ["cool", "Cools"], ["steady", "Steady"], ["warm", "Warms up"]),
    choice("control", "Heaters and spray", ["auto", "Automatic"], ["heat", "Heaters"], ["spray", "Spray"], ["both", "Both"], ["off", "Off"]),
    choice("relief", "Relief valve", ["works", "Works"], ["stuck", "Sticks open"]),
    choice("block", "Block valve", ["open", "Open"], ["shut", "Shut"]),
  ],
  readings: [
    { id: "pressure", label: "Pressure", unit: "MPa", from: 6, to: 18, digits: 1, part: "vessel", marks: [{ need: "opens", label: "relief" }, { need: "lifts", label: "safety" }] },
    { id: "level", label: "Level on the gauge", unit: "%", from: 0, to: 100, digits: 0, part: "water", marks: [{ need: "cutoff", label: "heaters off", low: true }] },
    { id: "loops", label: "Water round the reactor", unit: "%", from: 0, to: 100, digits: 0, part: "surge-line" },
    { id: "steam", label: "Steam", unit: "K", from: 540, to: 640, digits: 0, part: "vessel" },
    { id: "lower", label: "Water at the bottom", unit: "K", from: 540, to: 640, digits: 0, part: "heaters" },
    { id: "surge", label: "Water coming in", unit: "kg/s", from: -200, to: 300, digits: 0, part: "surge-line" },
    { id: "vent", label: "Let out at the top", unit: "kg/s", from: 0, to: 40, digits: 1, part: "relief-line" },
    { id: "heaters", label: "Heaters", unit: "MW", from: 0, to: 2, digits: 1, part: "heaters" },
    { id: "spray", label: "Spray", unit: "kg/s", from: 0, to: 50, digits: 1, part: "spray-head" },
    { id: "plume", label: "Steam leaving", unit: "m", from: 0, to: 1, digits: 2, joint: "J_plume", unseen: true },
    ...pieces("warm", "warm", "Drawn water", WARM, -8, 6), ...pieces("cool", "cool", "Drawn cooler water", COOL, 0, 7), ...pieces("drops", "drops", "Drawn spray", DROPS, 0, 2), ...pieces("bubbles", "bubbles", "Drawn bubbles", BUBBLES, 0, 2),
  ],
  starts: [{ id: "power", label: "Full power" }, { id: "rest", label: "Shut down, hot" }],
  speeds: [1, 10, 60],
  begin,
};
